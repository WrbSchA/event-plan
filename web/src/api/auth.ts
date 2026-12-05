// 账号与登录接口
import { http } from './client'

export interface User {
  id: number
  email: string
  nickname: string
  createdAt: string
}
export interface LoginInput {
  email: string
  password: string
}
export interface RegisterInput extends LoginInput {
  nickname: string
}

export interface UpdateProfileInput {
  nickname: string
}
export interface PasswordInput {
  currentPassword: string
  newPassword: string
}

// 获取当前用户
export const fetchMe = () => http.get<{ user: User }>('/auth/me')
// 登录
export const login = (body: LoginInput) => http.post<{ user: User }>('/auth/login', body)
// 注册
export const register = (body: RegisterInput) => http.post<{ user: User }>('/auth/register', body)
// 退出登录
export const logout = () => http.post<void>('/auth/logout')
// 修改个人资料
export const updateProfile = (body: UpdateProfileInput) =>
  http.patch<{ user: User }>('/auth/me', body)
// 修改密码
export const changePassword = (body: PasswordInput) =>
  http.patch<{ ok: true }>('/auth/password', body)