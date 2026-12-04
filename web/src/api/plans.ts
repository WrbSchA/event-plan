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
  // 完成日期 'YYYY-MM-DD'，未完成是 null。
  // 它不参与列表卡片显示，但"本月完成几个计划"靠它
  doneAt: string | null
  stepCount: number
  doneCount: number
  createdAt: string
}
export interface ListPlansQuery {
  page: number
  size: number
  // 不传 = 不筛（「全部」标签页）
  status?: PlanStatus
}
export const listPlans = (params: ListPlansQuery) =>
  http.get<PageResult<PlanItem>>('/plans', { params })
// 请求体：日期传 'YYYY-MM-DD' 字符串
// ★ 不是 toISOString()。ISO 长串会被后端 regex 拒掉（400），
//   这是刻意的：让错误在开发期就暴露，而不是变成"日期差一天"藏进数据库
export interface CreatePlanInput {
  title: string
  description?: string | null
  startDate?: string | null
  // ★ 必填：不填后端直接 400。类型上也写成必填，
  //   这样漏传时是编译期报错，而不是运行时弹红框
  dueDate: string
  status?: PlanStatus
  // 只传内容，顺序就是数组顺序；sortOrder 由后端生成
  steps: string[]
}
export const createPlan = (body: CreatePlanInput) =>
  http.post<{ plan: PlanItem }>('/plans', body)

// 详情里的一步。
// ★ 字段名必须和后端 PlanStepItem 一字不差：
//   写成 done 而不是 isDone，TS 不会报错（只要你不读它），
//   但页面上永远是"未完成"
export interface PlanStepItem {
  id: number
  content: string
  isDone: boolean
  // 打勾那天，没勾是 null
  doneAt: string | null
  sortOrder: number
}

// 详情 = 列表项 + 完整步骤
// ★ 用 extends 而不是把 PlanItem 的 9 个字段重抄一遍：
//   重抄的话，将来列表加字段，详情这份不会自动跟着变，
//   而两处都能编译通过，你根本不会发现哪里不一致
export interface PlanDetail extends PlanItem {
  steps: PlanStepItem[]
}

// 编辑的请求体
// ★ 全部可选，且日期可以是 null —— null 的语义是"清空"，
//   不传（undefined）的语义是"不改"，两者不能混
export interface UpdatePlanInput {
  title?: string
  description?: string | null
  startDate?: string | null
  dueDate?: string | null
  status?: PlanStatus
}

// 读详情。返回 { plan }，所以泛型是 { plan: PlanDetail }
export const getPlan = (id: number) =>
  http.get<{ plan: PlanDetail }>(`/plans/${id}`)

// 改计划本身
export const updatePlan = (id: number, body: UpdatePlanInput) =>
  http.patch<{ plan: PlanItem }>(`/plans/${id}`, body)

// 删除：后端返回 204 没有响应体，所以泛型写 void
export const deletePlan = (id: number) =>
  http.delete<void>(`/plans/${id}`)

// 加一步。返回完整详情（因为加步骤可能把「已完成」改回「进行中」）
export const addStep = (planId: number, content: string) =>
  http.post<{ plan: PlanDetail }>(`/plans/${planId}/steps`, { content })

// 勾选 / 取消一步 ★ 今天的主角
// 返回完整详情：勾选可能联动改掉 plan.status，只返回 step 的话前端拿不到
export const setStepDone = (planId: number, stepId: number, isDone: boolean) =>
  http.patch<{ plan: PlanDetail }>(`/plans/${planId}/steps/${stepId}`, { isDone })

// 整单完成 / 整单撤销：一次请求改掉所有步骤、计划状态和完成日期。
// 不写成前端 for 循环：5 步就是 5 个请求，中途失败会停在"勾了一半"
export const setPlanDone = (planId: number, done: boolean) =>
  http.patch<{ plan: PlanDetail }>(`/plans/${planId}/complete`, { done })