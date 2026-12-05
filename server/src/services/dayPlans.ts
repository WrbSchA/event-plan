// 每日日程：整表读写与勾选
import { prisma } from '../lib/prisma'
import { AppError } from '../errors'
import { todayInChina } from '../lib/today'

// 返回给前端的日程形状

export type DayPlanItemDto = {
  id: number
  startTime: string   // '09:00'
  endTime: string     // '10:30'
  content: string
  // 是否已完成
  isDone: boolean
}

export type DayPlanDto = {
  id: number
  planDate: string    // 'YYYY-MM-DD'
  // 仅今天可编辑
  editable: boolean
  items: DayPlanItemDto[]
}

// 列表摘要，不含明细
export type DayPlanSummary = {
  id: number
  planDate: string
  itemCount: number
  firstStart: string | null
  lastEnd: string | null
  editable: boolean
}

// 数据库行，仅供 toDto
type DayPlanRow = {
  id: number
  planDate: Date
  items: { id: number; startTime: string; endTime: string; content: string; isDone: boolean }[]
}

// Date 转 YYYY-MM-DD
function toDateString(d: Date): string {
  return d.toISOString().slice(0, 10)
}

// 字符串转数据库日期
function toDbDate(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`)
}

// 转成出参
function toDto(row: DayPlanRow, today: string): DayPlanDto {
  // 先转字符串再比较日期
  const planDate = toDateString(row.planDate)
  return {
    id: row.id,
    planDate,
    editable: planDate === today,
    items: row.items.map((it) => ({
      id: it.id,
      startTime: it.startTime,
      endTime: it.endTime,
      content: it.content,
      isDone: it.isDone
    }))
  }
}

// 取某天的整张表，没有返回 null
export async function getByDate(userId: number, date: string) {
  const row = await prisma.dayPlan.findUnique({
    where: {
      // 按用户和日期查
      userId_planDate: { userId, planDate: toDbDate(date) }
    },
    include: {
      // 按开始时间排序
      items: { orderBy: [{ startTime: 'asc' }, { sortOrder: 'asc' }] }
    }
  })

  if (!row) return null
  return toDto(row, todayInChina())
}

// 检测时间段重叠
function assertNoOverlap(items: { startTime: string; endTime: string }[]) {
  // 字符串排序即时间排序
  const sorted = [...items].sort((a, b) => a.startTime.localeCompare(b.startTime))

  for (let i = 1; i < sorted.length; i++) {
    // 下标一定存在，用非空断言
    const prev = sorted[i - 1]!
    const cur = sorted[i]!

    // 开始早于上一条结束即重叠
    if (cur.startTime < prev.endTime) {
      throw new AppError(
        400,
        `时间段重叠：${prev.startTime}-${prev.endTime} 和 ${cur.startTime}-${cur.endTime}`,
        'TIME_OVERLAP'
      )
    }
  }
}

// 保存整张表，先删后建
export async function save(
  userId: number,
  date: string,
  // isDone 必须由前端带上
  items: { startTime: string; endTime: string; content: string; isDone?: boolean }[]
) {
  // 只有今天可改
  if (date !== todayInChina()) {
    throw new AppError(403, '只有今天的日程可以修改', 'DAY_PLAN_LOCKED')
  }

  // 逐行校验起止时间
  for (const it of items) {
    if (it.startTime >= it.endTime) {
      throw new AppError(
        400,
        `${it.startTime}-${it.endTime} 的结束时间必须晚于开始时间`,
        'INVALID_RANGE'
      )
    }
  }

  const planDate = toDbDate(date)

  // 空表即删除整张
  if (items.length === 0) {
    await prisma.dayPlan.deleteMany({ where: { userId, planDate } })
    return null
  }

  assertNoOverlap(items)

  // 服务端统一排序
  const sorted = [...items].sort((a, b) => a.startTime.localeCompare(b.startTime))

  const row = await prisma.dayPlan.upsert({
    where: { userId_planDate: { userId, planDate } },
    // 新建，连同子表
    create: {
      userId,
      planDate,
      items: {
        create: sorted.map((it, i) => ({
          startTime: it.startTime,
          endTime: it.endTime,
          content: it.content,
          // 没传默认未完成
          isDone: it.isDone ?? false,
          sortOrder: i
        }))
      }
    },
    // 存在：清空子行重建
    update: {
      items: {
        deleteMany: {},
        create: sorted.map((it, i) => ({
          startTime: it.startTime,
          endTime: it.endTime,
          content: it.content,
          isDone: it.isDone ?? false,
          sortOrder: i
        }))
      }
    },
    // 返回保存后的真实顺序
    include: { items: { orderBy: [{ startTime: 'asc' }, { sortOrder: 'asc' }] } }
  })

  return toDto(row, todayInChina())
}

// 勾选或取消某一行
export async function toggleItem(userId: number, itemId: number, isDone: boolean) {
  // 先查归属与日期，才能区分 404 和 403
  const item = await prisma.dayPlanItem.findUnique({
    where: { id: itemId },
    select: { id: true, dayPlan: { select: { userId: true, planDate: true } } }
  })

  // 不存在与越权返回同一个 404
  if (!item || item.dayPlan.userId !== userId) {
    throw new AppError(404, '日程项不存在', 'NOT_FOUND')
  }

  // 只允许改今天的
  if (toDateString(item.dayPlan.planDate) !== todayInChina()) {
    throw new AppError(403, '只有今天的日程可以勾选', 'DAY_PLAN_LOCKED')
  }

  await prisma.dayPlanItem.update({
    where: { id: itemId },
    data: { isDone }
  })
}

// 列表摘要，只取日期和条数
export async function list(userId: number, page: number, size: number) {
  const today = todayInChina()

  // 两条查询并行
  const [rows, total] = await Promise.all([
    prisma.dayPlan.findMany({
      where: { userId },
      // 新的在前
      orderBy: { planDate: 'desc' },
      skip: (page - 1) * size,
      take: size,
      include: {
        // 只取起止时间
        items: {
          orderBy: [{ startTime: 'asc' }],
          select: { startTime: true, endTime: true }
        }
      }
    }),
    prisma.dayPlan.count({ where: { userId } })
  ])

  const list: DayPlanSummary[] = rows.map((r) => {
    const planDate = toDateString(r.planDate)
    return {
      id: r.id,
      planDate,
      itemCount: r.items.length,
      // 已排序，首条最早、末条最晚
      firstStart: r.items.length ? r.items[0]!.startTime : null,
      lastEnd: r.items.length ? r.items[r.items.length - 1]!.endTime : null,
      editable: planDate === today
    }
  })

  return { list, total, page, size }
}

// 删除整张表
export async function remove(userId: number, id: number) {
  const res = await prisma.dayPlan.deleteMany({ where: { id, userId } })
  if (res.count === 0) {
    throw new AppError(404, '日程不存在', 'NOT_FOUND')
  }
}