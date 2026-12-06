<!-- 日历页：标记重要日子，看当月事件 -->
<template>
  <section>
    <header class="head">
      <div class="head-left">
        <div class="head-text">
          <h2 class="title">日历</h2>
          <p class="sub">标记重要的日子</p>
        </div>
        <!-- 回顾入口 -->
        <router-link class="review-link" :to="`/review/${month}`">
          本月回顾 <span class="rl-go">→</span>
        </router-link>
      </div>
      <div class="nav">
        <el-button size="small" @click="shiftMonth(-1)">←</el-button>
        <span class="ym">{{ ymLabel }}</span>
        <el-button size="small" @click="shiftMonth(1)">→</el-button>
        <el-button size="small" link @click="goToday">回到本月</el-button>
      </div>
    </header>

    <!-- 常驻表单：编辑选中那天的重要日子 -->
    <div class="mile-bar">
      <el-date-picker
        v-model="form.date"
        type="date"
        value-format="YYYY-MM-DD"
        :clearable="false"
        placeholder="选一天"
        class="mile-date"
        @change="onDatePick"
      />
      <el-input
        v-model="form.title"
        class="mile-title"
        maxlength="12"
        placeholder="重要日子，例如 英语六级"
        clearable
        @keyup.enter="save"
      />
      <el-checkbox v-model="form.yearly" class="mile-yearly">每年</el-checkbox>
      <el-button type="primary" :disabled="!canSave" :loading="saving" @click="save">
        保存
      </el-button>
      <!-- 删除按钮：载入条目后才出现 -->
      <el-button v-if="editingId !== null" class="mile-del" @click="remove">删除</el-button>
    </div>

    <!-- 加载失败 -->
    <div v-if="error" class="panel state">
      <p class="state-title">加载失败了</p>
      <p class="state-tip">{{ error }}</p>
      <el-button @click="load">重试</el-button>
    </div>

    <div v-else class="panel" :class="{ dim: loading }">
      <!-- 星期表头 -->
      <div class="weekdays">
        <span v-for="w in WEEKDAYS" :key="w">{{ w }}</span>
      </div>

      <!-- 日历网格：7 列，行数动态 -->
      <div
        class="grid"
        :style="{ gridTemplateRows: `repeat(${rows}, minmax(92px, auto))` }"
      >
        <div
          v-for="c in cells"
          :key="c.key"
          class="cell"
          :class="{ out: !c.inMonth, today: c.key === todayKey, sel: c.key === selected }"
          @click="selectDay(c.key)"
        >
          <!-- 日期 + 农历 -->
          <div class="dayline">
            <span class="day">{{ c.day }}</span>
            <span v-if="c.lunar" class="lunar" :class="c.lunarKind">{{ c.lunar }}</span>
          </div>

          <div class="items">
            <!-- 手机端用小圆点表示"这天有内容" -->
            <span class="dots" aria-hidden="true">
              <i v-for="n in Math.min(dayMarkCount(c.key), 3)" :key="n" class="dot" />
            </span>

            <!-- 重要日子：最多显示两条 -->
            <span
              v-for="m in dayMilestones(c.key).slice(0, 2)"
              :key="m.id"
              class="mile"
              :title="m.title + (m.yearly ? '（每年）' : '')"
              @click.stop="pick(m)"
            >
              {{ m.title }}
            </span>

            <!-- 事件计数：点开看当天 -->
            <span
              v-if="dayEvents(c.key).length"
              class="ev-count"
              @click.stop="openDay(c.key)"
            >
              · {{ dayEvents(c.key).length }} 个事件
            </span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { listCalendar, type CalendarEventItem } from '@/api/events'
import {
  createMilestone,
  deleteMilestone,
  listMilestones,
  updateMilestone,
  type MilestoneItem,
} from '@/api/milestones'
import { dayInfo, type DayKind } from '@/utils/lunar'
import { occurrencesBetween, type Occurrence } from '@/utils/milestone'
import { usePageCache } from '@/stores/pageCache'

