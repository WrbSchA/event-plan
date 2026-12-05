// 业务错误类型，带状态码与错误码
export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = 'APP_ERROR',
  ) {
    super(message)
    this.name = 'AppError'
  }
}