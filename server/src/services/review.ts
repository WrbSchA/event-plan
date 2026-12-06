// 回顾：月度与年度统计
import type { PlanStatus } from '@prisma/client'
import { prisma } from '../lib/prisma'
// 月份工具与侧边栏共用
import { monthRange, pad, toDateString, toDbDate } from '../lib/month'
import { todayInChina } from '../lib/today'

// 东八区零点对应的 UTC 时间点
function toChinaMidnight(d: Date): Date {
  return new Date(d.getTime() - 8 * 3600 * 1000)
}

// 月度回顾

// 按天列表的一行，用 kind 区分来源
export type ReviewDayItem = {
  id: number
  title: string
  tag: string // 重要日子无标签
  mood: string
  kind: 'event' | 'milestone'
}

export type ReviewDay = {
  date: string // 'YYYY-MM-DD'
  items: ReviewDayItem[]
}

// 本月有新进展的计划
export type ReviewPlan = {
  id: number
  title: string
  status: PlanStatus
  doneThisMonth: number // 本月勾了几步
  stepTotal: number // 总步数
  doneTotal: number // 累计完成步数
  lastDoneAt: string // 最近勾选日期
}

export type ReviewResult = {
  month: string // 'YYYY-MM'
  eventCount: number
  activeDays: number
  // 完成率按条目算
  schedule: { done: number; total: number }
  weatherDays: number
  tags: { tag: string; count: number }[]
  plans: ReviewPlan[]
  heat: Record<string, number>
  days: ReviewDay[]
}

const ALL_TAGS = ['学习', '生活', '工作', '其他']

