import {
  verifyToken,
  json,
  text,
  optionsResponse,
  fetchJson,
  firstValid,
  noStore,
} from "../_shared/index.js";

const PATHNAME = "/api/hitokoto";

// 主源：hitokoto 国际版；备用源：xygeng
const normalize = (data) => ({
  hitokoto: data?.hitokoto || data?.data?.content || data?.content || "",
  from: data?.from || data?.data?.origin || data?.origin || "",
});

export const onRequest = async ({ request }) => {
  if (request.method === "OPTIONS") return optionsResponse();

  if (!verifyToken(request, PATHNAME)) {
    return text("403 Forbidden", 403, noStore);
  }

  // 两个源并发，谁先给出有效句子就用谁：主源偶尔要 2s，串行会明显拖慢首屏
  const result = await firstValid([
    async () => normalize(await fetchJson("https://international.v1.hitokoto.cn")),
    async () => normalize(await fetchJson("https://api.xygeng.cn/one")),
  ]);

  if (result?.hitokoto) return json(result, 200, noStore);

  return json({ hitokoto: "", from: "" }, 502, noStore);
};
