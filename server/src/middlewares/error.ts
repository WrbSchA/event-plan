import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { AppError } from "../errors";
// 统一错误处理中间件
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  // 参数校验失败
  if (err instanceof ZodError) {
    res.status(400).json({
      code: 'VALIDATION_ERROR',
      // 取第一条错误信息
      message: err.issues[0]?.message ?? '参数不合法'
    })
    return
  }
  // 业务错误
  if (err instanceof AppError) {
    // 按状态码返回
    res.status(err.status).json({ code: err.code, message: err.message })
    return
  }
  // 未知错误
  console.error('[unhandled]', err)
  res.status(500).json({ code: 'INTERNAL_ERROR', message: '服务器开小差了' })
}