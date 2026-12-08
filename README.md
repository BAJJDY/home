简体中文 | [English](./README_EN.md)

<p>
<strong><h2>BAJJDYの主页</h2></strong>
简单的小主页，原来的看够了，重新弄了一个，优化了一些
</p>

![BAJJDYの主页](/screenshots/main.jpg)

>主页的 Logo 字体已经过压缩，若用本站 Logo 以外的字母会变回默认字体，这里是 [完整字体](https://file.imsyy.top/font/Other/Pacifico-Regular.ttf)，若无法下载，可将字体目录下的 `Pacifico-Regular-all.ttf` 进行替换

### Demo

>由于 CDN 缓存原因，查看最新效果可能需要 `Ctrl` + `F5` 强制刷新浏览器缓存

- [BAJJDYの主页](https://bajjdy.top)

### 功能

- [x] 载入动画
- [x] 站点简介
- [x] Hitokoto 一言
- [x] 日期及时间
- [x] 时光进度条
- [x] 移动端适配

### 自动部署

如果遇到构建环境或者打包过程出现错误，则可以采用 `Github Actions` 来进行自动构建

- 在成功 `fork` 仓库后，前往 `Actions` 页面，若您是首次开启，则会出现下面的提示，点击开启
  
  ![开启 Actions](/screenshots/step1.jpg)

- 然后在仓库中进行任意修改后均会触发工作流的运行，在工作流完成后，会在下方生成一个可供下载的压缩包，这就是构建出的静态文件，可自行上传至服务器
  
  ![构建完成](/screenshots/step2.jpg)

### 手动部署

* **安装** [node.js](https://nodejs.org/zh-cn/) **环境**

  > node > 16.16.0  
  > npm > 8.15.0
  
* 然后以 **管理员权限** 运行 `cmd` 终端，并 `cd` 到 项目根目录
* 在 `终端` 中输入：

```bash
# 安装 pnpm
npm install -g pnpm

# 安装依赖
pnpm install

# 预览
pnpm dev

# 构建
pnpm build
```
> 构建完成后，静态资源会在 **`dist` 目录** 中生成，可将 **`dist` 文件夹下的文件**上传至服务器，也可使用 `Vercel` 等托管平台一键导入并自动部署

### Docker 部署

> 安装及配置 Docker 将不在此处说明，请自行解决

```bash
# 构建（多阶段：node:20-alpine，构建产物 + 运行时依赖）
docker build -t home .

# 运行：容器内监听 3000，宿主机映射到 12445
docker run -p 12445:3000 -d --restart unless-stopped home

# 或者直接用 compose（已配好端口与环境变量）
docker compose up -d --build
```

可用环境变量：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3000` | 容器内监听端口 |
| `API_SECRET` | 与 `.env` 中 `VITE_API_SECRET_KEY` 一致 | 一言接口签名密钥 |
| `ALLOWED_REFERER_HOSTS` | `bajjdy.top,localhost,127.0.0.1` | 图片接口允许的引用域（逗号分隔） |
| `IMAGE_TIMEOUT` | `15000` | 图片上游超时（毫秒） |
| `IMAGE_MAX_BYTES` | `8388608` | 单张图片最大字节数，超过则回 502（前端自动回退本地壁纸） |

> 镜像内用 pnpm + `pnpm-lock.yaml` 安装依赖（`--frozen-lockfile`），构建结果可复现。
> 注意：`server.js` 里的 `/api/*` 与 Cloudflare Pages 的 `functions/api/*` 是同一套接口的两份实现，改接口时两边都要改。

### 构建产物与压缩

`pnpm build` 会同时产出 `.gz` 与 `.br` 两种预压缩文件：

- `server.js` 会按请求的 `Accept-Encoding` 直接吐 `.br`（优先）或 `.gz`，不再每次现场压缩；
  实测主 JS 343KB → br 101KB / gzip 117KB。
- Cloudflare Pages 会自动做 Brotli，这些文件放在静态目录里不影响部署（多占几 KB）。

`.env` 会被打进构建产物（`VITE_*` 变量全部内联到 JS 里），所以里面只放站点信息这类公开配置。
可从模板开始：`cp .env.example .env`。

### Cloudflare Pages 部署

项目内置 `functions/` 目录（Pages Functions），可直接在 Cloudflare Pages 上跑，无需自建服务器。

> **重要**：线上 `home` 项目是 **Direct Upload** 类型（未连接 GitHub），
> `git push` **不会**触发部署，必须用 wrangler 手动上传构建产物。

```bash
# 1. 构建（产出 dist + .br/.gz）
pnpm build

# 2. 上传（会把 functions/ 一起打包，同时上传 _headers / _redirects / _routes.json）
npx wrangler pages deploy dist --project-name home --branch main
```

首次使用需要 `npx wrangler login`，或直接给环境变量：

```bash
export CLOUDFLARE_API_TOKEN=xxx
export CLOUDFLARE_ACCOUNT_ID=xxx
```

> `wrangler pages deploy` 必须带 `functions/` 目录（在项目根），否则接口不会被上传 ——
> 这是之前 `/api/*` 返回首页 HTML 的根因（域名绑在了没有 Functions 的项目上）。

如果想改用 Git 自动部署，需要在 Cloudflare 重新创建项目并连接仓库，配置如下：

| 配置项 | 值 |
| --- | --- |
| 框架预设 | None / Vite |
| 构建命令 | `npm run build`（或 `pnpm build`） |
| 构建输出目录 | `dist` |
| 函数目录 | `functions`（默认，无需配置） |
| Node 版本 | 18 及以上 |

构建环境变量（Pages → Settings → Environment variables，构建期生效）：

- `VITE_SITE_NAME`、`VITE_SITE_ANTHOR`、`VITE_SITE_URL` 等站点信息
- `VITE_API_SECRET_KEY`（可选，需与 `functions` 侧一致；不设置则用代码里的默认值）

路由与响应头由 `public/` 下的三个文件控制：

| 文件 | 作用 |
| --- | --- |
| `_routes.json` | 只有 `/api/*` 走 Functions，静态资源直接由 Pages 边缘分发 |
| `_redirects` | SPA 回退到 `index.html`；`/api/*` 未知路径返回 JSON 404 而不是 HTML |
| `_headers` | `nosniff` / `SAMEORIGIN` / HSTS / CSP / Referrer-Policy，以及 `assets`、`images`、`api` 的缓存策略 |

> 若启用了自定义域名，记得在 Pages → Custom domains 绑定，并在 `ALLOWED_REFERER_HOSTS`（Functions 环境变量）里加上该域名。

接口一览：

| 路径 | 说明 |
| --- | --- |
| `/api/hitokoto` | 一言，主源 + 备用源并发，先到先返回 |
| `/api/hitokoto-fallback` | 备用一言（xygeng） |
| `/api/fj`、`/api/bg/fengjing` | 随机风景图（上游 302 到相对路径，服务端已处理） |
| `/api/dm`、`/api/bg/dongman` | 随机动漫图（同上） |

> 图片接口与一言接口都带 `X-Request-Token` 签名校验/来源校验，密钥在前端产物里可见，属于防盗链级别，不要当成真正的访问控制。需要更强防护请上 Cloudflare Turnstile 或 WAF 速率限制。

构建完成后可以本地跑一遍接口冒烟（不启动服务器，直接用 Node 模拟 Workers 的 `Request`/`Response` 调 `onRequest`）：

```bash
npm run smoke:cf      # 或 node scripts/cf-smoke.mjs
```

### 网站链接

在 `src/assets/siteLinks.json` 中可以自定义网站链接。

### 社交链接

在 `src/assets/socialLinks.json` 中可以自定义社交链接。

### 字体

现采用 `HarmonyOS Sans` 开源字体，采用字体拆分，提升加载速度。

### 网站图标及网站背景

#### 网站背景

背景全部走接口实时取图，**不使用本地壁纸**：

- `/api/fj` → 随机风景图
- `/api/dm` → 随机动漫图

实现在 `src/components/Background.vue`：直接 `<img :src="generateUrl(coverType)">`，
请求失败会换一个时间戳重试 3 次，仍失败则保持空背景（`.bg-box` 上有深色渐变兜底，不会白屏）。

想换成自己的图源，改 `functions/api/{fj,dm}.js` 与 `server.js` 里的 `IMAGE_SOURCES` 即可。
`public/images/background*.jpg` 已不再被引用，可以删掉（保留也不影响）。

#### 液态玻璃样式（Liquid Glass）

卡片与站点列表的玻璃质感适配自 [BAJJDY/liquid-glass](https://github.com/BAJJDY/liquid-glass)（MIT）。
原库用 React 19 + WebGL2 绘制折射，本站是 Vue，因此复刻的是它的 **CSS 兜底视觉**，参数集中在
`src/style/global.scss` 的 `@mixin glass-card` / `@mixin glass-button` / `@mixin glass-press`：

| 参数 | 取值 |
| --- | --- |
| 深色玻璃底色 | `rgba(40, 40, 40, 0.62)` |
| 霜化 | `backdrop-filter: blur(3px) saturate(150%)` |
| 边缘 | `1px solid rgba(255, 255, 255, 0.3)` |
| 阴影 | `0 16.5px 36px` + `0 26.4px 55.9px rgba(0, 0, 0, 0.08)` |
| 按钮 | `rgba(255,255,255,.10)` + `blur(12px)`，按下膨胀 `scale(1.03)` |

应用位置：`.cards`（一言/时间等卡片）、`.links .item`（站点列表；常驻只给半透明底，
悬停才加 `backdrop-filter`，避免一排卡片同时模糊导致手机掉帧）。

#### 网站图标

可以在 `public/images/icon` 中修改网站图标。

### 技术栈

* [Vue](https://cn.vuejs.org/)
* [Vite](https://vitejs.cn/vite3-cn/)
* [Pinia](https://pinia.vuejs.org/zh/)
* [IconPark](https://iconpark.oceanengine.com/official)
* [xicons](https://xicons.org/)

### API

* [Hitokoto 一言](https://hitokoto.cn/) - 国际版接口，支持多语言
* [xygeng API](https://api.xygeng.cn) - 备用一言接口
* [guozhi API](http://guozhivip.com) - 备用一言接口

> 项目采用多源API自动切换机制，当主API不可用时自动切换到备用API

<a title="SSL" target="_blank" href="https://myssl.com/seal/detail?domain=bajjdy.top"><img src="https://img.shields.io/badge/MySSL-安全认证-brightgreen"></a>&nbsp;<a title="CDN" target="_blank" href="https://cdnjs.com/"><img src="https://img.shields.io/badge/CDN-Cloudflare-blue"></a>&nbsp;<a title="Copyright" target="_blank" href="https://bajjdy.top/"><img src="https://img.shields.io/badge/Copyright%20%C2%A9%202025--2026-BAJJDY-red"></a>

### 致谢

本项目基于 [imsyy/home](https://github.com/imsyy/home) 进行二次修改。
