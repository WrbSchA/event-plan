// 天气记录：按天存取与月度统计
import { prisma } from '../lib/prisma'

// 可选天气：晴、多云、雨、雪
export const WEATHERS = ['晴', '多云', '雨', '雪'] as const

export type DayLogResult = {
  date: string
  weather: string | null
  // 本月每种天气的天数
  stats: Record<string, number>
}

// Date 转 YYYY-MM-DD
function toDateString(d: Date): string {
  return d.toISOString().slice(0, 10)
}

// 字符串转数据库日期
function toDbDate(s: string): Date {
  return new Date(`${s}T00:00:00.000Z`)
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

// 算出本月的首尾日期
function monthRange(date: string): [string, string] {
  const [y, m] = date.split('-').map(Number)
  const start = `${y}-${pad(m!)}-01`
  const next = m === 12 ? `${y! + 1}-01-01` : `${y}-${pad(m! + 1)}-01`
  return [start, next]
}

// 统计本月各天气天数
async function monthStats(userId: number, date: string): Promise<Record<string, number>> {
  const [start, next] = monthRange(date)
  const rows = await prisma.dayLog.groupBy({
    by: ['weather'],
    where: {
      userId,
      date: { gte: toDbDate(start), lt: toDbDate(next) },
      // 没记天气的不计入统计
      weather: { not: null },
    },
    _count: { _all: true },
  })

  const stats: Record<string, number> = {}
  for (const r of rows) {
    if (r.weather) stats[r.weather] = r._count._all
  }
  return stats
}

// 读某天的天气与统计
export async function getDayLog(userId: number, date: string): Promise<DayLogResult> {
  const row = await prisma.dayLog.findUnique({
    // 按用户和日期查当天
    where: { userId_date: { userId, date: toDbDate(date) } },
  })

  return {
    date,
    weather: row?.weather ?? null,
    stats: await monthStats(userId, date),
  }
}

// 设置天气，null 表示清除
export async function setWeather(
  userId: number,
  date: string,
  weather: string | null,
): Promise<DayLogResult> {
  const dbDate = toDbDate(date)

  if (weather === null) {
    // 清除时直接删行
    await prisma.dayLog.deleteMany({ where: { userId, date: dbDate } })
  } else {
    await prisma.dayLog.upsert({
      where: { userId_date: { userId, date: dbDate } },
      create: { userId, date: dbDate, weather },
      // 同一天改天气即覆盖
      update: { weather },
    })
  }

  return getDayLog(userId, date)
}
