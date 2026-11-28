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

    // ① /auth/me 是守卫内部发起的「探测登录态」请求，用户没主动点任何东西
    //    所以它失败一律静默：401 是"没登录"的正常结果，
    //    连不上则由页面自己的错误态负责提示，绝不在这里弹 toast
    //    （否则一次刷新会先弹"探测失败"再弹"页面加载失败"，出现两条重复红框）
    if (isMeProbe) {
      return Promise.reject(err)
    }
    // ② 未登录却访问业务页：直接回登录页，不弹提示（弹了也没意义）
    if (status === 401 && !onAuthPage) {
      window.location.href = '/login'
      return Promise.reject(err)
    }
    // ③ 其余全部要提示——包括登录页上的 401「邮箱或密码不对」
    // 区分"服务器说不行"和"根本没连上"，调试时这句话能省很多时间
    const message = err.response
      ? (err.response.data?.message ?? '请求失败，请重试')
      : '连不上服务器，请确认后端已经启动'
    ElMessage.error(message)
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
  put: <T>(url: string, data?: unknown) =>
    client.put(url, data) as unknown as Promise<T>,
  delete: <T>(url: string) =>
    client.delete(url) as unknown as Promise<T>
}