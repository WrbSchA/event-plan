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
  // 初始化自己->问后端
  async function bootstrap() {
    if (ready.value) return
    try {
      const { user: me } = await fetchMe()
      user.value = me
    } catch {
      user.value = null
    } finally {
      ready.value = true
    }
  }
  async function login(body: LoginInput) {
    const { user: me } = await apiLogin(body)
    user.value = me
    ready.value = true // 已经知道我是谁了，别让守卫再发一次 /auth/me
  }
  async function register(body: RegisterInput) {
    const { user: me } = await apiRegister(body)
    user.value = me
    ready.value = true
  }
  async function logout() {
    try {
      await apiLogout()
    } finally {
      user.value = null
    }
  }

  // 这一行不能漏：setup 风格的 store 必须把要暴露的东西 return 出去
  return { user, ready, bootstrap, login, register, logout }
})

