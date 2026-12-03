import { Router } from 'express'
import { z } from 'zod'
import * as milestoneService from '../services/milestones'
import { requireAuth } from '../middlewares/auth'

const router = Router()

// 日期只收 'YYYY-MM-DD'：把格式约定变成接口约束，
// 传了 ISO 长串立刻 400，而不是悄悄存进去、事后发现差一天
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式应为 YYYY-MM-DD')
const idSchema = z.coerce.number().int().positive()

const bodySchema = z.object({
  // 12 字：日历格子一行只放得下 6~7 个字，再长就只剩省略号
  title: z.string().trim().min(1, '写一句话').max(12, '最多 12 个字'),
  date: dateString,
  note: z.string().trim().max(200, '备注最长 200 个字').optional().nullable(),
  // 生日、纪念日：按"月-日"每年重复
  yearly: z.boolean().optional(),
})

// 全部。个人项目一年十几条，不分页
router.get('/', requireAuth, async (req, res) => {
  res.json(await milestoneService.listMilestones(req.userId!))
})

router.post('/', requireAuth, async (req, res) => {
  const input = bodySchema.parse(req.body)
  const milestone = await milestoneService.createMilestone(req.userId!, input)
  res.status(201).json({ milestone })
})

// PATCH 而不是 PUT：只传改动的字段，没传的保持原样
router.patch('/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const input = bodySchema.partial().parse(req.body)
  const milestone = await milestoneService.updateMilestone(req.userId!, id, input)
  res.json({ milestone })
})

router.delete('/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  await milestoneService.deleteMilestone(req.userId!, id)
  res.json({ ok: true })
})

export default router
