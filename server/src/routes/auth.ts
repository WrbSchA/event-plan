import { Router } from 'express'
import { z } from 'zod'
import * as authService from '../services/auth'
import { requireAuth } from '../middlewares/auth'
import { AUTH_COOKIE, authCookieOptions } from '../lib/jwt'

const router = Router()
// z.object校验对象
// 注册结构定义
const registerSchema = z.object({
  email: z.string().email('邮箱格式不对'),
  // 必须字符串+最短长度
  password: z.string().min(8, '密码至少8位'),
  //以后改成10
  nickname: z.string().min(1, '昵称不能为空').max(50, '昵称最长50个字')
})
// 登录结构定义
const loginSchema = z.object({
  email: z.string().email('邮箱格式不对'),
  password: z.string().min(1, '请输入密码')
})
// 注册
router.post('/register', async (req, res) => {
  // parse 是 zod schema 的方法，意思是"解析并校验"
  const input = registerSchema.parse(req.body)
  const { token, user } = await authService.register(input)
  res.cookie(AUTH_COOKIE, token, authCookieOptions)
  res.status(201).json({ user })
})
// 登录
// router.post(路径, 处理函数)，async（修饰符） (req, res) => {...} 是一个函数（箭头函数）
router.post('/login', async (req, res) => {
  const input = loginSchema.parse(req.body)
  // 解构赋值
  const { token, user } = await authService.login(input)
  res.cookie(AUTH_COOKIE, token, authCookieOptions)
  res.json({ user })
  // try-catch?
})
// 登出
router.post('/logout', (_req, res) => {
  // 删除 Cookie 时，path 必须和设置时完全一致，
  res.clearCookie(AUTH_COOKIE, { path: '/' })
  // 204:"请求成功处理，但没有内容要返回"
  res.status(204).end()
})
// 获取当前登录用户信息
router.get('/me', requireAuth, async (req, res) => {
  // !非空断言
  const user = await authService.findMe(req.userId!)
  res.json({ user })
})
// 导出router对象，默认导出，导入时名字随便起
export default router