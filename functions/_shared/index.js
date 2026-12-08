/**
 * Cloudflare Pages Functions 公共模块
 * 注意：functions 目录下以 _ 开头的文件/目录不会生成路由，
 * 所以这里放的是被 api/*.js 复用的工具函数。
 */

// 与前端 src/api/index.js 保持一致的弱密钥（仅作防盗链级别的校验）
export const API_SECRET =
  typeof process !== "undefined" && process.env?.API_SECRET
    ? process.env.API_SECRET
    : "BAJJDY_API_SECRET_KEY_2026_06_15";

export const IMAGE_SOURCES = {
  fj: "https://tu.ltyuanfang.cn/api/fengjing.php",
  dm: "https://t.alcy.cc/ycy",
};

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36";

const TOKEN_WINDOW = 5 * 60 * 1000;
const UPSTREAM_TIMEOUT = 15000;
// 上游风景图偶尔给 6~7MB 的原图，直接透传会让首屏和流量都失控
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const DEFAULT_REFERER_HOSTS = [
  "bajjdy.top",
  "www.bajjdy.top",
  "localhost",
  "127.0.0.1",
  "pages.dev", // *.pages.dev 预览域
];

export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "X-Request-Token, X-Request-Time, Content-Type",
  "Access-Control-Max-Age": "86400",
};

export const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS, ...extra },
  });

export const text = (body, status = 200, extra = {}) =>
  new Response(body, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...CORS_HEADERS, ...extra },
  });

export const noStore = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
};

export const optionsResponse = () =>
  new Response(null, { status: 204, headers: CORS_HEADERS });

/** 取请求 host：Workers 里 host 头未必可靠，用 URL 判断更稳 */
export const requestHost = (request) => {
  try {
    return new URL(request.url).hostname.toLowerCase();
  } catch {
    return "";
  }
};

const allowedRefererHosts = () => {
  const env = typeof process !== "undefined" ? process.env?.ALLOWED_REFERER_HOSTS : "";
  if (!env) return DEFAULT_REFERER_HOSTS;
  const list = env
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return list.length ? list : DEFAULT_REFERER_HOSTS;
};

/** referer 严格比对 host，避免 "?x=bajjdy.top" 这类子串绕过 */
export const isRefererAllowed = (request) => {
  const referer = request.headers.get("referer") || request.headers.get("referrer") || "";
  if (!referer) return true; // 直接打开图片地址时放行

  let refHost = "";
  try {
    refHost = new URL(referer).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (!refHost) return false;

  const host = requestHost(request);
  if (host && refHost === host) return true;

  return allowedRefererHosts().some(
    (allowed) => refHost === allowed || refHost.endsWith(`.${allowed}`)
  );
};

/** 与前端 generateToken 完全一致的签名校验 */
export const verifyToken = (request, pathname, secret = API_SECRET) => {
  const token = request.headers.get("x-request-token") || "";
  const time = request.headers.get("x-request-time") || "";
  const ts = Number.parseInt(time, 10);

  if (!token || !Number.isFinite(ts)) return false;
  if (Math.abs(Date.now() - ts) > TOKEN_WINDOW) return false;

  const raw = `${pathname}|${ts}|${secret}`;
  let expected = "";
  for (let i = 0; i < raw.length; i++) {
    expected += String.fromCharCode(
      raw.charCodeAt(i) ^ secret.charCodeAt(i % secret.length)
    );
  }
  const encoded = btoa(expected)
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  return token === encoded;
};

const fetchWithTimeout = (url, init = {}) => {
  if (typeof AbortSignal !== "undefined" && AbortSignal.timeout) {
    return fetch(url, { ...init, signal: AbortSignal.timeout(UPSTREAM_TIMEOUT) });
  }
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), UPSTREAM_TIMEOUT);
  return fetch(url, { ...init, signal: ac.signal }).finally(() => clearTimeout(timer));
};

/**
 * 图片代理：跟随重定向（含相对 Location）、超时、流式直传。
 * 不做缓存：每次请求都回源取新图（随机壁纸要求每次都不一样）。
 */
export const handleImage = async (request, sourceUrl) => {
  if (request.method === "OPTIONS") return optionsResponse();
  if (!isRefererAllowed(request)) return json({ code: 403, msg: "Forbidden" }, 403);

  try {
    const upstream = await fetchWithTimeout(sourceUrl, {
      redirect: "follow",
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        Referer: new URL(sourceUrl).origin + "/",
      },
      cf: { cacheTtl: 0, cacheEverything: false },
    });

    if (!upstream.ok || !upstream.body) {
      return text(`Image fetch error: ${upstream.status}`, 502, noStore);
    }

    const length = Number(upstream.headers.get("Content-Length") || 0);
    if (length > MAX_IMAGE_BYTES) {
      try {
        await upstream.body.cancel();
      } catch {
        /* ignore */
      }
      return text(`Image too large: ${length}`, 502, noStore);
    }

    const headers = {
      "Content-Type": upstream.headers.get("Content-Type") || "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      // 不缓存，保证每次都是新图
      ...noStore,
      ...CORS_HEADERS,
    };
    if (length) headers["Content-Length"] = String(length);

    // HEAD 只回响应头，避免为一次探测拉几 MB 图片
    if (request.method === "HEAD") {
      try {
        await upstream.body.cancel();
      } catch {
        /* ignore */
      }
      return new Response(null, { status: 200, headers });
    }

    return new Response(upstream.body, { status: 200, headers });
  } catch (err) {
    console.warn(`[image] ${sourceUrl} -> ${err?.message || "unknown"}`);
    return text(`Image fetch error: ${err?.message || "unknown"}`, 502, noStore);
  }
};

/** 多个上游并发，第一个返回有效结果者胜出；全部失败返回 null */
export const firstValid = async (fetchers, isValid = (v) => Boolean(v?.hitokoto)) => {
  if (!fetchers.length) return null;
  return new Promise((resolve) => {
    let pending = fetchers.length;
    let done = false;
    fetchers.forEach((fn) => {
      Promise.resolve()
        .then(fn)
        .then((value) => {
          if (!done && isValid(value)) {
            done = true;
            resolve(value);
          }
        })
        .catch(() => {})
        .finally(() => {
          pending -= 1;
          if (pending === 0 && !done) {
            done = true;
            resolve(null);
          }
        });
    });
  });
};

/** 请求 JSON 上游，失败返回 null */
export const fetchJson = async (url, init = {}) => {
  try {
    const res = await fetchWithTimeout(url, {
      ...init,
      headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...(init.headers || {}) },
      cf: { cacheTtl: 0, cacheEverything: false },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
};
