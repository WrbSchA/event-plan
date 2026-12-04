import { prisma } from '../lib/prisma'

// 四选一。枚举写在接口层做约束，数据库留 VARCHAR ——
// 以后加「风」只改这一个数组，不用迁移、不用查映射表
export const WEATHERS = ['晴', '多云', '雨', '雪'] as const

export type DayLogResult = {
  date: string
  weather: string | null
  // 这个月每种天气各几天。键就是天气名，值是天数
  stats: Record<string, number>
}

// DATE 列读出来是 UTC 零点，前 10 位就是那一天
function toDateString(d: Date): string {
  return d.toISOString().slice(0, 10)
}

// ★ 必须拼上 UTC 零点再解析：直接 new Date('2026-12-04')
//   在负时区会退一天，这一步和 milestones / events 是同一套约定
function toDbDate(s: string): Date {
  return new Date(`${s}T00:00:00.000Z`)
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

// '2026-12-04' → ['2026-12-01', '2027-01-01')
// 用字符串切 + 手算月份，不 new Date：算术只有月进位，改起来一目了然
function monthRange(date: string): [string, string] {
  const [y, m] = date.split('-').map(Number)
  const start = `${y}-${pad(m!)}-01`
  const next = m === 12 ? `${y! + 1}-01-01` : `${y}-${pad(m! + 1)}-01`
  return [start, next]
}

// 月度统计：一次 groupBy 拿到「这个月晴 8 天、雨 2 天」。
// 首页只显示前几项，但把全部返回：前端按自己的固定顺序排，
// 后端不决定展示顺序，这样以后改文案不用动接口
async function monthStats(userId: number, date: string): Promise<Record<string, number>> {
  const [start, next] = monthRange(date)
  const rows = await prisma.dayLog.groupBy({
    by: ['weather'],
    where: {
      userId,
      date: { gte: toDbDate(start), lt: toDbDate(next) },
      // 只记了心情、没记天气的那天不该进天气统计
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

export async function getDayLog(userId: number, date: string): Promise<DayLogResult> {
  const row = await prisma.dayLog.findUnique({
    // 复合唯一键的名字是 userId_date，和 schema 里 @@unique 的字段顺序一致
    where: { userId_date: { userId, date: toDbDate(date) } },
  })

  return {
    date,
    weather: row?.weather ?? null,
    stats: await monthStats(userId, date),
  }
}

// 点一下即存。weather 传 null = 取消当天的记录
export async function setWeather(
  userId: number,
  date: string,
  weather: string | null,
): Promise<DayLogResult> {
  const dbDate = toDbDate(date)

  if (weather === null) {
    // ★ 直接删行，而不是把 weather 置空：
    //   一个"什么都没记"的日子不该在表里留一行。
    //   等将来有了 mood / note，这里要改成"若其余字段也为空才删"
    await prisma.dayLog.deleteMany({ where: { userId, date: dbDate } })
  } else {
    await prisma.dayLog.upsert({
      where: { userId_date: { userId, date: dbDate } },
      create: { userId, date: dbDate, weather },
      // 同一天改天气 = 覆盖，不是新增
      update: { weather },
    })
  }

  return getDayLog(userId, date)
}
