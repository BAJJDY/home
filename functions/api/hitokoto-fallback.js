import {
  verifyToken,
  json,
  text,
  optionsResponse,
  fetchJson,
  noStore,
} from "../_shared/index.js";

const PATHNAME = "/api/hitokoto-fallback";

export const onRequest = async ({ request }) => {
  if (request.method === "OPTIONS") return optionsResponse();

  if (!verifyToken(request, PATHNAME)) {
    return text("403 Forbidden", 403, noStore);
  }

  const data = await fetchJson("https://api.xygeng.cn/one");
  const result = {
    hitokoto: data?.data?.content || data?.content || "",
    from: data?.data?.origin || data?.origin || "",
  };

  if (!result.hitokoto) return json({ hitokoto: "", from: "" }, 502, noStore);

  return json(result, 200, noStore);
};