// 月度回顾数据
export async function getReview(userId: number, month: string): Promise<ReviewResult> {
  const [start, next] = monthRange(month)
  const from = toDbDate(start)
  const to = toDbDate(next)

  // 六组数据并行取
  const [events, scheduleTotal, scheduleDone, weatherDays, monthSteps, milestones] = await Promise.all([
    prisma.event.findMany({
      where: { userId, startDate: { gte: from, lt: to } },
      // 同一天按 id 倒序
      orderBy: [{ startDate: 'desc' }, { id: 'desc' }],
      select: { id: true, title: true, tag: true, mood: true, startDate: true },
    }),
    prisma.dayPlanItem.count({
      where: { dayPlan: { userId, planDate: { gte: from, lt: to } } },
    }),
    prisma.dayPlanItem.count({
      where: { dayPlan: { userId, planDate: { gte: from, lt: to } }, isDone: true },
    }),
    prisma.dayLog.count({
      where: { userId, date: { gte: from, lt: to }, weather: { not: null } },
    }),
    // 只取 planId 与 doneAt
    prisma.planStep.findMany({
      where: { doneAt: { gte: from, lt: to }, plan: { userId } },
      select: { planId: true, doneAt: true },
    }),
    // 重要日子：本月全部加每年重复
    prisma.milestone.findMany({
      where: {
        userId,
        OR: [{ yearly: false, date: { gte: from, lt: to } }, { yearly: true }],
      },
      select: { id: true, title: true, date: true, yearly: true },
    }),
  ])

  // 活跃天数：事件、计划、日程任一有创建行为的天
  const [evCreated, planCreated, dpCreated] = await Promise.all([
    prisma.event.findMany({
      where: { userId, createdAt: { gte: toChinaMidnight(from), lt: toChinaMidnight(to) } },
      select: { createdAt: true },
    }),
    prisma.plan.findMany({
      where: { userId, createdAt: { gte: toChinaMidnight(from), lt: toChinaMidnight(to) } },
      select: { createdAt: true },
    }),
    prisma.dayPlan.findMany({
      where: { userId, createdAt: { gte: toChinaMidnight(from), lt: toChinaMidnight(to) } },
      select: { createdAt: true },
    }),
  ])

  const activeSet = new Set<string>()
  for (const r of [...evCreated, ...planCreated, ...dpCreated]) {
    const d = todayInChina(r.createdAt)
    // 挡掉时区边界溢出的记录
    if (d >= start && d < next) activeSet.add(d)
  }

  // 一次遍历攒出热力、分组、标签
  const heat: Record<string, number> = {}
  const dayMap = new Map<string, ReviewDayItem[]>()
  const tagCount: Record<string, number> = {}
  for (const t of ALL_TAGS) tagCount[t] = 0

  for (const e of events) {
    const key = toDateString(e.startDate)

    heat[key] = (heat[key] ?? 0) + 1

    const item: ReviewDayItem = {
      id: e.id,
      title: e.title,
      tag: e.tag,
      mood: e.mood,
      kind: 'event',
    }
    const arr = dayMap.get(key)
    if (arr) arr.push(item)
    else dayMap.set(key, [item])

    // 旧标签兜底记到其他
    if (tagCount[e.tag] === undefined) tagCount['其他'] = (tagCount['其他'] ?? 0) + 1
    else tagCount[e.tag] = (tagCount[e.tag] ?? 0) + 1
  }

  // 重要日子并入按天列表
  const monthPart = start.slice(5, 7) // '12'
  const year = start.slice(0, 4)
  for (const m of milestones) {
    const full = toDateString(m.date)
    const md = full.slice(5) // '12-12'
    let day: string

    if (m.yearly) {
      // 每年重复的换到本年同一天
      if (md.slice(0, 2) !== monthPart) continue
      // 平年跳过 2 月 29 日
      if (md === '02-29') {
        const y = Number(year)
        const isLeap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
        if (!isLeap) continue
      }
      day = `${year}-${md}`
    } else {
      day = full
    }

    const item: ReviewDayItem = {
      id: m.id,
      title: m.title,
      // 标签和心情留空
      tag: '',
      mood: '',
      kind: 'milestone',
    }
    const arr = dayMap.get(day)
    // 插到当天最前面
    if (arr) arr.unshift(item)
    else dayMap.set(day, [item])
  }

  // 两轮插入后需显式倒序
  const days: ReviewDay[] = [...dayMap.entries()]
    .map(([date, items]) => ({ date, items }))
    .sort((a, b) => b.date.localeCompare(a.date))

  // 按 planId 聚合本月勾选
  const planAgg = new Map<number, { count: number; last: string }>()
  for (const s of monthSteps) {
    // doneAt 为空则跳过
    if (!s.doneAt) continue
    const day = toDateString(s.doneAt)
    const cur = planAgg.get(s.planId)
    if (!cur) planAgg.set(s.planId, { count: 1, last: day })
    else {
      cur.count += 1
      if (day > cur.last) cur.last = day
    }
  }

  // 只查有进展的计划
  const planRows = planAgg.size
    ? await prisma.plan.findMany({
        where: { userId, id: { in: [...planAgg.keys()] } },
        select: {
          id: true,
          title: true,
          status: true,
          // 取全部步骤算进度
          steps: { select: { isDone: true } },
        },
      })
    : []

  const plans: ReviewPlan[] = planRows
    .map((p) => {
      const agg = planAgg.get(p.id)!
      return {
        id: p.id,
        title: p.title,
        status: p.status,
        doneThisMonth: agg.count,
        stepTotal: p.steps.length,
        doneTotal: p.steps.filter((s) => s.isDone).length,
        lastDoneAt: agg.last,
      }
    })
    // 按最近勾选日期倒序
    .sort((a, b) => b.lastDoneAt.localeCompare(a.lastDoneAt) || b.doneThisMonth - a.doneThisMonth)

  return {
    month,
    eventCount: events.length,
    // 活跃天数按创建行为算
    activeDays: activeSet.size,
    schedule: { done: scheduleDone, total: scheduleTotal },
    weatherDays,
    // 标签固定顺序返回
    tags: ALL_TAGS.map((tag) => ({ tag, count: tagCount[tag] ?? 0 })),
    plans,
    heat,
    days,
  }
}

// 年度回顾

export type YearMonthPoint = {
  month: string // '2026-01'
  eventCount: number
  stepCount: number
}

