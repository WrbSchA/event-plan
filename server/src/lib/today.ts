// ─────────────────────────────────────────────────────────────
// "东八区的今天"。
// 为什么需要单独一个文件：整个项目只有这里定义"今天"，
// 以后要改成别的时区、或者改成按用户时区，只改这一处。
// ─────────────────────────────────────────────────────────────

// 东八区相对 UTC 的偏移：8 小时 = 28800000 毫秒
// 中国不实行夏令时，所以是固定值，不用像欧美那样判断月份
const CHINA_OFFSET_MS = 8 * 60 * 60 * 1000

// 两位数补零：1 月要变成 '01'
function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/**
 * 返回东八区当前日期，'YYYY-MM-DD'
 *
 * ★ 原理：Date 的时间戳是"绝对时刻"，本身不带时区。
 *   把它 +8 小时，再用 getUTC* 取年月日，
 *   等价于"把 UTC 的表盘拨到东八区"，得到的就是东八区的日历日期。
 *   这个写法在 Windows / Linux / 任意服务器时区下结果都一样，
 *   不依赖 process.env.TZ。
 *
 * @param now 传入当前时间，默认 new Date()。参数化是为了能写测试
 */
export function todayInChina(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + CHINA_OFFSET_MS)
  // 注意是 getUTC*，不是 getFullYear：
  // 用 getFullYear 会再叠加一次服务器本地时区，变成"加了两次偏移"
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`
}