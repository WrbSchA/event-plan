// 月份区间与日期字符串工具

// 两位数补零
export function pad(n: number): string {
  return String(n).padStart(2, '0')
}

// 返回某月的起止日期
export function monthRange(month: string): [string, string] {
  const [y, m] = month.split('-').map(Number)
  const start = `${y}-${pad(m!)}-01`
  const next = m === 12 ? `${y! + 1}-01-01` : `${y}-${pad(m! + 1)}-01`
  return [start, next]
}

// 字符串日期转 UTC 时间
export function toDbDate(s: string): Date {
  return new Date(`${s}T00:00:00.000Z`)
}

// 日期转 YYYY-MM-DD
export function toDateString(d: Date): string {
  return d.toISOString().slice(0, 10)
}
