// 从 Cookie 解析登录用户，挂到 req.userId
import type { Request, Response, NextFunction } from "express";
import { AUTH_COOKIE, verifyToken } from "../lib/jwt";
import { AppError } from "../errors";
// 扩展 Request 类型
declare global {
  namespace Express {  // 全局命名空间
    interface Request {  // 请求类型
      userId?: number  // 登录用户 id
    }
  }
}
// 校验登录态并解析用户 id
export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[AUTH_COOKIE]
    if (!token) {
      throw new AppError(401, '请先登录', 'UNAUTHENTICATED')
    }
    // 用户 id 只能挂在 req 上
    req.userId = verifyToken(token)
    next()
  } catch (e) {
    next(e instanceof AppError ? e : new AppError(401, '登录已过期，请重新登录', 'UNAUTHENTICATED'))
  }
}