/**
 * 一言 API（多源自动切换 + 本地兜底）
 * 通过 /api/* 同源接口访问，真实上游藏在服务端（Cloudflare Functions / server.js）
 */

// 本地句子库（当所有在线 API 都失败时使用）
const localHitokoto = [
  { hitokoto: "小时候，我妈说我手指长，将来能当钢琴家，然后我成了码农", from: "网络" },
  { hitokoto: "代码写得好，头发掉得少", from: "程序员语录" },
  { hitokoto: "生活不止眼前的苟且，还有读不懂的诗和到不了的远方", from: "高晓松" },
  { hitokoto: "愿你出走半生，归来仍是少年", from: "苏轼" },
  { hitokoto: "人生苦短，我用 Python", from: "Bruce Eckel" },
  { hitokoto: "世界上只有一种真正的英雄主义，那就是在认清生活的真相后依然热爱生活", from: "罗曼·罗兰" },
  { hitokoto: "我们终其一生，就是要摆脱他人的期待，找到真正的自己", from: "无声告白" },
  { hitokoto: "山有木兮木有枝，心悦君兮君不知", from: "越人歌" },
  { hitokoto: "人生如逆旅，我亦是行人", from: "苏轼" },
  { hitokoto: "醉后不知天在水，满船清梦压星河", from: "唐温如" },
  { hitokoto: "世间所有的相遇，都是久别重逢", from: "一代宗师" },
  { hitokoto: "你若盛开，清风自来", from: "三毛" },
  { hitokoto: "不乱于心，不困于情，不畏将来，不念过往", from: "丰子恺" },
  { hitokoto: "早知如此绊人心，何如当初莫相识", from: "李白" },
  { hitokoto: "愿有岁月可回首，且以深情共白头", from: "黄信然" },
  { hitokoto: "程序员的三大浪漫：编译原理、图形学、操作系统", from: "网络" },
  { hitokoto: "在这个世界上，所有真性情的人，想法总是与众不同", from: "王小波" },
  { hitokoto: "你来人间一趟，你要看看太阳", from: "海子" },
  { hitokoto: "黑夜给了我黑色的眼睛，我却用它寻找光明", from: "顾城" },
  { hitokoto: "面向对象编程，就是把数据和操作数据的函数绑定在一起", from: "Alan Kay" },
  { hitokoto: "落霞与孤鹜齐飞，秋水共长天一色", from: "王勃" },
  { hitokoto: "人生若只如初见，何事秋风悲画扇", from: "纳兰性德" },
  { hitokoto: "曾经沧海难为水，除却巫山不是云", from: "元稹" },
  { hitokoto: "两情若是久长时，又岂在朝朝暮暮", from: "秦观" },
  { hitokoto: "一花一世界，一叶一菩提", from: "佛经" },
];

const randomLocal = () =>
  localHitokoto[Math.floor(Math.random() * localHitokoto.length)];

// 请求超时：跨国上游 1.5s 太紧，正常需要 1~3s
const REQUEST_TIMEOUT = 5000;
// 全部失败后的冷却时间
const FAIL_COOLDOWN = 60 * 1000;

/**
 * 生成请求签名（基于密钥 + 时间戳）。
 * 注意：密钥会被打包进前端，这里只是防盗链级别的校验，
 * 真正的防护依赖服务端（限流 / 来源校验）。
 */
const generateToken = (path) => {
  const secret =
    import.meta.env.VITE_API_SECRET_KEY || "BAJJDY_API_SECRET_KEY_2026_06_15";
  const timestamp = Date.now();
  const raw = `${path}|${timestamp}|${secret}`;
  let token = "";
  for (let i = 0; i < raw.length; i++) {
    token += String.fromCharCode(
      raw.charCodeAt(i) ^ secret.charCodeAt(i % secret.length)
    );
  }
  const encoded = btoa(token)
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return { token: encoded, timestamp };
};

const HITOKOTO_PATHS = ["/api/hitokoto", "/api/hitokoto-fallback"];

// 兼容服务端归一化后的 { hitokoto, from } 与上游原始结构
const parseHitokoto = (d) => ({
  hitokoto: d?.hitokoto || d?.data?.content || d?.content || "",
  from: d?.from || d?.data?.origin || d?.origin || "未知",
});

const fetchWithTimeout = async (url, options, timeout = REQUEST_TIMEOUT) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

let failExpireTime = 0;

export const getHitokoto = async (force = false) => {
  // 冷却期内直接返回本地句子，避免每次挂机重试打爆接口
  if (!force && Date.now() < failExpireTime) {
    return randomLocal();
  }

  for (const path of HITOKOTO_PATHS) {
    try {
      const { token, timestamp } = generateToken(path);
      const res = await fetchWithTimeout(path, {
        method: "GET",
        cache: "no-store",
        headers: {
          "X-Request-Token": token,
          "X-Request-Time": String(timestamp),
        },
      });

      if (!res.ok) continue;

      const data = await res.json();
      const result = parseHitokoto(data);
      if (result.hitokoto) {
        failExpireTime = 0;
        return result;
      }
    } catch {
      // 超时 / 网络错误：换下一个源
    }
  }

  failExpireTime = Date.now() + FAIL_COOLDOWN;
  return randomLocal();
};
