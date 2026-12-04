import { http } from './client'
import type { EventMood, EventTag } from '@/constants/event'

// 单条事件。字段名必须和后端 EventListItem 一字不差
export interface EventItem {
  id: number
  title: string
  content: string | null
  // 'YYYY-MM-DD'。★ 是字符串不是 Date：
  // 日期没有"时刻"，一旦转成 Date 就会带上本地时区，
  // 在别的时区打开会整体差一天
  startDate: string
  // 'HH:mm' 或 null（这一天没填具体时间）
  startTime: string | null
  // 只有跨天事件才有值
  endDate: string | null
  endTime: string | null
  location: string
  tag: EventTag
  mood: EventMood
  importance: number
  // ISO 时刻，详情页第一行"创建于 …"用
  createdAt: string
}

// 泛型分页结果。计划、日程墙也都用它
export interface PageResult<T> {
  list: T[]
  total: number
  page: number
  size: number
}

// 列表的查询参数
export interface ListEventsQuery {
  page: number
  size: number
  // ── 以下五个都可选：不传就不筛。
  // axios 会自动丢掉 undefined 的字段，不会拼成 ?keyword=undefined
  keyword?: string
  tag?: EventTag
  // 'YYYY-MM-DD'。后端只认这个格式，不接收 ISO 时刻
  from?: string
  to?: string
  importance?: number
}

export const listEvents = (params: ListEventsQuery) =>
  http.get<PageResult<EventItem>>('/events', { params })

// 请求体："我发出去的"，字段和响应体不完全一样
// （没有 id、createdAt，这些都是服务端生成的）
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

export const createEvent = (body: CreateEventInput) =>
  http.post<{ event: EventItem }>('/events', body)

// PATCH：所有字段可选，没传的后端不动
export type UpdateEventInput = Partial<CreateEventInput>

export const updateEvent = (id: number, body: UpdateEventInput) =>
  // ★ 路径是 /events/${id}（复数），和后端 app.use('/api/events', ...) 一致
  http.patch<{ event: EventItem }>(`/events/${id}`, body)

export const getEvent = (id: number) =>
  http.get<{ event: EventItem }>(`/events/${id}`)

// 后端返回 204，没有响应体，所以泛型用 void
export const deleteEvent = (id: number) => http.delete<void>(`/events/${id}`)

// ─────────────────────────────────────────────────────────────
// 日历
// ─────────────────────────────────────────────────────────────

// 格子里只放得下一行标题，所以只取必要字段。
// ★ 给的是 startDate + endDate 两个日期，不是"展开好的日期数组"：
//   前端需要知道"这是第一天还是第 N 天"，才能把跨天事件
//   画成"首日有标题、后续只有一条淡淡色带"的样子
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

// from / to 是 'YYYY-MM-DD'（不是 ISO 时刻）：
// 日历只关心"哪一天到哪一天"，带上时分反而要多做一次时区换算
export const listCalendar = (from: string, to: string) =>
  http.get<{ list: CalendarEventItem[]; total: number }>('/events/calendar', {
    params: { from, to },
  })


// 去年今天：去年同一天写下的记录。
// 空数组是常态（大部分日子去年没有记录），前端据此整块不渲染
export const getOnThisDay = () =>
  http.get<{ date: string; list: EventItem[] }>('/events/on-this-day')
