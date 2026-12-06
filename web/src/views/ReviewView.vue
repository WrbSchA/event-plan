<!-- 回顾页：按月或按年回看记录 -->
<template>
  <section class="review">
    <header class="head">
      <div>
        <h2 class="title">{{ isYear ? `${year} 年回顾` : monthTitle }}</h2>
        <p class="sub">{{ isYear ? yearSummary : summary }}</p>
      </div>
      <div class="nav">
        <el-button size="small" @click="shiftMonth(-1)">←</el-button>
        <span class="ym">{{ isYear ? `${year} 年` : monthLabel }}</span>
        <el-button size="small" @click="shiftMonth(1)">→</el-button>
        <!-- 月 / 年 切换 -->
        <div class="seg">
          <button type="button" :class="{ on: !isYear }" @click="setView('month')">月</button>
          <button type="button" :class="{ on: isYear }" @click="setView('year')">年</button>
        </div>
        <router-link class="back" to="/calendar">回日历</router-link>
      </div>
    </header>

    <p v-if="error" class="error">{{ error }}</p>

    <div v-else-if="loading" class="loading">正在统计…</div>

    <!-- 年视图：12 个月柱状图 -->
    <template v-else-if="isYear && yearData">
      <!-- 引子 -->
      <p class="lead">这一年，你——</p>

      <div class="stats">
        <div class="stat">
          <span class="s-label">记录</span>
          <span class="s-num">{{ yearData.eventCount }}<i>条</i></span>
        </div>
        <div class="stat">
          <span class="s-label">活跃天数</span>
          <span class="s-num">{{ yearData.activeDays }}<i>天</i></span>
        </div>
        <div class="stat">
          <span class="s-label">推进</span>
          <span class="s-num">{{ yearData.stepCount }}<i>步</i></span>
        </div>
        <div class="stat">
          <span class="s-label">重要日子</span>
          <span class="s-num">{{ yearData.milestoneCount }}<i>个</i></span>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <span class="card-title">十二个月</span>
          <span class="card-hint">按记录条数</span>
        </div>

        <div class="ychart">
          <div v-for="m in yearData.months" :key="m.month" class="ycol">
            <div class="ybar-wrap">
              <span
                class="ybar"
                :class="{ top: isTopMonth(m) }"
                :style="{ height: barPct(m.eventCount) }"
              />
            </div>
            <span class="ymon" :class="{ top: isTopMonth(m) }">
              {{ Number(m.month.slice(5)) }}
            </span>
          </div>
        </div>

        <div class="yinsight">
          <span v-if="yearData.topTag">
            最常写的是「{{ yearData.topTag.tag }}」，一年 {{ yearData.topTag.count }} 条
          </span>
          <span v-if="yearData.topDay">
            最活跃的一天是 {{ monthDay(yearData.topDay.date) }}，写了
            {{ yearData.topDay.count }} 条
          </span>
          <span v-if="!yearData.eventCount && !yearData.milestoneCount">
            这一年还没有记录，从今天开始也不晚。
          </span>
        </div>
      </div>
    </template>

    <template v-else-if="review">
      <!-- 引子 -->
      <p class="lead">这一个月，你——</p>

      <!-- 四个统计数字 -->
      <div class="stats">
        <div class="stat">
          <span class="s-label">记录</span>
          <span class="s-num">{{ review.eventCount }}<i>条</i></span>
        </div>
        <div class="stat">
          <span class="s-label">活跃天数</span>
          <span class="s-num">{{ review.activeDays }}<i>天</i></span>
        </div>
        <div class="stat">
          <span class="s-label">日程完成</span>
          <span class="s-num">{{ percent }}<i>%</i></span>
        </div>
        <div class="stat">
          <span class="s-label">记了天气</span>
          <span class="s-num">{{ review.weatherDays }}<i>天</i></span>
        </div>
      </div>

      <div class="grid">
        <!-- 记录热力图 -->
        <div class="card">
          <div class="card-head">
            <span class="card-title">记录热力</span>
            <span class="card-hint">一格一天</span>
          </div>

          <div class="heat">
            <span v-for="w in WEEK" :key="w" class="wd">{{ w }}</span>
            <template v-for="(c, i) in heatCells" :key="c?.key ?? `blank-${i}`">
              <span v-if="!c" class="cell blank" />
              <span
                v-else
                class="cell"
                :class="`lv${level(c.count)}`"
                :title="`${c.day} 日 · ${c.count} 条`"
              />
            </template>
          </div>

          <div class="legend">
            <span>少</span>
            <span class="cell lv0" /><span class="cell lv1" /><span class="cell lv2" />
            <span class="cell lv3" />
            <span>多</span>
          </div>
        </div>

        <!-- 右列：标签分布 + 计划进展 -->
        <div class="rcol">
          <div class="card">
            <div class="card-head">
              <span class="card-title">这个月在做什么</span>
              <span class="card-hint">按标签</span>
            </div>

            <!-- 每个标签占一行 -->
            <ul class="bars">
              <li v-for="t in review.tags" :key="t.tag">
                <span class="b-name">{{ t.tag }}</span>
                <span class="b-track">
                  <span
                    class="b-fill"
                    :style="{ width: barWidth(t.count), background: TAG_COLOR[t.tag as EventTag] }"
                  />
                </span>
                <span class="b-num">{{ t.count }}</span>
              </li>
            </ul>
          </div>

          <!-- 计划进展：本月勾过的计划 -->
          <div class="card">
            <div class="card-head">
              <span class="card-title">这个月的计划进展</span>
              <span class="card-hint">{{ review.plans.length }} 个</span>
            </div>

            <ul v-if="review.plans.length" class="plan-list scroll-thin">
              <li v-for="p in review.plans" :key="p.id">
                <router-link class="plan-row" :to="`/plans/${p.id}`">
                  <span class="plan-top">
                    <span class="plan-name">{{ p.title }}</span>
                    <span class="plan-day">{{ shortDay(p.lastDoneAt) }}</span>
                  </span>
                  <span class="plan-bottom">
                    <span class="plan-track">
                      <span class="plan-fill" :style="{ width: planPercent(p) + '%' }" />
                    </span>
                    <span class="plan-num">{{ p.doneTotal }}/{{ p.stepTotal }}</span>
                  </span>
                </router-link>
              </li>
            </ul>
            <p v-else class="none">这个月还没勾过步骤</p>
          </div>
        </div>
      </div>

      <!-- 按天回看：只列标题 -->
      <div class="card">
        <div class="card-head">
          <span class="card-title">按天回看</span>
          <span class="card-hint">{{ review.days.length }} 天有内容</span>
        </div>

        <p v-if="!review.days.length" class="none">
          这个月还没有记录，去
          <router-link class="inline-link" to="/events">记一条 →</router-link>
        </p>

        <ul v-else class="days">
          <li v-for="d in review.days" :key="d.date" class="day">
            <span class="d-date">{{ monthDay(d.date) }}</span>
            <div class="d-items">
              <template v-for="it in d.items" :key="`${it.kind}-${it.id}`">
                <router-link v-if="it.kind === 'event'" class="d-item" :to="`/events/${it.id}`">
                  <span class="dot" :style="{ background: TAG_COLOR[it.tag as EventTag] }" />
                  <span class="d-title">{{ it.title }}</span>
                  <span class="d-mood">{{ moodFace(it.mood) }}</span>
                </router-link>
                <!-- 重要日子：菱形标记，点击去日历 -->
                <router-link v-else class="d-item d-item-mile" to="/calendar" title="去日历看这天">
                  <span class="mile-dia" />
                  <span class="d-title">{{ it.title }}</span>
                  <span class="mile-tag">重要日子</span>
                </router-link>
              </template>
            </div>
          </li>
        </ul>
      </div>

    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  getReview,
  getYearReview,
  type ReviewPlan,
  type ReviewResult,
  type YearMonthPoint,
  type YearResult,
} from '@/api/review'
import { TAG_COLOR, moodFace, monthDay, type EventTag } from '@/constants/event'
const route = useRoute()
const router = useRouter()

