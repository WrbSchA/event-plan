// PlanStatus 是 Prisma 生成的枚举类型：'DOING' | 'DONE' | 'DROPPED'
import { Prisma, PlanStatus } from '@prisma/client'
import { prisma } from '../lib/prisma'

// ── 返回给前端的形状
// 注意两个日期是 string | null，不是 Date
// 这是刻意的：接口层不传 Date，避免时区参与运算
export type PlanListItem = {
  id: number
  title: string
  description: string | null
  startDate: string | null      // 'YYYY-MM-DD'
  dueDate: string | null        // 'YYYY-MM-DD'
  status: PlanStatus
  stepCount: number             // 一共几步
  doneCount: number             // 完成了几步
  createdAt: string             // ISO，带时分秒
}

// ── 数据库查出来的形状，只喂给 toListItem
type PlanRow = {
  id: number
  title: string
  description: string | null
  startDate: Date | null
  dueDate: Date | null
  status: PlanStatus
  createdAt: Date
  // 注意这里只查了 isDone，所以类型里也只有 isDone
  steps: { isDone: boolean }[]
}
// Date → 'YYYY-MM-DD'
// 为什么 slice(0,10) 就够：DATE 列读出来一定是 UTC 零点，
// toISOString() 的前 10 位就是那一天，不需要再算时区
function toDateString(d: Date | null): string | null {
  return d ? d.toISOString().slice(0, 10) : null
}
// 'YYYY-MM-DD' → Date
// ★ 显式写 T00:00:00.000Z，不要依赖 new Date('2026-11-11') 的解析规则。
//   两者结果一样（都是 UTC 零点），但写出来读代码的人不用去查规范
function toDbDate(s: string | null | undefined): Date | null {
  return s ? new Date(`${s}T00:00:00.000Z`) : null
}
// 转换为返回前端的形状
function toListItem(p: PlanRow): PlanListItem {
  return {
    id: p.id,
    title: p.title,
    description: p.description,
    startDate: toDateString(p.startDate),
    dueDate: toDateString(p.dueDate),
    status: p.status,
    // 列表卡片要显示「3/5」，所以在这里算好给前端
    // 让前端数数组长度也行，但接口给"算好的结果"更省事，也不容易两边算法不一致
    stepCount: p.steps.length,
    doneCount: p.steps.filter((s) => s.isDone).length,
    createdAt: p.createdAt.toISOString(),
  }
}
// ── 查询计划列表的筛选条件
export type ListPlanFilters = {
  status?: PlanStatus
}
// 和第六天事件列表一模一样的套路：条件按需挂，不要常驻挂载
// 只挂 status 一个，所以这里看起来很短——但结构要照抄，明天加筛选才有地方放
function buildWhere(userId: number, f: ListPlanFilters): Prisma.PlanWhereInput {
  const where: Prisma.PlanWhereInput = { userId }
  if (f.status) {
    where.status = f.status
  }
  return where
}
export async function listPlans(
  userId: number,
  // 交叉类型
  params: { page: number; size: number } & ListPlanFilters,
) {
  // count 和 findMany 必须用同一个 where，否则「共 8 条」和列表对不上
  const where = buildWhere(userId, params)
  // 并发两个查询
  const [rows, total] = await Promise.all([
    prisma.plan.findMany({
      where,
      // 和事件列表同样的理由：加 id 做第二排序键
      // 否则同一时刻创建的几条计划，每次查询顺序可能不同
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (params.page - 1) * params.size,
      take: params.size,
      // 只取 isDone 一个字段：列表只需要「3/5」，不需要每个步骤的内容
      include: { steps: { select: { isDone: true } } },
    }),
    prisma.plan.count({ where }),
  ])
  return {
    list: rows.map(toListItem),
    total,
    page: params.page,
    size: params.size,
  }
}
// ── 创建
export type CreatePlanInput = {
  title: string
  description?: string | null
  startDate?: string | null   // 'YYYY-MM-DD'
  dueDate?: string | null
  status: PlanStatus
  // 前端只传"每个步骤的内容"，顺序就是数组顺序
  // sortOrder 由后端按下标生成——不让前端传，避免"传了重复值/乱序"
  steps: string[]
}
export async function createPlan(userId: number, input: CreatePlanInput) {
  const plan = await prisma.plan.create({
    data: {
      // userId 永远来自登录态，永不从 body 取
      userId,
      title: input.title,
      description: input.description ?? null,
      startDate: toDbDate(input.startDate),
      dueDate: toDbDate(input.dueDate),
      status: input.status,

      // ★ 嵌套写入：Prisma 先插 plans，再插 plan_steps，整个过程一个事务
      //   中间任何一条失败 → 计划也不会留下（不会出现"计划建了但步骤没了"）
      // ★ 空数组要传 undefined：
      //   steps: { create: [] } 会报错（create 不接受空数组）
      //   undefined 才是"这段不执行"
      steps: input.steps.length
        ? {
          create: input.steps.map((content, i) => ({
            content,
            // 顺序用下标，0,1,2...
            // 不用前端传的 sortOrder：传重了会导致顺序不稳定，
            // 而且这个值本来就该由"数组顺序"唯一决定
            sortOrder: i,
          })),
        }
        : undefined,
    },
    // 建完立刻把关联查回来，才能直接 toListItem
    include: { steps: { select: { isDone: true } } },
  })

  return toListItem(plan)
}