// ─────────────────────────────────────────────────────────────
// 事件的三个"固定选项"集中在这里
// 为什么要单独一个文件：标签、心情、颜色三样东西，
// 表单、列表、详情、日历、首页五处都要用。
// 如果各写一份，改一个标签就要改五个地方，漏一个就出现
// "表单里有『其他』，日历里没有"这种鬼问题
// ─────────────────────────────────────────────────────────────

// 标签：固定四类，顺序就是界面上从左到右的顺序
// as const 让 TS 把数组推成 ['学习','生活','工作','其他'] 这种字面量元组，
// 而不是 string[] —— 只有这样下面的 EventTag 才是"四个值之一"，不是"任意字符串"
export const EVENT_TAGS = ['学习', '生活', '工作', '其他'] as const
export type EventTag = (typeof EVENT_TAGS)[number]

// 四个标签的"点色"。
// ★ 全部从米色 #DDD0C8 往深/往冷调出来的，没有一个是新色相。
//   原因：整站只有米色 + 深灰 + 一处陶土红（逾期），
//   这里给四个彩色（蓝/绿/黄/紫），页面立刻变成调色板。
//   只在 6px 的小圆点和日历的 2px 色条上用，不铺大面积
export const TAG_COLOR: Record<EventTag, string> = {
  学习: '#8C7B6B',
  生活: '#B8A69B',
  工作: '#6B625C',
  其他: '#C9BFB7',
}

// 心情：key 是存进数据库的值，face 是显示用的颜文字
// ★ 存 key 不存颜文字：颜文字是"长相"，将来想换一套表情包，
//   只改这张表就行，不用动数据库里的一个字
export const EVENT_MOODS = [
  { key: '开心', face: '>u<' },
  { key: '难过', face: 'T-T' },
  { key: '生气', face: '`^´' },
  { key: '平静', face: '·-·' },
] as const
export type EventMood = (typeof EVENT_MOODS)[number]['key']

// 数据库里存的可能是旧值（比如以后改了选项名），兜底一个平静
export function moodFace(mood: string): string {
  return EVENT_MOODS.find((m) => m.key === mood)?.face ?? '·-·'
}

// ─────────────────────────────────────────────────────────────
// 时间显示
// ─────────────────────────────────────────────────────────────

// '2026-11-26' → '11月26日'
// ★ 用 split 手拆，不用 new Date()：
//   new Date('2026-11-26') 会被当成 UTC 零点，东八区取出来是 26 日 08:00，
//   看着没问题；但如果哪天变成 new Date('2026-11-26T00:00') 是本地零点，
//   换个时区就差一天。字符串拆永远是 26 日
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

// 把四个字段拼成一句人能读的话。三种情况：
//   单日、没时间   → 11月26日
//   单日、有时间   → 11月26日 14:00   或   11月26日 14:00–16:30
//   跨天          → 11月26日 08:00 – 11月28日 18:00
// 列表卡片、详情面板、首页都用它，所以只写一次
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

// 详情页第一行："创建于 11 月 26 日 21:04"
// createdAt 是完整的 ISO 时刻，这里必须用本地时区取，
// 因为用户看到的是"我几点按的保存"
export function formatCreated(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