const WEEK = ['一', '二', '三', '四', '五', '六', '日']

const review = ref<ReviewResult | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

function pad(n: number) {
  return String(n).padStart(2, '0')
}

// 当前月份
const month = computed(() => {
  const p = route.params.month
  if (typeof p === 'string' && /^\d{4}-\d{2}$/.test(p)) return p
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
})

const monthTitle = computed(() => {
  const [, m] = month.value.split('-')
  return `${Number(m)} 月回顾`
})

const monthLabel = computed(() => {
  const [y, m] = month.value.split('-')
  return `${y} 年 ${Number(m)} 月`
})

const summary = computed(() => {
  const r = review.value
  if (!r) return '正在统计…'
  // 有内容的天数
  if (r.activeDays === 0) return '这个月还没有记录'
  return `写下 ${r.eventCount} 条记录，${r.activeDays} 天有内容`
})

// 日程完成率
const percent = computed(() => {
  const s = review.value?.schedule
  if (!s || s.total === 0) return 0
  return Math.round((s.done / s.total) * 100)
})

// 计划总进度
function planPercent(p: ReviewPlan): number {
  return p.stepTotal > 0 ? Math.round((p.doneTotal / p.stepTotal) * 100) : 0
}

// 日期格式化为 12/04
function shortDay(d: string): string {
  return d.slice(5).replace('-', '/')
}

