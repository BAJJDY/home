import { json, optionsResponse, fetchJson, CORS_HEADERS } from "../_shared/index.js";

// GitHub 统计：匿名 API 每小时只有 60 次（共享出口 IP 很容易被打满），
// 所以这里做 30 分钟边缘缓存；配置 GITHUB_TOKEN 可提升到 5000 次/小时。
const USER = "BAJJDY";
const CACHE_TTL = 30 * 60;

export const onRequest = async ({ request, env, waitUntil }) => {
  if (request.method === "OPTIONS") return optionsResponse();

  const cache =
    typeof caches !== "undefined" && caches.default ? caches.default : null;
  const cacheKey = cache ? new Request(`https://gh-cache.invalid/${USER}`) : null;

  if (cache && cacheKey) {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  }

  const token = env?.GITHUB_TOKEN;
  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  const [user, repos] = await Promise.all([
    fetchJson(`https://api.github.com/users/${USER}`, { headers }),
    fetchJson(`https://api.github.com/users/${USER}/repos?sort=pushed&per_page=1`, { headers }),
  ]);

  if (!user || user.message) {
    return json(
      { ok: false, reason: user?.message || "github api error" },
      502
    );
  }

  const latest = Array.isArray(repos) && repos[0] ? repos[0] : null;
  const payload = {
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

  const response = json(payload, 200, { "Cache-Control": `public, max-age=300` });
  if (cache && cacheKey && typeof waitUntil === "function") {
    waitUntil(cache.put(cacheKey, response.clone()).catch(() => {}));
  }
  return response;
};
