import { http } from './client'
// 只引用类型
import type { PageResult } from './events'
// 和后端 Prisma 的 PlanStatus 一致。
// 前端自己写一份联合类型，而不是去 import 后端的枚举——
// 前后端是两份代码，唯一的契约就是"这三个字符串"
export type PlanStatus = 'DOING' | 'DONE' | 'DROPPED'
// ★ 枚举 → 展示的映射表
// Record<PlanStatus, ...> 要求三个键一个不少：
// 将来加了第四个状态，这里会直接编译报错，不用等用户看到空标签
// <键的类型,值的类型>
export const PLAN_STATUS: Record<PlanStatus, { label: string; color: string; bg: string }> = {
  DOING: { label: '进行中', color: '#2563EB', bg: '#eef2ff' },
  DONE: { label: '已完成', color: '#1D9E75', bg: '#e8f6f1' },
  DROPPED: { label: '已放弃', color: '#9aa0a6', bg: '#f2f3f5' }
}
// 遍历用的列表。
// 为什么不直接 v-for 遍历 PLAN_STATUS：Object.keys 返回 string[]，
// 模板里 :value="key" 会变成 string，赋给 PlanStatus 类型的地方就会报错。
// 这里断言一次，模板里拿到的就是 PlanStatus，全程有类型
export const PLAN_STATUS_LIST = Object.keys(PLAN_STATUS) as PlanStatus[]
// 和 PlanListItem 一字不差
export interface PlanItem {
  id: number
  title: string
  description: string | null
  startDate: string | null   // 'YYYY-MM-DD'，不是 Date
  dueDate: string | null
  status: PlanStatus
  stepCount: number
  doneCount: number
  createdAt: string
}
export interface ListPlansQuery {
  page: number
  // ★ 是 size 不是 siza：这个字段名必须和后端 query 参数一致，
  //   写错了 axios 就会拼出 ?siza=10，后端收不到 size，永远用默认值 10
  size: number
  // 不传 = 不筛（「全部」标签页）
  status?: PlanStatus
}

// 列表：GET /api/plans?page=1&size=10&status=DOING
// 和事件列表同样用泛型 PageResult<PlanItem>
export const listPlans = (params: ListPlansQuery) =>
  http.get<PageResult<PlanItem>>('/plans', { params })

// 创建请求体
// 日期传 'YYYY-MM-DD' 字符串，不是 toISOString()
// ★ ISO 长串会被后端 regex 拒掉（400），这是刻意的：
//   让错误在开发期暴露，而不是变成"差一天"藏进数据库
export interface CreatePlanInput {
  title: string
  description?: string | null
  startDate?: string | null
  dueDate?: string | null
  status?: PlanStatus
  // 只传内容，顺序就是数组顺序；sortOrder 由后端生成
  steps: string[]
}

// 返回 { plan }，和事件的 { event } 一样是单个对象
export const createPlan = (body: CreatePlanInput) =>
  http.post<{ plan: PlanItem }>('/plans', body)
