// PlanStatus 是 Prisma 生成的枚举类型：'DOING' | 'DONE' | 'DROPPED'
import { Prisma, PlanStatus } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { AppError } from '../errors'
// 东八区的今天。开始日期留空时用它兜底
import { todayInChina } from '../lib/today'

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
  doneAt: string | null         // 完成日期 'YYYY-MM-DD'；未完成是 null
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
  doneAt: Date | null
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

// ── 三态转换：PATCH 专用，和上面的 toDbDate 不是一回事
// 上面那个只有两态（有值 / null），给 POST 用的：
//   用户没填日期 → null → 存 NULL，正确
// 这个有三态，给 PATCH 用的：
//   undefined = 这个字段前端没传，表示"我没动它" → Prisma 会跳过，不写进 UPDATE
//   null      = 前端明确传了 null，表示"把它清空" → SET start_date = NULL
//   'YYYY-MM-DD' = 改成这一天
// ★ 把 undefined 和 null 混为一谈，症状是"点了日期框的叉，保存后日期还在"，
//   而且完全不报错——因为后端认为你根本没提交这个字段
function toDbDateOrUndefined(s: string | null | undefined): Date | null | undefined {
  if (s === undefined) return undefined
  if (s === null) return null
  return new Date(`${s}T00:00:00.000Z`)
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
    doneAt: toDateString(p.doneAt),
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
  // ★ 开始日期不填时落成"今天"。
  //   用东八区的今天，不用 new Date()：服务器的时区可能是 UTC，
  //   那样晚上 8 点建的计划会被记成"昨天开始"
  const startDate = input.startDate ?? todayInChina()

  const plan = await prisma.plan.create({
    data: {
      // userId 永远来自登录态，永不从 body 取
      userId,
      title: input.title,
      description: input.description ?? null,
      startDate: toDbDate(startDate),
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
// ══════════════════════════════════════════════════════
// 以下是第八天新增：单条计划的读 / 改 / 删，以及步骤操作
// ══════════════════════════════════════════════════════

// ── 详情里的一步。
// 和列表用的 PlanRow['steps']（只有 isDone）不同，详情要完整内容
export type PlanStepItem = {
  id: number
  content: string
  isDone: boolean
  // 打勾那天，没勾是 null。详情里显示在每步右侧，和回顾页同一个口径
  doneAt: string | null
  sortOrder: number
}

// ── 详情 = 列表项的全部字段 + 完整步骤数组
// 用 extends 而不是重写一遍：列表和详情将来加字段不会两边不一致
export type PlanDetail = PlanListItem & {
  steps: PlanStepItem[]
}

// ── 私有：确认这个计划属于这个用户，否则 404
// 「私有」= 不 export，只有本文件能用。
// updatePlan / setStepDone / addStep 三个写操作都先调它——
// 如果每处各写一遍 findFirst + 判 userId，迟早会漏一个，
// 而漏掉的那个就是"任何人传个 id 就能改别人的计划"。
// （deletePlan 是例外：它用 deleteMany 把 id 和 userId 写在同一个 where 里，
//   一条语句同时完成"判断归属"和"删除"，不需要再查一次）
async function assertOwnPlan(userId: number, planId: number) {
  const plan = await prisma.plan.findFirst({
    // ★ 一条 SQL 同时做"过滤"和"鉴权"：
    //   id 对但 userId 不匹配 → 查不到 → 当成不存在
    where: { id: planId, userId },
    // 归属、当前状态、完成日期：后面要据此决定 doneAt 怎么写
    select: { id: true, status: true, doneAt: true },
  })
  if (!plan) {
    // 404 而不是 403：403 等于告诉对方"这条存在，只是不是你的"
    throw new AppError(404, '计划不存在', 'PLAN_NOT_FOUND')
  }
  return plan
}

// ── 读一条详情（带完整步骤）
export async function getPlan(userId: number, id: number): Promise<PlanDetail> {
  const plan = await prisma.plan.findFirst({
    where: { id, userId },
    include: {
      steps: {
        // 详情要显示内容 + 打勾日期，所以这里 select 五个字段（列表只取 isDone）
        select: { id: true, content: true, isDone: true, doneAt: true, sortOrder: true },
        // ★ 必须按 sortOrder 排：数据库不保证返回顺序
        //   不写这一行，步骤顺序可能和你创建时不一样，而且每次刷新可能都不同
        orderBy: { sortOrder: 'asc' },
      },
    },
  })
  if (!plan) {
    throw new AppError(404, '计划不存在', 'PLAN_NOT_FOUND')
  }
  // toListItem 只吃 steps 的 isDone，而这里 steps 有更多字段——结构兼容，直接传
  // 只有 doneAt 要转：数据库给 Date，接口一律传 'YYYY-MM-DD' 字符串
  return {
    ...toListItem(plan),
    steps: plan.steps.map((s) => ({ ...s, doneAt: toDateString(s.doneAt) })),
  }
}

// ── 编辑计划本身（不含步骤）
export type UpdatePlanInput = {
  title?: string
  description?: string | null
  startDate?: string | null
  dueDate?: string | null
  status?: PlanStatus
}

export async function updatePlan(userId: number, id: number, input: UpdatePlanInput) {
  await assertOwnPlan(userId, id)

  const plan = await prisma.plan.update({
    where: { id },
    data: {
      // ★ 这里每个字段都直接传，看起来"没做判断"，
      //   其实 Prisma 在替我们判断：
      //   undefined → 这个字段不进 UPDATE（= 不改）
      //   null      → SET xxx = NULL（= 清空）
      // 正因为有这条规则，PATCH 才能写得这么短
      title: input.title,
      description: input.description,
      startDate: toDbDateOrUndefined(input.startDate),
      dueDate: toDbDateOrUndefined(input.dueDate),
      status: input.status,
    },
    // 改完把步骤统计带回来，前端不用再发一次请求
    include: { steps: { select: { isDone: true } } },
  })
  return toListItem(plan)
}

// ── 删除
export async function deletePlan(userId: number, id: number) {
  // 用 deleteMany 而不是 delete：
  //   delete 的 where 只能是唯一键（{ id }），没法加 userId 条件
  //   deleteMany 的 where 可以，返回值带 count，正好用来判断"到底删掉了没有"
  const r = await prisma.plan.deleteMany({ where: { id, userId } })
  if (r.count === 0) {
    throw new AppError(404, '计划不存在', 'PLAN_NOT_FOUND')
  }
  // ★ 不用手动删 plan_steps：
  //   schema 里写了 @relation(..., onDelete: Cascade)，
  //   删 plans 那一行时，MySQL 外键会自动删掉关联的 plan_steps
}

// ── 勾选 / 取消一步。这是今天的核心
export async function setStepDone(
  userId: number,
  planId: number,
  stepId: number,
  isDone: boolean,
): Promise<PlanDetail> {
  // 第一层归属：这个计划是不是我的
  const plan = await assertOwnPlan(userId, planId)

  // ★ 事务：改步骤 + 可能改计划状态，两件事要么都成，要么都不成
  //   不包事务的话，极端情况下会出现"步骤全勾了，但状态还是进行中"
  //   下次刷新才补上，用户会以为自己点漏了
  return prisma.$transaction(async (tx) => {
    // 第二层归属：这一步属不属于这个计划
    // ★ 必须用 updateMany：
    //   planStep.update 的 where 只接受唯一键（{ id }），加不了 planId
    //   只按 id 找，就能改到别人计划里的步骤（把 planId 换成自己的就行）
    const r = await tx.planStep.updateMany({
      where: { id: stepId, planId },
      // doneAt 跟着 isDone 一起走：
      //   勾上 → 记今天（东八区，和"开始日期默认今天"同一个口径）
      //   取消 → 清空，避免"取消再勾回来"还留着第一次的日期
      data: { isDone, doneAt: isDone ? toDbDate(todayInChina()) : null },
    })
    if (r.count === 0) {
      throw new AppError(404, '这一步不存在', 'STEP_NOT_FOUND')
    }

    // 重新数一遍现在的完成情况（改完之后的状态）
    const steps = await tx.planStep.findMany({
      where: { planId },
      select: { isDone: true },
    })

    // ★ 空计划不能算"全部完成"：JS 里 [].every(...) 返回 true
    //   少了 length 判断，一个没有任何步骤的计划会被自动标成「已完成」
    const allDone = steps.length > 0 && steps.every((s) => s.isDone)

    // 决定新状态
    let nextStatus = plan.status
    let nextDoneAt = plan.doneAt
    if (plan.status !== 'DROPPED') {
      // ★ DROPPED 完全不动：用户标了"放弃"，自动化不该替他反悔
      if (allDone) {
        nextStatus = 'DONE'
        // 第一次全部完成那天记下来。
        // 已经有值的保留 —— 否则"取消一步再勾回来"会把完成日期改成今天
        if (!nextDoneAt) nextDoneAt = toDbDate(todayInChina())
      } else if (plan.status === 'DONE') {
        // 只从 DONE 退回 DOING。
        // 当前是 DOING 的话本来就该是 DOING，不用写
        nextStatus = 'DOING'
        // 退回进行中就不再是"完成过"，日期一起清掉，
        // 否则回顾里的"本月完成 N 个"会一直挂着这个计划
        nextDoneAt = null
      }
    }

    // 状态或日期有一个变了就要写。只比状态的话，
    // "已完成 → 取消一步 → 再勾回来"这一圈会漏掉日期的更新
    if (nextStatus !== plan.status || (nextDoneAt?.getTime() ?? 0) !== (plan.doneAt?.getTime() ?? 0)) {
      await tx.plan.update({
        where: { id: planId },
        data: { status: nextStatus, doneAt: nextDoneAt },
      })
    }

    // 把改完之后的完整详情返回去。
    // 前端需要知道"状态有没有被联动改掉"，只返回 step 的话它拿不到这个信息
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

// ── 勾选 / 取消整个计划
//
// 为什么单独一个接口，而不是前端把每个步骤循环调 setStepDone：
//   ① 5 步就是 5 个请求，中间任何一次失败，状态会停在"勾了一半"
//   ② 每一步都会各自重算一次计划状态和 doneAt，最后写入什么取决于请求顺序
//   ③ 一次事务里 updateMany + 一次 plan.update，语义就是"整单完成/整单撤销"
export async function setPlanDone(
  userId: number,
  planId: number,
  done: boolean,
): Promise<PlanDetail> {
  const plan = await assertOwnPlan(userId, planId)

  return prisma.$transaction(async (tx) => {
    const day = done ? toDbDate(todayInChina()) : null

    // ★ 放弃的计划不动：用户已经明确终止了它，
    //   整单勾选不该把它"复活"成已完成，也不该让回顾里多一个完成数
    if (plan.status !== 'DROPPED') {
      await tx.planStep.updateMany({
        where: { planId },
        // 所有步骤共用同一天：这是一次批量动作，
        // 不能让 5 步各自拿一次 todayInChina()（跨零点会分裂成两天）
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

// ── 加一步
export async function addStep(userId: number, planId: number, content: string) {
  // 归属校验：不返回 plan 的时候可以不接
  await assertOwnPlan(userId, planId)

  // 算出这一行该排第几
  const last = await prisma.planStep.findFirst({
    where: { planId },
    orderBy: { sortOrder: 'desc' },
    select: { sortOrder: true },
  })
  // ★ 用"当前最大值 + 1"，不是"步骤总数"
  //   假设现有 3 步（0/1/2），删掉中间那步后剩 2 步，
  //   这时用 count 会算出 sortOrder = 2，和原来最后那步撞车，顺序就乱了
  const sortOrder = (last?.sortOrder ?? -1) + 1

  // ★ 数组形式的 $transaction：两个操作要么都成功，要么都回滚
  const [step] = await prisma.$transaction([
    prisma.planStep.create({
      data: { planId, content, sortOrder },
    }),
    // 往「已完成」的计划里加步骤，它就不再"全部完成"了。
    // 不改的话界面会自相矛盾：状态写着「已完成」，进度却是 3/4
    // where 里带 status: 'DONE'，是为了让"不是 DONE 的计划"这一句天然不匹配，
    // 不用先查一次再判断
    prisma.plan.updateMany({
      where: { id: planId, status: 'DONE' },
      data: { status: 'DOING' },
    }),
  ])
  return step
}