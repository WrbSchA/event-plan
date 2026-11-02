// export导出
export class AppError extends Error {
  // 构造类
  constructor(
    public status: number,
    message: string,
    public code = 'APP_ERROR',
  ) {
    // 构造类方法体
    super(message)
    this.name = 'AppError'
  }
}