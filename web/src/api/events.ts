import { http } from './client'

// 标签：后端已经摊平成 { id, name, color }，前端直接照抄
export interface EventTag {
  id: number
  name: string
  color: string   // 形如 "#2563EB"，直接能塞进 style
}

// 单条事件。字段名必须和后端 EventListItem 一字不差
export interface EventItem {
  id: number
  title: string
  content: string | null     // 后端可空，前端也必须可空，否则 TS 会骗你
  happenedAt: string         // ★ 注意这里是 string 不是 Date
  category: string | null
  importance: number
  tags: EventTag[]
}

// 泛型分页结果：以后计划、标签列表都能复用它
export interface PageResult<T> {
  list: T[]
  total: number
  page: number
  size: number
}

export interface ListEventsQuery {
  page: number
  size: number
}

// http.get<返回类型>(路径, { params })
// params 会被 axios 拼成 query string，即 /api/events?page=1&size=10
export const listEvents = (params: ListEventsQuery) =>
  http.get<PageResult<EventItem>>('/events', { params })
