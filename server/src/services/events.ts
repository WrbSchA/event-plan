import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { AppError } from '../errors'
import { todayInChina } from '../lib/today'

// ─────────────────────────────────────────────────────────────
// 一、把"数据库形状"翻译成"接口形状"
// ─────────────────────────────────────────────────────────────

// 返回给前端的形状。列表、详情、创建、更新，四处共用这一个类型
export type EventListItem = {
  id: number
  title: string
  content: string | null
  // ★ 日期统一是 'YYYY-MM-DD' 字符串，不是 Date，也不是 ISO 串。
  //   理由：数据库里 start_date 是 DATE 类型（只有年月日），
  //   如果返回 Date，前端 new Date(...) 再取本地年月日，
  //   部分时区下会整体退一天。字符串没有时区，传什么就是什么。
  startDate: string
  // 'HH:mm'，null 表示这一天没填具体时间
  startTime: string | null
  // 只有跨天事件才有值
  endDate: string | null
  endTime: string | null
  location: string
  tag: string
  mood: string
  importance: number
  // 详情页第一行要显示"这条是什么时候记的"
  createdAt: string
}

// 数据库原始行的形状，只用来喂给 toListItem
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

// DATE 列 → 'YYYY-MM-DD'
// ★ 这里可以用 toISOString().slice(0, 10)，因为 @db.Date 读出来是
//   "UTC 零点的 Date"。而 @db.DateTime 的列千万不能这么写：
//   东八区凌晨 8 点前的事件会被切成前一天。这个项目踩过三次。
function toDateKey(d: Date): string {
  return d.toISOString().slice(0, 10)
}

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

// ─────────────────────────────────────────────────────────────
// 二、筛选
// ─────────────────────────────────────────────────────────────

export type ListEventFilters = {
  keyword?: string
  tag?: string
  from?: Date
  to?: Date
  importance?: number
}

// 时间范围用"区间重叠"判断，不是"开始日期落在范围内"。
// 差别只对跨天事件有影响：11-26 ~ 11-28 的集训，用户筛 11-27，
// 按开始日期判会被漏掉，按重叠判才正确。
// 判断公式：事件的结束日（没跨天就用开始日）>= from，且开始日 <= to
function overlapCondition(from?: Date, to?: Date): Prisma.EventWhereInput[] {
  const and: Prisma.EventWhereInput[] = []
  if (to) and.push({ startDate: { lte: to } })
  if (from) {
    and.push({
      OR: [
        // 跨天事件：结束日 >= from 就算覆盖
        { endDate: { gte: from } },
        // 没有结束日的（单日事件）：开始日 >= from
        { endDate: null, startDate: { gte: from } },
      ],
    })
  }
  return and
}

function buildWhere(userId: number, f: ListEventFilters): Prisma.EventWhereInput {
  const where: Prisma.EventWhereInput = { userId }

  // ① 关键词：只搜标题（这一版的决定）。
  // 为什么不搜正文：正文是长文本，命中率高但相关性低，
  // "搜什么都能搜到"等于没搜。
  if (f.keyword) {
    where.title = { contains: f.keyword }
  }

  // ② 标签：固定四个值之一，精确相等
  // ★ if 不能省。写成 where.tag = f.tag 常驻挂载，
  //   没选标签时 f.tag 是 undefined，虽然 Prisma 会忽略，
  //   但只要哪天字段变成必填，这里就会静默变成筛 'undefined'
  if (f.tag) {
    where.tag = f.tag
  }

  // ③ 时间范围：可能只给一端
  const and = overlapCondition(f.from, f.to)
  if (and.length) {
    // ★ 用 AND 数组而不是 where.OR：
    //   两处都写 where.OR 会互相覆盖（后写的把先写的顶掉）
    where.AND = and
  }

  // ④ 重要度：精确匹配
  if (f.importance) {
    where.importance = f.importance
  }

  return where
}