// 热力格子，周一起头
const heatCells = computed(() => {
  const [y, m] = month.value.split('-').map(Number)
  const first = new Date(y!, m! - 1, 1)
  // 转成周一起头
  const offset = (first.getDay() + 6) % 7
  const daysInMonth = new Date(y!, m!, 0).getDate()

  const cells: { key: string; day: number; count: number }[] = []
  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${month.value}-${pad(d)}`
    cells.push({ key, day: d, count: review.value?.heat[key] ?? 0 })
  }
  return [...Array.from({ length: offset }, () => null), ...cells]
})

function level(count: number): number {
  if (count <= 0) return 0
  if (count === 1) return 1
  if (count === 2) return 2
  return 3
}

// 条形按最大值缩放
const maxTag = computed(() => Math.max(1, ...(review.value?.tags.map((t) => t.count) ?? [0])))
function barWidth(count: number) {
  return `${Math.round((count / maxTag.value) * 100)}%`
}

// 月 / 年两种尺度
const view = ref<'month' | 'year'>(route.query.view === 'year' ? 'year' : 'month')
const isYear = computed(() => view.value === 'year')
const year = computed(() => month.value.slice(0, 4))
const yearData = ref<YearResult | null>(null)

function setView(v: 'month' | 'year') {
  if (view.value === v) return
  view.value = v
  // 把视图写进地址栏
  router.replace({ query: { ...route.query, view: v === 'year' ? 'year' : undefined } })
  load()
}

const yearSummary = computed(() => {
  const y = yearData.value
  if (!y) return '正在统计…'
  if (y.activeDays === 0) return '这一年还没有记录'
  return `这一年写下 ${y.eventCount} 条记录，${y.activeDays} 天有内容`
})

// 柱子高度按月最大值归一化
const maxMonthCount = computed(() =>
  Math.max(1, ...(yearData.value?.months.map((m) => m.eventCount) ?? [0])),
)
function barPct(n: number) {
  return `${Math.round((n / maxMonthCount.value) * 100)}%`
}
function isTopMonth(m: YearMonthPoint) {
  return m.eventCount > 0 && m.eventCount === maxMonthCount.value
}

async function load() {
  loading.value = true
  error.value = null
  try {
    // 两种尺度共用一个加载状态
    if (isYear.value) {
      yearData.value = await getYearReview(year.value)
    } else {
      review.value = await getReview(month.value)
    }
  } catch (e) {
    const err = e as { response?: { data?: { message?: string } } }
    error.value = err.response?.data?.message ?? '加载失败，请检查后端是否在运行'
    review.value = null
    yearData.value = null
  } finally {
    loading.value = false
  }
}

// 换月改地址栏
function shiftMonth(delta: number) {
  const [y, m] = month.value.split('-').map(Number)
  // 年视图下箭头翻年
  if (isYear.value) {
    router.push({
      name: 'review',
      params: { month: `${y! + delta}-${pad(m!)}` },
      query: { view: 'year' },
    })
    return
  }
  const d = new Date(y!, m! - 1 + delta, 1)
  router.push({ name: 'review', params: { month: `${d.getFullYear()}-${pad(d.getMonth() + 1)}` } })
}

// 参数变化时重新加载
watch(month, load, { immediate: true })

</script>

<style scoped>
/* 整页左右留白 */
.review {
  padding: 0 96px;
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  /* 页头底边线 */
  padding-bottom: 14px;
  margin-bottom: 20px;
  border-bottom: 1px solid var(--hairline);
}
.title {
  font-size: 26px;
  font-weight: 600;
  color: var(--ink);
  margin: 0;
}
.sub {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
}
.nav {
  display: flex;
  align-items: center;
  gap: 8px;
}
.ym {
  font-size: 14px;
  min-width: 110px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
/* 回日历按钮 */
.back {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 11px;
  margin-left: 6px;
  border-radius: 7px;
  /* 底色比日历页深一档 */
  background: #efdcd2;
  border: 1px solid #dcc3b6;
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  color: var(--ink);
  text-decoration: none;
  transition:
    background 0.15s,
    border-color 0.15s;
}
.back:hover {
  background: #e7cfc3;
  border-color: #d2b4a6;
  text-decoration: none;
}

/* 月 / 年切换 */
.seg {
  display: flex;
  gap: 2px;
  padding: 2px;
  border-radius: 7px;
  background: var(--beige-soft);
}
.seg button {
  border: none;
  background: transparent;
  padding: 2px 10px;
  border-radius: 5px;
  font-size: 12px;
  color: var(--ink-2);
  cursor: pointer;
  transition:
    background 0.15s,
    color 0.15s;
}
.seg button.on {
  background: #fcfaf8;
  color: var(--ink);
  font-weight: 500;
}

/* 年度柱状图 */
.ychart {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 4px 2px 0;
}
.ycol {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.ybar-wrap {
  width: 100%;
  height: 150px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.ybar {
  width: 100%;
  max-width: 26px;
  min-height: 3px;
  border-radius: 3px;
  background: var(--beige);
  transition: height 0.3s ease;
}
/* 最高月用陶土红 */
.ybar.top {
  background: #a65a4a;
}
.ymon {
  font-size: 11px;
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
}
.ymon.top {
  color: #a65a4a;
}
.yinsight {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid var(--hairline);
  font-size: 12px;
  color: var(--ink-2);
}

/* 引子 */
.lead {
  margin: 0;
  /* 与统计同起点 */
  padding-left: 24px;
  font-size: 26px;
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: 0.2px;
  color: var(--ink);
}

/* 四个数字 */
.stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0;
  /* 整行右侧留白 */
  padding-left: 24px;
  /* 上下留白 */
  margin: 10px 0 32px;
}
.stat {
  display: flex;
  flex-direction: column;
  gap: 6px;
  /* 与分隔线留距离 */
  padding: 8px 0 8px 32px;
  /* 左侧发丝线分隔 */
  border-left: 1px solid var(--hairline);
}
/* 第一个不要左边线 */
.stat:first-child {
  border-left: none;
  padding-left: 0;
}
.s-label {
  font-size: 13px;
  color: var(--ink-3);
}
.s-num {
  font-size: 34px;
  font-weight: 600;
  line-height: 1.1;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.s-num i {
  font-style: normal;
  font-size: 13px;
  font-weight: 400;
  color: var(--ink-3);
  margin-left: 4px;
}

/* 两张卡并排 */
.grid {
  display: grid;
  /* 左列稍宽 */
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
  gap: 20px;
  margin-bottom: 20px;
  /* 两列等高 */
  align-items: stretch;
}
/* 右列卡片堆叠 */
.rcol {
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
  /* 卡内滚动的前提 */
  min-height: 0;
}
/* 两张卡平分高度 */
.rcol > .card {
  flex: 1 1 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
/* 标题下留白收窄 */
.rcol .card-head {
  margin-bottom: 8px;
}
/* 标签行靠上排 */
.rcol .bars {
  flex: 0 1 auto;
  justify-content: flex-start;
  /* 行距收窄 */
  gap: 12px;
}
/* 计划列表卡内滚动 */
.rcol .plan-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  /* 关掉横向滚动 */
  overflow-x: hidden;
  /* 滚动条留位 */
  padding-right: 4px;
}
/* 空态居中 */
.rcol .card > .none {
  margin: auto 0;
}

/* 细滚动条 */
.scroll-thin {
  scrollbar-width: thin;
  scrollbar-color: rgba(120, 92, 76, 0.3) transparent;
}
.scroll-thin::-webkit-scrollbar {
  width: 10px;
}
.scroll-thin::-webkit-scrollbar-track {
  background: transparent;
}
.scroll-thin::-webkit-scrollbar-thumb {
  background: rgba(120, 92, 76, 0.3);
  border: 2px solid transparent;
  border-radius: 999px;
  background-clip: content-box;
}
.scroll-thin::-webkit-scrollbar-thumb:hover {
  background: rgba(120, 92, 76, 0.5);
  background-clip: content-box;
}

.card {
  background: var(--surface);
  border-radius: 12px;
  padding: 18px 22px 20px;
  box-shadow: var(--shadow-soft);
  min-width: 0;
}
.card-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 10px;
  margin-bottom: 14px;
  border-bottom: 1px solid var(--hairline);
}
.card-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
}
.card-hint {
  font-size: 12px;
  color: var(--ink-3);
}

/* 热力图 8 列 */
.heat {
  display: grid;
  grid-template-columns: 16px repeat(7, 1fr);
  gap: 6px;
  align-items: center;
  /* 热力区收窄 */
  max-width: 380px;
}
.wd {
  font-size: 11px;
  color: var(--ink-3);
  text-align: center;
}
.cell {
  /* 格子保持正方形 */
  aspect-ratio: 1;
  border-radius: 3px;
  display: block;
}
.blank {
  background: transparent;
}
/* 四档深浅 */
.lv0 {
  background: #f1ebe6;
}
.lv1 {
  background: #d8c9be;
}
.lv2 {
  background: #a8968a;
}
.lv3 {
  background: #6b625c;
}
.legend {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 5px;
  margin-top: 14px;
  font-size: 11px;
  color: var(--ink-3);
  /* 与热力图同宽 */
  max-width: 380px;
}
.legend .cell {
  width: 11px;
  height: 11px;
  aspect-ratio: auto;
}

/* 标签条形 */
.bars {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.bars li {
  display: grid;
  grid-template-columns: 44px 1fr 24px;
  align-items: center;
  gap: 10px;
}
.b-name {
  font-size: 12px;
  color: var(--ink-2);
}
.b-track {
  height: 10px;
  background: var(--beige-soft);
  border-radius: 2px;
  overflow: hidden;
}
.b-fill {
  display: block;
  height: 100%;
  border-radius: 2px;
  transition: width 0.3s ease;
}
.b-num {
  font-size: 12px;
  color: var(--ink-3);
  text-align: right;
  font-variant-numeric: tabular-nums;
}

/* 计划进展 */
.plan-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.plan-row {
  display: flex;
  flex-direction: column;
  gap: 5px;
  /* 悬停底色铺出去 */
  padding: 6px 8px;
  margin: 0 -8px;
  border-radius: 8px;
  text-decoration: none;
  transition: background 0.15s;
}
.plan-row:hover {
  background: var(--beige-soft);
}
.plan-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}
.plan-name {
  font-size: 13px;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.plan-day {
  flex: 0 0 auto;
  font-size: 11px;
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
}
.plan-bottom {
  display: flex;
  align-items: center;
  gap: 8px;
}
/* 进度条细一档 */
.plan-track {
  flex: 1;
  height: 4px;
  background: var(--beige-soft);
  border-radius: 2px;
  overflow: hidden;
}
.plan-fill {
  display: block;
  height: 100%;
  background: var(--ink-2);
  border-radius: 2px;
  transition: width 0.3s ease;
}
.plan-num {
  flex: 0 0 auto;
  font-size: 11px;
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
}

/* 按天回看 */
.days {
  list-style: none;
  margin: 0;
  padding: 0;
}
.day {
  display: grid;
  grid-template-columns: 72px 1fr;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid var(--beige-soft);
}
.day:last-child {
  border-bottom: none;
  padding-bottom: 0;
}
.d-date {
  font-size: 12px;
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
  padding-top: 2px;
}
.d-items {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.d-item {
  display: flex;
  align-items: center;
  gap: 8px;
  text-decoration: none;
  color: var(--ink);
  min-width: 0;
}
.d-item:hover .d-title {
  text-decoration: underline;
}
.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}
/* 重要日子菱形标记 */
.mile-dia {
  width: 7px;
  height: 7px;
  flex-shrink: 0;
  margin: 0 -0.5px;
  background: #a65a4a;
  transform: rotate(45deg);
}
.d-item-mile .d-title {
  font-weight: 600;
}
/* 重要日子小标签 */
.mile-tag {
  flex-shrink: 0;
  padding: 1px 7px;
  border-radius: 999px;
  background: #f0dcd3;
  color: #a65a4a;
  font-size: 11px;
  line-height: 1.6;
}
.d-title {
  font-size: 14px;
  /* 长标题单行截断 */
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.d-mood {
  margin-left: auto;
  flex-shrink: 0;
  font-size: 11px;
  color: var(--ink-3);
  font-family: var(--font-mono, monospace);
}

.none,
.loading {
  margin: 0;
  padding: 12px 0;
  font-size: 13px;
  color: var(--ink-3);
}
.error {
  margin: 0;
  padding: 12px 0;
  font-size: 13px;
  color: var(--danger);
}
.inline-link {
  color: var(--ink);
  text-decoration: underline;
}

/* 中屏留白收窄 */
@media (max-width: 1280px) and (min-width: 1001px) {
  .review {
    padding: 0 76px;
  }
}

@media (max-width: 1000px) {
  /* 窄屏撤掉留白 */
  .review {
    padding: 0;
  }
  .grid {
    grid-template-columns: 1fr;
  }
  .stats {
    grid-template-columns: repeat(2, 1fr);
    row-gap: 14px;
  }
  /* 第二行首个不要左边线 */
  .stat:nth-child(3) {
    border-left: none;
    padding-left: 0;
  }
}

/* ── 手机：标题横排，统计两列，热力铺满 ── */
@media (max-width: 640px) {
  .review {
    padding: 0;
  }
  .head {
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
    padding-bottom: 12px;
    margin-bottom: 14px;
  }
  .title {
    font-size: 20px;
    white-space: nowrap;
  }
  .sub {
    font-size: 12px;
    white-space: nowrap;
  }
  .nav {
    flex-wrap: wrap;
    gap: 6px;
    width: 100%;
  }
  .ym {
    flex: 1;
    min-width: 0;
    font-size: 13px;
  }
  .back {
    margin-left: auto;
    white-space: nowrap;
    font-size: 11px;
  }
  .seg {
    margin-left: 0;
  }
  .grid {
    gap: 16px;
  }
  .lead {
    padding-left: 0;
    font-size: 20px;
  }
  /* 四格均分，宽度与下方卡片对齐 */
  .stats {
    grid-template-columns: repeat(4, 1fr);
    gap: 0;
    padding-left: 0;
    margin: 8px 0 20px;
  }
  .stat {
    padding: 6px 0 6px 16px;
  }
  /* 第一格没有竖线，单独多缩进一点 */
  .stat:first-child {
    padding-left: 28px;
  }
  /* 除第一格外，每格左边一条竖线 */
  .stat:not(:first-child) {
    border-left: 1px solid var(--hairline);
  }
  .stat:nth-child(3) {
    border-left: 1px solid var(--hairline);
    padding-left: 16px;
  }
  .s-label {
    font-size: 11px;
  }
  .s-num {
    font-size: 22px;
  }
  /* 卡片与统计对齐：同样只留左侧内边距 */
  .card {
    padding: 14px 16px 16px;
  }
  /* 右列改成单列后，卡片按内容撑开 */
  .rcol {
    gap: 14px;
  }
  /* 关键：桌面是 flex:1 1 0 平分高度，单列时会把卡片压扁、内容溢出压到下张卡上 */
  .rcol > .card {
    flex: 0 0 auto;
  }
  /* 按天回看：日期列窄一点 */
  .day {
    grid-template-columns: 62px 1fr;
    gap: 10px;
  }
  /* 热力图铺满整行 */
  .heat {
    max-width: none;
    gap: 5px;
  }
  .legend {
    max-width: none;
  }
}
</style>
