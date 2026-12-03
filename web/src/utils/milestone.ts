import type { MilestoneItem } from '@/api/milestones'

/**
 * 一条重要日子在"某一天"的真实出现。
 * yearly 的条目在每一年各出现一次，所以它和 MilestoneItem 不是一回事：
 * occurDate 是展开后的日期，date 仍然是用户当初填的那天。
 */
export interface Occurrence extends MilestoneItem {
  occurDate: string
}

/** 'YYYY-MM-DD' → 天数差（后者 - 前者），用 UTC 算，避开夏令时 */
export function daysBetween(from: string, to: string): number {
  const a = Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1, Number(from.slice(8, 10)))
  const b = Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, Number(to.slice(8, 10)))
  return Math.round((b - a) / 86400000)
}

/**
 * 落在 [from, to] 里的所有出现。
 * 日历只要这个：它只关心"本月这些格子里有什么"。
 *
 * ★ 不 new Date、只用字符串比较：
 *   'YYYY-MM-DD' 定长补零，字典序就等于时间序。
 *   一旦 new Date，时区就能把日期挪一天，而这里根本不需要"时刻"
 */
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
    // '-12-12' 这一段年月日不变，只换年份
    const monthDay = m.date.slice(4)
    for (let y = fromYear; y <= toYear; y++) {
      const key = `${y}${monthDay}`
      if (key >= from && key <= to) out.push({ ...m, occurDate: key })
    }
  }

  out.sort((a, b) => a.occurDate.localeCompare(b.occurDate))
  return out
}

/**
 * 从今天往后最近的 n 条（首页倒计时用）。
 * 今天当天也算"最近"，因为"就是今天"比"还有 0 天"有意义。
 */
export function upcoming(
  list: MilestoneItem[],
  today: string,
  n = 3,
): Occurrence[] {
  const out: Occurrence[] = []
  const thisYear = Number(today.slice(0, 4))

  for (const m of list) {
    if (!m.yearly) {
      // 已经过去的就不再往前推：过期的东西挂在首页上只是噪音
      if (m.date >= today) out.push({ ...m, occurDate: m.date })
      continue
    }
    const monthDay = m.date.slice(4)
    let key = `${thisYear}${monthDay}`
    // 今年的已经过了 → 滚到明年
    if (key < today) key = `${thisYear + 1}${monthDay}`
    out.push({ ...m, occurDate: key })
  }

  out.sort((a, b) => a.occurDate.localeCompare(b.occurDate))
  return out.slice(0, n)
}
