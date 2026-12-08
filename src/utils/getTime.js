import { h } from "vue";
import { SpaCandle } from "@icon-park/vue-next";

// 时钟
export const getCurrentTime = () => {
  const time = new Date();
  const pad = (n) => n < 10 ? "0" + n : n;
  const weekday = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  return {
    year: time.getFullYear(),
    month: pad(time.getMonth() + 1),
    day: pad(time.getDate()),
    hour: pad(time.getHours()),
    minute: pad(time.getMinutes()),
    second: pad(time.getSeconds()),
    weekday: weekday[time.getDay()],
  };
};

/**
 * 解析建站时间字符串。
 * 不能直接用 new Date("2026-06-03 23:12:51")：这种非 ISO 格式在 Safari 上会得到 Invalid Date，
 * 进而让「本站已经苟活了 NaN 天」或整块文案消失。
 */
export const parseSiteStart = (raw) => {
  if (!raw) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;

  const text = String(raw).trim();
  const m = text.match(
    /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/
  );
  if (m) {
    const [, y, mo, d, hh = 0, mi = 0, ss = 0] = m;
    return new Date(+y, +mo - 1, +d, +hh, +mi, +ss);
  }

  const fallback = new Date(text);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
};

const pad2 = (n) => (n < 10 ? "0" + n : n);

// 时光胶囊 - 每一项都用同一条时间轴算：
// 已过 + 剩余 = 该周期的总量，进度条百分比按秒精确
export const getTimeCapsule = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-11
  const date = now.getDate();
  const hour = now.getHours();
  const minute = now.getMinutes();
  const second = now.getSeconds();

  // 日：已过 hh:mm，剩余 24:00 - 已过
  const dayPassedSeconds = hour * 3600 + minute * 60 + second;
  const dayTotalSeconds = 24 * 3600;
  const dayRemainMinutes = Math.max(0, Math.round((dayTotalSeconds - dayPassedSeconds) / 60));
  const dayRemainHour = Math.floor(dayRemainMinutes / 60);
  const dayRemainMin = dayRemainMinutes % 60;

  // 周：周一算第 1 天
  const dayOfWeek = now.getDay(); // 0=周日
  const weekDay = dayOfWeek === 0 ? 7 : dayOfWeek;
  const weekPassedSeconds = (weekDay - 1) * dayTotalSeconds + dayPassedSeconds;
  const weekTotalSeconds = 7 * dayTotalSeconds;

  // 月
  const monthAll = new Date(year, month + 1, 0).getDate();
  const monthPassedSeconds = (date - 1) * dayTotalSeconds + dayPassedSeconds;
  const monthTotalSeconds = monthAll * dayTotalSeconds;

  // 年
  const yearStart = new Date(year, 0, 1);
  const yearEnd = new Date(year + 1, 0, 1);
  const yearTotalSeconds = (yearEnd - yearStart) / 1000;
  const yearPassedSeconds = (now - yearStart) / 1000;
  const yearTotalDays = Math.round(yearTotalSeconds / dayTotalSeconds);
  const yearPassedDays = Math.floor(yearPassedSeconds / dayTotalSeconds);
  const yearRemainDays = Math.max(0, yearTotalDays - yearPassedDays - 1);

  const percent = (passed, total) =>
    Math.min(100, Math.max(0, Math.floor((passed / total) * 100)));

  return {
    day: {
      pass: percent(dayPassedSeconds, dayTotalSeconds),
      label: `今日已过 ${hour} 小时 ${minute} 分`,
      remain: `还剩 ${dayRemainHour} 小时 ${pad2(dayRemainMin)} 分`,
    },
    week: {
      pass: percent(weekPassedSeconds, weekTotalSeconds),
      label: `本周第 ${weekDay} 天`,
      remain: `还剩 ${7 - weekDay} 天`,
    },
    month: {
      pass: percent(monthPassedSeconds, monthTotalSeconds),
      label: `本月第 ${date} 天`,
      remain: `还剩 ${monthAll - date} 天`,
    },
    year: {
      pass: percent(yearPassedSeconds, yearTotalSeconds),
      label: `今年已过 ${yearPassedDays} 天`,
      remain: `还剩 ${yearRemainDays} 天`,
    },
  };
};

// 欢迎提示
export const helloInit = () => {
  const hour = new Date().getHours();
  const helloMap = [
    [6, "凌晨好"],
    [9, "早上好"],
    [12, "上午好"],
    [14, "中午好"],
    [17, "下午好"],
    [19, "傍晚好"],
    [22, "晚上好"],
  ];
  let hello = "夜深了";
  for (const [h, text] of helloMap) {
    if (hour < h) {
      hello = text;
      break;
    }
  }
  ElMessage({
    dangerouslyUseHTMLString: true,
    message: `<strong>${hello}</strong> 欢迎来到我的主页`,
  });
};

// 默哀模式
const anniversaries = {
  "4.4": "清明节",
  "5.12": "汶川大地震纪念日",
  "7.7": "中国人民抗日战争纪念日",
  "9.18": "九·一八事变纪念日",
  "12.13": "南京大屠杀死难者国家公祭日",
};
export const checkDays = () => {
  const myDate = new Date();
  const key = `${myDate.getMonth() + 1}.${myDate.getDate()}`;
  const anniversary = anniversaries[key];
  if (anniversary) {
    console.log(`今天是${anniversary}`);
    const gray = document.createElement("style");
    gray.innerHTML = "html{filter: grayscale(100%)}";
    document.head.appendChild(gray);
    ElMessage({
      message: `今天是${anniversary}`,
      duration: 14000,
      icon: h(SpaCandle, { theme: "filled", fill: "#efefef" }),
    });
  }
};

export const siteDateStatistics = (startDate) => {
  const start = parseSiteStart(startDate);
  if (!start) return "";

  const currentDate = new Date();
  const startYear = start.getFullYear();
  const startMonth = start.getMonth();
  const startDay = start.getDate();
  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth();
  const currentDay = currentDate.getDate();

  let years = currentYear - startYear;
  let months = currentMonth - startMonth;
  let days = currentDay - startDay;

  if (days < 0) {
    months--;
    // 上个月的天数（跨月时借位）
    const prevMonthDays = new Date(currentYear, currentMonth, 0).getDate();
    days += prevMonthDays;
  }
  if (months < 0) {
    years--;
    months += 12;
  }

  if (years >= 1) {
    return `本站已经苟活了 ${years} 年 ${months} 月 ${days} 天`;
  }
  if (months >= 1) {
    return `本站已经苟活了 ${months} 月 ${days} 天`;
  }
  return `本站已经苟活了 ${days} 天`;
};
