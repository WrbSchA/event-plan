// 认证路由：注册、登录、资料与密码
import { Router } from 'express'
import { z } from 'zod'
import * as authService from '../services/auth'
import { requireAuth } from '../middlewares/auth'
import { AUTH_COOKIE, authCookieOptions } from '../lib/jwt'
import { AppError } from '../errors'

const router = Router()
// 注册参数校验
const registerSchema = z.object({
  email: z.string().email('邮箱格式不对'),
  // 密码至少 8 位
  password: z.string().min(8, '密码至少8位'),
  nickname: z.string().min(1, '昵称不能为空').max(10, '昵称最长10个字')
})
// 登录参数校验
const loginSchema = z.object({
  email: z.string().email('邮箱格式不对'),
  password: z.string().min(1, '请输入密码')
})
// 注册
router.post('/register', async (req, res) => {
  // 解析并校验参数
  const input = registerSchema.parse(req.body)
  const { token, user } = await authService.register(input)
  res.cookie(AUTH_COOKIE, token, authCookieOptions)
  res.status(201).json({ user })
})
// 登录
router.post('/login', async (req, res) => {
  const input = loginSchema.parse(req.body)
  const { token, user } = await authService.login(input)
  res.cookie(AUTH_COOKIE, token, authCookieOptions)
  res.json({ user })
})
// 登出
router.post('/logout', (_req, res) => {
  // 清除 Cookie
  res.clearCookie(AUTH_COOKIE, { path: '/' })
  // 无内容返回
  res.status(204).end()
})
// 获取当前登录用户
router.get('/me', requireAuth, async (req, res) => {
  const user = await authService.findMe(req.userId!)
  res.json({ user })
})

// 修改昵称
const updateProfileSchema = z.object({
  nickname: z.string().trim().min(1, '昵称不能为空').max(10, '昵称最长10个字')
})

// 修改密码参数校验
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, '请输入当前密码'),
  newPassword: z.string().min(8, '新密码至少8位')
})

// 更新当前用户资料
router.patch('/me', requireAuth, async (req, res) => {
  const input = updateProfileSchema.parse(req.body)
  const user = await authService.updateProfile(req.userId!, input)
  // 返回完整用户信息
  res.json({ user })
})

// 修改密码
router.patch('/password', requireAuth, async (req, res) => {
  const input = changePasswordSchema.parse(req.body)
  if (input.currentPassword == input.newPassword) {
    throw new AppError(400, '新密码不能和当前密码相同', 'SAME_PASSWORD')
  }
  await authService.changePassword(req.userId!, input)
  // 只返回确认
  res.json({ ok: true })
})

// 导出路由
export default router