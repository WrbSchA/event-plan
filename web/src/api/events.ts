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
  // "中间表"模型
  tags: EventTag[]
}
// 泛型分页结果：以后计划、标签列表都能复用它
export interface PageResult<T> {
  // T是泛型参数，是占位符
  list: T[]
  total: number
  page: number
  size: number
}
// 定义"查询参数"的类型，描述"调用列表接口时，要传哪些参数"
// 在 Web 开发里，Query 特指"URL 上的 ? 后面的参数"
export interface ListEventsQuery {
  page: number
  size: number
  // ── 以下五个都是可选：不传就不筛
  // axios 会自动丢掉 undefined 的字段，不会拼成 ?keyword=undefined
  keyword?: string
  tagId?: number
  // ISO 字符串。边界（当天 00:00 / 23:59:59.999）由前端算，
  // 因为只有前端知道用户所在时区
  from?: string
  to?: string
  importance?: number
}
// http.get<返回类型>(路径, { params })
// params 会被 axios 拼成 query string，即 /api/events?page=1&size=10
export const listEvents = (params: ListEventsQuery) =>
  http.get<PageResult<EventItem>>('/events', { params })

// 请求体：这是"我发出去的"，字段和响应体不完全一样
// 比如没有 id（服务端生成）、happenedAt 是 string（Date 要序列化）
export interface CreateEventInput {
  title: string
  content?: string | null
  //ISO 字符串。传 Date 对象 axios 也会序列化，但明确写成 string 能强制调用方先做转换，少一类bug
  happenedAt: string
  category?: string | null
  importance: number
  tagIds: number[]
}
export const createEvent = (body: CreateEventInput) =>
  http.post<{ event: EventItem }>('/events', body)

// 路径参数用模板字符串真的拼进去，不是写 ':id' 占位符
export const getEvent = (id: number) =>
  http.get<{ event: EventItem }>(`/events/${id}`)
// 更新：所有字段可选，因为 PATCH 只改传了的
// 注意 happenedAt 仍然是 string（ISO），和创建时一致
export interface UpdateEventInput {
  title?: string
  content?: string | null
  happenedAt?: string
  category?: string | null
  importance?: number
  tagIds?: number[]
}
export const updateEvent = (id: number, body: UpdateEventInput) =>
  // ★ 路径是 /events/${id}（复数）——和后端 app.use('/api/events', ...) 一致
  //   写成 /event/ 会 404，axios 抛错，界面只显示"请求失败，请重试"
  http.patch<{ event: EventItem }>(`/events/${id}`, body)
// 后端返回 204，没有响应体，所以泛型用 void
export const deleteEvent = (id: number) =>
  http.delete<void>(`/events/${id}`)

// 日历上一条事件的形状。
// 比 EventItem 少很多字段，因为格子里只放得下一行标题
export interface CalendarEventItem {
  id: number
  title: string
  // ★ ISO 串，不是 'YYYY-MM-DD'
  //   分组时要用 new Date(it) 还原成时刻，再按**本地时区**取年月日
  happenedAt: string
  importance: number
  category: string | null
  // 第一个标签的颜色，null 表示没标签
  color: string | null
}

// 按时间范围拉日历数据
// from / to 必须是完整 ISO 串（带 T 和 Z），
// 不是 'YYYY-MM-DD' —— 后者缺时分秒，后端不知道边界在哪
export const listCalendar = (from: string, to: string) =>
  http.get<{ list: CalendarEventItem[]; total: number }>('/events/calendar', {
    params: { from, to },
  })