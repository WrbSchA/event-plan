// ── 月份工具：回顾页和侧边栏小结共用
//
// 两处都用"字符串切 + 手算进位"，不 new Date：
// 这个项目踩过三次时区的坑，凡是"某年某月"的边界，一律用字符串算。

export function pad(n: number): string {
  return String(n).padStart(2, '0')
}

// '2026-12' → ['2026-12-01', '2027-01-01')
export function monthRange(month: string): [string, string] {
  const [y, m] = month.split('-').map(Number)
  const start = `${y}-${pad(m!)}-01`
  const next = m === 12 ? `${y! + 1}-01-01` : `${y}-${pad(m! + 1)}-01`
  return [start, next]
}

// 拼 UTC 零点再解析，避免负时区退一天
export function toDbDate(s: string): Date {
  return new Date(`${s}T00:00:00.000Z`)
}

export function toDateString(d: Date): string {
  return d.toISOString().slice(0, 10)
}
