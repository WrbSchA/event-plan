import { Router } from 'express'
import { z } from 'zod'
import * as tagService from '../services/tags'
import { requireAuth } from '../middlewares/auth'

const router = Router()

// 没有参数要校验，所以这个路由比 /events 短得多
// 但 requireAuth 一个都不能少：没有它，req.userId 不存在，where 就废了
router.get('/', requireAuth, async (req, res) => {
  const list = await tagService.listTags(req.userId!)
  res.json({ list })
})

// 新建标签：名字必填、限长（和 schema 的 @db.VarChar(30) 对齐）
const createTagSchema = z.object({
  name: z.string().trim().min(1, '标签名不能为空').max(30, '标签名最长 30 个字'),
  // 只收 #RRGGBB：前端会把这个值直接塞进 :style，脏数据会把样式搞坏
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, '颜色格式应为 #RRGGBB')
    .optional(),
})

router.post('/', requireAuth, async (req, res) => {
  const input = createTagSchema.parse(req.body)
  const tag = await tagService.createTag(req.userId!, input)
  // 201 Created，和 POST /api/events 保持一致
  res.status(201).json({ tag })
})

// 少了这一行，整个文件就不算一个「模块」，
// 外面 import 进来会报 TS2306: File is not a module
export default router
