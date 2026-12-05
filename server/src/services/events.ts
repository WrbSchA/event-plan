// 事件服务：增删查改、筛选、日历与去年今天
import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { AppError } from '../errors'
import { todayInChina } from '../lib/today'

// 出参形状

// 列表与详情共用的出参
export type EventListItem = {
  id: number
  title: string
  content: string | null
  // YYYY-MM-DD 字符串
  startDate: string
  // HH:mm，可为空
  startTime: string | null
  // 仅跨天事件有值
  endDate: string | null
  endTime: string | null
  location: string
  tag: string
  mood: string
  importance: number
  // ISO 串，显示到时分
  createdAt: string
}

// 数据库行，仅给 toListItem
type EventRow = {
  id: number
  title: string
  content: string | null
  startDate: Date
  startTime: string | null
  endDate: Date | null
  endTime: string | null
  location: string
  tag: string
  mood: string
  importance: number
  createdAt: Date
}

// Date 转 YYYY-MM-DD
function toDateKey(d: Date): string {
  return d.toISOString().slice(0, 10)
}

// 转成列表项
function toListItem(e: EventRow): EventListItem {
  return {
    id: e.id,
    title: e.title,
    content: e.content,
    startDate: toDateKey(e.startDate),
    startTime: e.startTime,
    endDate: e.endDate ? toDateKey(e.endDate) : null,
    endTime: e.endTime,
    location: e.location,
    tag: e.tag,
    mood: e.mood,
    importance: e.importance,
    createdAt: e.createdAt.toISOString(),
  }
}

// 筛选

export type ListEventFilters = {
  keyword?: string
  tag?: string
  from?: Date
  to?: Date
  importance?: number
}

// 按区间重叠判断时间范围
function overlapCondition(from?: Date, to?: Date): Prisma.EventWhereInput[] {
  const and: Prisma.EventWhereInput[] = []
  if (to) and.push({ startDate: { lte: to } })
  if (from) {
    and.push({
      OR: [
        // 跨天事件看结束日
        { endDate: { gte: from } },
        // 单日事件看开始日
        { endDate: null, startDate: { gte: from } },
      ],
    })
  }
  return and
}

// 把筛选项翻译成 where
function buildWhere(userId: number, f: ListEventFilters): Prisma.EventWhereInput {
  const where: Prisma.EventWhereInput = { userId }

  // 关键词只搜标题
  if (f.keyword) {
    where.title = { contains: f.keyword }
  }

  // 标签精确匹配
  if (f.tag) {
    where.tag = f.tag
  }

  // 时间范围可能只给一端
  const and = overlapCondition(f.from, f.to)
  if (and.length) {
    // 用 AND 数组，避免互相覆盖
    where.AND = and
  }

  // 按重要度筛
  if (f.importance) {
    where.importance = f.importance
  }

  return where
}

// 列表，带筛选与分页
export async function listEvents(
  userId: number,
  params: { page: number; size: number } & ListEventFilters,
) {
  // count 与 findMany 共用 where
  const where = buildWhere(userId, params)

  const [rows, total] = await Promise.all([
    prisma.event.findMany({
      where,
      // 排序带 id 兜底，保证翻页稳定
      orderBy: [{ startDate: 'desc' }, { startTime: 'desc' }, { id: 'desc' }],
      skip: (params.page - 1) * params.size,
      take: params.size,
    }),
    prisma.event.count({ where }),
  ])

  return {
    list: rows.map((r) => toListItem(r as EventRow)),
    total,
    page: params.page,
    size: params.size,
  }
}

// 归一化与校验

export type EventInput = {
  title: string
  content?: string | null
  startDate: Date
  startTime?: string | null
  endDate?: Date | null
  endTime?: string | null
  location: string
  tag: string
  mood: string
  importance: number
}

