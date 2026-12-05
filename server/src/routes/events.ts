// 事件路由：列表、日历、增删改查
import { Router } from 'express'
import { z } from 'zod'
import * as eventService from '../services/events'
import { requireAuth } from '../middlewares/auth'

const router = Router()

// 空字符串转 undefined
const emptyToUndefined = (v: unknown) => (v === '' || v === null ? undefined : v)

// 标签与心情枚举
const tagEnum = z.enum(['学习', '生活', '工作', '其他'])
const moodEnum = z.enum(['开心', '难过', '生气', '平静'])

// 日期只收 YYYY-MM-DD
const dateOnly = z
  .string({ error: '日期必须是 YYYY-MM-DD 格式' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, '日期必须是 YYYY-MM-DD 格式')
  .transform((s) => new Date(`${s}T00:00:00.000Z`))

// 时间只收 HH:mm
const timeOnly = z
  .string({ error: '时间必须是 HH:mm 格式' })
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, '时间必须是 HH:mm 格式')

// 列表查询参数
const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(50).default(10),

  // 筛选条件均可选
  keyword: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(100, '搜索词最长100个字').optional(),
  ),
  tag: z.preprocess(emptyToUndefined, tagEnum.optional()),
  from: z.preprocess(emptyToUndefined, dateOnly.optional()),
  to: z.preprocess(emptyToUndefined, dateOnly.optional()),
  importance: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number({ error: '重要度必须是数字' })
      .int('重要度必须是整数')
      .min(1, '重要度最小 1')
      .max(5, '重要度最大 5')
      .optional(),
  ),
})

// 创建时给默认值
const createEventSchema = z.object({
  title: z.string().trim().min(1, '请填写发生事件').max(25, '发生事件最长 25 个字'),
  content: z.string().max(1000, '详情最长 1000 个字').optional().nullable(),

  startDate: dateOnly,
  // 具体时间可选
  startTime: timeOnly.optional().nullable(),
  endDate: dateOnly.optional().nullable(),
  endTime: timeOnly.optional().nullable(),

  location: z.string().trim().min(1, '请填写发生地点').max(50, '地点最长 50 个字'),

  tag: tagEnum.default('学习'),
  mood: moodEnum.default('开心'),
  importance: z.number().int().min(1, '重要度最低 1').max(5, '重要度最高 5').default(3),
})

// 更新字段均可选
const updateEventSchema = z.object({
  title: z.string().trim().min(1, '请填写发生事件').max(25, '发生事件最长 25 个字').optional(),
  content: z.string().max(1000, '详情最长 1000 个字').optional().nullable(),
  startDate: dateOnly.optional(),
  startTime: timeOnly.optional().nullable(),
  endDate: dateOnly.optional().nullable(),
  endTime: timeOnly.optional().nullable(),
  location: z.string().trim().min(1, '请填写发生地点').max(50, '地点最长 50 个字').optional(),
  tag: tagEnum.optional(),
  mood: moodEnum.optional(),
  importance: z.number().int().min(1).max(5).optional(),
})

// 路径 id 校验
const idSchema = z.coerce.number().int().positive()

// 日历时间范围必填
const calendarQuerySchema = z.object({
  from: dateOnly,
  to: dateOnly,
})

// 新建事件
router.post('/', requireAuth, async (req, res) => {
  const input = createEventSchema.parse(req.body)
  const event = await eventService.createEvent(req.userId!, input)
  res.status(201).json({ event })
})

// 列出事件
router.get('/', requireAuth, async (req, res) => {
  const query = listQuerySchema.parse(req.query)
  const data = await eventService.listEvents(req.userId!, query)
  res.json(data)
})

// 往年的今天（须在 /:id 前）
router.get('/on-this-day', requireAuth, async (req, res) => {
  res.json(await eventService.getOnThisDay(req.userId!))
})
// 按日期范围查日历
router.get('/calendar', requireAuth, async (req, res) => {
  const q = calendarQuerySchema.parse(req.query)
  const data = await eventService.listCalendar(req.userId!, q.from, q.to)
  res.json(data)
})

// 读取一条事件
router.get('/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const event = await eventService.getEvent(req.userId!, id)
  res.json({ event })
})

// 局部修改一条
router.patch('/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const input = updateEventSchema.parse(req.body)
  const event = await eventService.updateEvent(req.userId!, id, input)
  res.json({ event })
})

// 删除一条事件
router.delete('/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  await eventService.deleteEvent(req.userId!, id)
  res.status(204).end()
})

export default router
