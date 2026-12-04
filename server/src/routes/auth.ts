import { Router } from 'express'
import { z } from 'zod'
import * as authService from '../services/auth'
import { requireAuth } from '../middlewares/auth'
import { AUTH_COOKIE, authCookieOptions } from '../lib/jwt'
import { AppError } from '../errors'

const router = Router()
// z.object校验对象
// 注册结构定义
const registerSchema = z.object({
  email: z.string().email('邮箱格式不对'),
  // 必须字符串+最短长度
  password: z.string().min(8, '密码至少8位'),
  //以后改成10
  nickname: z.string().min(1, '昵称不能为空').max(10, '昵称最长10个字')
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

//改昵称
// ★ 一个字段都不写 .default()：`.default()` 会在字段缺失时填入默认值，
// 客户端漏传一个字段，你就把用户数据悄悄覆盖成默认值了。
const updateProfileSchema = z.object({
  // .trim() 先去掉首尾空格，"  " 这种全空格昵称就会被 min(1)拦住
  nickname: z.string().trim().min(1, '昵称不能为空').max(10, '昵称最长10个字')
})

//改密码.形状校验只到"是不是字符串、够不够长"这一层
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, '请输入当前密码'),
  // 和注册保持一致：至少 8 位。
  newPassword: z.string().min(8, '新密码至少8位')
})

//该当前登录用户的资料
router.patch('/me', requireAuth, async (req, res) => {
  const input = updateProfileSchema.parse(req.body)
  const user = await authService.updateProfile(req.userId!, input)
  // 返回完整 user 而不是 { ok: true }：
  // 前端 store 要用它整体替换本地的 user，省一次 /auth/me
  res.json({ user })
})

//改密码
router.patch('/password', requireAuth, async (req, res) => {
  const input = changePasswordSchema.parse(req.body)
  if (input.currentPassword == input.newPassword) {
    throw new AppError(400, '新密码不能和当前密码相同', 'SAME_PASSWORD')
  }
  await authService.changePassword(req.userId!, input)
  // ★ 不签发新 token：JWT 只装 userId，密码变了它也依然有效。
  //   所以这里只回一个确认，前端清空表单继续留在当前页
  res.json({ ok: true })
})

// 导出router对象，默认导出，导入时名字随便起
export default router