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
  title: z.string().trim().min(1, '计划标题不能为空').max(200, '计划标题最长 200 个字'),
  description: z.string().max(5000, '描述最长 5000 个字').optional().nullable(),

  // 起始日期都可以不填
  startDate: z.preprocess(emptyToUndefined, dateString.optional()),
  dueDate: z.preprocess(emptyToUndefined, dateString.optional()),

  // 不传就默认「进行中」，和数据库的 @default(DOING) 保持一致
  status: statusSchema.default('DOING'),

  // 步骤：只收内容字符串，顺序就是数组顺序
  // max(20) 是防呆——接口是公开边界，不能假设调用方讲道理
  steps: z
    .array(z.string().trim().min(1, '步骤不能为空').max(500, '步骤最长 500 个字'))
    .max(20, '最多 20 个步骤')
    .default([]),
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
export default router