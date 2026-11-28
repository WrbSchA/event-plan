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

// 函数(T 标的是 { user: User })
// 导出 常量 函数名=(参数)=>请求<返回 Promise<{ user: User }>>(路径+请求体（body）)
export const fetchMe = () => http.get<{ user: User }>('/auth/me')
export const login = (body: LoginInput) => http.post<{ user: User }>('/auth/login', body)
export const register = (body: RegisterInput) => http.post<{ user: User }>('/auth/register', body)
export const logout = () => http.post<void>('/auth/logout')
//改资料,返回 { user }，和登录/注册同构，方便 store 一行替换
export const updateProfile = (body: UpdateProfileInput) =>
  http.patch<{ user: User }>('/auth/me', body)
//改密码，后端只回 { ok: true }，没有业务数据要带回前端
export const changePassword = (body: PasswordInput) =>
  http.patch<{ ok: true }>('/auth/password', body)