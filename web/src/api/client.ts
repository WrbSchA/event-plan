// axios 实例与请求封装
import axios from 'axios'
import type { AxiosError, InternalAxiosRequestConfig } from 'axios'
import { ElMessage } from 'element-plus'

export const client = axios.create({
  baseURL: '/api',  // 接口前缀
  withCredentials: true, // 携带 Cookie
  timeout: 10000,
})

// 连接没建立时的自动重试次数与退避基数
const MAX_RETRY = 2
const RETRY_BASE_MS = 800

// 重试次数挂在请求配置上
type RetryConfig = InternalAxiosRequestConfig & { __retry?: number }

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// 只有「连不上」才重试：服务重启后那一两分钟里，重试两次多半就通了
function shouldRetry(err: AxiosError): boolean {
  // 服务端已经给出响应（4xx / 5xx），重试没有意义
  if (err.response) return false
  // 只重试幂等请求，避免重复提交造成脏数据
  const method = (err.config?.method ?? 'get').toLowerCase()
  if (method !== 'get' && method !== 'head') return false
  // 超时不重试：后端可能已经在处理，而且用户等不起
  if (err.code === 'ECONNABORTED') return false
  return true
}

// 多个请求同时失败时只弹一次，避免提示堆叠
let lastToastAt = 0
function toastOnce(message: string) {
  const now = Date.now()
  if (now - lastToastAt < 2000) return
  lastToastAt = now
  ElMessage.error(message)
}

// 响应拦截器
client.interceptors.response.use(
  // 成功时去掉 axios 包装
  (res) => res.data,
  // 失败统一处理
  async (err: AxiosError) => {
    const config = err.config as RetryConfig | undefined

    // 先尝试自动重试：只针对没拿到响应的读请求
    if (config && shouldRetry(err)) {
      const tried = config.__retry ?? 0
      if (tried < MAX_RETRY) {
        config.__retry = tried + 1
        // 退避：0.8s、1.6s
        await sleep(RETRY_BASE_MS * (tried + 1))
        return client(config)
      }
    }

    const status = err.response?.status
    // 兜底为空串
    const url: string = err.config?.url ?? ''
    const isMeProbe = url.includes('/auth/me')
    const onAuthPage = ['/login', '/register'].includes(window.location.pathname)

    // 探测登录态的请求失败时静默
    if (isMeProbe) {
      return Promise.reject(err)
    }
    // 未登录访问业务页则跳登录
    if (status === 401 && !onAuthPage) {
      window.location.href = '/login'
      return Promise.reject(err)
    }
    // 其余错误统一弹提示
    const message = err.response
      ? (err.response.data?.message ?? '请求失败，请重试')
      : '服务正在启动，请稍候再试'
    toastOnce(message)
    return Promise.reject(err)
  }
)
// 带类型的请求封装
export const http = {
  get: <T>(url: string, config?: object) =>
    client.get(url, config) as unknown as Promise<T>,
  post: <T>(url: string, data?: unknown) =>
    client.post(url, data) as unknown as Promise<T>,
  patch: <T>(url: string, data?: unknown) =>
    client.patch(url, data) as unknown as Promise<T>,
  put: <T>(url: string, data?: unknown) =>
    client.put(url, data) as unknown as Promise<T>,
  delete: <T>(url: string) =>
    client.delete(url) as unknown as Promise<T>
}