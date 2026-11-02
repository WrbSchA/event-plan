import axios from 'axios'
import { ElMessage } from 'element-plus'

export const client = axios.create({
  baseURL: '/api',  //自动加前缀
  withCredentials: true, //允许跨域请求携带Cookie
  timeout: 10000,
})
// 响应拦截器
client.interceptors.response.use(
  // 成功（.data去掉axios的包装）
  (res) => res.data,
  // 失败
  (err) => {
    const status = err.response?.status
    // ?? '' 保证 url 一定是字符串，不会因为 undefined 导致 url.includes() 报错
    const url: string = err.config?.url ?? ''
    const isMeProbe = url.includes('/auth/me')
    const onAuthPage = ['/login', '/register'].includes(window.location.pathname)

    // ① 探测登录态的 401 是正常流程（本来就没登录），静默交给路由守卫
    if (status === 401 && isMeProbe) {
      return Promise.reject(err)
    }
    // ② 未登录却访问业务页：直接回登录页，不弹提示（弹了也没意义）
    if (status === 401 && !onAuthPage) {
      window.location.href = '/login'
      return Promise.reject(err)
    }
    // ③ 其余全部要提示——包括登录页上的 401「邮箱或密码不对」
    ElMessage.error(err.response?.data?.message ?? '网络异常，请重试')
    return Promise.reject(err)
  }
)
// 让每个请求都能带上返回类型，避免到处 `as any`
export const http = {
  get: <T>(url: string, config?: object) =>
    client.get(url, config) as unknown as Promise<T>,
  post: <T>(url: string, data?: unknown) =>
    client.post(url, data) as unknown as Promise<T>,
  patch: <T>(url: string, data?: unknown) =>
    client.patch(url, data) as unknown as Promise<T>,
  delete: <T>(url: string) =>
    client.delete(url) as unknown as Promise<T>
}