const route = useRoute()
const router = useRouter()

// 星期表头：周一开头
const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

const events = ref<CalendarEventItem[]>([])
const loading = ref(false)
const error = ref<string | null>(null)

// 页面数据缓存：切走再回来先用旧数据渲染，避免每次闪一下
const CACHE_KEY = 'calendar'
type CalendarCache = {
  month: string
  events: CalendarEventItem[]
  milestones: MilestoneItem[]
}

const pageCache = usePageCache()
// 有缓存时，刷新走静默模式
let silent = false
// 只在首次进入时尝试恢复
let restored = false

// 用缓存垫上：月份一致才复用
function restoreCache() {
  const c = pageCache.get<CalendarCache>(CACHE_KEY)
  if (!c || c.month !== month.value) return
  events.value = c.events
  milestones.value = c.milestones
  silent = true
}

// 写入缓存
function saveCache() {
  pageCache.set(CACHE_KEY, {
    month: month.value,
    events: events.value,
    milestones: milestones.value,
  })
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}

// 拼成 'YYYY-MM'
function toMonthKey(y: number, m1: number) {
  return `${y}-${pad(m1)}`
}

// 日期转本地 'YYYY-MM-DD'
function toDateKey(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// 当前月份，'YYYY-MM'
const now = new Date()
const month = ref(toMonthKey(now.getFullYear(), now.getMonth() + 1))

// 从 URL 读月份，默认本月
function readQuery() {
  const raw = route.query.month
  if (typeof raw === 'string' && /^\d{4}-\d{2}$/.test(raw)) {
    const m1 = Number(raw.slice(5))
    if (m1 >= 1 && m1 <= 12) {
      month.value = raw
      return
    }
  }
  const n = new Date()
  month.value = toMonthKey(n.getFullYear(), n.getMonth() + 1)
}

// 生成日历格子
const cells = computed(() => {
  const [y, m] = month.value.split('-').map(Number)
  // 取 1 号是周几
  const firstWeekday = new Date(y!, m! - 1, 1).getDay()
  // 换算成周一开头
  const offset = (firstWeekday + 6) % 7
  // 当月天数
  const daysInMonth = new Date(y!, m!, 0).getDate()
  // 向上取整出行数
  const total = Math.ceil((offset + daysInMonth) / 7) * 7

  const out: {
    key: string
    day: number
    inMonth: boolean
    lunar: string
    lunarKind: DayKind
  }[] = []
  for (let i = 0; i < total; i++) {
    // 用 Date 借位算日期
    const d = new Date(y!, m! - 1, 1 - offset + i)
    // 农历与节日信息
    const info = dayInfo(d)
    out.push({
      key: toDateKey(d),
      day: d.getDate(),
      // 是否在当月
      inMonth: d.getMonth() === m! - 1,
      lunar: info.text,
      lunarKind: info.kind,
    })
  }
  return out
})

const rows = computed(() => cells.value.length / 7)

// 事件按开始日期归类
const byDate = computed(() => {
  const map: Record<string, CalendarEventItem[]> = {}
  for (const e of events.value) {
    const arr = map[e.startDate]
    if (arr) arr.push(e)
    else map[e.startDate] = [e]
  }
  return map
})

// 查某天的事件
function dayEvents(key: string): CalendarEventItem[] {
  return byDate.value[key] ?? []
}

const ymLabel = computed(() => {
  const [y, m] = month.value.split('-').map(Number)
  // 月份文字标签
  return `${y!} 年 ${m!} 月`
})

const todayKey = toDateKey(new Date())

// 重要日子：选中、编辑、表单
const milestones = ref<MilestoneItem[]>([])
const selected = ref<string>(todayKey)
const editingId = ref<number | null>(null)
const saving = ref(false)
const form = reactive({ date: todayKey, title: '', yearly: false })

const canSave = computed(() => !!form.date && form.title.trim().length > 0)

// 网格内每天的重要日子
const mileByDate = computed(() => {
  const map: Record<string, Occurrence[]> = {}
  const first = cells.value[0]
  const last = cells.value[cells.value.length - 1]
  if (!first || !last) return map

  for (const o of occurrencesBetween(milestones.value, first.key, last.key)) {
    const arr = map[o.occurDate]
    if (arr) arr.push(o)
    else map[o.occurDate] = [o]
  }
  return map
})

function dayMilestones(key: string): Occurrence[] {
  return mileByDate.value[key] ?? []
}

// 手机端圆点数：重要日子 + 有事件算一个
function dayMarkCount(key: string) {
  return dayMilestones(key).length + (dayEvents(key).length ? 1 : 0)
}

// 点格子选中那天
function selectDay(key: string) {
  selected.value = key
  const list = dayMilestones(key)
  const only = list[0]
  if (only && list.length === 1) {
    fillForm(only)
    return
  }
  clearForm(key)
}

// 点标签编辑该条
function pick(m: Occurrence) {
  selected.value = m.occurDate
  fillForm(m)
}

function fillForm(m: Occurrence) {
  editingId.value = m.id
  form.date = m.occurDate
  form.title = m.title
  form.yearly = m.yearly
}

// 回到新建态
function clearForm(date = form.date) {
  editingId.value = null
  form.date = date
  form.title = ''
  form.yearly = false
}

// 选日期后同步月份
function onDatePick(v: string | null) {
  if (!v) return
  selected.value = v
  const m = v.slice(0, 7)
  if (m !== month.value) router.push({ query: { month: m } })
}

async function save() {
  if (!canSave.value || saving.value) return
  saving.value = true
  const payload = { title: form.title.trim(), date: form.date, yearly: form.yearly }
  try {
    if (editingId.value !== null) {
      const { milestone } = await updateMilestone(editingId.value, payload)
      const i = milestones.value.findIndex((m) => m.id === milestone.id)
      if (i >= 0) milestones.value[i] = milestone
      else milestones.value.push(milestone)
    } else {
      const { milestone } = await createMilestone(payload)
      milestones.value.push(milestone)
    }
    clearForm()
    saveCache()
    ElMessage.success('已保存')
  } finally {
    saving.value = false
  }
}

async function remove() {
  if (editingId.value === null) return
  const id = editingId.value
  try {
    // 删除前确认
    await ElMessageBox.confirm('删掉这条重要日子？', '确认删除', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return // 取消
  }

  await deleteMilestone(id)
  milestones.value = milestones.value.filter((m) => m.id !== id)
  clearForm()
  saveCache()
  ElMessage.success('已删除')
}

async function load() {
  // 有缓存时静默刷新，不闪暗色
  const quiet = silent
  silent = false

  // 请求整个网格范围
  const first = cells.value[0]
  const last = cells.value[cells.value.length - 1]
  if (!first || !last) return

  if (!quiet) {
    loading.value = true
    error.value = null
  }
  try {
    // 两个接口并行请求
    const [evRes, msRes] = await Promise.all([
      listCalendar(first.key, last.key),
      listMilestones(),
    ])
    events.value = evRes.list
    milestones.value = msRes
    error.value = null
    saveCache()
  } catch (e) {
    // 静默刷新失败时保留旧数据
    if (!quiet) {
      const err = e as { response?: { data?: { message?: string } } }
      error.value = err.response?.data?.message ?? '加载失败，请检查后端是否在运行'
      events.value = []
      milestones.value = []
    }
  } finally {
    if (!quiet) loading.value = false
  }
}

// 翻月，借位处理跨年
function shiftMonth(delta: number) {
  const [y, m] = month.value.split('-').map(Number)
  const d = new Date(y!, m! - 1 + delta, 1)
  router.push({ query: { month: toMonthKey(d.getFullYear(), d.getMonth() + 1) } })
}

function goToday() {
  const n = new Date()
  router.push({ query: { month: toMonthKey(n.getFullYear(), n.getMonth() + 1) } })
}

// 跳到事件页筛当天
function openDay(key: string) {
  router.push({
    path: '/events',
    query: {
      // 筛选参数用日期
      from: key,
      to: key,
    },
  })
}

watch(
  () => route.query.month,
  () => {
    readQuery()
    // 首次进入先用缓存垫上
    if (!restored) {
      restored = true
      restoreCache()
    }
    load()
  },
  { immediate: true },
)
</script>

<style scoped>
.head {
  display: flex;
  /* 顶部两端对齐 */
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 16px;
}
/* 左：标题 + 回顾入口 */
.head-left {
  display: flex;
  /* 卡片与标题对齐 */
  align-items: flex-start;
  gap: 14px;
  min-width: 0;
}
/* 标题 + 说明 */
.head-text {
  display: flex;
  flex-direction: column;
}
/* 副标题 */
.sub {
  margin: 3px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--ink-3);
}
.title {
  /* 标题字号 */
  font-size: 26px;
  font-weight: 600;
  margin: 0;
  color: var(--ink);
}
.nav {
  display: flex;
  align-items: center;
  gap: 8px;
  /* 按钮组下移一点 */
  margin-top: 4px;
}
.ym {
  font-size: 14px;
  min-width: 110px;
  text-align: center;
}
/* 回顾入口小卡片 */
.review-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  /* 高度对齐标题 */
  height: 26px;
  /* 与标题中线齐平 */
  margin-top: 3px;
  padding: 0 12px;
  border-radius: 7px;
  background: #f5e9e3;
  border: 1px solid #e8d3c9;
  font-size: 14px;
  font-weight: 500;
  line-height: 1;
  color: var(--ink);
  text-decoration: none;
  transition:
    background 0.15s,
    border-color 0.15s,
    color 0.15s;
}
.review-link:hover {
  background: #efdfd8;
  border-color: #d9bdb1;
  color: var(--ink);
  text-decoration: none;
}
/* 箭头 */
.rl-go {
  font-size: 15px;
  color: var(--ink-2);
  transition:
    transform 0.15s,
    color 0.15s;
}
.review-link:hover .rl-go {
  color: var(--ink);
  transform: translateX(2px);
}

