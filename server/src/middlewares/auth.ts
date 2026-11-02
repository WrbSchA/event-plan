// 从Cookie里读出“我是谁”，塞进req.userId
import type { Request, Response, NextFunction } from "express";
import { AUTH_COOKIE, verifyToken } from "../lib/jwt";
import { AppError } from "../errors";
// 声明 全局
declare global {
  namespace Express {  //命名全局
    interface Request {  //接口，描述对象的类型声明，只存在编译期
      userId?: number  //追加
    }
  }
}
// _约定标记：表示“这个参数我收到了，但我不打算用它”（固定三参数）
export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[AUTH_COOKIE]
    if (!token) {
      throw new AppError(401, '请先登录', 'UNAUTHENTICATED')
    }
    // 中间件和路由handle之间只能通过req传递数据
    req.userId = verifyToken(token)
    next()
  } catch (e) {
    next(e instanceof AppError ? e : new AppError(401, '登录已过期，请重新登录', 'UNAUTHENTICATED'))
  }
}