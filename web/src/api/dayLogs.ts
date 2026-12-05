// 每日天气记录接口
import { http } from './client'

// 天气选项，由好到差
export const WEATHERS = ['晴', '多云', '雨', '雪'] as const
export type Weather = (typeof WEATHERS)[number]

export interface DayLogResult {
  date: string
  weather: string | null
  // 当月各天气天数
  stats: Record<string, number>
}

// 查某天记录与当月统计
export const getDayLog = (date: string) =>
  http.get<DayLogResult>('/day-logs', { params: { date } })

// 保存天气，null 表示取消
export const setWeather = (date: string, weather: string | null) =>
  http.put<DayLogResult>('/day-logs', { date, weather })
