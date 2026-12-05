// 计划：列表、创建与步骤操作
import { Prisma, PlanStatus } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { AppError } from '../errors'
// 东八区的今天
import { todayInChina } from '../lib/today'

// 返回给前端的计划形状
export type PlanListItem = {
  id: number
  title: string
  description: string | null
  startDate: string | null      // 'YYYY-MM-DD'
  dueDate: string | null        // 'YYYY-MM-DD'
  status: PlanStatus
  doneAt: string | null         // 完成日期，可为空
  stepCount: number             // 总步数
  doneCount: number             // 已完成步数
  createdAt: string             // ISO 时间串
}

// 数据库行，仅给 toListItem
type PlanRow = {
  id: number
  title: string
  description: string | null
  startDate: Date | null
  dueDate: Date | null
  status: PlanStatus
  doneAt: Date | null
  createdAt: Date
  // 只查了 isDone
  steps: { isDone: boolean }[]
}
// Date 转 YYYY-MM-DD
function toDateString(d: Date | null): string | null {
  return d ? d.toISOString().slice(0, 10) : null
}
// 字符串转数据库日期
function toDbDate(s: string | null | undefined): Date | null {
  return s ? new Date(`${s}T00:00:00.000Z`) : null
}

// PATCH 用三态：undefined 跳过、null 清空
function toDbDateOrUndefined(s: string | null | undefined): Date | null | undefined {
  if (s === undefined) return undefined
  if (s === null) return null
  return new Date(`${s}T00:00:00.000Z`)
}

