// 每日日程接口
import { http } from './client'
// 复用分页类型
import type { PageResult } from './events'

// 日程条目，字段与后端一致
export interface DayPlanItem {
  id: number
  startTime: string   // 开始时间
  endTime: string     // 结束时间
  content: string
  // 是否已完成
  isDone: boolean
}

export interface DayPlan {
  id: number
  planDate: string    // 日期
  // 是否可编辑
  editable: boolean
  items: DayPlanItem[]
}

// 列表卡片摘要
export interface DayPlanSummary {
  id: number
  planDate: string
  itemCount: number
  firstStart: string | null
  lastEnd: string | null
  editable: boolean
}

// 提交的日程条目
export interface SaveDayPlanItem {
  startTime: string
  endTime: string
  content: string
  // 勾选状态一起保存
  isDone: boolean
}

// 取某天日程
export const getDayPlan = (date: string) =>
  http.get<{ plan: DayPlan | null }>(`/day-plans/${date}`)

// 整表保存
export const saveDayPlan = (date: string, items: SaveDayPlanItem[]) =>
  http.put<{ plan: DayPlan | null }>(`/day-plans/${date}`, { items })

// 勾选或取消某一行
export const toggleDayPlanItem = (id: number, isDone: boolean) =>
  http.patch<{ ok: true }>(`/day-plans/items/${id}`, { isDone })

// 分页查询日程列表
export const listDayPlans = (params: { page: number; size: number }) =>
  http.get<PageResult<DayPlanSummary>>('/day-plans', { params })

// 删除整张日程
export const deleteDayPlan = (id: number) => http.delete<void>(`/day-plans/${id}`)
