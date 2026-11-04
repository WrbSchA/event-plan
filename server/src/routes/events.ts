import { Router } from 'express'
import { z } from 'zod'
import * as eventService from '../services/events'
import { requireAuth } from '../middlewares/auth'

const router = Router()

// 校验URL上的query参数(字符串)
const listQuerySchema = z.object({
  //z.coerce.number() 会先做类型转换再校验，等价于 Number(x) + 校验
  //.int() 排除 1.5 这种；.min() 排除 0 和负数
  //.default(1) 表示参数完全不传时用 1（所以 /api/events 也能正常返回）
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(50).default(10)
})

router.get('/', requireAuth, async (req, res) => {
  // 校验query参数
  const query = listQuerySchema.parse(req.query)
  // req.userId! 的非空断言
  const data = await eventService.listEvents(req.userId!, query)
  res.json(data)
})

export default router