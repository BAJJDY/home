import express from "express";
import { createProxyMiddleware } from "http-proxy-middleware";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const API_SECRET = process.env.API_SECRET || "BAJJDY_API_SECRET_KEY_2026_06_15";

const DIST_DIR = path.join(__dirname, "dist");
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36";

// 图片源（上游返回 302 + 相对路径，必须在服务端解析后跟随）
const IMAGE_SOURCES = {
  fj: "https://tu.ltyuanfang.cn/api/fengjing.php",
  dm: "https://t.alcy.cc/ycy",
};

const IMAGE_TIMEOUT = Number(process.env.IMAGE_TIMEOUT) || 15000; // ms
const IMAGE_MAX_BYTES = Number(process.env.IMAGE_MAX_BYTES) || 8 * 1024 * 1024;
const MAX_REDIRECTS = 5;

// 允许的引用来源（除同源外）。用逗号分隔域名
const ALLOWED_REFERER_HOSTS = (
  process.env.ALLOWED_REFERER_HOSTS || "bajjdy.top,localhost,127.0.0.1"
)
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

app.disable("x-powered-by");

/* ------------------------------ 鉴权 / 防护 ------------------------------ */

// 一言接口 token 验证
const verifyHitokotoToken = (req, res, next) => {
  const token = req.headers["x-request-token"];
  const time = req.headers["x-request-time"];

  const ts = Number.parseInt(time, 10);
  if (!token || typeof token !== "string" || !Number.isFinite(ts)) {
    res.status(403).type("text/plain").send("403 Forbidden");
    return;
  }
  if (Math.abs(Date.now() - ts) > 5 * 60 * 1000) {
    res.status(403).type("text/plain").send("403 Forbidden");
    return;
  }

  const pathname = req.originalUrl.replace(/\?.*$/, "");
  const raw = `${pathname}|${ts}|${API_SECRET}`;
  let expected = "";
  for (let i = 0; i < raw.length; i++) {
    expected += String.fromCharCode(
      raw.charCodeAt(i) ^ API_SECRET.charCodeAt(i % API_SECRET.length)
    );
  }
  const expectedEncoded = Buffer.from(expected).toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  if (token !== expectedEncoded) {
    res.status(403).type("text/plain").send("403 Forbidden");
    return;
  }
  next();
};

// 图片接口 referer 验证：严格比较 host，避免 "?x=bajjdy.top" 这类子串绕过
const isRefererAllowed = (req) => {
  const referer = req.headers.referer || req.headers.referrer || "";
  if (!referer) return true; // 直接打开图片链接时放行

  let u;
  try {
    u = new URL(referer);
  } catch {
    return false;
  }

  const host = (req.headers.host || "").toLowerCase().split(":")[0];
  const refHost = u.host.toLowerCase().split(":")[0];
  if (host && refHost === host) return true;
  return ALLOWED_REFERER_HOSTS.some(
    (allowed) => refHost === allowed || refHost.endsWith(`.${allowed}`)
  );
};

const imageGuard = (req, res, next) => {
  if (!isRefererAllowed(req)) {
    res.status(403).json({ code: 403, msg: "Forbidden" });
    return;
  }
  next();
};

/* -------------------------------- 图片代理 -------------------------------- */

// 不做缓存：随机壁纸要求每次刷新都不同，缓存会让用户反复看到同几张图
const IMAGE_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
};

// 手动跟随重定向，把相对 Location 解析成绝对地址
const fetchImage = async (url, depth = 0) => {
  if (depth > MAX_REDIRECTS) throw new Error("too many redirects");

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), IMAGE_TIMEOUT);
  try {
    const response = await fetch(url, {
      redirect: "manual",
      signal: ac.signal,
      headers: {
        "User-Agent": UA,
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        Referer: new URL(url).origin + "/",
      },
    });

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) throw new Error("redirect without location");
      // 关键：上游使用的是相对路径（/pic/pc/xxx.webp），必须基于当前 URL 解析
      const next = new URL(location, url).toString();
      try {
        await response.body?.cancel();
      } catch {
        /* ignore */
      }
      return fetchImage(next, depth + 1);
    }

    if (!response.ok || !response.body) {
      throw new Error(`upstream status ${response.status}`);
    }

    const length = Number(response.headers.get("content-length") || 0);
    if (length > IMAGE_MAX_BYTES) {
      try {
        await response.body.cancel();
      } catch {
        /* ignore */
      }
      throw new Error(`image too large: ${length}`);
    }

    return response;
  } catch (err) {
    if (err?.name === "AbortError") throw new Error("upstream timeout");
    throw err;
  } finally {
    clearTimeout(timer);
  }
};

