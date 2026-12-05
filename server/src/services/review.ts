import type { PlanStatus } from '@prisma/client'
import { prisma } from '../lib/prisma'
// 月份边界的算法和侧边栏小结共用一份，避免两处口径漂移
import { monthRange, pad, toDateString, toDbDate } from '../lib/month'

// ── 一个月的回顾
//
// 设计原则：**只放算得准的指标**。
// 比如"本月打勾了几个计划步骤"，曾经因为 PlanStep 只有 isDone、
// 没有打勾时间而放弃过 —— 现在有了 done_at（只到天），这个口径才立得住：
// 它回答的是"哪一天勾的"，不是"最后一次操作是什么时候"。

// 按天列表里的一行：可能是记录，也可能是重要日子。
// 用 kind 区分而不是分两个数组，前端一份列表就能按顺序渲染
export type ReviewDayItem = {
  id: number
  title: string
  tag: string // 重要日子没有标签，给空字符串，前端按 kind 处理
  mood: string
  kind: 'event' | 'milestone'
}

export type ReviewDay = {
  date: string // 'YYYY-MM-DD'
  items: ReviewDayItem[]
}

// 一张"本月有新进展的计划"
// 进这个列表的条件只有一条：本月至少有一个步骤被勾上
export type ReviewPlan = {
  id: number
  title: string
  status: PlanStatus
  doneThisMonth: number // 本月勾了几步
  stepTotal: number // 这个计划一共几步
  doneTotal: number // 到现在累计完成几步（进度条要的是它）
  lastDoneAt: string // 最近一次勾选的日期 'YYYY-MM-DD'
}

export type ReviewResult = {
  month: string // 'YYYY-MM'
  eventCount: number
  activeDays: number
  // 完成率用"条目"口径：分母是这个月的日程条目总数，不是天数
  schedule: { done: number; total: number }
  weatherDays: number
  tags: { tag: string; count: number }[]
  plans: ReviewPlan[]
  heat: Record<string, number>
  days: ReviewDay[]
}

const ALL_TAGS = ['学习', '生活', '工作', '其他']

