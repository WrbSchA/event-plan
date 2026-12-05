// 东八区“今天”的唯一来源

// 东八区相对 UTC 的偏移毫秒数
const CHINA_OFFSET_MS = 8 * 60 * 60 * 1000

// 两位数补零
function pad(n: number): string {
  return String(n).padStart(2, '0')
}

// 返回东八区当前日期
export function todayInChina(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + CHINA_OFFSET_MS)
  // 用 getUTC 系列取年月日
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`
}