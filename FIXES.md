# 修复记录（2026-12-08）

针对 `BAJJDY/home` 的部署体检，重点看 Cloudflare Pages 与自托管（Docker/Node）两条路径。
下面每条都写明：现象 → 原因 → 改法 → 验证方式。

---

## 一、致命级

### 1. `/api/dm` 一次请求就能把 Node 进程干掉

- **现象**：打开首页（默认 `coverType: "2"` 走动漫图）→ 站点直接 502，`node server.js` 进程消失。
- **原因**：`t.alcy.cc/ycy` 返回 `302` + **相对** `Location: /pic/pc/xxx.webp`。
  `server.js` 的 `fetchImageAndProxy` 把 `response.headers.location` 原样丢进 `http.get()`，
  `new URL('/pic/pc/xxx.webp')` 抛 `TypeError: Invalid URL`，
  而这个异常发生在回调里、没有 try/catch → `uncaughtException` → 进程退出。
- **改法**：重写图片代理，改用 `fetch(..., { redirect: "manual" })` + `new URL(location, currentUrl)` 解析相对地址，
  最多跟随 5 跳；全链路 try/catch；流式 `Readable.fromWeb(...).pipe(res)`，不再整块 buffer。
- **验证**：

  ```bash
  curl -s -o /dev/null -w "%{http_code} %{size_download} %{content_type}\n" \
    -H "Referer: http://127.0.0.1:5199/" http://127.0.0.1:5199/api/dm
  # 修复前：HTTP=000（进程已死）  修复后：200 / 数十万字节 / image/webp
  ```

### 2. `import.meta.dirname` 在 Docker 镜像里是 `undefined`

- **现象**：`node:18` 镜像构建出的容器启动即崩。
- **原因**：`import.meta.dirname` 是 Node **20.11+** 才有；`Dockerfile` 用 `node:18`。
  顶部明明已经算好了 `__dirname`，但代码里全用的 `import.meta.dirname`。
- **改法**：统一用 `path.dirname(fileURLToPath(import.meta.url))`；镜像升到 `node:20-alpine`（多阶段）。
- **验证**：`docker build -t home . && docker run -p 12445:3000 home`，日志出现 `Server running on port 3000`。

### 3. Docker 端口对不上，跑起来也访问不到

- **现象**：`docker run -p 12445:12445` 之后 `curl localhost:12445` 无响应。
- **原因**：进程监听 `PORT || 3000`，而 README / compose 映射的是容器 `12445`，容器内没人监听 12445。
- **改法**：`docker-compose.yml` 改 `12445:3000` + `PORT=3000`；README 同步；Dockerfile `EXPOSE 3000`。

---

## 二、Cloudflare Pages 侧

### 4. 图片接口在边缘会白跑流量

- `functions/api/{fj,dm}.js` 原先 `await response.arrayBuffer()` 把整张图读进内存（最大见过 7.2MB）再吐出去。
- 改为 `new Response(upstream.body, ...)` **流式透传**，并加 `Content-Length` 透传。
- 加 `MAX_IMAGE_BYTES = 8MB` 上限，超过直接 502（前端已有本地壁纸兜底，见第 9 条）。
- 加 `AbortSignal.timeout(15s)`，上游卡住不会拖到 Worker 超时。

### 5. 上游 302 到相对路径的兼容

- Workers 的 `fetch` 默认 `redirect: "follow"` 会自动解析相对 `Location`，所以 CF 侧原本能出图；
  但代码里没有任何显式声明，且 `referer` 校验用的是 `request.headers.get("host")`（Workers 里不可靠）。
- 改为 `new URL(request.url).hostname` 判 host，白名单默认包含 `bajjdy.top`、`www.bajjdy.top`、
  `localhost`、`127.0.0.1`、`*.pages.dev`。

### 6. referer 校验可被 `?x=bajjdy.top` 绕过

- 原代码 `referer.includes("BAJJDY.top")`：`https://evil.com/?x=BAJJDY.top` 直接放行，
  而且 `BAJJDY.top` 大写，真实 referer 是 `https://bajjdy.top/`，大写分支从来没命中过。
- 改为解析 `Referer` 取 `hostname` 严格比对（含子域），非法返回 403。

### 7. 没有 CORS 预检与 HEAD 处理

- 补 `OPTIONS → 204` + `Access-Control-Allow-*`；`HEAD` 只回响应头并取消上游 body（否则探测一次拉几 MB）。

### 8. 一言接口串行回退，首屏被拖到 2s+

- 原逻辑：主源失败才请求备用源，主源本身就要 1~2s。
- 改为**两源并发竞速**（`firstValid`），第一个给出有效句子就返回；全挂才 502，前端再用本地句子库兜底。

### 9. 前端一言请求超时只有 1.5s，基本等于永远超时

