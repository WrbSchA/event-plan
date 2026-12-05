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
        <!-- 月 / 年 切换：同一页的两种尺度，不做成两个入口。
             侧栏已经有「本月拾光」一个入口，再开一个只会多一条导航 -->
        <div class="seg">
          <button type="button" :class="{ on: !isYear }" @click="setView('month')">月</button>
          <button type="button" :class="{ on: isYear }" @click="setView('year')">年</button>
        </div>
        <router-link class="back" to="/calendar">回日历</router-link>
      </div>
    </header>

    <p v-if="error" class="error">{{ error }}</p>

    <div v-else-if="loading" class="loading">正在统计…</div>

    <!-- ── 年视图：12 个月的高低 + 两句话。
         不做按天列表，也不做标签条 —— 一年放到"天"这个尺度上就没有形状了 -->
    <template v-else-if="isYear && yearData">
      <!-- 引子：和下面四个数字是同一句话，它只是把话头说出来 -->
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
      <!-- 引子：这一行是话头，下面四个数字是句子的后半截。
           做成大字而不是小标题，是因为它不该被当成"分区标题"读，
           而是该被当成一句正在说出口的话 -->
      <p class="lead">这一个月，你——</p>

      <!-- 四个数字：直接排在纸上，不套卡片。
           它们是一句话拆开说的四段，套四个卡反而把一句话切碎了 -->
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
        <!-- 热力：一格一天，颜色越深记录越多 -->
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

        <!-- 右列两张卡：上面是"这个月在做什么"的分布，下面是推进了哪些计划。
             两张卡平分右列高度，和左边的热力卡底部齐平 -->
        <div class="rcol">
          <div class="card">
            <div class="card-head">
              <span class="card-title">这个月在做什么</span>
              <span class="card-hint">按标签</span>
            </div>

            <!-- 每个标签都占一行，没记录的显示 0：
                 维度是固定的，某个月空白不该让这一行"消失"，
                 否则两个月对比时行数不一样 -->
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

          <!-- 计划进展：只列"本月真的被打过勾"的计划。
               卡片高度由右列平分，条目多时只让列表在卡内滚动 -->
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

      <!-- 按天回看：只给标题，正文留在事件页。
           回顾要的是"我做过什么"，不是"把每件事再读一遍" -->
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
                <!-- 重要日子：菱形 + 加粗 + 小标。不跳事件详情（它不是记录），
                     点了去日历，那才是它真正的家 -->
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

// 当前看的是哪个月：地址里的参数优先，没有就用本月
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
  // 口径改成"有内容"：重要日子也算。否则会出现
  // "列表里有 12 天、上面写 11 天"的割裂感
  if (r.activeDays === 0) return '这个月还没有记录'
  return `写下 ${r.eventCount} 条记录，${r.activeDays} 天有内容`
})

// 完成率用条目口径：分母是本月的日程条目总数。
// total 为 0 时给 0 而不是 NaN
const percent = computed(() => {
  const s = review.value?.schedule
  if (!s || s.total === 0) return 0
  return Math.round((s.done / s.total) * 100)
})

// 进度条分母是"全部步骤"，不是本月的勾选数 ——
// 这一条要回答"这个计划推进到哪了"，不是"这个月做了几步"
function planPercent(p: ReviewPlan): number {
  return p.stepTotal > 0 ? Math.round((p.doneTotal / p.stepTotal) * 100) : 0
}

// '2026-12-04' → '12/04'：卡片里只够放这么长，年份在这一页没有意义
function shortDay(d: string): string {
  return d.slice(5).replace('-', '/')
}

