import { http } from './client'
// 复用分页类型，不要重新定义一份：
// 两处定义早晚会漂移，比如一边加了 totalPages 一边没加
import type { PageResult } from './events'

// ── 和 service 里的 DayPlanItemDto 一字不差
// 字段名写错（比如 startTime 写成 start）TS 不会报——只要你不读它，
// 但页面上那个格子永远是空的
export interface DayPlanItem {
  id: number
  startTime: string   // '09:00'
  endTime: string     // '10:30'
  content: string
  // 是否已完成。只有"手动勾选"为 true，和当前时间无关
  isDone: boolean
}

export interface DayPlan {
  id: number
  planDate: string    // 'YYYY-MM-DD'
  // 后端算好的"能不能改"，前端不自己判断今天
  editable: boolean
  items: DayPlanItem[]
}

// 列表摘要：卡片只要这些
export interface DayPlanSummary {
  id: number
  planDate: string
  itemCount: number
  firstStart: string | null
  lastEnd: string | null
  editable: boolean
}

// 提交时的一行：没有 id（数据库生成），没有 sortOrder（后端按开始时间排）
export interface SaveDayPlanItem {
  startTime: string
  endTime: string
  content: string
  // ★ 整表替换会先删光再重建，所以把勾选状态一起交回去，
  //   否则"改个时间点保存"会把所有勾清空
  isDone: boolean
}

// 取某一天。plan 为 null = 这天还没排，是正常状态
export const getDayPlan = (date: string) =>
  http.get<{ plan: DayPlan | null }>(`/day-plans/${date}`)

// 整表保存。传空数组 = 清空（后端会删掉这张表）
export const saveDayPlan = (date: string, items: SaveDayPlanItem[]) =>
  http.put<{ plan: DayPlan | null }>(`/day-plans/${date}`, { items })

// 勾选 / 取消勾选某一行。
// 只回 { ok: true }：调用方已经在本地把状态改过了（乐观更新），
// 不需要再拿整张表回来重渲染
export const toggleDayPlanItem = (id: number, isDone: boolean) =>
  http.patch<{ ok: true }>(`/day-plans/items/${id}`, { isDone })

export const listDayPlans = (params: { page: number; size: number }) =>
  http.get<PageResult<DayPlanSummary>>('/day-plans', { params })

export const deleteDayPlan = (id: number) => http.delete<void>(`/day-plans/${id}`)
