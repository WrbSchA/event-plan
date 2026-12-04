import { prisma } from '../lib/prisma'
import { monthRange, toDbDate } from '../lib/month'

// ── 侧边栏的「本月拾光」小结
//
// 为什么单独一个接口，而不是复用 /api/review：
//   回顾页那个接口要算热力图、按天分组、标签分布，顺手查了六七张表；
//   侧边栏是常驻组件，每次进站都要它，没必要为了两个数字拖一堆数据。
//
// 两个数字的口径：
//   事件记录 = 本月发生的记录条数（和回顾页 eventCount 同一个 where）
//   本月推进 = 本月被打勾的计划步骤数（靠 plan_steps.done_at，只到天）

export type SummaryResult = {
  month: string
  eventCount: number
  stepCount: number
}

export async function getSummary(userId: number, month: string): Promise<SummaryResult> {
  const [start, next] = monthRange(month)
  const from = toDbDate(start)
  const to = toDbDate(next)

  const [eventCount, stepCount] = await Promise.all([
    prisma.event.count({
      where: { userId, startDate: { gte: from, lt: to } },
    }),
    prisma.planStep.count({
      where: { doneAt: { gte: from, lt: to }, plan: { userId } },
    }),
  ])

  return { month, eventCount, stepCount }
}
