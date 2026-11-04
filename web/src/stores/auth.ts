import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  fetchMe,
  login as apiLogin,
  logout as apiLogout,
  register as apiRegister,
  type LoginInput,
  type RegisterInput,
  type User
} from '@/api/auth'

export const useAuthStore = defineStore('auth', () => {
  // 两个类型
  const user = ref<User | null>(null)
  const ready = ref(false)
  // 新增：后端连不上（区别于「确实没登录」）
  // 401 才代表没登录；网络断开 / 500 / 代理失败，我们根本不知道你是谁
  const unreachable = ref(false)
  // 初始化自己->问后端
  async function bootstrap() {
    if (ready.value) return
    try {
      const { user: me } = await fetchMe()
      user.value = me
      unreachable.value = false
    } catch (e) {
      const status = (e as { response?: { status?: number } }).response?.status
      user.value = null
      // 没有 response（连接被拒 / 超时）或 5xx，都算「问不到」，不算「没登录」
      unreachable.value = status !== 401
    } finally {
      ready.value = true
    }
  }
  async function login(body: LoginInput) {
    const { user: me } = await apiLogin(body)
    user.value = me
    ready.value = true // 已经知道我是谁了，别让守卫再发一次 /auth/me
    unreachable.value = false
  }
  async function register(body: RegisterInput) {
    const { user: me } = await apiRegister(body)
    user.value = me
    ready.value = true
    unreachable.value = false
  }
  async function logout() {
    try {
      await apiLogout()
    } finally {
      user.value = null
    }
  }

  // 这一行不能漏：setup 风格的 store 必须把要暴露的东西 return 出去
  return { user, ready, unreachable, bootstrap, login, register, logout }
})