// 转成出参
function toListItem(p: PlanRow): PlanListItem {
  return {
    id: p.id,
    title: p.title,
    description: p.description,
    startDate: toDateString(p.startDate),
    dueDate: toDateString(p.dueDate),
    status: p.status,
    doneAt: toDateString(p.doneAt),
    // 列表显示 3/5，这里算好
    stepCount: p.steps.length,
    doneCount: p.steps.filter((s) => s.isDone).length,
    createdAt: p.createdAt.toISOString(),
  }
}
// 列表筛选条件
export type ListPlanFilters = {
  status?: PlanStatus
}
// 条件按需挂载
function buildWhere(userId: number, f: ListPlanFilters): Prisma.PlanWhereInput {
  const where: Prisma.PlanWhereInput = { userId }
  if (f.status) {
    where.status = f.status
  }
  return where
}
// 列表，带筛选与分页
export async function listPlans(
  userId: number,
  // 分页与筛选合并
  params: { page: number; size: number } & ListPlanFilters,
) {
  // count 与 findMany 共用 where
  const where = buildWhere(userId, params)
  // 两个查询并行
  const [rows, total] = await Promise.all([
    prisma.plan.findMany({
      where,
      // 加 id 兜底，顺序稳定
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (params.page - 1) * params.size,
      take: params.size,
      // 只取 isDone 统计进度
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
// 创建
export type CreatePlanInput = {
  title: string
  description?: string | null
  startDate?: string | null   // 'YYYY-MM-DD'
  dueDate?: string | null
  status: PlanStatus
  // 步骤顺序由下标决定
  steps: string[]
}
// 新建计划并写入步骤
export async function createPlan(userId: number, input: CreatePlanInput) {
  // 开始日期默认今天
  const startDate = input.startDate ?? todayInChina()

  const plan = await prisma.plan.create({
    data: {
      // userId 只从登录态取
      userId,
      title: input.title,
      description: input.description ?? null,
      startDate: toDbDate(startDate),
      dueDate: toDbDate(input.dueDate),
      status: input.status,

      // 嵌套写入，同一事务
      steps: input.steps.length
        ? {
          create: input.steps.map((content, i) => ({
            content,
            // 顺序用下标生成
            sortOrder: i,
          })),
        }
        : undefined,
    },
    // 查回关联步骤
    include: { steps: { select: { isDone: true } } },
  })

  return toListItem(plan)
}
// 单条计划的读改删与步骤操作

// 详情里的一步
export type PlanStepItem = {
  id: number
  content: string
  isDone: boolean
  // 打勾日期，未勾为空
  doneAt: string | null
  sortOrder: number
}

// 详情 = 列表字段 + 完整步骤
export type PlanDetail = PlanListItem & {
  steps: PlanStepItem[]
}

// 校验计划归属，不属于则 404
async function assertOwnPlan(userId: number, planId: number) {
  const plan = await prisma.plan.findFirst({
    // 一条 SQL 同时过滤和鉴权
    where: { id: planId, userId },
    // 状态和完成日期用于联动
    select: { id: true, status: true, doneAt: true },
  })
  if (!plan) {
    // 不暴露是否存在
    throw new AppError(404, '计划不存在', 'PLAN_NOT_FOUND')
  }
  return plan
}

// 读一条详情
export async function getPlan(userId: number, id: number): Promise<PlanDetail> {
  const plan = await prisma.plan.findFirst({
    where: { id, userId },
    include: {
      steps: {
        // 详情取全部步骤字段
        select: { id: true, content: true, isDone: true, doneAt: true, sortOrder: true },
        // 步骤按 sortOrder 排序
        orderBy: { sortOrder: 'asc' },
      },
    },
  })
  if (!plan) {
    throw new AppError(404, '计划不存在', 'PLAN_NOT_FOUND')
  }
  // 转成出参，doneAt 转字符串
  return {
    ...toListItem(plan),
    steps: plan.steps.map((s) => ({ ...s, doneAt: toDateString(s.doneAt) })),
  }
}

// 编辑计划本身
export type UpdatePlanInput = {
  title?: string
  description?: string | null
  startDate?: string | null
  dueDate?: string | null
  status?: PlanStatus
}

// 更新计划
export async function updatePlan(userId: number, id: number, input: UpdatePlanInput) {
  await assertOwnPlan(userId, id)

  const plan = await prisma.plan.update({
    where: { id },
    data: {
      // undefined 跳过、null 清空
      title: input.title,
      description: input.description,
      startDate: toDbDateOrUndefined(input.startDate),
      dueDate: toDbDateOrUndefined(input.dueDate),
      status: input.status,
    },
    // 带回步骤统计
    include: { steps: { select: { isDone: true } } },
  })
  return toListItem(plan)
}

// 删除
export async function deletePlan(userId: number, id: number) {
  // deleteMany 才能带上 userId
  const r = await prisma.plan.deleteMany({ where: { id, userId } })
  if (r.count === 0) {
    throw new AppError(404, '计划不存在', 'PLAN_NOT_FOUND')
  }
  // 级联删除步骤，无需手写
}

// 勾选或取消一步
export async function setStepDone(
  userId: number,
  planId: number,
  stepId: number,
  isDone: boolean,
): Promise<PlanDetail> {
  // 先校验计划归属
  const plan = await assertOwnPlan(userId, planId)

  // 事务内同步步骤与状态
  return prisma.$transaction(async (tx) => {
    // 再校验步骤归属
    const r = await tx.planStep.updateMany({
      where: { id: stepId, planId },
      // doneAt 跟随勾选状态
      data: { isDone, doneAt: isDone ? toDbDate(todayInChina()) : null },
    })
    if (r.count === 0) {
      throw new AppError(404, '这一步不存在', 'STEP_NOT_FOUND')
    }

    // 重新统计完成情况
    const steps = await tx.planStep.findMany({
      where: { planId },
      select: { isDone: true },
    })

    // 空计划不算全部完成
    const allDone = steps.length > 0 && steps.every((s) => s.isDone)

    // 计算新状态
    let nextStatus = plan.status
    let nextDoneAt = plan.doneAt
    if (plan.status !== 'DROPPED') {
      // 放弃的计划不自动改
      if (allDone) {
        nextStatus = 'DONE'
        // 完成日期只记第一次
        if (!nextDoneAt) nextDoneAt = toDbDate(todayInChina())
      } else if (plan.status === 'DONE') {
        // 从已完成退回进行中
        nextStatus = 'DOING'
        // 退回时清掉完成日期
        nextDoneAt = null
      }
    }

    // 状态或日期变了才写
    if (nextStatus !== plan.status || (nextDoneAt?.getTime() ?? 0) !== (plan.doneAt?.getTime() ?? 0)) {
      await tx.plan.update({
        where: { id: planId },
        data: { status: nextStatus, doneAt: nextDoneAt },
      })
    }

    // 返回完整详情
    const full = await tx.plan.findUniqueOrThrow({
      where: { id: planId },
      include: {
        steps: {
          select: { id: true, content: true, isDone: true, doneAt: true, sortOrder: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
    })
    return {
      ...toListItem(full),
      steps: full.steps.map((s) => ({ ...s, doneAt: toDateString(s.doneAt) })),
    }
  })
}

// 勾选或取消整个计划
export async function setPlanDone(
  userId: number,
  planId: number,
  done: boolean,
): Promise<PlanDetail> {
  const plan = await assertOwnPlan(userId, planId)

  return prisma.$transaction(async (tx) => {
    const day = done ? toDbDate(todayInChina()) : null

    // 放弃的计划不动
    if (plan.status !== 'DROPPED') {
      await tx.planStep.updateMany({
        where: { planId },
        // 所有步骤共用同一天
        data: { isDone: done, doneAt: day },
      })

      await tx.plan.update({
        where: { id: planId },
        data: { status: done ? 'DONE' : 'DOING', doneAt: day },
      })
    }

    const full = await tx.plan.findUniqueOrThrow({
      where: { id: planId },
      include: {
        steps: {
          select: { id: true, content: true, isDone: true, doneAt: true, sortOrder: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
    })
    return {
      ...toListItem(full),
      steps: full.steps.map((s) => ({ ...s, doneAt: toDateString(s.doneAt) })),
    }
  })
}

// 加一步
export async function addStep(userId: number, planId: number, content: string) {
  // 先校验归属
  await assertOwnPlan(userId, planId)

  // 算出排序位置
  const last = await prisma.planStep.findFirst({
    where: { planId },
    orderBy: { sortOrder: 'desc' },
    select: { sortOrder: true },
  })
  // 用最大值加一，不用总数
  const sortOrder = (last?.sortOrder ?? -1) + 1

  // 数组事务，一起回滚
  const [step] = await prisma.$transaction([
    prisma.planStep.create({
      data: { planId, content, sortOrder },
    }),
    // 加步骤后已完成退回进行中
    prisma.plan.updateMany({
      where: { id: planId, status: 'DONE' },
      data: { status: 'DOING' },
    }),
  ])
  return step
}