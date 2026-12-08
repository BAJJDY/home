import solarLunar from "solarlunar";

// solarlunar 每次调用都要查历表，按日期缓存一天的结果
let cacheKey = "";
let cacheValue = null;

const build = (date) => {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();

  const info = solarLunar.solar2lunar(y, m, d);
  if (!info || info === -1) return null;

  const month = solarLunar.toChinaMonth(info.lMonth);
  const day = solarLunar.toChinaDay(info.lDay);
  const lunar = `${info.isLeap ? "闰" : ""}${month}${day}`;

  return {
    lunar,
    // 当天是节气才有值（大雪 / 冬至 …）
    term: info.term || "",
    // 农历节日 / 公历节日（可能是 undefined）
    festival: info.lunarFestival || info.solarFestival || "",
    gzYear: info.gzYear || "",
    animal: info.animal || "",
  };
};

/** 返回今天的农历信息；任何异常都退化成空，不影响时间显示 */
export const getLunarInfo = (date = new Date()) => {
  const key = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  if (key === cacheKey && cacheValue) return cacheValue;

  try {
    cacheValue = build(date);
    cacheKey = key;
  } catch {
    cacheValue = null;
    cacheKey = key;
  }
  return cacheValue;
};