- `src/api/index.js`：`fetchWithTimeout(..., 1500)`，跨国上游实测 1.2~2.1s → 冷却 5 分钟内一直显示本地句子。
- 改为 `5000ms` + `AbortController`（原实现用 `Promise.race`，超时后请求仍挂着，定时器也不清理）。
- 冷却时间 5min → 60s；**手动点击刷新会跳过冷却**（`getHitokoto(true)`）。

### 10. 壁纸加载没有兜底

- `Background.vue` 只在 `@error` 时换本地图。上游卡在连接阶段时不会触发 error，页面就一直空着。
- 加 8s 超时兜底：超时且 URL 没变过 → 切本地壁纸；正常 `load` 后清掉定时器。

### 11. CF 路由文件缺失

- 补 `public/_routes.json`：`include: ["/api/*"]`，静态资源不再进 Functions，省调用次数和冷启动。
- 补 `public/_redirects`：`/api/*` 未知路径返回 JSON 404（原来是返回 `index.html`，前端 `res.json()` 直接解析失败），SPA 仍回退 `index.html`。
- 补 `public/api-404.json`。

---

## 三、构建与本地开发

### 12. `vite --host` 在无 GUI 环境直接崩

- **现象**：`npx vite` 报 `spawn xdg-open ENOENT` 然后进程退出，dev server 根本没起来。
- **原因**：`server.open: true`，容器 / SSH / proot 里没有 `xdg-open`。
- **改法**：`open: process.env.VITE_OPEN === "true"`（默认关，需要自动开浏览器就 `VITE_OPEN=true pnpm dev`）。

### 13. PWA 缓存规则写错

- `NetworkOnly` 却带了 `cacheName` 和 `networkTimeoutSeconds: 0`，这两个字段对 NetworkOnly 无意义；
  本地图片 `CacheFirst` 没有过期策略，缓存会无限膨胀。
- 改为 `NetworkOnly + method: "GET"`；本地图片加 `expiration`（60 条 / 30 天）。
- `urlPattern` 原为 `^\/images\/`，Workbox 匹配的是**完整 URL**，改成 `/images/` 才能命中。

### 14. 其它

- `vite.config.js` 里 `import crypto from "crypto"` 未使用 → 删除。
- `.env` 带 UTF-8 BOM → 去掉（dotenv 会把 BOM 解析进第一个键名）。
- `index.html` 的 `<meta http-equiv="Access-Control-Allow-Origin" content="*">` 是无效标签 → 删除。
- `src/config/index.js` 版本 `4.1.5` 与 `package.json` 的 `4.1.6` 不一致 → 对齐。
- `Footer.vue` 声明了 `siteIcp` 却没渲染 → 补上备案号（有值才显示，链到 beian.miit.gov.cn）。
- `Links.vue` 未使用的 `store` → 删除。
- `.eslintignore` / `.eslintrc.json`：给 `server.js`、`functions/**` 补 Node 环境，`eslint .` 现在零报错。
- `.gitignore` 补 `*.bak`、`.dev.vars`、`.wrangler`。

---

## 三点五、第二轮（收尾项）

### 15. 构建出的 `.gz` 从来没被用上

- **现象**：`dist/` 里有 `index-xxx.js.gz`，但 `express.static` 只会发未压缩的 343KB 原件，那堆 `.gz` 纯属白生成。
- **改法**：
  - `vite.config.js` 增加 brotli 压缩实例（`level: 9`），同时产出 `.br` 与 `.gz`；
  - `server.js` 加预压缩中间件：按 `Accept-Encoding` 直出 `.br`（优先）或 `.gz`，带 `Vary`、正确的 `Content-Type`（按原始文件名推断，不是 `.gz` 的 octet-stream）、`Content-Length` 用压缩后大小；
  - 路径做了 `..` 拒绝，避免 `decodeURIComponent` 后的穿越。
- **验证**（实测）：

  | Accept-Encoding | 返回 | Content-Length |
  | --- | --- | --- |
  | `br` | `Content-Encoding: br` | 101278 |
  | `gzip` | `Content-Encoding: gzip` | 117255 |
  | `identity` | 原文件 | 345286 |

  `brotliDecompressSync(br).equals(raw)` 与 `gunzipSync(gz).equals(raw)` 均为 `true`。

### 16. Cloudflare Pages 没有任何安全响应头

- 补 `public/_headers`：`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`、
  `Permissions-Policy`、HSTS、CSP（`default-src 'self'`，放行 `data:`/`blob:` 图片与内联样式/脚本），
  以及 `/assets/*` 一年 immutable、`/images/*` 7 天、`/index.html` 与 `/sw.js` no-cache、`/api/*` no-store。

### 17. Docker 构建不可复现

