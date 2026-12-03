import type { CookieOptions } from 'express'
import jwt from 'jsonwebtoken'

// ★ 不给默认值。JWT 的密钥决定了"谁能伪造 token"，
//   用固定默认值的话，忘了配 .env 也不会报错，
//   任何知道这个字符串的人都能签一个合法 token 登进任何账号。
// 缺失时直接抛错 = 启动就崩，问题在部署那一刻暴露，
// 而不是等到有人登了别人的号才发现
//
// ⚠️ 为什么要包成函数，而不是 `const SECRET = process.env.JWT_SECRET` + `if (!SECRET) throw`：
//   TS 的类型收窄只作用于"当前作用域"，不会带进函数体里。
//   signToken / verifyToken 是模块级函数，TS 在它们内部看到的 SECRET
//   仍然是声明时的 string | undefined —— 函数可能在任何时刻被调用，
//   编译器不敢假设"那时 SECRET 一定还在"。
//   把检查收进函数、让返回值直接就是 string，类型才干净。
function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(
      `${name} 未配置：复制 .env.example 为 .env，` +
      '用 node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))" 生成一个随机串填进去',
    )
  }
  return value   // ← 走到这里已收窄成 string，函数返回类型就是 string
}

const SECRET = requireEnv('JWT_SECRET')
const SEVEN_DAYS = 7 * 24 * 60 * 60

export const AUTH_COOKIE = 'token'

export const authCookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  // ★ 由环境变量控制，不要写死：
  //   写死 true  → 本地 http 拿不到 Cookie，登录永远失败
  //   写死 false → 上线后 Cookie 会跟着明文 HTTP 一起走，等于没保护
  //   服务器上 .env 写 COOKIE_SECURE=true，且必须在 HTTPS 配好之后
  secure: process.env.COOKIE_SECURE === 'true',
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
