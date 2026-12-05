// 每日计划路由
import { Router } from 'express'
import { z } from 'zod'
import * as dayPlanService from '../services/dayPlans'
import { requireAuth } from '../middlewares/auth'

const router = Router()

// 日期格式校验
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式应为 YYYY-MM-DD')

// 时间格式校验
const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, '时间格式应为 HH:mm（00:00 - 23:59）')

const itemSchema = z.object({
  startTime: timeSchema,
  endTime: timeSchema,
  content: z.string().trim().min(1, '计划内容不能为空').max(200, '计划内容最长 200 个字'),
  // 是否完成，可选
  isDone: z.boolean().optional()
})

const toggleItemSchema = z.object({
  // 是否完成，必填
  isDone: z.boolean()
})

// 整表替换参数
const saveSchema = z.object({
  items: z.array(itemSchema).max(30, '一天最多安排 30 条')
})

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(50).default(12)
})

const idSchema = z.coerce.number().int().positive()

// 列出当前用户的计划
router.get('/', requireAuth, async (req, res) => {
  const q = listQuerySchema.parse(req.query)
  const data = await dayPlanService.list(req.userId!, q.page, q.size)
  res.json(data)
})

// 勾选或取消某一行
router.patch('/items/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { isDone } = toggleItemSchema.parse(req.body)
  await dayPlanService.toggleItem(req.userId!, id, isDone)
  // 只返回结果标记
  res.json({ ok: true })
})

// 查询某天的整张表
router.get('/:date', requireAuth, async (req, res) => {
  const date = dateSchema.parse(req.params.date)
  const plan = await dayPlanService.getByDate(req.userId!, date)
  res.json({ plan })
})

// 整表替换保存
router.put('/:date', requireAuth, async (req, res) => {
  const date = dateSchema.parse(req.params.date)
  const input = saveSchema.parse(req.body)
  const plan = await dayPlanService.save(req.userId!, date, input.items)
  res.json({ plan })
})

// 删除整张表
router.delete('/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  await dayPlanService.remove(req.userId!, id)
  res.status(204).end()
})

export default router