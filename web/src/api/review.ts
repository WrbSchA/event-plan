import { http } from './client'

// 一条记录的摘要（回顾页只显示标题，不显示正文）
export interface ReviewDayItem {
  id: number
  title: string
  tag: string
  mood: string
  // 这一行是记录还是重要日子：重要日子用菱形 + 陶土色，且不显示心情
  kind: 'event' | 'milestone'
}

export interface ReviewDay {
  date: string // 'YYYY-MM-DD'
  items: ReviewDayItem[]
}

// 本月有步骤被勾过的计划
export interface ReviewPlan {
  id: number
  title: string
  status: 'DOING' | 'DONE' | 'DROPPED'
  doneThisMonth: number
  stepTotal: number
  doneTotal: number
  lastDoneAt: string // 'YYYY-MM-DD'
}

export interface ReviewResult {
  month: string // 'YYYY-MM'
  eventCount: number
  activeDays: number
  schedule: { done: number; total: number }
  weatherDays: number
  tags: { tag: string; count: number }[]
  plans: ReviewPlan[]
  // 'YYYY-MM-DD' → 当天记录条数，给热力图用
  heat: Record<string, number>
  days: ReviewDay[]
}

export const getReview = (month: string) =>
  http.get<ReviewResult>('/review', { params: { month } })

// ── 年度回顾
export interface YearMonthPoint {
  month: string // '2026-01'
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

export const getYearReview = (year: string) =>
  http.get<YearResult>('/review/year', { params: { year } })
