// 计划路由：目标、步骤与完成状态
import { Router } from 'express'
import { z } from 'zod'
import * as planService from '../services/plans'
import { requireAuth } from '../middlewares/auth'

const router = Router()
// 空字符串转 undefined
const emptyToUndefined = (v: unknown) => (v === '' || v === null ? undefined : v)
// 状态字面量
const STATUSES = ['DOING', 'DONE', 'DROPPED'] as const
// 状态枚举校验
const statusSchema = z.enum(STATUSES, { error: '状态只能是 DOING / DONE / DROPPED' })
const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(50).default(10),
  // 状态筛选可选
  status: z.preprocess(emptyToUndefined, statusSchema.optional()),
})
// 日期格式校验
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式应为 YYYY-MM-DD')

const createPlanSchema = z.object({
  title: z.string().trim().min(1, '目标不能为空').max(25, '目标最长 25 个字'),
  description: z.string().max(200, '描述最长 200 个字').optional().nullable(),

  // 开始日期可选
  startDate: z.preprocess(emptyToUndefined, dateString.optional()),
  // 截止日期必填
  dueDate: z
    .string({ error: '请选择截止日期' })
    .regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式应为 YYYY-MM-DD'),

  // 默认进行中
  status: statusSchema.default('DOING'),

  // 步骤列表，最多 20 条
  steps: z
    .array(z.string().trim().min(1, '步骤不能为空').max(500, '步骤最长 500 个字'))
    .max(20, '最多 20 个步骤')
    .default([]),
})

// 路径 id 校验
const idSchema = z.coerce.number().int().positive()

// 编辑计划参数
const updatePlanSchema = z.object({
  title: z.string().trim().min(1, '目标不能为空').max(25, '目标最长 25 个字').optional(),
  description: z.string().max(200, '描述最长 200 个字').optional().nullable(),

  // 日期三态处理
  startDate: z.union([dateString, z.null()]).optional(),
  dueDate: z.union([dateString, z.null()]).optional(),

  status: statusSchema.optional(),
})

// 勾选步骤参数
const toggleStepSchema = z.object({
  isDone: z.boolean(),
})

// 添加步骤参数
const addStepSchema = z.object({
  content: z.string().trim().min(1, '步骤不能为空').max(500, '步骤最长 500 个字'),
})

// 列出当前用户的计划
router.get('/', requireAuth, async (req, res) => {
  const query = listQuerySchema.parse(req.query)
  const data = await planService.listPlans(req.userId!, query)
  res.json(data)
})
// 新建计划
router.post('/', requireAuth, async (req, res) => {
  const input = createPlanSchema.parse(req.body)
  const plan = await planService.createPlan(req.userId!, input)
  res.status(201).json({ plan })
})
// 读取计划详情
router.get('/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const plan = await planService.getPlan(req.userId!, id)
  res.json({ plan })
})
// 局部修改计划
router.patch('/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const input = updatePlanSchema.parse(req.body)
  const plan = await planService.updatePlan(req.userId!, id, input)
  res.json({ plan })
})
// 删除计划
router.delete('/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  await planService.deletePlan(req.userId!, id)
  res.status(204).end()
})
// 添加一个步骤
router.post('/:id/steps', requireAuth, async (req, res) => {
  const planId = idSchema.parse(req.params.id)
  const input = addStepSchema.parse(req.body)
  await planService.addStep(req.userId!, planId, input.content)
  // 返回最新详情
  const plan = await planService.getPlan(req.userId!, planId)
  res.status(201).json({ plan })
})
// 勾选或取消一步
router.patch('/:id/steps/:stepId', requireAuth, async (req, res) => {
  const planId = idSchema.parse(req.params.id)
  const stepId = idSchema.parse(req.params.stepId)
  const input = toggleStepSchema.parse(req.body)
  const plan = await planService.setStepDone(req.userId!, planId, stepId, input.isDone)
  res.json({ plan })
})

// 整单完成或撤销
const completePlanSchema = z.object({
  done: z.boolean(),
})

router.patch('/:id/complete', requireAuth, async (req, res) => {
  const planId = idSchema.parse(req.params.id)
  const input = completePlanSchema.parse(req.body)
  // 返回最新详情
  const plan = await planService.setPlanDone(req.userId!, planId, input.done)
  res.json({ plan })
})


export default router