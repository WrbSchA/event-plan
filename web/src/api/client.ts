// axios 实例与请求封装
import axios from 'axios'
import { ElMessage } from 'element-plus'

export const client = axios.create({
  baseURL: '/api',  // 接口前缀
  withCredentials: true, // 携带 Cookie
  timeout: 10000,
})
// 响应拦截器
client.interceptors.response.use(
  // 成功时去掉 axios 包装
  (res) => res.data,
  // 失败统一处理
  (err) => {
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
      : '连不上服务器，请确认后端已经启动'
    ElMessage.error(message)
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