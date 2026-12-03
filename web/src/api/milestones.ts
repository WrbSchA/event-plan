import { http } from './client'

// 一条重要日子。字段和后端 MilestoneItem 一字不差
export interface MilestoneItem {
  id: number
  title: string
  date: string       // 'YYYY-MM-DD'
  note: string | null
  yearly: boolean
}

export interface SaveMilestoneInput {
  title: string
  date: string
  note?: string | null
  yearly?: boolean
}

// 全量。个人一年十几条，不分页 —— 也正因为如此，
// "每年重复"的展开可以放在前端做，后端不用写复杂的区间查询
export const listMilestones = () => http.get<MilestoneItem[]>('/milestones')

export const createMilestone = (body: SaveMilestoneInput) =>
  http.post<{ milestone: MilestoneItem }>('/milestones', body)

export const updateMilestone = (id: number, body: Partial<SaveMilestoneInput>) =>
  http.patch<{ milestone: MilestoneItem }>(`/milestones/${id}`, body)

export const deleteMilestone = (id: number) =>
  http.delete<{ ok: true }>(`/milestones/${id}`)
