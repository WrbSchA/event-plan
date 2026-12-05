// 概览统计路由
import { Router } from 'express'
import { z } from 'zod'
import * as summaryService from '../services/summary'
import { requireAuth } from '../middlewares/auth'

const router = Router()

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, '月份格式应为 YYYY-MM')
const querySchema = z.object({ month: monthSchema })

// 获取本月概览
router.get('/', requireAuth, async (req, res) => {
  const { month } = querySchema.parse(req.query)
  res.json(await summaryService.getSummary(req.userId!, month))
})

export default router
