// 事件接口
import { http } from './client'
import type { EventMood, EventTag } from '@/constants/event'

// 单条事件
export interface EventItem {
  id: number
  title: string
  content: string | null
  // 日期字符串，不带时区
  startDate: string
  // 开始时间，可为空
  startTime: string | null
  // 结束日期，跨天才有
  endDate: string | null
  endTime: string | null
  location: string
  tag: EventTag
  mood: EventMood
  importance: number
  // 创建时刻
  createdAt: string
}

// 通用分页结果
export interface PageResult<T> {
  list: T[]
  total: number
  page: number
  size: number
}

// 列表查询参数
export interface ListEventsQuery {
  page: number
  size: number
  // 以下筛选条件都可选
  keyword?: string
  tag?: EventTag
  // 起止日期
  from?: string
  to?: string
  importance?: number
}

// 查事件列表
export const listEvents = (params: ListEventsQuery) =>
  http.get<PageResult<EventItem>>('/events', { params })

// 创建事件的请求体
export interface CreateEventInput {
  title: string
  content?: string | null
  startDate: string
  startTime?: string | null
  endDate?: string | null
  endTime?: string | null
  location: string
  tag: EventTag
  mood: EventMood
  importance: number
}

// 创建事件
export const createEvent = (body: CreateEventInput) =>
  http.post<{ event: EventItem }>('/events', body)

// 更新事件的请求体
export type UpdateEventInput = Partial<CreateEventInput>

// 更新事件
export const updateEvent = (id: number, body: UpdateEventInput) =>
  // 路径与后端路由一致
  http.patch<{ event: EventItem }>(`/events/${id}`, body)

// 取事件详情
export const getEvent = (id: number) =>
  http.get<{ event: EventItem }>(`/events/${id}`)

// 删除事件，无响应体
export const deleteEvent = (id: number) => http.delete<void>(`/events/${id}`)

// 日历

// 日历格子用的事件字段
export interface CalendarEventItem {
  id: number
  title: string
  startDate: string
  endDate: string | null
  startTime: string | null
  tag: EventTag
  mood: EventMood
  importance: number
}

// 按日期范围取日历事件
export const listCalendar = (from: string, to: string) =>
  http.get<{ list: CalendarEventItem[]; total: number }>('/events/calendar', {
    params: { from, to },
  })


// 去年同一天的事件
export const getOnThisDay = () =>
  http.get<{ date: string; list: EventItem[] }>('/events/on-this-day')