export async function listEvents(
  userId: number,
  params: { page: number; size: number } & ListEventFilters,
) {
  // count 和 findMany 必须用同一个 where：
  // 分开写两次，很容易改了一处忘了另一处，
  // 症状是"共 20 条"但列表只有 3 条
  const where = buildWhere(userId, params)

  const [rows, total] = await Promise.all([
    prisma.event.findMany({
      where,
      // 排序必须带 id 兜底：
      // 同一天、同一时刻的事件如果不给第三排序键，
      // 每次查询顺序可能不同，翻页会出现"同一条出现两次、另一条消失"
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

// ─────────────────────────────────────────────────────────────
// 三、写入前的归一化与校验
// ─────────────────────────────────────────────────────────────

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

// 把"用户可能填得前后矛盾"的一组值修成干净的形状。
// 三条规则，对应三种真实场景：
//   1. 结束日期早于开始日期 → 直接报错，不能偷偷交换（用户会以为系统有 bug）
//   2. 结束日期和开始日期是同一天 → endDate 存 null。
//      存成"同一天的区间"会让前端多一层"这算不算跨天"的判断，
//      归一化成 null 之后，"有没有 endDate"就等于"是不是跨天"
//   3. 没有开始时间却有结束时间 → 结束时间丢掉。
//      一个时间段必须有起点，只有终点没有意义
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

  // 同一天的时间段：结束时间必须晚于开始时间。
  // 'HH:mm' 是定长补零的，字符串比较就等于时间比较，不用转 Date
  if (!endDate && input.startTime && endTime && endTime <= input.startTime) {
    throw new AppError(400, '结束时间要晚于开始时间', 'INVALID_TIME_RANGE')
  }

  return {
    title: input.title,
    // 可选字段统一成 null，避免库里混着 undefined / null / '' 三种"空"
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

// ─────────────────────────────────────────────────────────────
// 四、增删改查
// ─────────────────────────────────────────────────────────────

export async function createEvent(userId: number, input: EventInput) {
  const event = await prisma.event.create({
    data: {
      // userId 来自登录态，永远不从 req.body 取。
      // 一旦从 body 取，任何人都能往别人的账号里塞数据
      userId,
      ...normalize(input),
    },
  })
  return toListItem(event as EventRow)
}

// 用 findFirst({ id, userId }) 一条 SQL 同时做过滤和鉴权。
// 找不到抛 404 而不是 403：返回 403 等于告诉攻击者"这条存在，只是不属于你"
async function findOwnedEvent(userId: number, id: number) {
  const event = await prisma.event.findFirst({ where: { id, userId } })
  if (!event) {
    throw new AppError(404, '事件不存在', 'EVENT_NOT_FOUND')
  }
  return event as EventRow
}

export async function getEvent(userId: number, id: number) {
  return toListItem(await findOwnedEvent(userId, id))
}

// PATCH 的语义是"只改我传的"。所以每个字段都是"没传就沿用库里那个"，
// 而不是"没传就清空"—— ?? 和 === undefined 的判断就是在表达这件事
export type UpdateEventInput = Partial<EventInput>

export async function updateEvent(userId: number, id: number, input: UpdateEventInput) {
  const cur = await findOwnedEvent(userId, id)

  const merged: EventInput = {
    title: input.title ?? cur.title,
    // content 可以被显式清空（传 null），所以不能写 ??：
    // ?? 会把 null 也当成"没传"，导致用户清空正文失效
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

export async function deleteEvent(userId: number, id: number) {
  // 先鉴权。少了这步，任何人传一个 id 就能删别人的数据
  await findOwnedEvent(userId, id)
  await prisma.event.delete({ where: { id } })
}

// ─────────────────────────────────────────────────────────────
// 五、日历
// ─────────────────────────────────────────────────────────────

// 日历格子里放不下那么多字段，只给必要的几个。
// ★ 返回 startDate / endDate 两个日期，让**前端**决定这条要画在哪几格。
//   在服务端展开成"日期数组"也可以，但那样前端就分不清
//   "这是事件的第一天"还是"这是它的第 2 天"，画不出连续感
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

// from / to 必填：日历永远知道自己在看哪个月，
// 不给范围就是全表扫描
export async function listCalendar(userId: number, from: Date, to: Date) {
  const rows = await prisma.event.findMany({
    where: {
      userId,
      // 和列表用同一套"区间重叠"判断：
      // 10-31 开始、11-02 结束的事件，在 11 月视图里也要出现
      AND: overlapCondition(from, to),
    },
    // 同一天里按时间先后排，格子内的事件顺序才稳定
    orderBy: [{ startDate: 'asc' }, { startTime: 'asc' }, { id: 'asc' }],
    // ★ 硬上限：没有分页就必须有它，
    //   否则有人传 from=1970&to=2099 会让数据库一次吐十几万行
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


// ─────────────────────────────────────────────────────────────
// 去年今天
//
// 只取"去年同一个日期"这一天的记录，不做 ±N 天的扩展：
// 这个入口给的是"回头一瞥"，一次看到两条就够，
// 多给几天反而变成第二个列表页。
// ─────────────────────────────────────────────────────────────
export async function getOnThisDay(userId: number) {
  const today = todayInChina() // 'YYYY-MM-DD'
  const [y, m, d] = today.split('-')
  const lastYear = `${Number(y) - 1}-${m}-${d}`

  const events = await prisma.event.findMany({
    // 转成 UTC 零点的 Date 再比：DATE 列在 Prisma 里就是这么存的。
    // 2 月 29 日出生的人在平年查不到，返回空列表即可 —— 不造一个假日期
    where: { userId, startDate: new Date(`${lastYear}T00:00:00.000Z`) },
    orderBy: [{ startTime: 'asc' }, { id: 'asc' }],
  })

  return { date: lastYear, list: events.map(toListItem) }
}
