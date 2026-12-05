// 回顾路由：月度与年度
import { Router } from 'express'
import { z } from 'zod'
import * as reviewService from '../services/review'
import { requireAuth } from '../middlewares/auth'

const router = Router()

// 月份格式校验
const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, '月份格式应为 YYYY-MM')
const yearSchema = z.string().regex(/^\d{4}$/, '年份格式应为 YYYY')

const querySchema = z.object({ month: monthSchema })
const yearQuerySchema = z.object({ year: yearSchema })


// 获取月度回顾
router.get('/', requireAuth, async (req, res) => {
  const { month } = querySchema.parse(req.query)
  res.json(await reviewService.getReview(req.userId!, month))
})

// 获取年度回顾
router.get('/year', requireAuth, async (req, res) => {
  const { year } = yearQuerySchema.parse(req.query)
  res.json(await reviewService.getYearReview(req.userId!, year))
})

export default router
