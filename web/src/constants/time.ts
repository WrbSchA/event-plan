// ─────────────────────────────────────────────────────────────
// 时间的候选值
// 日程表和事件表单两处都要用同一份，所以放在 constants 里，
// 避免出现"日程页每 15 分钟一格、事件页每 30 分钟一格"这种不一致
//
// 只铺到 15 分钟，不铺 1440 项：
// 下拉里 96 项已经能一眼扫完，12:03 这种值靠输入框打字 +
// allow-create 直接生成，不需要为它把列表撑到上千项
// ─────────────────────────────────────────────────────────────

export const TIME_OPTIONS = Array.from({ length: 96 }, (_, i) => {
  const h = Math.floor((i * 15) / 60)
  const m = (i * 15) % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
})

// 手输的时间补零成 'HH:mm'：'9:5' → '09:05'
// 补不出来（'25:00'、'下午三点'）返回 null，由调用方决定怎么报错。
// 有了 allow-create，用户可以打出任何字符串，所以这一步不能省：
// 不补零的话 '9:5' 和 '09:05' 在字符串比较里是两种东西，
// "结束晚于开始"的判断会直接失效
export function normalizeTime(s: string): string | null {
  const m = /^(\d{1,2}):(\d{1,2})$/.exec(s.trim())
  if (!m) return null
  const h = Number(m[1])
  const mi = Number(m[2])
  if (h > 23 || mi > 59) return null
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`
}
