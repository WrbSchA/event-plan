import { Router } from 'express'
import { z } from 'zod'
import * as eventService from '../services/events'
import { requireAuth } from '../middlewares/auth'

const router = Router()
// URL 上的空参数会以**空字符串**的形式出现：?keyword=&tagId=&from=
// 直接 z.coerce 会得到"看起来合法、实际是垃圾"的值：
//   Number('') === 0   → .positive() 直接报 400
//   new Date('')       → Invalid Date → 报 400
// 所以先用 preprocess 把空串洗成 undefined，再走 .optional() 的逻辑
const emptyToUndefined = (v: unknown) => (v === '' || v === null ? undefined : v)
// 校验URL上的query参数(字符串)
const listQuerySchema = z.object({
  //z.coerce.number() 会先做类型转换再校验，等价于 Number(x) + 校验
  //.int() 排除 1.5 这种；.min() 排除 0 和负数
  //.default(1) 表示参数完全不传时用 1（所以 /api/events 也能正常返回）
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(50).default(10),
  // ── 以下五个是筛选条件。★ 一个 .default() 都不能有
  //    加了默认值的后果：用户没选标签，也永远在按某个标签筛
  //    「没传 = 不筛」这条语义只能靠 .optional() 表达
  // 搜索词：标题或正文命中。max(100) 是防止有人传个 10 万字的串来打库
  keyword: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(100, '搜索词最长100个字').optional()
  ),
  // 标签：URL 上永远是字符串 "7"，必须转成数字
  // 每一层规则都写自己的中文消息：不加的话报错是英文的
  // 「Invalid input: expected number, received NaN」，界面上会很突兀
  tagId: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number({ error: '标签id必须是数字' })
      .int('标签id必须是整数')
      .positive('标签id必须是正数')
      .optional()
  ),
  // 时间范围：前端传完整的 ISO 字符串（边界由前端算，因为只有前端知道用户时区）
  // ★ zod 4 的自定义消息写法是 { error: '...' }，不是直接传字符串
  //   不写的话报错是英文的「Invalid input: expected date, received Date」，很难懂
  from: z.preprocess(
    emptyToUndefined,
    z.coerce.date({ error: '开始时间格式不对' }).optional(),
  ),
  to: z.preprocess(
    emptyToUndefined,
    z.coerce.date({ error: '结束时间格式不对' }).optional()
  ),
  // 重要度：精确匹配 1~5
  // ★ 注意三个消息写在三个地方：
  //   { error } 管"能不能转成数字"，.min / .max 各自管范围
  //   只写 .min(1,'...') 的话，传 abc 仍然是英文报错
  importance: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number({ error: '重要度必须是数字' })
      .int('重要度必须是整数')
      .min(1, '重要度最小 1')
      .max(5, '重要度最大5')
      .optional()
  )
})

// 创建事件的请求体校验
const createEventSchema = z.object({
  // .trim() 先去掉首尾空格再校验长度
  // 否则 "   " 这种全空格的标题能通过 min(1)，存进库里是一条空标题
  title: z.string().trim().min(1, '标题不能为空').max(200, '标题最长 200 个字'),

  // 可选字段：可以不传（optional），也可以显式传 null（nullable）
  content: z.string().max(5000, '正文最长 5000 个字').optional().nullable(),
  category: z.string().max(50, '分类最长 50 个字').optional().nullable(),

  // ★ 关键：前端传来的是 ISO 字符串，这里 coerce 成真正的 Date
  //   如果手写成 z.date()，会一直校验失败——因为 JSON 里没有 Date 类型
  happenedAt: z.coerce.date(),

  // 不传就用 3，避免 service 里再写 ?? 3
  importance: z.number().int().min(1, '重要度最低 1').max(5, '重要度最高 5').default(3),

  // 数组也要限制长度：接口是公开边界，不能假设调用方讲道理
  // positive()元素>0,default([])不传默认空数组
  tagIds: z.array(z.number().int().positive()).max(10, '最多选择 10 个标签').default([]),
})

// :id 也是字符串，必须数字化 + 正数校验
// 单独抽出来，三个路由共用，避免三个地方各写一遍
const idSchema = z.coerce.number().int().positive()
// ── 日历的时间范围
// ★ from / to 都是**必填**（没有 .optional()）：
//   日历永远知道自己在看哪个月，不给范围就是全表扫描。
//   这和列表接口的 from/to 不一样，那里是可选的筛选条件
const calendarQuerySchema = z.object({
  from: z.coerce.date({ error: '开始时间格式不对' }),
  to: z.coerce.date({ error: '结束时间格式不对' }),
})

// PATCH 的 schema：所有字段都可选
// ★ 注意这里一个 .default() 都不能有：
//   .default() 会把"没传"变成"传了一个默认值"，
//   于是用户只改标题，重要度却被悄悄重置成 3
const updateEventSchema = z.object({
  title: z.string().trim().min(1, '标题不能为空').max(200, '标题最长 200 个字').optional(),
  content: z.string().max(5000, '正文最长 5000 个字').optional().nullable(),
  happenedAt: z.coerce.date().optional(),
  category: z.string().max(50, '分类最长 50 个字').optional().nullable(),
  importance: z.number().int().min(1).max(5).optional(),
  tagIds: z.array(z.number().int().positive()).max(10, '最多选择 10 个标签').optional(),
})

// 刻意写成两行：校验一行、调 service 一行
// 如果这段代码超过 5 行，说明业务逻辑漏进路由层了
router.post('/', requireAuth, async (req, res) => {
  const input = createEventSchema.parse(req.body)
  const event = await eventService.createEvent(req.userId!, input)
  // 201 Created：明确告诉客户端"新资源已创建"
  res.status(201).json({ event })
})
router.get('/', requireAuth, async (req, res) => {
  // 校验query参数
  const query = listQuerySchema.parse(req.query)
  // req.userId! 的非空断言
  const data = await eventService.listEvents(req.userId!, query)
  res.json(data)
})

// ★★★ 这条必须放在 GET '/:id' 的**前面**，否则永远走不到这里。
// Express 是"从上到下第一个匹配就执行"，不是"最精确的优先"。
// 放到 /:id 后面的话，/api/events/calendar 会命中 /:id，
// req.params.id 拿到字符串 'calendar'，
// z.coerce.number() 转成 NaN → 400「expected number」
// 症状是"id 必须是数字"，你会去查前端传参，而真正的原因是顺序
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
//   PATCH 是"按我传的字段做局部修改"——我们的表单可能只改一个字段，PATCH 更贴切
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