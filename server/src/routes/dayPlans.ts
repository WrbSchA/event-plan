import { Router } from 'express'
import { z } from 'zod'
import * as dayPlanService from '../services/dayPlans'
import { requireAuth } from '../middlewares/auth'

const router = Router()

// ── 日期只收 'YYYY-MM-DD'
// 把"格式约定"变成"接口约束"：前端传 ISO 长串会立刻 400，
// 而不是悄悄存进库、三天后你才发现日期全错
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式应为 YYYY-MM-DD')

// ── 时间只收 'HH:mm'，小时 00-23，分钟 00-59
// 用正则而不是 z.string().min(5)：
//   min(5) 连 'aaaaa' 都能过，存进库之后排序就乱了
const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, '时间格式应为 HH:mm（00:00 - 23:59）')

const itemSchema = z.object({
  startTime: timeSchema,
  endTime: timeSchema,
  // trim 之后再判空：全是空格的"计划"等于没写
  content: z.string().trim().min(1, '计划内容不能为空').max(200, '计划内容最长 200 个字'),
  // ★ 可选：整表替换时要把"已完成"带回来，否则保存一次勾全清。
  //   不写 .default(false)，让 service 里用 ?? false 兜底 ——
  //   这里写默认值会让"前端漏传"变成"静默清空勾选"，更难排查
  isDone: z.boolean().optional()
})

const toggleItemSchema = z.object({
  // 必填：勾选接口就是用来改这个字段的，不传等于什么都没说
  isDone: z.boolean()
})

// ★ 一个 .default() 都不写：
//   PUT 是"整表替换"，前端漏传 items 时要报错，
//   不能默默当成空数组——那会把用户整张表清空
const saveSchema = z.object({
  // max(30) 是防呆：接口是公开边界，不能假设调用方讲道理
  items: z.array(itemSchema).max(30, '一天最多安排 30 条')
})

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  // 卡片墙一屏 12 张正好
  size: z.coerce.number().int().min(1).max(50).default(12)
})

const idSchema = z.coerce.number().int().positive()

// ── 列表：先定义 '/'，再定义 '/:date'，顺序别反（反了 '/:date' 会吃掉空路径以外的所有请求）
router.get('/', requireAuth, async (req, res) => {
  const q = listQuerySchema.parse(req.query)
  const data = await dayPlanService.list(req.userId!, q.page, q.size)
  res.json(data)
})

// ── 勾选 / 取消勾选某一行
// ★ 路径里用 :id（行 id），不是日期：
//   一次只改一行，不需要知道它属于哪天，归属由 service 查出来
// ★ 放在 /:date 之前定义：虽然一个是 PATCH 一个是 GET 不会冲突，
//   但"具体路径写在通配前面"是个值得养成的习惯（第九天 /calendar 吃过亏）
router.patch('/items/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { isDone } = toggleItemSchema.parse(req.body)
  await dayPlanService.toggleItem(req.userId!, id, isDone)
  // 只回 { ok }：前端已经乐观更新过界面，
  // 不需要再把整张表传回去
  res.json({ ok: true })
})

// ── 某一天的整张表
// 不存在时返回 { plan: null } 而不是 404：
// "今天还没排"是正常状态，前端要据此画空态
router.get('/:date', requireAuth, async (req, res) => {
  const date = dateSchema.parse(req.params.date)
  const plan = await dayPlanService.getByDate(req.userId!, date)
  res.json({ plan })
})

// ── 整表替换（upsert）
// ★ PUT 而不是 POST：请求体 = 这张表的全部内容，重复提交结果一致
router.put('/:date', requireAuth, async (req, res) => {
  const date = dateSchema.parse(req.params.date)
  const input = saveSchema.parse(req.body)
  const plan = await dayPlanService.save(req.userId!, date, input.items)
  // items 为空时 service 返回 null（表被删了），前端据此显示空态
  res.json({ plan })
})

// ── 删整张表（历史也能删）
router.delete('/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  await dayPlanService.remove(req.userId!, id)
  // 204：成功但没有内容要返回
  res.status(204).end()
})

export default router