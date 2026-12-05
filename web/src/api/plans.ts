// 计划接口
import { http } from './client'
// 复用分页类型
import type { PageResult } from './events'
// 计划状态，与后端一致
export type PlanStatus = 'DOING' | 'DONE' | 'DROPPED'
// 状态到样式的映射
export const PLAN_STATUS: Record<PlanStatus, { label: string; color: string; bg: string }> = {
  DOING: { label: '进行中', color: '#2563EB', bg: '#eef2ff' },
  DONE: { label: '已完成', color: '#1D9E75', bg: '#e8f6f1' },
  DROPPED: { label: '已放弃', color: '#9aa0a6', bg: '#f2f3f5' }
}
// 状态列表，供遍历
export const PLAN_STATUS_LIST = Object.keys(PLAN_STATUS) as PlanStatus[]
// 计划列表项
export interface PlanItem {
  id: number
  title: string
  description: string | null
  startDate: string | null   // 开始日期
  dueDate: string | null
  status: PlanStatus
  // 完成日期，可为空
  doneAt: string | null
  stepCount: number
  doneCount: number
  createdAt: string
}
export interface ListPlansQuery {
  page: number
  size: number
  // 不传则不过滤
  status?: PlanStatus
}
// 分页查询计划列表
export const listPlans = (params: ListPlansQuery) =>
  http.get<PageResult<PlanItem>>('/plans', { params })
// 创建计划，日期用字符串
export interface CreatePlanInput {
  title: string
  description?: string | null
  startDate?: string | null
  // 截止日期必填
  dueDate: string
  status?: PlanStatus
  // 步骤内容，顺序即数组顺序
  steps: string[]
}
// 创建计划
export const createPlan = (body: CreatePlanInput) =>
  http.post<{ plan: PlanItem }>('/plans', body)

// 计划详情里的一步
export interface PlanStepItem {
  id: number
  content: string
  isDone: boolean
  // 完成日期
  doneAt: string | null
  sortOrder: number
}

// 详情 = 列表项 + 步骤
export interface PlanDetail extends PlanItem {
  steps: PlanStepItem[]
}

// 编辑的请求体
export interface UpdatePlanInput {
  title?: string
  description?: string | null
  startDate?: string | null
  dueDate?: string | null
  status?: PlanStatus
}

// 读取计划详情
export const getPlan = (id: number) =>
  http.get<{ plan: PlanDetail }>(`/plans/${id}`)

// 更新计划
export const updatePlan = (id: number, body: UpdatePlanInput) =>
  http.patch<{ plan: PlanItem }>(`/plans/${id}`, body)

// 删除计划
export const deletePlan = (id: number) =>
  http.delete<void>(`/plans/${id}`)

// 添加一步
export const addStep = (planId: number, content: string) =>
  http.post<{ plan: PlanDetail }>(`/plans/${planId}/steps`, { content })

// 勾选或取消一步
export const setStepDone = (planId: number, stepId: number, isDone: boolean) =>
  http.patch<{ plan: PlanDetail }>(`/plans/${planId}/steps/${stepId}`, { isDone })

// 整单完成或撤销
export const setPlanDone = (planId: number, done: boolean) =>
  http.patch<{ plan: PlanDetail }>(`/plans/${planId}/complete`, { done })