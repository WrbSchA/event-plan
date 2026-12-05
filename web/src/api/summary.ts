// 侧边栏统计接口
import { http } from './client'

// 本月记录数与步骤数
export interface SummaryResult {
  month: string // 月份
  eventCount: number
  stepCount: number
}

// 取月度统计
export const getSummary = (month: string) =>
  http.get<SummaryResult>('/summary', { params: { month } })
