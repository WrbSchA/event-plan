// 里程碑路由
import { Router } from 'express'
import { z } from 'zod'
import * as milestoneService from '../services/milestones'
import { requireAuth } from '../middlewares/auth'

const router = Router()

// 日期格式校验
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式应为 YYYY-MM-DD')
const idSchema = z.coerce.number().int().positive()

const bodySchema = z.object({
  // 标题最多 12 字
  title: z.string().trim().min(1, '写一句话').max(12, '最多 12 个字'),
  date: dateString,
  note: z.string().trim().max(200, '备注最长 200 个字').optional().nullable(),
  // 是否每年重复
  yearly: z.boolean().optional(),
})

// 列出全部里程碑
router.get('/', requireAuth, async (req, res) => {
  res.json(await milestoneService.listMilestones(req.userId!))
})

// 新建里程碑
router.post('/', requireAuth, async (req, res) => {
  const input = bodySchema.parse(req.body)
  const milestone = await milestoneService.createMilestone(req.userId!, input)
  res.status(201).json({ milestone })
})

// 局部修改一条
router.patch('/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const input = bodySchema.partial().parse(req.body)
  const milestone = await milestoneService.updateMilestone(req.userId!, id, input)
  res.json({ milestone })
})

// 删除一条里程碑
router.delete('/:id', requireAuth, async (req, res) => {
  const id = idSchema.parse(req.params.id)
  await milestoneService.deleteMilestone(req.userId!, id)
  res.json({ ok: true })
})

export default router
