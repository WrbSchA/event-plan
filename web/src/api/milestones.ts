// 重要日子接口
import { http } from './client'

// 一条重要日子
export interface MilestoneItem {
  id: number
  title: string
  date: string       // 日期
  note: string | null
  yearly: boolean
}

export interface SaveMilestoneInput {
  title: string
  date: string
  note?: string | null
  yearly?: boolean
}

// 全量查询重要日子
export const listMilestones = () => http.get<MilestoneItem[]>('/milestones')

// 新建重要日子
export const createMilestone = (body: SaveMilestoneInput) =>
  http.post<{ milestone: MilestoneItem }>('/milestones', body)

// 更新重要日子
export const updateMilestone = (id: number, body: Partial<SaveMilestoneInput>) =>
  http.patch<{ milestone: MilestoneItem }>(`/milestones/${id}`, body)

// 删除重要日子
export const deleteMilestone = (id: number) =>
  http.delete<{ ok: true }>(`/milestones/${id}`)
