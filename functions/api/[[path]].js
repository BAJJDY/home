import { json, optionsResponse } from "../_shared/index.js";

// 兜底：/api/* 下没有匹配路由的路径，返回 JSON 404 而不是 SPA 的 index.html
// 更具体的路由（/api/fj、/api/dm、/api/hitokoto…）优先匹配
export const onRequest = ({ request }) => {
  if (request.method === "OPTIONS") return optionsResponse();
  return json({ code: 404, msg: "Not Found" }, 404);
};
