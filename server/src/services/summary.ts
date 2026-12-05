// 侧边栏本月小结
import { prisma } from '../lib/prisma'
import { monthRange, toDbDate } from '../lib/month'

// 只查事件数与步骤数

export type SummaryResult = {
  month: string
  eventCount: number
  stepCount: number
}

// 取本月小结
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
