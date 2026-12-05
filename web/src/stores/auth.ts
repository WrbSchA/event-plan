// 登录状态 store
import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  fetchMe,
  login as apiLogin,
  logout as apiLogout,
  register as apiRegister,
  updateProfile as apiUpdateProfile,
  changePassword as apiChangePassword,
  type LoginInput,
  type RegisterInput,
  type PasswordInput,
  type UpdateProfileInput,
  type User
} from '@/api/auth'

export const useAuthStore = defineStore('auth', () => {
  // 用户与初始化标记
  const user = ref<User | null>(null)
  const ready = ref(false)
  // 后端不可达，区别于未登录
  const unreachable = ref(false)
  // 初始化时查询登录态
  async function bootstrap() {
    if (ready.value) return
    try {
      const { user: me } = await fetchMe()
      user.value = me
      unreachable.value = false
    } catch (e) {
      const status = (e as { response?: { status?: number } }).response?.status
      user.value = null
      // 非 401 视为连不上
      unreachable.value = status !== 401
    } finally {
      ready.value = true
    }
  }
  // 登录
  async function login(body: LoginInput) {
    const { user: me } = await apiLogin(body)
    user.value = me
    ready.value = true // 已拿到用户，无需再探测
    unreachable.value = false
  }
  // 注册
  async function register(body: RegisterInput) {
    const { user: me } = await apiRegister(body)
    user.value = me
    ready.value = true
    unreachable.value = false
  }
  // 退出登录
  async function logout() {
    try {
      await apiLogout()
    } finally {
      user.value = null
    }
  }

  // 修改个人资料
  async function updateProfile(body: UpdateProfileInput) {
    const { user: me } = await apiUpdateProfile(body)
    // 整体替换用户信息
    user.value = me
  }

  // 修改密码，仅转发请求
  async function changePassword(body: PasswordInput) {
    await apiChangePassword(body)
  }

  // 暴露状态与方法
  return { user, ready, unreachable, bootstrap, login, register, logout, updateProfile, changePassword }
})

