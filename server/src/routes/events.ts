import { Router } from 'express'
import { z } from 'zod'
import * as eventService from '../services/events'
import { requireAuth } from '../middlewares/auth'

const router = Router()

// ─────────────────────────────────────────────────────────────
// 一、可复用的字段规则
// ─────────────────────────────────────────────────────────────

// URL 上的空参数会以空字符串出现（?keyword=&tag=&from=）。
// 直接 z.coerce 会得到"看起来合法、实际是垃圾"的值：
//   new Date('')  → Invalid Date → 400
// 所以先洗成 undefined，再走 .optional() 的逻辑
const emptyToUndefined = (v: unknown) => (v === '' || v === null ? undefined : v)

// 标签和心情都是"固定几个值"，用 z.enum 卡死。
// ★ 这是唯一的防线：数据库里存的是 VARCHAR，不卡的话
//   前端改一行代码就能塞进去一个谁都不认识的值
const tagEnum = z.enum(['学习', '生活', '工作', '其他'])
const moodEnum = z.enum(['开心', '难过', '生气', '平静'])

// 'YYYY-MM-DD' → 当天 UTC 零点的 Date
// ★ 为什么不用 z.coerce.date()：它连 '2026-11-26T13:00:00+08:00' 这种也收，
//   于是"日期"字段就悄悄带上了时分，前后端算出来的"哪一天"会不一致。
//   正则限死格式，再手动组装，语义就只有一种
const dateOnly = z
  .string({ error: '日期必须是 YYYY-MM-DD 格式' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, '日期必须是 YYYY-MM-DD 格式')
  .transform((s) => new Date(`${s}T00:00:00.000Z`))

// 'HH:mm'，24 小时制
const timeOnly = z
  .string({ error: '时间必须是 HH:mm 格式' })
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, '时间必须是 HH:mm 格式')

// ─────────────────────────────────────────────────────────────
// 二、列表的 query
// ─────────────────────────────────────────────────────────────

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(50).default(10),

  // ── 筛选条件。★ 一个 .default() 都不能有：
  //    加了默认值就等于"用户没选，系统也在按某个值筛"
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

// ─────────────────────────────────────────────────────────────
// 三、创建 / 更新的请求体
// ─────────────────────────────────────────────────────────────

// 只在创建时给默认值：tag / mood / importance。
// 这样即使前端漏传，也能落一条完整的数据，而不是 400
const createEventSchema = z.object({
  title: z.string().trim().min(1, '请填写发生事件').max(25, '发生事件最长 25 个字'),
  content: z.string().max(1000, '详情最长 1000 个字').optional().nullable(),

  startDate: dateOnly,
  // 具体时间是可选的：.optional().nullable() 才能同时接 undefined 和 null
  startTime: timeOnly.optional().nullable(),
  endDate: dateOnly.optional().nullable(),
  endTime: timeOnly.optional().nullable(),

  location: z.string().trim().min(1, '请填写发生地点').max(50, '地点最长 50 个字'),

  tag: tagEnum.default('学习'),
  mood: moodEnum.default('开心'),
  importance: z.number().int().min(1, '重要度最低 1').max(5, '重要度最高 5').default(3),
})

// PATCH：所有字段可选，★ 一个 .default() 都不能有。
// 加了 .default() 的后果：用户只改标题，重要度却被悄悄重置成 3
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

// :id 也是字符串，必须数字化 + 正数校验
const idSchema = z.coerce.number().int().positive()

// ── 日历的时间范围
// ★ from / to 必填：日历永远知道自己在看哪个月，不给范围就是全表扫描。
//   这和列表接口的 from/to 不一样，那里是可选的筛选条件
const calendarQuerySchema = z.object({
  from: dateOnly,
  to: dateOnly,
})

// ─────────────────────────────────────────────────────────────
// 四、路由
// 每个 handler 只做两件事：校验一行、调 service 一行。
// 超过 5 行说明业务逻辑漏进路由层了
// ─────────────────────────────────────────────────────────────

router.post('/', requireAuth, async (req, res) => {
  const input = createEventSchema.parse(req.body)
  const event = await eventService.createEvent(req.userId!, input)
  // 201 Created：明确告诉客户端"新资源已创建"
  res.status(201).json({ event })
})

router.get('/', requireAuth, async (req, res) => {
  const query = listQuerySchema.parse(req.query)
  const data = await eventService.listEvents(req.userId!, query)
  res.json(data)
})

// ★★★ 这条必须放在 GET '/:id' 的**前面**，否则永远走不到这里。
// Express 是"从上到下第一个匹配就执行"，不是"最精确的优先"。
// 放到 /:id 后面的话 /api/events/calendar 会命中 /:id，
// req.params.id 拿到 'calendar' → 转数字变 NaN → 400，
// 症状是"id 必须是数字"，你会去查前端传参，真正的原因是顺序
// 去年今天：必须放在 '/:id' 之前，否则 'on-this-day' 会被当成 id 解析成 NaN
router.get('/on-this-day', requireAuth, async (req, res) => {
  res.json(await eventService.getOnThisDay(req.userId!))
})
router.get('/calendar', requireAuth, async (req, res) => {
  const q = calendarQuerySchema.parse(req.query)
  const data = await eventService.listCalendar(req.userId!, q.from, q.to)
  res.json(data)
})

// 读一条
router.get('/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const event = await eventService.getEvent(req.userId!, id)
  res.json({ event })
})

// 改一条。用 PATCH 不是 PUT：
//   PUT 语义是"用我传的完整对象替换掉原资源"，
//   PATCH 是"按我传的字段做局部修改"
router.patch('/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const input = updateEventSchema.parse(req.body)
  const event = await eventService.updateEvent(req.userId!, id, input)
  res.json({ event })
})

// 删一条。204 = 成功但没有响应体，前端不用解析 JSON
router.delete('/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  await eventService.deleteEvent(req.userId!, id)
  res.status(204).end()
})

export default router