const serveImage = async (sourceUrl, req, res) => {
  Object.entries(IMAGE_CACHE_HEADERS).forEach(([k, v]) => res.setHeader(k, v));
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("X-Content-Type-Options", "nosniff");

  try {
    const upstream = await fetchImage(sourceUrl);
    const contentType = upstream.headers.get("content-type") || "image/jpeg";
    res.setHeader("Content-Type", contentType);

    if (req.method === "HEAD") {
      try {
        await upstream.body?.cancel();
      } catch {
        /* ignore */
      }
      res.end();
      return;
    }

    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.end(buffer);
  } catch (err) {
    console.warn(`[image] ${sourceUrl} -> ${err.message}`);
    if (!res.headersSent) {
      res.status(502).type("text/plain").send(`Image fetch error: ${err.message}`);
    } else {
      res.end();
    }
  }
};

/* ------------------------------ 预压缩静态资源 ------------------------------ */
// 构建时会产出 .gz / .br，这里按 Accept-Encoding 直接吐压缩后的文件，
// 避免 express.static 每次都发未压缩的 343KB JS

const MIME_TYPES = {
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

const PRECOMPRESSIBLE = /\.(js|mjs|css|html|json|webmanifest|svg|xml|txt)$/i;

const contentTypeFor = (filePath) =>
  MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";

const cacheControlFor = (filePath) => {
  // 带内容 hash 的构建产物才能长缓存；普通图片改了文件名不变，缓存太久会看不到更新
  if (/[\\/]assets[\\/]/.test(filePath)) {
    return "public, max-age=31536000, immutable";
  }
  if (/\.(webp|jpe?g|png|gif|svg|ttf|woff2?)$/i.test(filePath)) {
    return "public, max-age=3600";
  }
  if (/[\\/](index\.html|sw\.js|registerSW\.js|manifest\.webmanifest)$/.test(filePath)) {
    return "no-cache";
  }
  return null;
};

app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();

  let urlPath;
  try {
    urlPath = decodeURIComponent(req.path);
  } catch {
    return next();
  }
  // "/" 与目录型请求映射到 index.html，才能命中它的 .br/.gz
  const normalizedPath = urlPath.endsWith("/") ? `${urlPath}index.html` : urlPath;
  if (!PRECOMPRESSIBLE.test(normalizedPath)) return next();

  const rel = normalizedPath.replace(/^\/+/, "");
  if (!rel || rel.split("/").includes("..")) return next();
  const target = path.join(DIST_DIR, rel);

  const accept = String(req.headers["accept-encoding"] || "").toLowerCase();
  const candidates = [];
  if (accept.includes("br")) candidates.push([`${target}.br`, "br"]);
  if (accept.includes("gzip")) candidates.push([`${target}.gz`, "gzip"]);
  if (!candidates.length) return next();

  for (const [file, encoding] of candidates) {
    let stat;
    try {
      stat = fs.statSync(file);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;

    res.setHeader("Content-Type", contentTypeFor(target));
    res.setHeader("Content-Encoding", encoding);
    res.setHeader("Vary", "Accept-Encoding");
    res.setHeader("Content-Length", stat.size);
    res.setHeader("X-Content-Type-Options", "nosniff");
    const cache = cacheControlFor(target);
    if (cache) res.setHeader("Cache-Control", cache);

    if (req.method === "HEAD") {
      res.end();
      return;
    }
    fs.createReadStream(file)
      .on("error", () => res.destroy())
      .pipe(res);
    return;
  }

  next();
});

/* --------------------------------- 静态资源 -------------------------------- */

app.use(
  express.static(DIST_DIR, {
    index: ["index.html"],
    setHeaders(res, filePath) {
      // 统一走 cacheControlFor：只有 /assets/ 下的带 hash 文件才 immutable
      const cache = cacheControlFor(filePath);
      if (cache) res.setHeader("Cache-Control", cache);
    },
  })
);

/* ---------------------------------- 接口 ---------------------------------- */

