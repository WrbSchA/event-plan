/**
 * 农历日 / 节气 / 节日
 *
 * 全部本地算，不引第三方库，两个原因：
 *   ① 农历交给浏览器内置的 ICU 中国历（Intl 的 'u-ca-chinese'），
 *      闰月、大小月它都算好了，比自己维护一张 1900–2100 的位表可靠得多；
 *   ② 节气用太阳视黄经算，黄经每跨过一个 15° 的整数倍就是换一个节气，
 *      精度 0.01° 左右（约 15 分钟），判断"落在哪一天"完全够。
 *
 * 两者都不联网、不带时区数据，刷新多少次结果都一样。
 */

// ─────────────────────────────────────────────────────────────
// 农历
// ─────────────────────────────────────────────────────────────

const LUNAR_FMT = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
  month: 'long',
  day: 'numeric',
})

// ICU 里十一 / 十二月有可能给"十一月"，也可能给"冬月"，
// 统一成日历上更好看的写法
const MONTH_ALIAS: Record<string, string> = {
  十一月: '冬月',
  十二月: '腊月',
}

function normalizeMonth(raw: string): string {
  return MONTH_ALIAS[raw] ?? raw
}

const DIGITS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十']

/** 1 → 初一，11 → 十一，23 → 廿三，30 → 三十 */
function dayName(n: number): string {
  if (n <= 10) return `初${DIGITS[n] ?? ''}`
  if (n < 20) return `十${DIGITS[n - 10] ?? ''}`
  if (n === 20) return '二十'
  if (n < 30) return `廿${DIGITS[n - 20] ?? ''}`
  return '三十'
}

const lunarCache = new Map<string, { month: string; day: number }>()

function lunarOf(date: Date): { month: string; day: number } {
  const key = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
  const hit = lunarCache.get(key)
  if (hit) return hit

  const parts = LUNAR_FMT.formatToParts(date)
  const month = parts.find((p) => p.type === 'month')?.value ?? ''
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? 0)
  const out = { month: normalizeMonth(month), day }
  lunarCache.set(key, out)
  return out
}

// ─────────────────────────────────────────────────────────────
// 节气
// ─────────────────────────────────────────────────────────────

// 从春分（黄经 0°）开始，每往后一个节气黄经加 15°
const TERMS = [
  '春分', '清明', '谷雨', '立夏', '小满', '芒种',
  '夏至', '小暑', '大暑', '立秋', '处暑', '白露',
  '秋分', '寒露', '霜降', '立冬', '小雪', '大雪',
  '冬至', '小寒', '大寒', '立春', '雨水', '惊蛰',
]

const RAD = Math.PI / 180

/**
 * 某一时刻太阳的视黄经（度，0~360）
 * 用的是 Meeus《天文算法》第 25 章的低精度太阳位置公式，
 * 1900–2100 年间误差 < 0.01°，换算成时间约 ±15 分钟
 */
function sunLongitude(at: Date): number {
  const jd = at.getTime() / 86400000 + 2440587.5
  const T = (jd - 2451545) / 36525

  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T
  const M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) * RAD

  const C =
    (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M) +
    (0.019993 - 0.000101 * T) * Math.sin(2 * M) +
    0.000289 * Math.sin(3 * M)

  // 章动 + 光行差，只保留主项
  const omega = (125.04 - 1934.136 * T) * RAD
  const lon = L0 + C - 0.00569 - 0.00478 * Math.sin(omega)

  return ((lon % 360) + 360) % 360
}

/**
 * 这一天是不是某个节气。是就返回节气名，不是返回 null。
 *
 * 做法：取东八区当天 0 点和次日 0 点的黄经，
 * 看这一昼夜里有没有跨过某个 15° 的整数倍。
 * 不直接解方程，是因为"落在哪一天"只关心区间，不需要精确到分秒。
 */
function solarTermOf(y: number, m1: number, d: number): string | null {
  // 东八区 0 点 = UTC 前一天 16 点
  const from = Date.UTC(y, m1 - 1, d, 0, 0) - 8 * 3600 * 1000
  const a = sunLongitude(new Date(from))
  const b = sunLongitude(new Date(from + 86400000))

  // 一天走 0.98° 左右；用取模算跨度，跨过 360°→0° 也不会变成负数
  const span = (b - a + 360) % 360

  for (let i = 0; i < TERMS.length; i++) {
    const target = i * 15
    const offset = (target - a + 360) % 360
    if (offset < span) return TERMS[i] ?? null
  }
  return null
}

// ─────────────────────────────────────────────────────────────
// 节日
// ─────────────────────────────────────────────────────────────

// 公历固定日期。只放真正会被人当"今天是什么日子"的，
// 妇女节、儿童节这类没有假期的先不占格子
const SOLAR_FEST: Record<string, string> = {
  '01-01': '元旦',
  '05-01': '劳动节',
  '10-01': '国庆节',
}

// 农历节日。键是「月|日」，月名用 normalizeMonth 之后的写法
const LUNAR_FEST: Record<string, string> = {
  '正月|1': '春节',
  '正月|15': '元宵',
  '五月|5': '端午',
  '七月|7': '七夕',
  '八月|15': '中秋',
  '九月|9': '重阳',
  '腊月|8': '腊八',
  '腊月|23': '小年',
}

export type DayKind = 'fest' | 'term' | 'lunar'

export interface DayInfo {
  /** 格子里那行小字：节日 > 节气 > 农历日（初一显示月名，如"冬月"） */
  text: string
  kind: DayKind
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}

const infoCache = new Map<string, DayInfo>()

/**
 * 日历格子右上角那行小字。
 * 优先级：公历节日 > 农历节日（含除夕）> 节气 > 农历日
 *
 * 农历这一段包在 try 里：Intl 的中国历依赖 ICU 数据，
 * 极少数精简运行时会抛 RangeError。真遇到了就只显示公历节日，
 * 不至于让整个日历页白屏。
 */
export function dayInfo(date: Date): DayInfo {
  const y = date.getFullYear()
  const m1 = date.getMonth() + 1
  const d = date.getDate()
  const key = `${y}-${m1}-${d}`

  const hit = infoCache.get(key)
  if (hit) return hit

  let info: DayInfo = { text: '', kind: 'lunar' }

  const solar = SOLAR_FEST[`${pad(m1)}-${pad(d)}`]

  let lunar: { month: string; day: number } | null = null
  try {
    lunar = lunarOf(date)
  } catch {
    lunar = null
  }

  if (solar) {
    info = { text: solar, kind: 'fest' }
  } else if (lunar) {
    const { month, day } = lunar
    // 除夕不在农历表里：它的日期是"腊月最后一天"，29 或 30 都可能。
    // 反查下一天是不是正月初一，比枚举更稳
    let next = { month: '', day: 0 }
    try {
      next = lunarOf(new Date(y, m1 - 1, d + 1))
    } catch {
      /* 同上，忽略 */
    }
    const isEve = month === '腊月' && next.month === '正月' && next.day === 1
    const lf = LUNAR_FEST[`${month}|${day}`]

    if (isEve) {
      info = { text: '除夕', kind: 'fest' }
    } else if (lf) {
      info = { text: lf, kind: 'fest' }
    } else {
      const term = solarTermOf(y, m1, d)
      if (term) info = { text: term, kind: 'term' }
      else info = { text: day === 1 ? month : dayName(day), kind: 'lunar' }
    }
  }

  infoCache.set(key, info)
  return info
}