// 热力格子：前面按"周一为一周第一天"补空格，和日历页同一套算法
const heatCells = computed(() => {
  const [y, m] = month.value.split('-').map(Number)
  const first = new Date(y!, m! - 1, 1)
  // getDay()：0 是周日。转成 0 = 周一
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

// 条形按最大值等比缩放，最大值那条占满整行
const maxTag = computed(() => Math.max(1, ...(review.value?.tags.map((t) => t.count) ?? [0])))
function barWidth(count: number) {
  return `${Math.round((count / maxTag.value) * 100)}%`
}

// ── 月 / 年 两种尺度
// 放在同一个页面里切换，而不是新开一个路由页：
// 用户想看的是"我的记录"，月还是年只是镜头远近
const view = ref<'month' | 'year'>(route.query.view === 'year' ? 'year' : 'month')
const isYear = computed(() => view.value === 'year')
const year = computed(() => month.value.slice(0, 4))
const yearData = ref<YearResult | null>(null)

function setView(v: 'month' | 'year') {
  if (view.value === v) return
  view.value = v
  // 记住镜头，刷新和分享链接都还停在"年"
  router.replace({ query: { ...route.query, view: v === 'year' ? 'year' : undefined } })
  load()
}

const yearSummary = computed(() => {
  const y = yearData.value
  if (!y) return '正在统计…'
  if (y.activeDays === 0) return '这一年还没有记录'
  return `这一年写下 ${y.eventCount} 条记录，${y.activeDays} 天有内容`
})

// 柱子的高度按"当年最多的那个月"归一化。
// 用绝对条数除以固定值的话，记录少的一年会全是贴地的短柱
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
    // 两种尺度共用一个 loading / error：它们是"同一页的两种看法"，
    // 分别维护两套状态只会让出错时不知道该显示谁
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

// 换月：改地址栏而不是只改本地变量。
// 这样刷新、分享链接、浏览器后退都能回到同一个月
function shiftMonth(delta: number) {
  const [y, m] = month.value.split('-').map(Number)
  // 年视图下箭头翻的是年：保留当前月份，只动年份，
  // 这样从"年"切回"月"时还停在同一个月份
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

// 参数变了就重新拉。immediate 让首屏也走同一条路
watch(month, load, { immediate: true })

</script>

<style scoped>
/* 整页往里收：这一页信息密（两张并排卡 + 一条通栏列表），
   紧贴侧栏和窗口边缘会显得闷。外层 .content 已有 24px，
   这里再补 96px，左右实际留白约 120px —— 内容被"端"在中间，
   而不是从左边缘一路铺到右边缘 */
.review {
  padding: 0 96px;
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  /* 一条发丝线把"这是哪个月"和下面的内容分开。
     用 border 而不是额外插一个 <hr>：线属于标题栏的底边，
     它会跟着 .review 的左右留白走，不会多出一个会掉出去的块级元素 */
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
/* 回日历：待在右侧按钮组里不动，只给它套一层卡片。
   高度 26 靠近 el-button small（24），并排时不会一高一低 */
.back {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 11px;
  margin-left: 6px;
  border-radius: 7px;
  /* 比日历页那张再深一档：它在按钮组里，周围是白底按钮，
     太浅就会被旁边的「回到本月」吃掉 */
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

/* ── 月 / 年 切换 ── */
/* 两段胶囊：不是两个按钮，因为它表达的是"当前在哪一档"，
   按钮会让人以为点下去会执行什么 */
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

/* ── 年度柱状 ── */
/* 12 根柱等宽，高度按"当年最多的那个月"归一化。
   柱底贴齐基线，方便一眼比高低 */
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
/* 最高的那个月用陶土红：整张图只有这一根有颜色，
   视线自然落到"哪个月写得最多" */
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

/* ── 引子 ── */
/* "这一个月，你——" 和下面四个数字连起来才是一句话，
   所以这里不套卡片、不加分隔线，只让它作为一句话的开头站住。
   字号 26px：和页面标题同级 —— 它是一整屏的开场白，
   压得比标题小，读起来就变成"分区小标题"了 */
.lead {
  margin: 0;
  /* 与 .stats 同一个左起点，两行左边缘才成一条直线 */
  padding-left: 24px;
  font-size: 26px;
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: 0.2px;
  color: var(--ink);
}

/* ── 四个数字 ── */
.stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0;
  /* 整行往里让 24px：第一格的数字不再贴着页边，
     和下面卡片的左边缘形成一条不那么死板的斜线 */
  padding-left: 24px;
  /* 上 10 / 下 32：这一行是"一个月的一句话"，
     上下都要留出气口，别和标题、卡片黏在一起 */
  margin: 10px 0 32px;
}
.stat {
  display: flex;
  flex-direction: column;
  gap: 6px;
  /* 发丝线后面的文字再多让一点，四格读数不会紧贴分隔线 */
  padding: 8px 0 8px 32px;
  /* 用左边一条发丝线分隔，比四张卡片轻得多 */
  border-left: 1px solid var(--hairline);
}
/* 第一个不要左边线：它左边是页面边缘，不是另一个数字 */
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

/* ── 两张卡并排 ── */
.grid {
  display: grid;
  /* 左列 1.1：热力格子是 aspect-ratio: 1，列一窄格子跟着变小，
     整张热力卡的高度自然降下来 */
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
  gap: 20px;
  margin-bottom: 20px;
  /* 两列等高：右列两张卡靠 flex 吃掉剩余高度，和热力卡底部齐平 */
  align-items: stretch;
}
/* 右列：两张卡堆叠，间距和主 grid 一致 */
.rcol {
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
  /* ★ min-height: 0 是卡内滚动能生效的前提：
     flex 子项默认 min-height: auto（不能小于内容高度），
     不归零的话计划列表会把卡片撑高，滚动就永远不触发 */
  min-height: 0;
}
/* 两张卡平分右列高度：内容少也撑满，不会缩成两张薄片 */
.rcol > .card {
  flex: 1 1 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
/* 标题下的留白收一档：14 → 8。
   右列这两张卡本来就被热力卡的高度框着，标题下再空 14px，
   四行内容就更往下坠，最后一行容易贴边 */
.rcol .card-head {
  margin-bottom: 8px;
}
/* 标签行靠上排，不铺满。
   之前用 space-evenly 是想"卡被拉高时内容别堆在顶部"，
   但右列高度是热力卡定的：热力一收窄，卡片分到的高度就不够，
   四行被均铺到贴底，最后一行直接顶出卡片边界。
   现在让它按内容高度从顶部排，多出来的空间留在卡片下方 */
.rcol .bars {
  flex: 0 1 auto;
  justify-content: flex-start;
  /* 行距从 14 收到 12：四行合计再省 6px，给矮卡多留一点余量 */
  gap: 12px;
}
/* 计划列表：卡高由右列平分决定，条目多时只让列表自己滚 */
.rcol .plan-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  /* ★ 必须显式关掉横向：.plan-row 用了 margin: 0 -8px 让 hover 底色铺出去，
     宽度比容器大 16px；而 CSS 规定"一个方向 auto、另一个 visible 时，
     visible 会被算成 auto"，纵向一开、横向也跟着冒出来，
     卡底就多一根拖不动的空滑块 */
  overflow-x: hidden;
  /* 滚动条出现时不要让内容往左跳 */
  padding-right: 4px;
}
/* 空状态在卡里垂直居中 */
.rcol .card > .none {
  margin: auto 0;
}

/* ── 细滚动条 ── */
/* 系统的 15px 灰条在卡片里比边框还抢眼，统一压到 6px */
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

/* ── 热力 ── */
/* 8 列：第一列是星期标签，后七列是周一到周日。
   用 column-gap 稍大一点，格子之间要能数得清 */
.heat {
  display: grid;
  grid-template-columns: 16px repeat(7, 1fr);
  gap: 6px;
  align-items: center;
  /* 热力区整体收窄一档。
     格子是 aspect-ratio: 1，宽度一收、高度跟着降，
     整张卡连带右边两列一起变矮 —— 满宽时格子边长约 55，
     六行就近 400 高，比右列两张卡加起来还高，页面被它一个人撑长 */
  max-width: 380px;
}
.wd {
  font-size: 11px;
  color: var(--ink-3);
  text-align: center;
}
.cell {
  /* 用 aspect-ratio 而不是固定高度：卡宽变化时格子跟着变成正方形 */
  aspect-ratio: 1;
  border-radius: 3px;
  display: block;
}
.blank {
  background: transparent;
}
/* 四档：0 条是浅米，3 条以上是深灰。
   不用陶土红 —— 热力图表达的是"密度"，不是"出问题" */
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
  /* 和 .heat 同一个宽度：图例的右端要落在格子的右边缘上，
     不然会贴着卡片右边，和上面的格子对不齐 */
  max-width: 380px;
}
.legend .cell {
  width: 11px;
  height: 11px;
  aspect-ratio: auto;
}

/* ── 标签条形 ── */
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

/* ── 计划进展 ── */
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
  /* 负 margin + 同等内边距：hover 底色能横向铺出去，
     但文字仍然和上面的标签名对齐 */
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
/* 4px 高：比标签条那根 10px 细一档，
   因为这里有很多根，粗了会变成一片色块 */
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

/* ── 按天回看 ── */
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
/* 重要日子的记号：菱形，而不是事件的圆点。
   同一个列表里两种记号的形状不同，扫一眼就能分开"节点"和"记录" */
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
/* 小标签跟在标题后面：只有重要日子有，位置和情绪的颜文字一致 */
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
  /* 长标题一行截断：回顾页是"扫一眼"的地方，不是读全文的地方 */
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

/* 中屏（1001~1280）：72px 会把两列卡压得太窄，
   退到 56px —— 仍比原来的 36 往里收了一档，但不至于挤 */
@media (max-width: 1280px) and (min-width: 1001px) {
  .review {
    padding: 0 76px;
  }
}

@media (max-width: 1000px) {
  /* 窄屏本来就没什么横向空间，36px 的补白全撤 */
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
  /* 两列布局时第二行第一个也贴在左边缘，不该有线 */
  .stat:nth-child(3) {
    border-left: none;
    padding-left: 0;
  }
}
</style>
