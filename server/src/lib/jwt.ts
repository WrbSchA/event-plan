// 登录 token 的签发与校验
import type { CookieOptions } from 'express'
import jwt from 'jsonwebtoken'

// 读取必需的环境变量，缺失直接抛错
function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(
      `${name} 未配置：复制 .env.example 为 .env，` +
      '用 node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))" 生成一个随机串填进去',
    )
  }
  return value   // 已确认为 string
}

const SECRET = requireEnv('JWT_SECRET')
const SEVEN_DAYS = 7 * 24 * 60 * 60

export const AUTH_COOKIE = 'token'

export const authCookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  // 生产环境开启 https Cookie
  secure: process.env.COOKIE_SECURE === 'true',
  // 前后端分离需带 credentials
  path: '/',
  maxAge: SEVEN_DAYS * 1000,
}

// 签发登录 token
export function signToken(userId: number): string {
  return jwt.sign({ sub: userId }, SECRET, { expiresIn: SEVEN_DAYS })
}

// 校验 token 并取出用户 id
export function verifyToken(token: string): number {
  const payload = jwt.verify(token, SECRET) as jwt.JwtPayload
  return Number(payload.sub)
}
