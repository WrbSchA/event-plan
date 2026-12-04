import { Router } from 'express'
import { z } from 'zod'
import * as dayLogService from '../services/dayLogs'
import { requireAuth } from '../middlewares/auth'

const router = Router()

// 日期只收 'YYYY-MM-DD'，传 ISO 长串立刻 400
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式应为 YYYY-MM-DD')

const querySchema = z.object({ date: dateString })

const bodySchema = z.object({
  date: dateString,
  // 四选一；null 表示取消这一天的记录
  weather: z.enum(dayLogService.WEATHERS).nullable(),
})

// 某一天的天气 + 当月统计。首页只查"今天"这一条
router.get('/', requireAuth, async (req, res) => {
  const { date } = querySchema.parse(req.query)
  res.json(await dayLogService.getDayLog(req.userId!, date))
})

// 点一下即存：PUT 而不是 POST，因为"一天只有一条"，
// 重复调用结果相同，天然幂等
router.put('/', requireAuth, async (req, res) => {
  const input = bodySchema.parse(req.body)
  res.json(await dayLogService.setWeather(req.userId!, input.date, input.weather))
})

export default router
