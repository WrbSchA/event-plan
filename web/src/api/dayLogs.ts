import { http } from './client'

// ── 天气的四个选项
// ★ 顺序就是界面上的顺序：从"最好"到"最差"，
//   常用的一档（晴、多云）放前面，手不用横跨整行
// ★ 存的是这两个汉字本身，不是 'sunny' 这种 key。
//   理由：后端 schema 是 VARCHAR，加了「风」也只是多一项；
//   而多一层 key→中文的映射，只会多一处"忘了同步"的地方
export const WEATHERS = ['晴', '多云', '雨', '雪'] as const
export type Weather = (typeof WEATHERS)[number]

export interface DayLogResult {
  date: string
  weather: string | null
  // 当月每种天气各几天，键就是天气名
  stats: Record<string, number>
}

// 某一天 + 当月统计。首页只查今天
export const getDayLog = (date: string) =>
  http.get<DayLogResult>('/day-logs', { params: { date } })

// 点一下即存。weather 传 null = 取消当天记录
export const setWeather = (date: string, weather: string | null) =>
  http.put<DayLogResult>('/day-logs', { date, weather })
