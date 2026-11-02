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
// 函数(T 标的是 { user: User })
// 导出 常量 函数名=(参数)=>请求<返回 Promise<{ user: User }>>(路径+请求体（body）)
export const fetchMe = () => http.get<{ user: User }>('/auth/me')
export const login = (body: LoginInput) => http.post<{ user: User }>('/auth/login', body)
export const register = (body: RegisterInput) => http.post<{ user: User }>('/auth/register', body)
export const logout = () => http.post<void>('/auth/logout')