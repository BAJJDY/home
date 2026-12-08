// Cloudflare Pages Functions 冒烟测试（Node 20+ 直接跑，模拟 Workers 的 Request/Response）
// 用法: node scripts/cf-smoke.mjs
// 本地模拟 Cloudflare Pages Functions 调用（Node 24 有 Request/Response/fetch/btoa）
import { onRequest as fj } from "../functions/api/fj.js";
import { onRequest as dm } from "../functions/api/dm.js";
import { onRequest as hitokoto } from "../functions/api/hitokoto.js";
import { onRequest as fallback } from "../functions/api/hitokoto-fallback.js";

const SECRET = "BAJJDY_API_SECRET_KEY_2026_06_15";

function token(path, ts) {
  const raw = `${path}|${ts}|${SECRET}`;
  let t = "";
  for (let i = 0; i < raw.length; i++)
    t += String.fromCharCode(raw.charCodeAt(i) ^ SECRET.charCodeAt(i % SECRET.length));
  return btoa(t).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function makeReq(path, { referer, withToken = false, method = "GET" } = {}) {
  const headers = {};
  if (referer) headers.referer = referer;
  if (withToken) {
    const ts = Date.now();
    headers["x-request-token"] = token(path, ts);
    headers["x-request-time"] = String(ts);
  }
  return new Request("https://bajjdy.top" + path, { method, headers });
}

async function report(name, fn, req) {
  const t0 = Date.now();
  try {
    const res = await fn({ request: req });
    const buf = res.body ? Buffer.from(await res.arrayBuffer()) : Buffer.alloc(0);
    console.log(
      `${name.padEnd(34)} status=${res.status} type=${res.headers.get("content-type")} ` +
        `bytes=${buf.length} ms=${Date.now() - t0} head=${JSON.stringify(buf.subarray(0, 70).toString("utf8"))}`
    );
    return { res, buf };
  } catch (e) {
    console.log(`${name.padEnd(34)} THREW ${e.message}`);
  }
}

await report("fj  (same-origin referer)", fj, makeReq("/api/fj", { referer: "https://bajjdy.top/" }));
await report("dm  (same-origin referer)", dm, makeReq("/api/dm", { referer: "https://bajjdy.top/" }));
await report("dm  (no referer)", dm, makeReq("/api/dm"));
await report("dm  (evil referer 子串)", dm, makeReq("/api/dm", { referer: "https://evil.com/?x=bajjdy.top" }));
await report("dm  (pages.dev 且 url 一致)", dm, (() => {
  const req = new Request("https://home-abc.pages.dev/api/dm", { headers: { referer: "https://home-abc.pages.dev/" } });
  return req;
})());
await report("dm  (OPTIONS)", dm, makeReq("/api/dm", { method: "OPTIONS" }));
await report("dm  (HEAD)", dm, makeReq("/api/dm", { method: "HEAD", referer: "https://bajjdy.top/" }));

const ok = await report("hitokoto (valid token)", hitokoto, makeReq("/api/hitokoto", { withToken: true }));
if (ok?.buf.length) {
  try {
    const d = JSON.parse(ok.buf.toString());
    console.log("   → parsed:", JSON.stringify({ hitokoto: d.hitokoto?.slice(0, 20), from: d.from }));
  } catch (e) {
    console.log("   → parse fail", e.message);
  }
}
await report("hitokoto (no token)", hitokoto, makeReq("/api/hitokoto"));
await report("hitokoto (bad token)", hitokoto, new Request("https://bajjdy.top/api/hitokoto", { headers: { "x-request-token": "xx", "x-request-time": String(Date.now()) } }));
await report("hitokoto (expired time)", hitokoto, (() => {
  const ts = Date.now() - 10 * 60 * 1000;
  return new Request("https://bajjdy.top/api/hitokoto", { headers: { "x-request-token": token("/api/hitokoto", ts), "x-request-time": String(ts) } });
})());
await report("fallback (valid token)", fallback, makeReq("/api/hitokoto-fallback", { withToken: true }));
