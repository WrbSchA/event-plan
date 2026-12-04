import { Router } from 'express'
import { z } from 'zod'
import * as planService from '../services/plans'
import { requireAuth } from '../middlewares/auth'

const router = Router()
// URL 上的空参数是空字符串，先洗成 undefined（和第六天同一个套路）
const emptyToUndefined = (v: unknown) => (v === '' || v === null ? undefined : v)
// ★ as const 不能省：
//   不加的话 TS 把数组推成 string[]，z.enum 收不到字面量类型，直接报错
const STATUSES = ['DOING', 'DONE', 'DROPPED'] as const
// z.enum 的第二个参数是错误消息（zod 4 统一用 { error: '...' }）
// 如果这一行报类型错误，说明你这一版 zod 的 z.enum 不接受第二个参数，
// 去掉它写成 z.enum(STATUSES) 即可，只是报错会变成英文，不影响功能
const statusSchema = z.enum(STATUSES, { error: '状态只能是 DOING / DONE / DROPPED' })
const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(50).default(10),
  // 「不筛」用 undefined 表达；status 一个 .default() 都不能有，
  // 否则"全部"这个标签页永远在筛某一个状态
  status: z.preprocess(emptyToUndefined, statusSchema.optional()),
})
// 日期只收 'YYYY-MM-DD'
// ★ 把"格式约定"变成"接口约束"：前端要是传了 ISO 长串，这里立刻 400，
//   而不是悄悄存进库、等你三天后发现日期全差了一天
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式应为 YYYY-MM-DD')

const createPlanSchema = z.object({
  title: z.string().trim().min(1, '目标不能为空').max(25, '目标最长 25 个字'),
  description: z.string().max(200, '描述最长 200 个字').optional().nullable(),

  // 开始日期可以不填：不填就由 service 落到"今天"（东八区的今天）
  startDate: z.preprocess(emptyToUndefined, dateString.optional()),
  // ★ 截止日期必填。这里不再 .optional()，也不走 emptyToUndefined ——
  //   传空字符串会被 regex 拒掉，正好把"没填"和"填错了"都挡在门外
  dueDate: z
    .string({ error: '请选择截止日期' })
    .regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式应为 YYYY-MM-DD'),

  // 不传就默认「进行中」，和数据库的 @default(DOING) 保持一致
  status: statusSchema.default('DOING'),

  // 步骤：只收内容字符串，顺序就是数组顺序
  // max(20) 是防呆——接口是公开边界，不能假设调用方讲道理
  steps: z
    .array(z.string().trim().min(1, '步骤不能为空').max(500, '步骤最长 500 个字'))
    .max(20, '最多 20 个步骤')
    .default([]),
})

// ── 路径参数 :id / :stepId 也是字符串，必须数字化
// 不转的话 Prisma 会收到 "12"，MySQL 做隐式转换，
// 传 "abc" 会变成 0，然后你查到"不存在"，误以为是权限问题
const idSchema = z.coerce.number().int().positive()

// ── 编辑计划 ★ 一个 .default() 都不能有，也不能出现 steps
// 为什么不用 createPlanSchema.partial()：
//   ① .partial() 不会去掉 .default()
//      status 的 .default('DOING') 会让"只改标题"把状态重置成进行中
//   ② steps 字段要是留下来，改标题就可能顺手把步骤清空
const updatePlanSchema = z.object({
  title: z.string().trim().min(1, '目标不能为空').max(25, '目标最长 25 个字').optional(),
  description: z.string().max(200, '描述最长 200 个字').optional().nullable(),

  // ★ 三态：undefined 不改 / null 清空 / 字符串 改
  //   这里不能用 emptyToUndefined 洗，那样"清空日期"就变成了"不改日期"，
  //   用户点了日期框的叉、保存后发现日期还在，而且没有任何报错
  startDate: z.union([dateString, z.null()]).optional(),
  dueDate: z.union([dateString, z.null()]).optional(),

  status: statusSchema.optional(),
})

// ── 勾选一步：只收一个布尔值
const toggleStepSchema = z.object({
  isDone: z.boolean(),
})

// ── 加一步：只收内容，sortOrder 由后端算
const addStepSchema = z.object({
  content: z.string().trim().min(1, '步骤不能为空').max(500, '步骤最长 500 个字'),
})

router.get('/', requireAuth, async (req, res) => {
  const query = listQuerySchema.parse(req.query)
  const data = await planService.listPlans(req.userId!, query)
  // ★ 少了这一行，handler 就"跑完了但什么也不回"
  //   Express 不会替你兜底，连接会一直挂着，客户端表现为超时（0 bytes received）
  res.json(data)
})
router.post('/', requireAuth, async (req, res) => {
  const input = createPlanSchema.parse(req.body)
  const plan = await planService.createPlan(req.userId!, input)
  res.status(201).json({ plan })
})
// 读详情：把完整步骤一起返回，前端不用再发一次请求
router.get('/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const plan = await planService.getPlan(req.userId!, id)
  res.json({ plan })
})
// 改计划本身。PATCH 不是 PUT：
//   PUT 语义是"用我传的完整对象替换掉原资源"（没传的字段会被清空）
//   PATCH 是"只改我传的字段"——我们的表单可能只改一个标题，PATCH 才对
router.patch('/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const input = updatePlanSchema.parse(req.body)
  const plan = await planService.updatePlan(req.userId!, id, input)
  res.json({ plan })
})
// 删除。204 = 成功但没有响应体，前端不用解析 JSON
router.delete('/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  await planService.deletePlan(req.userId!, id)
  res.status(204).end()
})
// 加一步。加到集合里，所以是 POST，成功返回 201
router.post('/:id/steps', requireAuth, async (req, res) => {
  const planId = idSchema.parse(req.params.id)
  const input = addStepSchema.parse(req.body)
  await planService.addStep(req.userId!, planId, input.content)
  // 加完返回完整详情：因为加步骤可能把 DONE 改回 DOING，
  // 前端需要知道最新的 status / stepCount / doneCount
  const plan = await planService.getPlan(req.userId!, planId)
  res.status(201).json({ plan })
})
// 勾选 / 取消一步 ★ 今天的主角
// ★ 路径里两个 id：planId 和 stepId。
//   两个都必须进 SQL 的 WHERE，否则可以拿自己的计划 id 去改别人的步骤
router.patch('/:id/steps/:stepId', requireAuth, async (req, res) => {
  const planId = idSchema.parse(req.params.id)
  const stepId = idSchema.parse(req.params.stepId)
  const input = toggleStepSchema.parse(req.body)
  const plan = await planService.setStepDone(req.userId!, planId, stepId, input.isDone)
  res.json({ plan })
})

// ── 整单完成 / 整单撤销
// 和勾一步分开两条路径：一个是"改一个子项"，一个是"改整张单"，
// 混成一条就得在 body 里判断"这次是改谁"，接口会变得难读
const completePlanSchema = z.object({
  done: z.boolean(),
})

router.patch('/:id/complete', requireAuth, async (req, res) => {
  const planId = idSchema.parse(req.params.id)
  const input = completePlanSchema.parse(req.body)
  // 返回完整详情：一次动作改了所有步骤 + 计划状态 + 完成日期，
  // 前端拿这一次的响应就能把整页刷新，不用再补一次 GET
  const plan = await planService.setPlanDone(req.userId!, planId, input.done)
  res.json({ plan })
})


export default router