- **现象**：仓库只锁了 `pnpm-lock.yaml`，`Dockerfile` 却跑 `npm install`，等于每次重新解一遍版本范围。
- **改法**：构建阶段 `corepack enable` + `pnpm install --frozen-lockfile`，运行阶段 `pnpm install --prod --frozen-lockfile` + `pnpm store prune`；同时带上 `pnpm-workspace.yaml`（`allowBuilds` 配置在里面）。

### 18. 没有 `.env` 模板，密钥去处说不清

- 新增 `.env.example`（secret 写 `CHANGE_ME`），README 里说明 `VITE_*` 会被内联进产物，属于公开信息。
- 想彻底分离：站点信息留 `.env`（CF 构建要读），密钥改到 Pages 环境变量，`functions/_shared` 已支持 `process.env.API_SECRET` 覆盖。

### 19. Functions 没做过打包校验

- Pages 用 esbuild 打包 `functions/`，本地直接跑源码是验不出问题的。
- 用依赖树里的 esbuild（`@esbuild/linux-arm64@0.18.20`，pnpm 的 `allowBuilds` 关了 postinstall 所以没暴露到 `.bin`）跑
  `esbuild functions/api/*.js --bundle --format=esm --platform=neutral`：4 个文件全部打包成功（3.2~4.4KB），
  再用打包产物跑一遍 → `403`、`204`、`200 image/webp` 行为一致。
- `typeof process !== "undefined"` 的守卫在 neutral 平台下保留正确，Workers 里不会命中。

## 三点六、线上部署与域名（本来才是壁纸出不来的根因）

### 20. `bajjdy.top` 绑在了 live2d 项目上

- **现象**：线上 `/api/fj`、`/api/dm` 返回 `content-type: text/html` 的 648 字节 `index.html`，
  `<img>` 解码失败 → 壁纸空白。
- **原因**：`bajjdy.top` / `www.bajjdy.top` 的 CNAME 指向 `live2d-c2a.pages.dev`，
  而 live2d 项目里没有 `functions/`，`/api/*` 匹配不到函数，掉进 SPA 回退拿到首页 HTML。
- **改法**（Cloudflare API 操作）：
  1. 给 live2d 项目加 `live2d.bajjdy.top`（手动建 CNAME → `live2d-c2a.pages.dev`），等证书 `active`；
  2. 从 live2d 解绑 `bajjdy.top`、`www.bajjdy.top`；
  3. 把两个域绑到 `home` 项目，DNS CNAME 改为 `home-6lp.pages.dev`；
  4. 等两个证书 `active`。
- **结果**：

  | 域名 | 项目 | 状态 |
  | --- | --- | --- |
  | `bajjdy.top` / `www.bajjdy.top` | home | active |
  | `live2d.bajjdy.top` | live2d | active（新前缀） |

### 21. `home` 是 Direct Upload 项目，`git push` 不会部署

- **现象**：push 后线上仍是旧 commit，项目 `source` 为 `null`。
- **改法**：用 wrangler 上传构建产物 + Functions：

  ```bash
  pnpm build
  CLOUDFLARE_API_TOKEN=xxx CLOUDFLARE_ACCOUNT_ID=xxx \
    npx wrangler pages deploy dist --project-name home --branch main
  ```

- 上传日志里会看到 `_headers`、`_redirects`、`Functions bundle`、`_routes.json` 四项，缺一不可。

### 22. `/api/*` 的未知路径仍返回首页 HTML

- `/api/zzz` 原来返回 `index.html`（200）。`_redirects` 里的 `404` 状态码 Cloudflare 不支持，
  那行被忽略，于是落到 `/* /index.html 200`。
- **改法**：删掉无效规则，新增 `functions/api/[[path]].js` 兜底，返回 `{"code":404,"msg":"Not Found"}`；
  更具体的路由（`/api/fj` 等）优先匹配。部署后实测 `/api/zzz` → `404 application/json`，
  `/api/fj`、`/api/dm` 仍是图片，`/api/hitokoto` 仍是 403。

### 23. 壁纸改为「本地先上屏 + 远程后替换」

- **背景**：`/api/fj` 上游经常给 3MB+ 的原图，手机网络下 5~10 秒才到；等它加载完之前页面背景是空的。
- **改法**：`Background.vue` 不再把远程图当作第一帧：
  1. 立刻显示本地壁纸（`/images/background*.jpg`，52KB / 34KB，秒开）；
  2. 后台 `new Image()` 预加载 `/api/...?t=`，成功后再把 `bgUrl` 换成远程图
     （同一 URL 命中浏览器缓存，替换是瞬时的）；
  3. 远程失败或超过 15s 就保持本地图，不再循环重试；
  4. `changeBg` 用自增 token 防止旧的预加载覆盖新的选择。
- **效果**：无论上游多慢，背景都不会空白；能加载到远程图时仍然是随机图。
- **验证**：部署后线上 bundle 为 `index-aa0bd453.js`，`/images/background1.jpg` 200 (52KB)，
  `/api/dm`、`/api/fj` 仍返回图片，`/api/zzz` 仍是 JSON 404。

