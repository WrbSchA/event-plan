import type { CookieOptions } from 'express'
import jwt from 'jsonwebtoken'

const SECRET = process.env.JWT_SECRET ?? 'dev-only-secret'
// if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET 未配置')
const SEVEN_DAYS = 7 * 24 * 60 * 60

export const AUTH_COOKIE = 'token'

export const authCookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: false,   // 本地是 http，必须 false；上线换 https 后改 true
  // secure: process.env.NODE_ENV === 'production'
  // 前后端分离：
  // 必须在前端 axios 设置 withCredentials: true
  // 后端 cors 必须 credentials: true + 具体 origin（不能用 *）
  path: '/',
  maxAge: SEVEN_DAYS * 1000,
}

export function signToken(userId: number): string {
  return jwt.sign({ sub: userId }, SECRET, { expiresIn: SEVEN_DAYS })
}

export function verifyToken(token: string): number {
  const payload = jwt.verify(token, SECRET) as jwt.JwtPayload
  return Number(payload.sub)
}
