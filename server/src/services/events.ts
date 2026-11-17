import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { AppError } from '../errors'

// 返回给前端的形状。列表和创建都用它，前端只写一套渲染
export type EventListItem = {
  id: number
  title: string
  content: string | null
  happenedAt: Date
  category: string | null
  importance: number
  tags: { id: number; name: string; color: string }[]
}

// 数据库原始行的形状（Prisma 查出来长这样），只用来喂给 toListItem
type TagRow = { id: number; name: string; color: string }
type EventRow = {
  id: number
  title: string
  content: string | null
  happenedAt: Date
  category: string | null
  importance: number
  tags: { tag: TagRow }[]
}

// 把"数据库形状"翻译成"接口形状"，只写一次
// 昨天是内联在 map 里的，今天因为要复用到 create，抽了出来
function toListItem(e: EventRow): EventListItem {
  return {
    id: e.id,
    title: e.title,
    content: e.content,
    happenedAt: e.happenedAt,
    category: e.category,
    importance: e.importance,
    // 中间表 event_tags 的结构不该泄漏到前端
    tags: e.tags.map((t) => ({ id: t.tag.id, name: t.tag.name, color: t.tag.color })),
  }
}

// 筛选条件的形状。这里是"service 自己的类型"，不依赖 zod
// 好处：将来换成 GraphQL / tRPC 调用，这层不用动
export type ListEventFilters = {
  keyword?: string
  tagId?: number
  from?: Date
  to?: Date
  importance?: number
}
//按"用户到底选了什么"拼条件
// 每一个 if 都对应一个筛选参数。没传 → 这个条件根本不出现在 where 里
function buildWhere(userId: number, f: ListEventFilters): Prisma.EventWhereInput {
  const where: Prisma.EventWhereInput = { userId }
  // ① 关键词：标题 OR 正文命中
  // if 不能省。写成 where.OR = [{ title: { contains: f.keyword } }] 常驻挂载，
  // 会变成 OR: [{}]，而 {} 匹配一切 → 症状是"搜什么结果都一样"
  if (f.keyword) {
    where.OR = [
      { title: { contains: f.keyword } },
      { content: { contains: f.keyword } }
    ]
  }
  // ② 标签：至少挂了这个标签
  // ★★ 这里是最容易被"优化"掉的一行 if。省掉直接写 some: { tagId: f.tagId }，
  //    当 tagId 是 undefined 时会退化成 some: {}，
  //    语义变成"只要有关联标签就行"→ 所有没打标签的事件凭空消失
  if (f.tagId) {
    where.tags = { some: { tagId: f.tagId } }
  }
  // ③ 时间范围：两个边界可以只给一个（只看"某天之后"也是合法需求）
  // 用展开语法按需拼，比先写 { gte: f.from ?? undefined } 更干净
  if (f.from || f.to) {
    where.happenedAt = {
      ...(f.from ? { gte: f.from } : {}),
      ...(f.to ? { lte: f.to } : {})
    }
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
  // ★ count 和 findMany 必须用同一个 where
  // 分开写两次很容易改了一处忘了另一处，
  // 症状是「共 20 条」但列表只有 3 条，或者分页器页数不对
  const where = buildWhere(userId, params)

  const [rows, total] = await Promise.all([
    prisma.event.findMany({
      where,
      // 排序必须带第二个键 id：
      // 只按 happenedAt 排，时间相同的记录每次返回顺序可能不同，
      // 翻页会出现"同一条出现两次、另一条消失了"
      orderBy: [{ happenedAt: 'desc' }, { id: 'desc' }],
      skip: (params.page - 1) * params.size,
      take: params.size,
      include: { tags: { include: { tag: true } } },
    }),
    prisma.event.count({ where }),
  ])

  return {
    list: rows.map(toListItem),
    total,
    page: params.page,
    size: params.size,
  }
}

export type CreateEventInput = {
  title: string
  content?: string | null
  happenedAt: Date
  category?: string | null
  importance: number
  tagIds: number[]
}

export async function createEvent(userId: number, input: CreateEventInput) {
  // 去重：前端理论上不会传重复，但接口是公开边界，不能信
  // 重复的 tagId 会让中间表 (event_id, tag_id) 联合主键冲突，直接 500
  const tagIds = [...new Set(input.tagIds)]

  if (tagIds.length > 0) {
    // ★★ 今天最重要的 6 行：标签归属校验（越权防护）
    // 用户完全可以在浏览器里把 tagIds 改成别人的标签 id
    // 这里必须问数据库："这些标签里，有几个真的是这个用户的？"
    const owned = await prisma.tag.findMany({
      where: { id: { in: tagIds }, userId },
      select: { id: true },
    })
    if (owned.length !== tagIds.length) {
      throw new AppError(400, '包含无效的标签', 'INVALID_TAGS')
    }
  }

  const event = await prisma.event.create({
    data: {
      // userId 来自登录态，永远不从 req.body 取
      // 一旦从 body 取，任何人都能往别人的账号里塞数据
      userId,
      title: input.title,
      // 可选字段统一成 null，避免数据库里混着 undefined / null / '' 三种"空"
      content: input.content ?? null,
      happenedAt: input.happenedAt,
      category: input.category ?? null,
      importance: input.importance,
      // 嵌套写入：Prisma 会自动先建 event，再往 event_tags 插关联行
      // 整个过程在一个事务里，任一步失败全部回滚
      // 没有标签时传 undefined（而不是 { create: [] }），Prisma 会跳过这段
      tags: tagIds.length ? { create: tagIds.map((tagId) => ({ tagId })) } : undefined,
    },
    // 建完立刻把关联查回来，才能直接 toListItem 返回给前端
    include: { tags: { include: { tag: true } } },
  })

  return toListItem(event)
}

// ── 单个事件的读取 / 更新 / 删除
// 用一个函数统一"取一条属于我的事件"，三个操作全部走它
// 两个细节都是刻意设计的：
//   1. 用 findFirst({ id, userId }) 一条 SQL 同时做过滤和鉴权，
//      而不是 findUnique({ id }) 查出后再比 userId——后者多一次判断，也多一个忘记判断的机会
//   2. 找不到时抛 404 而不是 403。因为如果对"别人的事件"返回 403，
//      就等于告诉攻击者"这条记录存在，只是不属于你"——白送一条情报
async function findOwnedEvent(userId: number, id: number) {
  const event = await prisma.event.findFirst({
    where: { id, userId },
    include: { tags: { include: { tag: true } } }
  })
  if (!event) {
    throw new AppError(404, '事件不存在', 'EVENT_NOT_FOUND')
  }
  return event
}
export async function getEvent(userId: number, id: number) {
  return toListItem(await findOwnedEvent(userId, id))
}
// 全部字段可选：这是 PATCH 的语义——"我只改我传的，没传的别动"
export type UpdateEventInput = {
  title?: string
  content?: string | null
  happenedAt?: Date
  category?: string | null
  importance?: number
  tagIds?: number[]
}

export async function updateEvent(
  userId: number,
  id: number,
  input: UpdateEventInput
) {
  // 先确认归属。漏了这步，update 会"更新 0 行"然后静默返回成功——
  // 用户以为改好了，实际什么都没发生，这种 bug 最难查
  await findOwnedEvent(userId, id)
  // tagIds 单独处理：undefined = 不动标签，[] = 清空标签，[1,2] = 换成这两个
  // 三者语义完全不同，所以不能简单写 input.tagIds ?? undefined
  let tagIds: number[] | undefined
  if (input.tagIds) {                                  // [] 也是 truthy，会进这里
    tagIds = [...new Set(input.tagIds)]                // 去重，防中间表主键冲突
    if (tagIds.length > 0) {
      // 和创建时同一套越权校验：不能让用户把别人的标签挂到自己的事件上
      const owned = await prisma.tag.findMany({
        where: { id: { in: tagIds }, userId },
        select: { id: true },
      })
      if (owned.length !== tagIds.length) {
        throw new AppError(400, '包含无效的标签', 'INVALID_TAGS')
      }
    }
  }
  const event = await prisma.event.update({
    where: { id },
    data: {
      // 这些字段如果是 undefined，Prisma 会跳过不写——正好是 PATCH 想要的
      title: input.title,
      content: input.content,
      happenedAt: input.happenedAt,
      category: input.category,
      importance: input.importance,
      // ★ set 不是"追加"，是"用这个数组替换掉现有全部关联"
      // 传 [] 就等于清空所有标签
      tags: tagIds
        ? {
          deleteMany: {},                             // 先删掉这条事件的全部标签关联
          create: tagIds.map((tagId) => ({ tagId })), // 再按新数组写入
        }
        : undefined,

    },
    include: { tags: { include: { tag: true } } },
  })
  return toListItem(event)
}
export async function deleteEvent(userId: number, id: number) {
  // 同样先鉴权。少了这步，任何人传一个 id 就能删别人的数据
  await findOwnedEvent(userId, id)
  // 关联的 event_tags 不用手动删：
  // schema 里 EventTag 的两个外键都配了 onDelete: Cascade，数据库会自动清
  await prisma.event.delete({ where: { id } })
}
// ── 日历上一格的形状。比 EventListItem 少很多字段，因为格子放不下
export type CalendarEvent = {
  id: number
  title: string
  // ★ 这里返回 ISO 字符串，不是 Date，也不是 'YYYY-MM-DD'。
  //   为什么不在这里直接算好"哪一天"：
  //   服务器可能跑在 UTC 时区的容器里，它算出来的"天"是 UTC 的天，
  //   和用户眼睛看到的那一天可能差一天（东八区 0~8 点的事件）。
  //   正确做法是原始时刻给前端，让前端用**用户本地时区**分组。
  happenedAt: string
  importance: number
  category: string | null
  // 第一个标签的颜色，用来在格子里画一个小色条。
  // 没有标签就是 null，前端用默认色
  color: string | null
}

// ── 按时间范围查事件，给日历用
// from / to 都是**必填**：日历永远知道自己在看哪个月，
// 不给范围就等于全表扫描，那是另一种事故
export async function listCalendar(userId: number, from: Date, to: Date) {
  const rows = await prisma.event.findMany({
    where: {
      userId,
      // gte / lte 是闭区间，两端都包含
      happenedAt: { gte: from, lte: to },
    },
    // 同一天内按时间先后排，格子里的事件顺序才稳定
    orderBy: { happenedAt: 'asc' },
    // ★ 硬上限：没有分页就必须有它。
    //   不加的话，有人传 from=1970&to=2099 会让数据库一次吐十几万行
    take: 500,
    select: {
      id: true,
      title: true,
      happenedAt: true,
      importance: true,
      category: true,
      // ★ 关系上也能 take：每个事件只取**第一个**标签
      //   日历上只画一个色点，取全部标签没有意义，还多传数据
      tags: {
        take: 1,
        select: { tag: { select: { color: true } } },
      },
    },
  })

  return {
    list: rows.map((e) => ({
      id: e.id,
      title: e.title,
      // Date → ISO 串。JSON 里没有 Date 类型，这一步迟早要做
      happenedAt: e.happenedAt.toISOString(),
      importance: e.importance,
      category: e.category,
      // 中间表结构不外泄：tags[0].tag.color → color
      color: e.tags[0]?.tag.color ?? null,
    })),
    // 让前端知道"有没有被 500 截断"。目前不做处理，但留着这个数
    total: rows.length,
  }
}