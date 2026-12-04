import { http } from './client'

// 侧边栏「本月拾光」用的两个数字。
// 单独接口而不是复用 /review：侧边栏是常驻的，
// 不该为两个数字把热力图和按天列表一起查出来。
export interface SummaryResult {
  month: string // 'YYYY-MM'
  eventCount: number
  stepCount: number
}

export const getSummary = (month: string) =>
  http.get<SummaryResult>('/summary', { params: { month } })