export type YearResult = {
  year: string
  eventCount: number
  activeDays: number
  stepCount: number
  milestoneCount: number
  months: YearMonthPoint[]
  topTag: { tag: string; count: number } | null
  topDay: { date: string; count: number } | null
}

// 年度回顾数据
export async function getYearReview(userId: number, year: string): Promise<YearResult> {
  const from = toDbDate(`${year}-01-01`)
  const to = toDbDate(`${Number(year) + 1}-01-01`)

  const [events, steps, milestones] = await Promise.all([
    prisma.event.findMany({
      where: { userId, startDate: { gte: from, lt: to } },
      select: { startDate: true, tag: true },
    }),
    prisma.planStep.findMany({
      where: { doneAt: { gte: from, lt: to }, plan: { userId } },
      select: { doneAt: true },
    }),
    // 本年度加每年重复
    prisma.milestone.findMany({
      where: {
        userId,
        OR: [{ yearly: false, date: { gte: from, lt: to } }, { yearly: true }],
      },
      select: { date: true, yearly: true },
    }),
  ])

  // 活跃天数：事件、计划、日程任一有创建行为的天
  const [evCreated, planCreated, dpCreated] = await Promise.all([
    prisma.event.findMany({
      where: { userId, createdAt: { gte: toChinaMidnight(from), lt: toChinaMidnight(to) } },
      select: { createdAt: true },
    }),
    prisma.plan.findMany({
      where: { userId, createdAt: { gte: toChinaMidnight(from), lt: toChinaMidnight(to) } },
      select: { createdAt: true },
    }),
    prisma.dayPlan.findMany({
      where: { userId, createdAt: { gte: toChinaMidnight(from), lt: toChinaMidnight(to) } },
      select: { createdAt: true },
    }),
  ])

  const yStart = `${year}-01-01`
  const yEnd = `${Number(year) + 1}-01-01`
  const activeSet = new Set<string>()
  for (const r of [...evCreated, ...planCreated, ...dpCreated]) {
    const d = todayInChina(r.createdAt)
    // 挡掉时区边界溢出的记录
    if (d >= yStart && d < yEnd) activeSet.add(d)
  }

  // 先建满 12 个月
  const months: YearMonthPoint[] = Array.from({ length: 12 }, (_, i) => ({
    month: `${year}-${pad(i + 1)}`,
    eventCount: 0,
    stepCount: 0,
  }))

  const daySet = new Set<string>()
  const dayCount: Record<string, number> = {}
  const tagCount: Record<string, number> = {}

  for (const e of events) {
    const day = toDateString(e.startDate)
    const m = Number(day.slice(5, 7)) - 1
    months[m]!.eventCount += 1
    daySet.add(day)
    dayCount[day] = (dayCount[day] ?? 0) + 1
    tagCount[e.tag] = (tagCount[e.tag] ?? 0) + 1
  }

  for (const s of steps) {
    if (!s.doneAt) continue
    const m = Number(toDateString(s.doneAt).slice(5, 7)) - 1
    months[m]!.stepCount += 1
  }

  // 每年重复的只算一次
  let milestoneCount = 0
  for (const m of milestones) {
    if (!m.yearly) {
      milestoneCount += 1
      daySet.add(toDateString(m.date))
      continue
    }
    const md = toDateString(m.date).slice(5)
    if (md === '02-29') {
      const y = Number(year)
      const isLeap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
      if (!isLeap) continue
    }
    milestoneCount += 1
    daySet.add(`${year}-${md}`)
  }

  const topTag =
    Object.entries(tagCount)
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count)[0] ?? null

  const topDay =
    Object.entries(dayCount)
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => b.count - a.count || a.date.localeCompare(b.date))[0] ?? null

  return {
    year,
    eventCount: events.length,
    // 活跃天数按创建行为算
    activeDays: activeSet.size,
    stepCount: steps.length,
    milestoneCount,
    months,
    topTag,
    topDay,
  }
}