// 修正矛盾字段并校验
function normalize(input: EventInput) {
  let endDate = input.endDate ?? null
  let endTime = input.endTime ?? null

  if (endDate && endDate.getTime() < input.startDate.getTime()) {
    throw new AppError(400, '结束日期不能早于开始日期', 'INVALID_DATE_RANGE')
  }
  if (endDate && endDate.getTime() === input.startDate.getTime()) {
    endDate = null
  }

  if (!input.startTime) {
    endTime = null
  }

  // 同一天的时间段要先后有序
  if (!endDate && input.startTime && endTime && endTime <= input.startTime) {
    throw new AppError(400, '结束时间要晚于开始时间', 'INVALID_TIME_RANGE')
  }

  return {
    title: input.title,
    // 可选字段统一为 null
    content: input.content ?? null,
    startDate: input.startDate,
    startTime: input.startTime ?? null,
    endDate,
    endTime,
    location: input.location,
    tag: input.tag,
    mood: input.mood,
    importance: input.importance,
  }
}

// 增删改查

// 新建事件
export async function createEvent(userId: number, input: EventInput) {
  const event = await prisma.event.create({
    data: {
      // userId 只从登录态取
      userId,
      ...normalize(input),
    },
  })
  return toListItem(event as EventRow)
}

// 一条 SQL 同时过滤和鉴权
async function findOwnedEvent(userId: number, id: number) {
  const event = await prisma.event.findFirst({ where: { id, userId } })
  if (!event) {
    throw new AppError(404, '事件不存在', 'EVENT_NOT_FOUND')
  }
  return event as EventRow
}

// 读一条事件
export async function getEvent(userId: number, id: number) {
  return toListItem(await findOwnedEvent(userId, id))
}

// PATCH 只改传了的字段
export type UpdateEventInput = Partial<EventInput>

// 更新事件
export async function updateEvent(userId: number, id: number, input: UpdateEventInput) {
  const cur = await findOwnedEvent(userId, id)

  const merged: EventInput = {
    title: input.title ?? cur.title,
    // content 可显式清空，不能用 ??
    content: input.content === undefined ? cur.content : input.content,
    startDate: input.startDate ?? cur.startDate,
    startTime: input.startTime === undefined ? cur.startTime : input.startTime,
    endDate: input.endDate === undefined ? cur.endDate : input.endDate,
    endTime: input.endTime === undefined ? cur.endTime : input.endTime,
    location: input.location ?? cur.location,
    tag: input.tag ?? cur.tag,
    mood: input.mood ?? cur.mood,
    importance: input.importance ?? cur.importance,
  }

  const event = await prisma.event.update({
    where: { id },
    data: normalize(merged),
  })
  return toListItem(event as EventRow)
}

// 删除事件
export async function deleteEvent(userId: number, id: number) {
  // 先校验归属再删
  await findOwnedEvent(userId, id)
  await prisma.event.delete({ where: { id } })
}

// 日历

// 日历格子只给必要字段
export type CalendarEvent = {
  id: number
  title: string
  startDate: string
  endDate: string | null
  startTime: string | null
  tag: string
  mood: string
  importance: number
}

// 日历区间查询
export async function listCalendar(userId: number, from: Date, to: Date) {
  const rows = await prisma.event.findMany({
    where: {
      userId,
      // 与列表同一套重叠判断
      AND: overlapCondition(from, to),
    },
    // 同一天按时间排序
    orderBy: [{ startDate: 'asc' }, { startTime: 'asc' }, { id: 'asc' }],
    // 硬上限，防大范围查询
    take: 500,
    select: {
      id: true,
      title: true,
      startDate: true,
      endDate: true,
      startTime: true,
      tag: true,
      mood: true,
      importance: true,
    },
  })

  return {
    list: rows.map((e) => ({
      id: e.id,
      title: e.title,
      startDate: toDateKey(e.startDate),
      endDate: e.endDate ? toDateKey(e.endDate) : null,
      startTime: e.startTime,
      tag: e.tag,
      mood: e.mood,
      importance: e.importance,
    })),
    total: rows.length,
  }
}

// 去年今天，只看同一天
export async function getOnThisDay(userId: number) {
  const today = todayInChina() // 'YYYY-MM-DD'
  const [y, m, d] = today.split('-')
  const lastYear = `${Number(y) - 1}-${m}-${d}`

  const events = await prisma.event.findMany({
    // 转成 UTC 零点再比较
    where: { userId, startDate: new Date(`${lastYear}T00:00:00.000Z`) },
    orderBy: [{ startTime: 'asc' }, { id: 'asc' }],
  })

  return { date: lastYear, list: events.map(toListItem) }
}
