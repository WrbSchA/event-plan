// 每日天气记录路由
import { Router } from 'express'
import { z } from 'zod'
import * as dayLogService from '../services/dayLogs'
import { requireAuth } from '../middlewares/auth'

const router = Router()

// 日期格式校验
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式应为 YYYY-MM-DD')

const querySchema = z.object({ date: dateString })

const bodySchema = z.object({
  date: dateString,
  // 天气可置空
  weather: z.enum(dayLogService.WEATHERS).nullable(),
})

// 查询某天的天气与统计
router.get('/', requireAuth, async (req, res) => {
  const { date } = querySchema.parse(req.query)
  res.json(await dayLogService.getDayLog(req.userId!, date))
})

// 保存天气记录
router.put('/', requireAuth, async (req, res) => {
  const input = bodySchema.parse(req.body)
  res.json(await dayLogService.setWeather(req.userId!, input.date, input.weather))
})

export default router