export async function getReview(userId: number, month: string): Promise<ReviewResult> {
  const [start, next] = monthRange(month)
  const from = toDbDate(start)
  const to = toDbDate(next)

  // 四组数据并行取，互不依赖
  const [events, scheduleTotal, scheduleDone, weatherDays, monthSteps, milestones] = await Promise.all([
    prisma.event.findMany({
      where: { userId, startDate: { gte: from, lt: to } },
      // 一天里多条时按 id 倒序，保证"最新记的在上面"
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
    // 本月被打过勾的步骤。只取 planId + doneAt：
    // "哪个计划、哪天"两列就够聚合了，步骤正文在回顾里用不上
    prisma.planStep.findMany({
      where: { doneAt: { gte: from, lt: to }, plan: { userId } },
      select: { planId: true, doneAt: true },
    }),
    // 重要日子：本月的全部，加上"每年重复"的全部。
    // yearly 的没法在 SQL 里按月日筛（MySQL 要拆 MONTH()/DAY()），
    // 数据量很小，取回来在内存里按 'MM-DD' 过滤更简单
    prisma.milestone.findMany({
      where: {
        userId,
        OR: [{ yearly: false, date: { gte: from, lt: to } }, { yearly: true }],
      },
      select: { id: true, title: true, date: true, yearly: true },
    }),
  ])

  // ── 一次遍历同时攒出三样东西：热力、按天分组、标签计数
  //   为什么不写三个 groupBy：数据已经全在内存里了，再查三次库没有意义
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

    // 标签可能是历史值（以后改了选项名），兜底记到"其他"
    if (tagCount[e.tag] === undefined) tagCount['其他'] = (tagCount['其他'] ?? 0) + 1
    else tagCount[e.tag] = (tagCount[e.tag] ?? 0) + 1
  }

  // ── 重要日子并进按天列表
  // 为什么并进来而不是单开一张卡：它属于"那一天"。
  // 单独列一张表，翻回顾时还得自己去对日期，反而更远
  // 不能叫 month：函数参数已经是 month（'YYYY-MM'），重名会直接编译失败
  const monthPart = start.slice(5, 7) // '12'
  const year = start.slice(0, 4)
  for (const m of milestones) {
    const full = toDateString(m.date)
    const md = full.slice(5) // '12-12'
    let day: string

    if (m.yearly) {
      // 每年重复的只取同月；日期换成"本月这一年的同一天"，
      // 否则 2020 年记的生日会跑到 2020 年那一页去
      if (md.slice(0, 2) !== monthPart) continue
      // 2 月 29 日在平年没有对应日期，跳过，不造一个不存在的 2/29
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
      // 重要日子没有标签和心情，用空字符串占位，前端按 kind 渲染成菱形
      tag: '',
      mood: '',
      kind: 'milestone',
    }
    const arr = dayMap.get(day)
    // 插到当天最前面：同一天里，节点比琐事更该先被看到
    if (arr) arr.unshift(item)
    else dayMap.set(day, [item])
  }

  // 加了重要日子之后，Map 的键可能来自两轮循环，插入顺序不再等于日期顺序，
  // 这里必须显式倒序排一次
  const days: ReviewDay[] = [...dayMap.entries()]
    .map(([date, items]) => ({ date, items }))
    .sort((a, b) => b.date.localeCompare(a.date))

  // ── 计划进展：先按 planId 把本月勾选聚起来（次数 + 最近一天）
  //   为什么要"最近一天"：列表要按"谁刚有进展"排，而不是按计划大小排
  const planAgg = new Map<number, { count: number; last: string }>()
  for (const s of monthSteps) {
    // where 已经把 doneAt 限定在区间内，理论上不会为空；
    // 真为空说明数据被手动改过，跳过比让整页崩掉好
    if (!s.doneAt) continue
    const day = toDateString(s.doneAt)
    const cur = planAgg.get(s.planId)
    if (!cur) planAgg.set(s.planId, { count: 1, last: day })
    else {
      cur.count += 1
      if (day > cur.last) cur.last = day
    }
  }

  // 第二步才查计划本身：只有真的被打过勾的计划才需要标题和进度
  const planRows = planAgg.size
    ? await prisma.plan.findMany({
        where: { userId, id: { in: [...planAgg.keys()] } },
        select: {
          id: true,
          title: true,
          status: true,
          // 进度条的分母是"全部步骤"，所以这里要拿全量（不只是本月勾的）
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
    // 日期是 'YYYY-MM-DD' 定长格式，字典序就是时间序，不用 new Date
    .sort((a, b) => b.lastDoneAt.localeCompare(a.lastDoneAt) || b.doneThisMonth - a.doneThisMonth)

  return {
    month,
    eventCount: events.length,
    // 活跃天数 = 有记录的不同日期数。和"登录天数"不是一回事，
    // 这里衡量的是"你写下来过几天"
    activeDays: days.length,
    schedule: { done: scheduleDone, total: scheduleTotal },
    weatherDays,
    // 固定按 ALL_TAGS 的顺序返回，不按数量排：
    // 这是一张"维度表"，每个月同一行永远在同一个位置，
    // 横向对比两个月时眼睛不用重新找行；没记录的也占一行、显示 0
    tags: ALL_TAGS.map((tag) => ({ tag, count: tagCount[tag] ?? 0 })),
    plans,
    heat,
    days,
  }
}

// ══════════════════════════════════════════════════════
// 年度回顾
//
// 和月度回顾的区别不只是"乘 12"：
//   月看的是"这个月做了什么"，年看的是"这一年大概是什么样子"。
//   所以年度不需要按天列表、不需要标签条，只要 12 个月的高低起伏
//   加两句话——写得最多的标签、最活跃的一天。
// ══════════════════════════════════════════════════════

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
    // 和月度一样：本年度的 + 全部"每年重复"的
    prisma.milestone.findMany({
      where: {
        userId,
        OR: [{ yearly: false, date: { gte: from, lt: to } }, { yearly: true }],
      },
      select: { date: true, yearly: true },
    }),
  ])

  // 12 个月先建好，没有数据的月份也要在图上占一个位置（高度为 0），
  // 否则柱状图的横轴会缺格，看的人会以为"那几个月不存在"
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

  // 重要日子的计数口径：一年里"过了一次"就算一个。
  // yearly 的（生日、纪念日）在一年里只出现一次，不管它的 date 是哪年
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
    activeDays: daySet.size,
    stepCount: steps.length,
    milestoneCount,
    months,
    topTag,
    topDay,
  }
}
