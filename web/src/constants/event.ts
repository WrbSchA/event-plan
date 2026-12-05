// 事件的标签、心情与颜色

// 事件标签，固定四类
export const EVENT_TAGS = ['学习', '生活', '工作', '其他'] as const
export type EventTag = (typeof EVENT_TAGS)[number]

// 标签对应的点色
export const TAG_COLOR: Record<EventTag, string> = {
  学习: '#8C7B6B',
  生活: '#B8A69B',
  工作: '#6B625C',
  其他: '#C9BFB7',
}

// 心情选项，key 存库、face 展示
export const EVENT_MOODS = [
  { key: '开心', face: '>u<' },
  { key: '难过', face: 'T-T' },
  { key: '生气', face: '`^´' },
  { key: '平静', face: '·-·' },
] as const
export type EventMood = (typeof EVENT_MOODS)[number]['key']

// 取心情表情，缺省平静
export function moodFace(mood: string): string {
  return EVENT_MOODS.find((m) => m.key === mood)?.face ?? '·-·'
}

// 时间显示

// '2026-11-26' 转 '11月26日'
export function monthDay(dateKey: string): string {
  const [, m, d] = dateKey.split('-')
  return `${Number(m)}月${Number(d)}日`
}

type TimeShape = {
  startDate: string
  startTime: string | null
  endDate: string | null
  endTime: string | null
}

// 拼接可读的时间描述
export function formatWhen(t: TimeShape): string {
  const start = monthDay(t.startDate)
  const startFull = t.startTime ? `${start} ${t.startTime}` : start

  if (!t.endDate) {
    if (!t.startTime) return start
    return t.endTime ? `${startFull}–${t.endTime}` : startFull
  }

  const end = monthDay(t.endDate)
  const endFull = t.endTime ? `${end} ${t.endTime}` : end
  return `${startFull} – ${endFull}`
}

// 格式化创建时间
export function formatCreated(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