app.use(
  "/api/hitokoto-fallback",
  verifyHitokotoToken,
  createProxyMiddleware({
    target: "https://api.xygeng.cn",
    changeOrigin: true,
    pathRewrite: { "^/api/hitokoto-fallback": "/one" },
    proxyTimeout: 10000,
    timeout: 10000,
    onProxyRes: (proxyRes, req, res) => {
      res.setHeader("Access-Control-Allow-Origin", "*");
    },
    onError: (err, req, res) => {
      if (!res.headersSent) res.status(502).type("text/plain").send("API error");
    },
  })
);

app.use(
  "/api/hitokoto",
  verifyHitokotoToken,
  createProxyMiddleware({
    target: "https://international.v1.hitokoto.cn",
    changeOrigin: true,
    pathRewrite: { "^/api/hitokoto": "" },
    proxyTimeout: 10000,
    timeout: 10000,
    onProxyRes: (proxyRes, req, res) => {
      res.setHeader("Access-Control-Allow-Origin", "*");
    },
    onError: (err, req, res) => {
      if (!res.headersSent) res.status(502).type("text/plain").send("API error");
    },
  })
);

/* ------------------------------- GitHub 统计 ------------------------------ */
const GITHUB_USER = process.env.GITHUB_USER || "BAJJDY";
const GITHUB_TTL = 30 * 60 * 1000;
let githubCache = { at: 0, data: null };

app.get("/api/github", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");

  if (githubCache.data && Date.now() - githubCache.at < GITHUB_TTL) {
    res.setHeader("Cache-Control", "public, max-age=300");
    res.json(githubCache.data);
    return;
  }

  try {
    const headers = { "User-Agent": UA, Accept: "application/vnd.github+json" };
    if (process.env.GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }

    const [userRes, repoRes] = await Promise.all([
      fetch(`https://api.github.com/users/${GITHUB_USER}`, { headers }),
      fetch(`https://api.github.com/users/${GITHUB_USER}/repos?sort=pushed&per_page=1`, {
        headers,
      }),
    ]);

    if (!userRes.ok) throw new Error(`github ${userRes.status}`);
    const user = await userRes.json();
    const repos = repoRes.ok ? await repoRes.json() : [];
    const latest = Array.isArray(repos) && repos[0] ? repos[0] : null;

    const data = {
      ok: true,
      login: user.login,
      repos: user.public_repos ?? 0,
      followers: user.followers ?? 0,
      following: user.following ?? 0,
      created: user.created_at || null,
      latest: latest
        ? {
            name: latest.name,
            pushed: latest.pushed_at,
            stars: latest.stargazers_count ?? 0,
            url: latest.html_url,
          }
        : null,
    };

    githubCache = { at: Date.now(), data };
    res.setHeader("Cache-Control", "public, max-age=300");
    res.json(data);
  } catch (err) {
    console.warn(`[github] ${err.message}`);
    res.status(502).json({ ok: false, reason: err.message });
  }
});

const imageRoutes = ["/api/fj", "/api/bg/fengjing"];
const animeRoutes = ["/api/dm", "/api/bg/dongman"];

imageRoutes.forEach((route) => {
  app.get(route, imageGuard, (req, res) => serveImage(IMAGE_SOURCES.fj, req, res));
  app.head(route, imageGuard, (req, res) => serveImage(IMAGE_SOURCES.fj, req, res));
});

animeRoutes.forEach((route) => {
  app.get(route, imageGuard, (req, res) => serveImage(IMAGE_SOURCES.dm, req, res));
  app.head(route, imageGuard, (req, res) => serveImage(IMAGE_SOURCES.dm, req, res));
});

/* --------------------------------- SPA 回退 -------------------------------- */

app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  if (req.path.startsWith("/api/")) {
    res.status(404).json({ code: 404, msg: "Not Found" });
    return;
  }
  if (req.accepts("html")) {
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path.join(DIST_DIR, "index.html"), (err) => {
      if (err) next(err);
    });
    return;
  }
  next();
});

app.use((req, res) => {
  res.status(404).type("text/plain").send("404 Not Found");
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error("[error]", err?.message || err);
  if (res.headersSent) {
    res.end();
    return;
  }
  res.status(500).type("text/plain").send("Internal Server Error");
});

// 上游抖动不应带崩进程
process.on("unhandledRejection", (reason) => {
  console.error("[unhandledRejection]", reason);
});
process.on("uncaughtException", (err) => {
  console.error("[uncaughtException]", err);
  // 交给进程管理器（docker restart / pm2）重新拉起，避免半死状态
  process.exit(1);
});

const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

server.on("error", (err) => {
  console.error(`[listen error] port ${PORT}: ${err.message}`);
  process.exit(1);
});