/* 常驻表单 */
.mile-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  margin-bottom: 12px;
  background: var(--surface);
  border: 1px solid var(--card-border);
  border-radius: 12px;
}
/* 日期固定宽 */
.mile-date {
  flex: 0 0 150px;
  width: 150px;
}
.mile-title {
  flex: 1 1 auto;
  min-width: 120px;
}
.mile-yearly {
  flex: 0 0 auto;
  margin-right: 4px;
}
/* 删除按钮 */
.mile-del {
  color: var(--danger);
  border-color: var(--danger);
}
.mile-del:hover,
.mile-del:focus {
  color: var(--danger);
  border-color: var(--danger);
  background: rgba(166, 90, 74, 0.08);
}
.panel {
  background: var(--surface);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  padding: 16px;
  /* 窄屏横向滚动 */
  overflow-x: auto;
  /* 透明度与阴影过渡 */
  transition:
    opacity 0.15s ease,
    box-shadow 0.22s ease;
  box-shadow: var(--shadow-card);
}
/* 加载中变暗 */
.dim {
  opacity: 0.55;
}
.state {
  text-align: center;
  padding: 48px 24px;
}
.state-title {
  font-size: 14px;
  font-weight: 500;
  margin: 0 0 6px;
}
.state-tip {
  font-size: 13px;
  color: var(--ink-3);
  margin: 0 0 16px;
}
.weekdays {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 1px;
  margin-bottom: 6px;
  min-width: 640px;
}
.weekdays span {
  font-size: 12px;
  color: var(--ink-3);
  text-align: center;
  padding: 4px 0;
}
.grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  /* 1px 格缝作分割线 */
  gap: 1px;
  background: var(--hairline);
  border: 1px solid var(--card-border);
  border-radius: 8px;
  overflow: hidden;
  min-width: 640px;
}
.cell {
  background: var(--surface);
  padding: 6px;
  /* 可点击 */
  cursor: pointer;
  transition: background 0.15s;
  /* 允许文字省略 */
  min-width: 0;
}
.cell:hover {
  /* 悬停浅灰 */
  background: rgba(50, 50, 50, 0.035);
}
/* 非本月格子 */
.cell.out {
  background: #eae4de;
}
/* 非本月悬停 */
.cell.out:hover {
  background: #e3dcd5;
}
.cell.out .day {
  color: rgba(50, 50, 50, 0.25);
}
/* 今天的日期圆点 */
/* 今天：不再套黑圈，只用加粗 + 下划线提示 */
.cell.today .day {
  background: transparent;
  color: var(--ink);
  border-radius: 0;
  width: auto;
  height: auto;
  line-height: inherit;
  text-align: left;
  font-weight: 700;
  /* 只用加粗区分，不加下划线 */
}
/* 日期 + 农历一行 */
.dayline {
  display: flex;
  align-items: center;
  gap: 6px;
  /* 与今天圆点同高 */
  min-height: 20px;
  margin-bottom: 4px;
}
.day {
  font-size: 12px;
  color: var(--ink-2);
  display: inline-block;
  flex-shrink: 0;
}
/* 农历文字 */
.lunar {
  font-size: 11px;
  line-height: 1;
  color: var(--ink-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* 节日红色 */
.lunar.fest {
  color: var(--danger);
}
/* 节气深灰 */
.lunar.term {
  color: var(--ink-2);
}
/* 非本月农历变淡 */
.cell.out .lunar {
  opacity: 0.5;
}
/* 选中格子 */
.cell.sel {
  background: var(--beige-soft);
  box-shadow: inset 0 0 0 2px var(--ink);
}
.items {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
/* 重要日子标签 */
.mile {
  display: block;
  max-width: 100%;
  /* 标签高度 */
  height: 22px;
  line-height: 22px;
  padding: 0 8px;
  font-size: 12px;
  font-weight: 500;
  color: #fdf7f4;
  background: var(--danger);
  border-radius: 4px;
  /* 超长省略 */
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition: background 0.15s;
}
.mile:hover {
  background: #95503f;
}
/* 事件计数 */
.ev-count {
  font-size: 11px;
  line-height: 1.4;
  color: var(--ink-3);
  cursor: pointer;
}
.ev-count:hover {
  color: var(--ink);
}

/* 手机端圆点：桌面不显示 */
.dots {
  display: none;
}

/* ── 手机：7 列塞下，文字换成圆点 ── */
@media (max-width: 640px) {
  .grid,
  .weekdays {
    min-width: 0;
  }
  .cell {
    padding: 4px;
  }
  .day {
    font-size: 12px;
  }
  .lunar {
    font-size: 10px;
  }
  /* 文字条目隐藏，只留圆点 */
  .items .mile,
  .items .ev-count {
    display: none;
  }
  .dots {
    display: flex;
    flex-wrap: wrap;
    gap: 3px;
    margin-top: 5px;
  }
  .dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--danger);
  }
}

/* ── 手机：头部两行，表单换行 ── */
@media (max-width: 640px) {
  .head {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
    margin-bottom: 12px;
  }
  .head-left {
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .title {
    font-size: 20px;
    white-space: nowrap;
  }
  .sub {
    font-size: 11px;
    white-space: nowrap;
  }
  .review-link {
    margin-top: 0;
    height: 24px;
    padding: 0 10px;
    font-size: 11px;
    white-space: nowrap;
    flex-shrink: 0;
  }
  .nav {
    margin-top: 0;
    width: 100%;
    justify-content: space-between;
    gap: 6px;
  }
  .ym {
    flex: 1;
    min-width: 0;
    font-size: 13px;
  }
  /* 重要日子表单换行 */
  .mile-bar {
    flex-wrap: wrap;
    gap: 8px;
    padding: 10px;
  }
  .mile-date {
    flex: 1 1 120px;
    width: auto;
  }
  .mile-title {
    flex: 1 1 100%;
    min-width: 0;
  }
  .mile-yearly {
    flex: 0 0 auto;
  }
}

/* ── 手机：农历完整显示，不截断 ── */
@media (max-width: 640px) {
  .cell {
    padding: 3px;
  }
  .dayline {
    gap: 3px;
    min-height: 17px;
    margin-bottom: 2px;
  }
  .day {
    font-size: 11px;
  }
  .lunar {
    font-size: 10px;
    /* 宁可溢出也不打省略号 */
    overflow: visible;
    text-overflow: clip;
  }
}

/* ── 手机：去掉日历外壳，格子内容放大 ── */
@media (max-width: 640px) {
  .panel {
    background: transparent;
    border: none;
    border-radius: 0;
    box-shadow: none;
    padding: 0;
  }
  .cell {
    padding: 4px;
  }
  .day {
    font-size: 12px;
  }
  .lunar {
    font-size: 10px;
  }
  .items .mile {
    font-size: 10px;
    padding: 2px 4px;
    line-height: 1.3;
  }
  .weekdays {
    margin-bottom: 4px;
  }
  .weekdays span {
    font-size: 11px;
    padding: 2px 0;
  }
}

/* ── 手机：星期表头并进表格，外框加深 ── */
@media (max-width: 640px) {
  .weekdays {
    background: var(--surface);
    border: 1px solid #c3b3a8;
    border-bottom: none;
    border-radius: 10px 10px 0 0;
    margin-bottom: 0;
    padding: 3px 0;
    gap: 0;
  }
  .weekdays span {
    border-right: 1px solid var(--hairline);
  }
  .weekdays span:last-child {
    border-right: none;
  }
  .grid {
    border: 1px solid #c3b3a8;
    border-top: none;
    border-radius: 0 0 10px 10px;
    background: #c3b3a8;
  }
}

/* ── 手机：表头移回表格外，日历保留完整外框 ── */
@media (max-width: 640px) {
  .weekdays {
    background: transparent;
    border: none;
    border-radius: 0;
    margin-bottom: 4px;
    padding: 0;
    gap: 1px;
  }
  .weekdays span {
    border-right: none;
    padding: 2px 0;
  }
  .grid {
    border: 1px solid #c3b3a8;
    border-radius: 10px;
  }
}

/* ── 手机：按桌面样式还原（白卡 + 表头在内 + 文字条） ── */
@media (max-width: 640px) {
  .panel {
    background: var(--surface);
    border: 1px solid var(--card-border);
    border-radius: 12px;
    padding: 10px;
    box-shadow: var(--shadow-card);
  }
  .weekdays {
    background: transparent;
    border: none;
    border-radius: 0;
    margin-bottom: 5px;
    padding: 0;
    gap: 1px;
  }
  .weekdays span {
    border-right: none;
    padding: 3px 0;
  }
  .grid {
    border: 1px solid var(--card-border);
    border-radius: 8px;
  }
  .cell {
    padding: 4px;
  }
  /* 圆点不显示，恢复文字条 */
  .dots {
    display: none;
  }
  .items .mile {
    display: block;
    height: auto;
    line-height: 1.25;
    padding: 1px 3px;
    font-size: 9px;
    white-space: normal;
    word-break: break-all;
    max-height: 2.4em;
    overflow: hidden;
  }
}

/* ── 手机：格子分割线回到浅色 ── */
@media (max-width: 640px) {
  .grid {
    /* 缝隙色即分割线颜色 */
    background: var(--hairline);
    border-color: var(--card-border);
  }
}
</style>