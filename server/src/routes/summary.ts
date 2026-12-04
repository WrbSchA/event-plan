import { Router } from 'express'
import { z } from 'zod'
import * as summaryService from '../services/summary'
import { requireAuth } from '../middlewares/auth'

const router = Router()

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, '月份格式应为 YYYY-MM')
const querySchema = z.object({ month: monthSchema })

// 侧边栏常驻，不做缓存头以外的优化：MySQL 两个 count 已经足够快
router.get('/', requireAuth, async (req, res) => {
  const { month } = querySchema.parse(req.query)
  res.json(await summaryService.getSummary(req.userId!, month))
})

export default router
