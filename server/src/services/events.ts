import { prisma } from '../lib/prisma'
// 返回给前端的形状
export type EventListItem = {
  id: number
  title: string
  content: string | null  // 数据库里这个字段可空，所以类型要带null
  happenedAt: Date
  category: string | null
  importance: number
  tags: { id: number; name: string; color: string }[]
}
//userId单独作为第一个参数，不塞进params，它不是用户可以随便传的参数，而是从登录态里取出来的，权限边界
export async function listEvents(
  userId: number,
  params: { page: number; size: number },
) {
  // 对象简写，等价于 { userId: userId }
  // 抽成变量的意义：下面 findMany 和 count 必须用同一个条件
  const where = { userId }
  // Promise.all 并发执行两个查询，返回的数组顺序和传入顺序一致
  // 串行写（await 两次）会白白多等一次往返
  const [rows, total] = await Promise.all([
    prisma.event.findMany({
      where,
      // 排序有两个键：先按发生时间倒序；时间相同的再按 id 倒序
      // ★ 第二个键不是可有可无的——只有 happenedAt 时，
      //   同一时刻的多条记录每次查询顺序可能不同，翻页会出现重复或漏项
      orderBy: [{ happenedAt: 'desc' }, { id: 'desc' }],
      // 第 1 页跳过 0 条，第 2 页跳过 size 条，第 3 页跳过 2*size 条
      skip: (params.page - 1) * params.size,
      // take 就是 LIMIT，skip 就是 OFFSET
      take: params.size,
      // 两跳关联：event →(一对多) event_tags →(多对一) tag
      // 所以是 include 里再套 include
      include: { tags: { include: { tag: true } } },
    }),
    // count 只关心条数，不取数据，开销比 findMany 小得多
    prisma.event.count({ where }),
  ])

  // map 把 Prisma 返回的原始结构「翻译」成上面定义的 EventListItem
  const list: EventListItem[] = rows.map((e) => ({
    id: e.id,
    title: e.title,
    content: e.content,
    happenedAt: e.happenedAt,
    category: e.category,
    importance: e.importance,
    // e.tags 的每一项是中间表记录，真正的标签在 t.tag 里
    // 前端不需要知道这层结构，所以在这里摊平掉
    tags: e.tags.map((t) => ({ id: t.tag.id, name: t.tag.name, color: t.tag.color })),
  }))

  // 把 page 和 size 原样带回，前端可以拿它校验"我请求的和拿到的是不是同一批"
  return { list, total, page: params.page, size: params.size }
}