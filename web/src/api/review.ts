// 回顾接口
import { http } from './client'

// 一条记录的摘要
export interface ReviewDayItem {
  id: number
  title: string
  tag: string
  mood: string
  // 记录或重要日子
  kind: 'event' | 'milestone'
}

export interface ReviewDay {
  date: string // 日期
  items: ReviewDayItem[]
}

// 本月有进展的计划
export interface ReviewPlan {
  id: number
  title: string
  status: 'DOING' | 'DONE' | 'DROPPED'
  doneThisMonth: number
  stepTotal: number
  doneTotal: number
  lastDoneAt: string // 最近完成
}

export interface ReviewResult {
  month: string // 月份
  eventCount: number
  activeDays: number
  schedule: { done: number; total: number }
  weatherDays: number
  tags: { tag: string; count: number }[]
  plans: ReviewPlan[]
  // 每天记录条数
  heat: Record<string, number>
  days: ReviewDay[]
}

// 取月度回顾
export const getReview = (month: string) =>
  http.get<ReviewResult>('/review', { params: { month } })

// 年度回顾
export interface YearMonthPoint {
  month: string // 月份
  eventCount: number
  stepCount: number
}

export interface YearResult {
  year: string
  eventCount: number
  activeDays: number
  stepCount: number
  milestoneCount: number
  months: YearMonthPoint[]
  topTag: { tag: string; count: number } | null
  topDay: { date: string; count: number } | null
}

// 取年度回顾
export const getYearReview = (year: string) =>
  http.get<YearResult>('/review/year', { params: { year } })
