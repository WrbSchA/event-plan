// 重要日子的展开工具
import type { MilestoneItem } from '@/api/milestones'

// 重要日子的某次出现
export interface Occurrence extends MilestoneItem {
  occurDate: string
}

// 两个日期的天数差
export function daysBetween(from: string, to: string): number {
  const a = Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1, Number(from.slice(8, 10)))
  const b = Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, Number(to.slice(8, 10)))
  return Math.round((b - a) / 86400000)
}

// 落在区间内的所有出现
export function occurrencesBetween(
  list: MilestoneItem[],
  from: string,
  to: string,
): Occurrence[] {
  const out: Occurrence[] = []
  const fromYear = Number(from.slice(0, 4))
  const toYear = Number(to.slice(0, 4))

  for (const m of list) {
    if (!m.yearly) {
      if (m.date >= from && m.date <= to) out.push({ ...m, occurDate: m.date })
      continue
    }
    // 只替换年份
    const monthDay = m.date.slice(4)
    for (let y = fromYear; y <= toYear; y++) {
      const key = `${y}${monthDay}`
      if (key >= from && key <= to) out.push({ ...m, occurDate: key })
    }
  }

  out.sort((a, b) => a.occurDate.localeCompare(b.occurDate))
  return out
}

// 从今天起最近的几条
export function upcoming(
  list: MilestoneItem[],
  today: string,
  n = 3,
): Occurrence[] {
  const out: Occurrence[] = []
  const thisYear = Number(today.slice(0, 4))

  for (const m of list) {
    if (!m.yearly) {
      // 跳过已过去的
      if (m.date >= today) out.push({ ...m, occurDate: m.date })
      continue
    }
    const monthDay = m.date.slice(4)
    let key = `${thisYear}${monthDay}`
    // 今年已过则算明年
    if (key < today) key = `${thisYear + 1}${monthDay}`
    out.push({ ...m, occurDate: key })
  }

  out.sort((a, b) => a.occurDate.localeCompare(b.occurDate))
  return out.slice(0, n)
}
