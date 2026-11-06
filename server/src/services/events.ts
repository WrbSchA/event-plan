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

export async function listEvents(
  userId: number,
  params: { page: number; size: number },
) {
  const where = { userId }

  const [rows, total] = await Promise.all([
    prisma.event.findMany({
      where,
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
