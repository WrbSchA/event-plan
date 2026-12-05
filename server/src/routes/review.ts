import { Router } from 'express'
import { z } from 'zod'
import * as reviewService from '../services/review'
import { requireAuth } from '../middlewares/auth'

const router = Router()

// 只收 'YYYY-MM'：'12 月回顾' 这个页面的唯一维度就是月
const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, '月份格式应为 YYYY-MM')
const yearSchema = z.string().regex(/^\d{4}$/, '年份格式应为 YYYY')

const querySchema = z.object({ month: monthSchema })
const yearQuerySchema = z.object({ year: yearSchema })


router.get('/', requireAuth, async (req, res) => {
  const { month } = querySchema.parse(req.query)
  res.json(await reviewService.getReview(req.userId!, month))
})

// 年度：和月度同一个资源的不同尺度，所以挂在 /review/year 而不是新开一个路由文件
router.get('/year', requireAuth, async (req, res) => {
  const { year } = yearQuerySchema.parse(req.query)
  res.json(await reviewService.getYearReview(req.userId!, year))
})

export default router