### 24. 壁纸改为纯外部加载（去掉本地图）

- **要求**：不要本地壁纸，只走外部图源。
- **改法**：`Background.vue` 删掉 `localWallpapers` / `getLocalWallpaper` / 预加载替换逻辑，
  直接 `<img :src="generateUrl(type)">`；失败时换时间戳重试 3 次，仍失败则清空 `bgUrl`，
  由 `.bg-box` 的深色渐变背景兜底（不是图片，不会白屏）。
- **代价**：上游慢的时候背景会先空几秒（这是"不要本地图"的必然结果）。
- **验证**：线上 `dist/assets/*.js` 里 `background*.jpg` 引用为 0，`/api/dm`、`/api/fj` 均 200。

### 25. 适配 BAJJDY/liquid-glass

- **仓库**：React 19 + Tailwind v4 + WebGL2，组件 20+ 个（含 `@ui-sdk/core`、`radix-ui`），
  直接搬进 Vue 3 项目不现实。
- **取法**：用它每个组件自带的 **CSS 兜底样式**（`fallback` 常量 + `CARD_OPTICS` + `SHADOW`），
  在 `src/style/global.scss` 里做成三个 mixin，应用到底座元素。
- **落点**：
  - `.cards`（一言/时间/内容卡片）→ `glass-card` + `glass-press`，圆角 16px → 20px；
  - `.links .item`（站点列表）→ `glass-button` 的悬停态（膨胀 `scale(1.03)` + 白边 + 内高光），
    常驻只给 `rgba(255,255,255,.05)`，`backdrop-filter` 只在 `:hover` 时加 —— 一排卡片常驻模糊会让手机掉帧。
- **验证**：构建产物 CSS 内含 `40,40,40`、`saturate(150%)`、`16.5px 36px` 三处特征值，
  线上 `index-bdd06eb3.css` 已包含。

## 四、仍然需要注意（没动代码的部分）

1. **`VITE_API_SECRET_KEY` 是公开的**：它被 Vite 内联进 `dist/assets/*.js`，`functions` 里也硬编码同一份。
   任何人 `grep` 一下 bundle 就能算出合法 token。它只挡「随手盗链」，不是访问控制。
   真要防刷：Cloudflare WAF 速率限制 / Turnstile / 把上游调用方校验放到服务端会话里。
2. **`.env` 在仓库里**（`.gitignore` 忽略了但文件已被跟踪），CF Pages 构建依赖它填 `%VITE_SITE_*%` 占位符。
   若想彻底分离，把非敏感项留在 `.env`，密钥改到 Pages 的环境变量里（构建期可用）。
3. **风景图上游会给 3~7MB 原图**，已用 8MB 上限挡住一部分，剩下的仍是首屏负担。
   真要优化：接 Cloudflare Images / `cf.image` 缩放，或换支持尺寸参数的图源。
4. `app.get("(.*)")` 这类表达式在 Express 5 会报错，当前锁 `express@4.x`；升级到 5 时必须改成中间件式回退（本次已改成 `app.use` 回退，兼容两边）。

---

## 五、验证清单（本次实际跑过）

```bash
# 依赖 & 构建
pnpm install && npx vite build        # ✅ 产物含 _routes.json / _redirects / api-404.json

# 静态检查
npx eslint . --ext .js,.vue           # ✅ 0 error

# 自托管（server.js）
PORT=5199 node server.js
curl -s -o /dev/null -w "%{http_code}\n" localhost:5199/                       # 200
for i in 1 2 3 4; do curl -s -o /dev/null -w "%{http_code} " \
  -H "Referer: http://127.0.0.1:5199/" localhost:5199/api/dm; done              # 200 / 200 / 200 / 200
curl -s -o /dev/null -w "%{http_code}\n" \
  -H "Referer: https://evil.com/?x=bajjdy.top" localhost:5199/api/dm            # 403
curl -s localhost:5199/api/nope                                                # {"code":404,...} 404
curl -s -o /dev/null -w "%{http_code}\n" localhost:5199/whatever               # 200（SPA 回退）

# 预压缩直出
curl -s -o /dev/null -D - -H "Accept-Encoding: br" localhost:5199/assets/<hash>.js | grep -i content-encoding   # br 101278
curl -s -o /dev/null -D - -H "Accept-Encoding: br,gzip" localhost:5199/ | grep -i content-length               # 首页 2000 -> 617

# Cloudflare Functions（本地 Node 构造 Request 直调 onRequest，等价验证）
npm run smoke:cf               # fj/dm 200、evil referer 403、OPTIONS 204、HEAD body=0、
                                      # hitokoto 合法 token 200 / 无 token 403 / 过期 403
```
