import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { AppError } from "../errors";
// 四个参数-错误处理中间件，unknow必须先判断err的类型
// 错误处理按具体程度递减分流
// 用户输入错误
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  // instanceof是运行时判断：判断err是不是ZodError类的实例
  if (err instanceof ZodError) {
    res.status(400).json({
      code: 'VALIDATION_ERROR',
      // ?可选链（如果issues为空数组，?.message会返回undefined，不报错），??空值合并运算符（左空用右默认值）
      message: err.issues[0]?.message ?? '参数不合法'
    })
    return
  }
  // 处理业务错误
  if (err instanceof AppError) {
    // res.json:"把数据以 JSON 格式发送给前端并结束响应"
    res.status(err.status).json({ code: err.code, message: err.message })
    return
  }
  // 未知错误，unhandled日志错误前缀标签
  console.error('[unhandled]', err)
  res.status(500).json({ code: 'INTERNAL_ERROR', message: '服务器开小差了' })
}