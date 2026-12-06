<!-- 今日页：问候、统计、今日日程与倒计时 -->
<template>
  <section>
    <!-- 问候区：日期 + 问候语 + 名言 -->
    <header class="hello">
      <!-- 日期在最前 -->
      <span class="today">{{ todayLabel }}</span>
      <div class="hello-left">
        <!-- 问候语单独放大 -->
        <h2 class="hi">
          <span class="hi-greet">{{ greeting }}，</span>{{ auth.user?.nickname }}
        </h2>
        <!-- 每日一句名言 -->
        <p class="quote">{{ quote }}</p>
      </div>

      <!-- 手机上的倒计时小卡：桌面隐藏 -->
      <router-link v-if="head" class="cd-mini" to="/calendar">
        <span class="cm-label">倒计时</span>
        <span class="cm-main">
          <b v-if="headDays === 0">今天</b>
          <b v-else>{{ headDays }}<i>天</i></b>
        </span>
        <span class="cm-title">{{ head.title }}</span>
      </router-link>
    </header>

    <!-- 内容容器：包住三种状态 -->
    <div>
      <div v-if="loading" class="panel">
        <el-skeleton :rows="6" animated />
      </div>

      <div v-else-if="error" class="panel state">
        <p class="state-title">加载失败了</p>
        <p class="state-tip">{{ error }}</p>
        <el-button @click="load">重试</el-button>
      </div>

      <template v-else>
        <!-- 主体：左列日程，右列侧栏 -->
        <div class="grid-main">
          <!-- 左列：统计 + 日程 + 两张卡 -->
          <div class="col-main">
            <!-- 统计 + 回顾入口 -->
            <div class="stats-row">
              <div class="stats">
                <div class="stat">
                  <span class="stat-label">今日安排</span>
                  <span class="stat-num">{{ items.length }}</span>
                  <span class="stat-unit">件事项</span>
                </div>
                <div class="stat">
                  <span class="stat-label">已完成</span>
                  <span class="stat-num">{{ doneCount }}</span>
                  <span class="stat-unit">件事项</span>
                </div>
                <div class="stat">
                  <span class="stat-label">进行中计划</span>
                  <span class="stat-num">{{ coveringPlans.length }}</span>
                  <span class="stat-unit">个目标</span>
                </div>
              </div>

              <!-- 回顾 + 倒计时，手机上并排 -->
              <div class="pair">
                <!-- 本月回顾入口 -->
                <router-link class="review-card" :to="`/review/${monthKey}`">
                  <span class="rc-label">本月回顾</span>
                  <span class="rc-month"><b>{{ monthNumber }}</b><i>月</i></span>
                  <span class="rc-go">→</span>
                </router-link>
              </div>
            </div>

            <!-- 空态撑满剩余高度 -->
            <div class="panel panel-fill panel-sched">
              <div class="card-head">
                <span class="card-title">今日日程</span>
                <router-link class="more" to="/day-plans">全部 →</router-link>
              </div>

              <div class="card-tools">
                <el-button link type="primary" @click="dialogVisible = true">
                  {{ items.length ? '编辑日程' : '+ 添加日程' }}
                </el-button>
              </div>

              <div v-if="!items.length" class="sheet-empty" @click="dialogVisible = true">
                <span class="empty-plus">+</span>
                <span>今天还没有安排，点这里排一张</span>
              </div>

              <ul v-else class="sched">
                <li
                  v-for="it in items"
                  :key="it.id"
                  class="sched-row"
                  :class="{ 'is-done': it.isDone }"
                >
                  <!-- 勾选完成状态 -->
                  <button
                    type="button"
                    class="tick"
                    :class="{ on: it.isDone }"
                    :aria-pressed="it.isDone"
                    :aria-label="it.isDone ? '标记为未完成' : '标记为已完成'"
                    @click="toggleItem(it)"
                  >
                    <span v-if="it.isDone">✓</span>
                  </button>

                  <span class="sched-time">{{ it.startTime }}–{{ it.endTime }}</span>
                  <!-- 点文字打开编辑 -->
                  <span class="sched-text" @click="dialogVisible = true">{{ it.content }}</span>
                </li>
              </ul>
            </div>

            <!-- 下半：两张卡并排 -->
            <div class="grid-sub">
              <div class="panel">
                <div class="card-head">
                  <span class="card-title">今日事件</span>
                  <router-link class="more" to="/events">全部 →</router-link>
                </div>

                <p v-if="!todayEvents.length" class="none">
                  快去
                  <router-link class="inline-link" to="/events">事件页</router-link>
                  添加今日发生事件吧
                </p>
                <ul v-else class="list">
                  <li
                    v-for="e in todayEvents"
                    :key="e.id"
                    class="row"
                    @click="router.push(`/events/${e.id}`)"
                  >
                    <!-- 无时间显示全天 -->
                    <span class="time">{{ e.startTime ?? '全天' }}</span>
                    <span class="dot" :style="{ background: TAG_COLOR[e.tag] }" />
                    <span class="text">{{ e.title }}</span>
                  </li>
                </ul>
              </div>

              <div class="panel">
                <div class="card-head">
                  <span class="card-title">计划进度</span>
                  <router-link class="more" to="/plans">全部 →</router-link>
                </div>

                <p v-if="!coveringPlans.length" class="none">
                  今天没有正在推进的计划
                </p>
                <div v-else class="plan-list">
                  <div
                    v-for="p in coveringPlans"
                    :key="p.id"
                    class="plan-row"
                    @click="router.push(`/plans/${p.id}`)"
                  >
                    <div class="plan-line">
                      <span class="plan-name">{{ p.title }}</span>
                      <span class="plan-count">{{ p.doneCount }}/{{ p.stepCount }}</span>
                    </div>
                    <el-progress
                      :percentage="percent(p)"
                      :stroke-width="6"
                      :show-text="false"
                      color="#323232"
                    />
                  </div>
                </div>

                <!-- 未排期计划提示 -->
                <p v-if="unscheduledCount" class="hint-line">
                  另有 {{ unscheduledCount }} 个计划未设定日期
                  <router-link class="inline-link" to="/plans">去补日期 →</router-link>
                </p>
              </div>
            </div>
          </div>

          <!-- 右列：卡片竖排 -->
          <div class="stack">
            <!-- 倒计时卡：米色实底 -->
            <div class="cd">
              <div class="cd-head">
                <span class="cd-label">倒计时</span>
                <router-link class="cd-link" to="/calendar">去日历 →</router-link>
              </div>

              <template v-if="head">
                <!-- 数字 + 标题 + 日期 -->
                <div class="cd-main">
                  <p v-if="headDays === 0" class="cd-today">就是今天</p>
                  <p v-else class="cd-num">
                    <b>{{ headDays }}</b><i>天</i><span class="cd-after">后</span>
                  </p>
                  <p class="cd-title">{{ head.title }}</p>
                  <p class="cd-date">
                    {{ head.occurDate }}<template v-if="head.yearly"> · 每年</template>
                  </p>

                  <!-- 右下角装饰星 -->
                  <svg class="cd-star cd-star-a" viewBox="-6 -6 112 112" aria-hidden="true">
                    <polygon
                      points="50,0 61,35 98,35 68,57 79,91 50,70 21,91 32,57 2,35 39,35"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="8"
                      stroke-linejoin="round"
                    />
                  </svg>
                  <svg class="cd-star cd-star-b" viewBox="-6 -6 112 112" aria-hidden="true">
                    <polygon
                      points="50,0 61,35 98,35 68,57 79,91 50,70 21,91 32,57 2,35 39,35"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="8"
                      stroke-linejoin="round"
                    />
                  </svg>
                </div>

                <ul v-if="restMiles.length" class="cd-list">
                  <li v-for="m in restMiles" :key="m.id">
                    <span class="cd-list-title">{{ m.title }}</span>
                    <span class="cd-list-days">{{ daysBetween(todayKey, m.occurDate) }} 天</span>
                  </li>
                </ul>
              </template>

              <p v-else class="cd-empty">
                还没有重要日子
                <router-link class="inline-link" to="/calendar">去记一个 →</router-link>
              </p>
            </div>

            <!-- 今日天气：点一下即存 -->
            <div class="panel wx">
              <div class="wx-head">
                <span class="card-title">今日天气</span>
                <span class="col-count">{{ todayLabel }}</span>
              </div>

              <div class="wx-row">
                <button
                  v-for="w in WEATHERS"
                  :key="w"
                  type="button"
                  class="wx-item"
                  :class="{ on: dayLog?.weather === w }"
                  :disabled="wxSaving"
                  :title="dayLog?.weather === w ? '再点一下取消' : `记成「${w}」`"
                  @click="pickWeather(w)"
                >
                  <svg class="wx-ico" viewBox="0 0 24 24" aria-hidden="true">
                    <g v-if="w === '晴'" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
                      <circle cx="12" cy="12" r="5" stroke="none" />
                      <path
                        d="M12 4.4V1.6M12 19.6v2.8M4.4 12H1.6M19.6 12h2.8M6.63 6.63 4.65 4.65M17.37 6.63 19.35 4.65M6.63 17.37 4.65 19.35M17.37 17.37 19.35 19.35"
                        fill="none"
                      />
                    </g>
                    <g v-else fill="currentColor">
                      <!-- 云朵图标 -->
                      <g :transform="w === '多云' ? '' : 'translate(0,-2)'">
                        <circle cx="8" cy="13.5" r="4.2" />
                        <circle cx="12.6" cy="11" r="5.1" />
                        <circle cx="17" cy="13.6" r="3.7" />
                        <rect x="5.2" y="13" width="13.4" height="5" rx="2.5" />
                      </g>
                      <template v-if="w === '雨'">
                        <rect x="6.6" y="17.4" width="1.8" height="4.4" rx="0.9" />
                        <rect x="11.1" y="18.4" width="1.8" height="4.4" rx="0.9" />
                        <rect x="15.6" y="17.4" width="1.8" height="4.4" rx="0.9" />
                      </template>
                      <template v-else-if="w === '雪'">
                        <circle cx="7.5" cy="18" r="1.1" />
                        <circle cx="12" cy="18" r="1.1" />
                        <circle cx="16.5" cy="18" r="1.1" />
                        <circle cx="9.75" cy="21.4" r="1.1" />
                        <circle cx="14.25" cy="21.4" r="1.1" />
                      </template>
                    </g>
                  </svg>
                  <span class="wx-name">{{ w }}</span>
                </button>
              </div>

              <p class="wx-foot">
                <template v-if="wxStats.length">
                  本月<template v-for="s in wxStats" :key="s">　{{ s }}</template>
                </template>
                <template v-else>还没有记录，点一下就存</template>
              </p>
            </div>

            <!-- 去年今天：有记录才显示 -->
            <router-link
              v-if="onThisDay && onThisDay.list.length"
              class="otd"
              :to="`/events/${onThisDay.list[0]!.id}`"
            >
              <span class="otd-head">去年的今天 · {{ onThisDay.list.length }} 条</span>
              <span class="otd-line">
                {{ onThisDay.list.map((e) => e.title).join(' · ') }}
              </span>
            </router-link>

            <div class="panel panel-recent">
              <div class="card-head">
                <span class="card-title">最近记录</span>
                <span class="col-count">近 7 天</span>
              </div>

              <p v-if="!recentEvents.length" class="none">最近 7 天还没有记录</p>
              <ul v-else class="list">
                <li
                  v-for="e in recentEvents"
                  :key="e.id"
                  class="row"
                  @click="router.push(`/events/${e.id}`)"
                >
                  <span class="recent-date">{{ shortDateKey(e.startDate) }}</span>
                  <span class="dot" :style="{ background: TAG_COLOR[e.tag] }" />
                  <span class="text">{{ e.title }}</span>
                </li>
              </ul>
            </div>

            <div class="panel panel-due">
              <div class="card-head">
                <span class="card-title">即将到期</span>
                <span class="col-count">7 天内</span>
              </div>

              <p v-if="!expiringPlans.length" class="none">近 7 天没有到期的计划</p>
              <ul v-else class="list">
                <li
                  v-for="p in expiringPlans"
                  :key="p.id"
                  class="row"
                  @click="router.push(`/plans/${p.id}`)"
                >
                  <span class="text">{{ p.title }}</span>
                  <span class="due" :class="{ over: isOverdue(p) }">{{ dueLabel(p) }}</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </template>
    </div>

    <!-- 日程弹窗 -->
    <DayPlanDialog v-model="dialogVisible" :date="todayKey" @saved="refreshPlan" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getOnThisDay, listEvents, type EventItem } from '@/api/events'
import { listPlans, type PlanItem } from '@/api/plans'
import { getDayPlan, toggleDayPlanItem, type DayPlanItem } from '@/api/dayPlans'
import { listMilestones, type MilestoneItem } from '@/api/milestones'
import { getDayLog, setWeather, WEATHERS, type DayLogResult } from '@/api/dayLogs'
import { daysBetween, upcoming } from '@/utils/milestone'
import DayPlanDialog from '@/components/DayPlanDialog.vue'
import { TAG_COLOR } from '@/constants/event'
import { useAuthStore } from '@/stores/auth'
import { usePageCache } from '@/stores/pageCache'

const router = useRouter()
const auth = useAuthStore()

// 数据
const items = ref<DayPlanItem[]>([])
const todayEvents = ref<EventItem[]>([])
const recentEvents = ref<EventItem[]>([])
const plans = ref<PlanItem[]>([])
const milestones = ref<MilestoneItem[]>([])
const dayLog = ref<DayLogResult | null>(null)
// 去年今天的记录
const onThisDay = ref<{ date: string; list: EventItem[] } | null>(null)

const loading = ref(false)
const error = ref<string | null>(null)
const dialogVisible = ref(false)

// 日期工具
function pad(n: number) {
  return String(n).padStart(2, '0')
}
function toKey(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// 今天的日期，本地时区
const todayKey = computed(() => toKey(new Date()))

// 首页缓存
const CACHE_KEY = 'home'
type HomeCache = {
  day: string
  items: DayPlanItem[]
  todayEvents: EventItem[]
  recentEvents: EventItem[]
  plans: PlanItem[]
  milestones: MilestoneItem[]
  dayLog: DayLogResult | null
  onThisDay: { date: string; list: EventItem[] } | null
}

// 先读缓存垫上：切回来时不闪骨架屏
const pageCache = usePageCache()
const rawCache = pageCache.get<HomeCache>(CACHE_KEY)
// 跨天不用旧缓存，避免早上看到昨天的日程
const cache = rawCache && rawCache.day === todayKey.value ? rawCache : null
if (cache) {
  items.value = cache.items
  todayEvents.value = cache.todayEvents
  recentEvents.value = cache.recentEvents
  plans.value = cache.plans
  milestones.value = cache.milestones
  dayLog.value = cache.dayLog
  onThisDay.value = cache.onThisDay
}

// 有缓存时，刷新走静默模式
let silent = !!cache

const todayLabel = computed(() => {
  const d = new Date()
  const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${week[d.getDay()]}`
})

// 本月回顾的路由参数
const monthKey = computed(() => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
})
// 卡片显示的月份数字
const monthNumber = computed(() => new Date().getMonth() + 1)

// 按时段切换问候语
const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 12) return '早上好'
  if (h < 18) return '下午好'
  return '晚上好'
})

// 名言：每天固定一句
const QUOTES = [
  '今天也要为自己留一点时间。',
  '把今天过成想要的样子，从一件小事开始。',
  '记录不是为了回头，是为了看清自己在往哪走。',
  '慢一点也没关系，只要方向是对的。',
  '先完成，再完美。',
  '今天的努力，是明天的底气。',
  '不必样样都好，把最重要的一件事做好。',
  '想清楚一件事，比做完十件事更值钱。',
  '星光不问赶路人，时光不负有心人。',
  '把注意力放在能改变的事情上。'
]
const quote = computed(() => {
  const d = new Date()
  // 今年已过的天数
  const start = new Date(d.getFullYear(), 0, 1).getTime()
  const dayOfYear = Math.floor((d.getTime() - start) / 86400000)
  // 取当天对应的一句
  return QUOTES[dayOfYear % QUOTES.length]!
})

// 已完成条数
const doneCount = computed(() => items.value.filter((it) => it.isDone).length)

// 日期范围覆盖今天的计划
const coveringPlans = computed(() => {
  const t = todayKey.value
  return plans.value.filter((p) => {
    if (!p.startDate && !p.dueDate) return false
    if (p.startDate && p.startDate > t) return false
    if (p.dueDate && p.dueDate < t) return false
    return true
  })
})

// 未排期计划数量
const unscheduledCount = computed(
  () => plans.value.filter((p) => !p.startDate && !p.dueDate).length
)

function percent(p: PlanItem) {
  // 无步骤按 0% 算
  if (!p.stepCount) return 0
  return Math.round((p.doneCount / p.stepCount) * 100)
}

// 7 天内到期的计划
function daysUntil(dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number)
  // 按本地零点计算天数
  const target = new Date(y!, m! - 1, d!)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((target.getTime() - today.getTime()) / 86400000)
}

const expiringPlans = computed(() =>
  plans.value
    .filter((p) => p.dueDate && daysUntil(p.dueDate) <= 7)
    // 按到期日排序
    .sort((a, b) => (a.dueDate! < b.dueDate! ? -1 : 1))
)

function isOverdue(p: PlanItem) {
  return !!p.dueDate && daysUntil(p.dueDate) < 0
}

function dueLabel(p: PlanItem) {
  if (!p.dueDate) return ''
  const n = daysUntil(p.dueDate)
  if (n < 0) return `逾期 ${-n} 天`
  if (n === 0) return '今天到期'
  return `${n} 天后`
}

// 日期格式化为 11/26
function shortDateKey(key: string) {
  const [, m, d] = key.split('-')
  return `${Number(m)}/${Number(d)}`
}

// 勾选 / 取消勾选
async function toggleItem(it: DayPlanItem) {
  const next = !it.isDone
  it.isDone = next
  try {
    await toggleDayPlanItem(it.id, next)
  } catch {
    it.isDone = !next
    // 提示由拦截器统一处理
  }
}

// 最近三条重要日子
const upcomingMiles = computed(() => upcoming(milestones.value, todayKey.value, 3))
const head = computed(() => upcomingMiles.value[0] ?? null)
const restMiles = computed(() => upcomingMiles.value.slice(1))
const headDays = computed(() =>
  head.value ? daysBetween(todayKey.value, head.value.occurDate) : 0,
)

// 本月天气统计
const wxStats = computed(() => {
  const s = dayLog.value?.stats ?? {}
  return WEATHERS.filter((w) => (s[w] ?? 0) > 0).map((w) => `${w} ${s[w]}`)
})

const wxSaving = ref(false)

// 点击即存，再点取消
async function pickWeather(w: string) {
  if (wxSaving.value) return
  const next = dayLog.value?.weather === w ? null : w
  wxSaving.value = true
  try {
    // 接口直接返回最新数据
    dayLog.value = await setWeather(todayKey.value, next)
    saveCache()
  } catch {
    // 解锁按钮
  } finally {
    wxSaving.value = false
  }
}

// 写入缓存，供下次切回来先渲染
function saveCache() {
  pageCache.set(CACHE_KEY, {
    day: todayKey.value,
    items: items.value,
    todayEvents: todayEvents.value,
    recentEvents: recentEvents.value,
    plans: plans.value,
    milestones: milestones.value,
    dayLog: dayLog.value,
    onThisDay: onThisDay.value
  })
}

// 加载首页数据
async function load() {
  // 有缓存时静默刷新：不闪骨架屏，失败也不清空
  if (!silent) {
    loading.value = true
    error.value = null
  }

  // 日期筛选只用 YYYY-MM-DD
  const today = todayKey.value
  // 近 7 天：7 天前到昨天
  const weekAgo = toKey(new Date(Date.now() - 7 * 86400000))
  const yesterday = toKey(new Date(Date.now() - 86400000))

  try {
    // 五个请求并行
    const [dp, todayRes, recentRes, planRes, mileRes] = await Promise.all([
      getDayPlan(todayKey.value),
      listEvents({
        page: 1,
        size: 20,
        from: today,
        to: today
      }),
      listEvents({
        page: 1,
        size: 5,
        from: weekAgo,
        to: yesterday
      }),
      // 一次拉够进行中的计划
      listPlans({ page: 1, size: 50, status: 'DOING' }),
      // 重要日子全量
      listMilestones()
    ])

    items.value = dp.plan?.items ?? []
    todayEvents.value = todayRes.list
    recentEvents.value = recentRes.list
    plans.value = planRes.list
    milestones.value = mileRes
    saveCache()
  } catch (e) {
    // 静默刷新失败：保留旧数据，不打断阅读
    if (!silent) {
      const err = e as { response?: { data?: { message?: string } } }
      error.value = err.response?.data?.message ?? '加载失败，请检查后端是否在运行'
      items.value = []
      todayEvents.value = []
      recentEvents.value = []
      plans.value = []
      milestones.value = []
    }
  } finally {
    loading.value = false
    silent = true
  }
}

// 保存后只刷新日程
async function refreshPlan() {
  try {
    const { plan } = await getDayPlan(todayKey.value)
    items.value = plan?.items ?? []
    saveCache()
  } catch {
    // 保留旧数据
  }
}

// 天气单独加载，失败不影响整页
async function loadWeather() {
  try {
    dayLog.value = await getDayLog(todayKey.value)
    saveCache()
  } catch {
    // 失败时保持空态
  }
}

// 去年今天单独加载
async function loadOnThisDay() {
  try {
    onThisDay.value = await getOnThisDay()
    saveCache()
  } catch {
    // 失败时保留旧数据
  }
}

// 登录态变化时重新加载
watch(
  () => auth.user?.id,
  () => {
    if (auth.user) {
      load()
      loadWeather()
      loadOnThisDay()
    }
  },
  {
    immediate: true
  }
)
</script>

<style scoped>
/* 问候区：纸上的页眉 */
.hello {
  display: flex;
  /* 整体垂直居中 */
  align-items: center;
  gap: 16px;
  margin-bottom: 20px;
}
.hello-left {
  min-width: 0;
}
.hi {
  /* 昵称字号 */
  font-size: 18px;
  font-weight: 500;
  /* 行高按大字计算 */
  line-height: 1.3;
  margin: 0 0 4px;
  color: var(--ink);
  /* 不投字影 */
}
/* 只放大问候语 */
.hi-greet {
  font-size: 35px;
  font-weight: 600;
  /* 收紧字间距 */
  letter-spacing: -0.5px;
}
/* 名言用次要色 */
.quote {
  font-size: 13px;
  color: var(--ink-2);
  margin: 0;
}
.today {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--ink);
  /* 米色药丸 */
  background: var(--beige);
  border-radius: 999px;
  padding: 4px 12px;
  font-variant-numeric: tabular-nums;
}

/* 卡片 */
.panel {
  /* 卡片底色比纸亮一档 */
  background: var(--surface);
  border-radius: 12px;
  /* 卡片内边距 */
  padding: 22px 24px;
  /* 只设最小高度 */
  min-height: 150px;
  box-shadow: var(--shadow-soft);
}

/* 今日日程卡更高 */
.panel-sched {
  /* 今日日程最小高度 */
  min-height: 360px;
}
/* 侧栏卡片压扁 */
.stack .panel {
  min-height: 108px;
}
.panel-fill {
  display: flex;
  flex-direction: column;
}
/* 空态撑满高度 */
.panel-fill .sheet-empty {
  flex: 1;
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

/* 统计区 */
.stats-row {
  display: flex;
  align-items: stretch;
  /* 整组靠右 */
  justify-content: flex-end;
  /* 统计与回顾卡间距 */
  gap: 80px;
  /* 下边距交给网格 gap */
  margin: 0;
}
.stats {
  /* 用 flex-basis 定宽 */
  display: flex;
  justify-content: space-between;
  gap: 28px;
  flex: 0 1 480px;
  min-width: 0;
  max-width: 480px;
  margin: 0;
  /* 上下留白 */
  padding: 12px 0 10px;
}
/* 回顾入口：正方形小卡 */
.review-card {
  position: relative;
  flex: 0 0 100px;
  align-self: center;
  aspect-ratio: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 2px;
  padding: 10px 12px;
  /* 米色底，和侧栏同色系 */
  background: #ddd0c8;
  border: 1px solid #c9b6a9;
  border-radius: 12px;
  text-decoration: none;
  transition:
    background 0.15s,
    border-color 0.15s;
}
.review-card:hover {
  background: #d3c4ba;
  border-color: #bfa99b;
}
.rc-label {
  font-size: 12px;
  /* 标签用次要色 */
  color: var(--ink-2);
}
/* 月份用大号字 */
.rc-month {
  display: flex;
  align-items: baseline;
  gap: 2px;
}
.rc-month b {
  font-size: 31px;
  font-weight: 600;
  line-height: 1.05;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.rc-month i {
  font-style: normal;
  font-size: 15px;
  color: var(--ink-2);
}
/* 箭头放右下角 */
.rc-go {
  position: absolute;
  right: 9px;
  bottom: 6px;
  font-size: 14px;
  color: var(--ink-3);
  transition: color 0.15s;
}
.review-card:hover .rc-go {
  color: var(--ink);
}
.stat {
  display: flex;
  flex-direction: column;
  /* 居中对齐 */
  align-items: center;
  text-align: center;
  /* 组内间距 */
  gap: 4px;
  /* 不压缩不拉伸 */
  flex: 0 0 auto;
}
/* 标题 → 数字 → 单位 */
.stat-label {
  font-size: 15px;
  color: var(--ink-2);
}
.stat-num {
  /* 数字放大 */
  font-size: 40px;
  font-weight: 600;
  line-height: 1.15;
  color: var(--ink);
  /* 等宽数字 */
  font-variant-numeric: tabular-nums;
}
/* 单位与标签同色 */
.stat-unit {
  font-size: 15px;
  color: var(--ink-2);
}

/* 主体栅格：左 2 右 1 */
.grid-main {
  /* 分栏线的定位上下文 */
  position: relative;
  display: grid;
  grid-template-columns: 2fr 1fr;
  /* 卡片间距 */
  gap: 24px;
  /* 各自按内容高度排 */
  align-items: start;
}
/* 分栏竖线 */
.grid-main::after {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  /* 线宽 2px */
  left: calc((100% - 24px) * 2 / 3 + 11px);
  width: 2px;
  /* 亮陶土色 */
  background: var(--hairline);
  pointer-events: none;
}
/* 最后一行不留底边距 */
.grid-main:last-child {
  margin-bottom: 0;
}
/* 左列：上下两段 */
.col-main {
  display: grid;
  gap: 24px;
  align-content: start;
}
/* 下半：两张卡并排 */
.grid-sub {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
  align-items: stretch;
}
/* 并排卡最小高度 */
.grid-sub .panel {
  min-height: 200px;
}
/* 右列竖排卡片 */
.stack {
  display: grid;
  gap: 24px;
  align-content: start;
}
@media (max-width: 1000px) {
  /* 窄屏：单列 */
  .grid-main,
  .grid-sub {
    grid-template-columns: 1fr;
  }
  /* 窄屏撤掉分栏线 */
  .grid-main::after {
    display: none;
  }
  /* 回顾卡移到统计下方 */
  .stats-row {
    flex-direction: column;
    /* 竖排从头开始 */
    justify-content: flex-start;
    gap: 16px;
  }
  .review-card {
    flex: 0 0 100px;
    align-self: flex-start;
  }
  .stats {
    /* 窄屏取消宽度上限 */
    flex-direction: column;
    max-width: none;
    gap: 14px;
  }
}

/* 卡片头 */
.card-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  /* 标题与分隔线间距 */
  padding-bottom: 10px;
  border-bottom: 1px solid var(--hairline);
}
.card-title {
  /* 标题字号 */
  font-size: 16px;
  font-weight: 600;
  color: var(--ink);
  /* 标题行高 */
  line-height: 1.4;
}
.more {
  font-size: 12px;
  color: var(--ink);
  /* 链接靠下划线 */
  text-decoration: underline;
  text-underline-offset: 3px;
}
.more:hover {
  color: var(--ink-2);
}
.col-count {
  font-size: 12px;
  color: var(--ink-3);
}
/* 卡片小操作 */
.card-tools {
  margin: 6px 0 2px;
}

/* 日程行 */
.sched {
  list-style: none;
  margin: 0;
  padding: 0;
  /* 条目间距 */
  display: flex;
  flex-direction: column;
  gap: 6px;
}
/* 一行：勾选 + 时间 + 内容 */
.sched-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
/* 勾选圆框 */
.tick {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  padding: 0;
  border-radius: 50%;
  border: 1.5px solid rgba(50, 50, 50, 0.28);
  background: #fff;
  color: #fcfaf8;
  font-size: 11px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition:
    background 0.15s,
    border-color 0.15s;
}
.tick:hover {
  border-color: var(--ink);
}
/* 勾选后实心 */
.tick.on {
  background: var(--ink);
  border-color: var(--ink);
}
.sched-time {
  flex-shrink: 0;
  width: 104px;
  font-size: 12px;
  font-weight: 500;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.sched-text {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: var(--ink);
  cursor: pointer;
  /* 长内容换行 */
  word-break: break-word;
  /* 色块只包内容 */
  padding: 8px 12px;
  border-radius: 8px;
  /* 奇数条米色块 */
  background: var(--beige-soft);
  transition:
    background 0.15s,
    color 0.15s;
}
/* 偶数条透明 */
.sched-row:nth-child(even) .sched-text {
  background: transparent;
}
/* 悬停加下划线 */
.sched-text:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}
/* 已完成：划掉并变浅 */
.sched-row.is-done .sched-text {
  color: rgba(50, 50, 50, 0.4);
  text-decoration: line-through;
}
.sched-row.is-done .sched-time {
  color: rgba(50, 50, 50, 0.4);
}

/* 空态虚线框 */
.sheet-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 22px 12px;
  /* 虚线颜色 */
  border: 1px dashed #d8cec6;
  color: var(--ink-3);
  font-size: 13px;
  cursor: pointer;
  transition:
    border-color 0.15s,
    color 0.15s,
    background 0.15s;
}
.sheet-empty:hover {
  border-color: var(--ink);
  color: var(--ink);
  background: rgba(50, 50, 50, 0.03);
}
.empty-plus {
  font-size: 16px;
  line-height: 1;
}

/* 去年今天：窄带 */
.otd {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 14px;
  border-left: 2px solid #cdb2a2;
  border-radius: 0 10px 10px 0;
  background: rgba(252, 250, 248, 0.55);
  text-decoration: none;
  transition: background 0.15s;
}
.otd:hover {
  background: rgba(252, 250, 248, 0.92);
}
.otd-head {
  font-size: 12px;
  color: #a65a4a;
}
/* 标题单行截断 */
.otd-line {
  font-size: 12px;
  color: var(--ink-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 通用列表行 */
.list {
  list-style: none;
  margin: 6px 0 0;
  padding: 0;
}
.row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 4px;
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.15s;
}
/* 奇数条米色底 */
.row:nth-child(odd) {
  background: var(--beige-soft);
}
.row:hover {
  background: rgba(50, 50, 50, 0.045);
}
/* 奇数条悬停 */
.row:nth-child(odd):hover {
  background: #e6dbd2;
}
.time {
  font-size: 12px;
  color: var(--ink-3);
  flex-shrink: 0;
  width: 40px;
}
.recent-date {
  font-size: 12px;
  color: var(--ink-3);
  flex-shrink: 0;
  width: 40px;
  font-variant-numeric: tabular-nums;
}
.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}
.text {
  font-size: 13px;
  color: var(--ink);
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
}
.due {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--ink-2);
}
/* 逾期用陶土红 */
.due.over {
  color: var(--danger);
  font-weight: 500;
}
.none {
  font-size: 13px;
  color: var(--ink-3);
  margin: 14px 0;
  text-align: center;
}
.inline-link {
  color: var(--ink);
  /* 下划线表示可点 */
  text-decoration: underline;
  text-underline-offset: 3px;
}
.inline-link:hover {
  color: var(--ink-2);
}

/* 计划进度 */
.plan-list {
  margin-top: 6px;
}
.plan-row {
  padding: 8px 4px;
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.15s;
}
.plan-row:hover {
  background: rgba(50, 50, 50, 0.04);
}
.plan-line {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 5px;
}
.plan-name {
  font-size: 13px;
  color: var(--ink);
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.plan-count {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--ink-3);
}
.hint-line {
  margin: 10px 0 0;
  padding-top: 10px;
  border-top: 1px dashed var(--hairline);
  font-size: 12px;
  color: var(--ink-3);
}
/* 进度条轨道改成米色 */
:deep(.el-progress-bar__outer) {
  background: var(--beige);
}

/* 倒计时卡：米色实底 */
.cd {
  /* 米色底 */
  background: #e6dbd4;
  border-radius: 12px;
  padding: 20px 22px 18px;
  /* 最小高度 */
  min-height: 240px;
  /* 竖向排列 */
  display: flex;
  flex-direction: column;
}
.cd-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}
/* 中间块居中 */
.cd-main {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
  min-height: 0;
  /* 星星的定位上下文 */
  position: relative;
  /* 底部留白 */
  padding-bottom: 32px;
  /* 文字右移 */
  padding-left: 16px;
}
/* 装饰星：暖白描边 */
.cd-star {
  position: absolute;
  color: rgba(255, 253, 250, 0.95);
  /* 双层发光 */
  filter: drop-shadow(0 0 4px rgba(255, 252, 246, 0.95))
    drop-shadow(0 0 12px rgba(255, 244, 228, 0.6));
  /* 缓慢闪烁 */
  transform-origin: 50% 50%;
  animation: cd-twinkle 8s ease-in-out infinite;
  /* 提前提为合成层 */
  will-change: opacity, transform;
  /* 不拦截点击 */
  pointer-events: none;
}
@keyframes cd-twinkle {
  0%,
  100% {
    opacity: 0.42;
    transform: rotate(-2deg) scale(0.94);
  }
  50% {
    opacity: 1;
    transform: rotate(4deg) scale(1.06);
  }
}
/* 减少动态效果时停掉 */
@media (prefers-reduced-motion: reduce) {
  .cd-star {
    animation: none;
    opacity: 1;
    transform: none;
  }
}
/* 左边那颗：小、低 */
.cd-star-a {
  right: 66px;
  bottom: 6px;
  width: 42px;
  height: 42px;
  animation-duration: 8s;
  animation-delay: -1.6s;
}
/* 右边那颗：略大、略高 */
.cd-star-b {
  right: 6px;
  bottom: 22px;
  width: 56px;
  height: 56px;
  /* 与左边错开相位 */
  animation-duration: 6.5s;
  animation-delay: -4.1s;
}
.cd-label {
  font-size: 13px;
  color: var(--ink-2);
}
.cd-link {
  font-size: 12px;
  color: var(--ink-2);
  text-decoration: none;
  opacity: 0.75;
}
.cd-link:hover {
  opacity: 1;
}
/* 大数字 */
.cd-num {
  /* 取消外边距 */
  margin: 0;
  line-height: 1;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.cd-num b {
  /* 数字放大 */
  font-size: 80px;
  font-weight: 600;
  letter-spacing: -3px;
}
.cd-num i {
  font-style: normal;
  font-size: 18px;
  margin-left: 6px;
}
.cd-after {
  font-size: 14px;
  color: var(--ink-2);
  margin-left: 6px;
}
/* 当天显示就是今天 */
.cd-today {
  margin: 0;
  font-size: 38px;
  font-weight: 600;
  color: var(--ink);
}
.cd-title {
  margin: 8px 0 0;
  font-size: 20px;
  font-weight: 600;
  color: var(--ink);
}
.cd-date {
  margin: 3px 0 0;
  font-size: 13px;
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}
/* 后两条小字 */
.cd-list {
  list-style: none;
  /* 顶到底部 */
  margin: auto 0 0;
  padding: 10px 0 0;
  border-top: 1px solid rgba(50, 50, 50, 0.1);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.cd-list li {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  font-size: 14px;
  color: var(--ink-2);
}
.cd-list-title {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.cd-list-days {
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}
.cd-empty {
  /* 空态居中 */
  margin: auto 0;
  font-size: 13px;
  color: var(--ink-2);
}

/* 今日天气卡 */
.wx {
  padding: 18px 24px 14px;
  min-height: 0;
}
/* 标题下不加分隔线 */
.wx-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}
.wx-row {
  display: flex;
  gap: 10px;
  margin-top: 14px;
}
/* 四个等宽 */
.wx-item {
  flex: 1 1 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 9px 0 7px;
  background: transparent;
  border: 1px solid var(--hairline);
  border-radius: 10px;
  color: var(--ink-3);
  cursor: pointer;
  transition:
    background 0.15s,
    border-color 0.15s,
    color 0.15s;
}
.wx-item:hover:not(:disabled) {
  background: var(--beige-soft);
}
/* 选中：米色实底 */
.wx-item.on {
  background: var(--beige-soft);
  border-color: var(--beige);
  color: var(--ink);
}
.wx-item.on .wx-name {
  font-weight: 600;
}
/* 保存中禁用 */
.wx-item:disabled {
  cursor: default;
  opacity: 0.65;
}
/* 键盘焦点框 */
.wx-item:focus-visible {
  outline: 2px solid var(--ink);
  outline-offset: 1px;
}
.wx-ico {
  width: 26px;
  height: 26px;
  /* 未选中浅灰 */
  color: #b3a9a0;
}
.wx-item.on .wx-ico {
  color: var(--ink);
}
.wx-name {
  font-size: 11px;
  line-height: 1;
}
.wx-foot {
  margin: 12px 0 0;
  padding-top: 10px;
  border-top: 1px solid var(--hairline);
  font-size: 11px;
  color: var(--ink-3);
}

/* 手机上的倒计时小卡：桌面隐藏 */
.cd-mini {
  display: none;
}

/* 回顾 + 倒计时的包裹层：桌面拆开，参与外层 flex */
.pair {
  display: contents;
}

/* ── 手机：统计横排，回顾与倒计时并排 ── */
@media (max-width: 640px) {
  .stats-row {
    order: 1;
    display: flex;
    /* 覆盖 1000px 断点的竖排 */
    flex-direction: row;
    flex-wrap: nowrap;
    align-items: center;
    width: 100%;
    gap: 10px;
  }
  .stats {
    flex: 1 1 auto;
    flex-direction: row;
    justify-content: space-between;
    gap: 6px;
    width: auto;
    max-width: none;
    /* 整体往右挪一点 */
    padding: 0 0 0 14px;
  }
  .stat {
    flex: 0 1 auto;
    /* 往左对齐 */
    align-items: flex-start;
    text-align: left;
    gap: 1px;
  }
  .stat-label {
    font-size: 11px;
  }
  .stat-num {
    font-size: 20px;
  }
  .stat-unit {
    font-size: 11px;
  }
  /* 回顾卡：固定在右侧 */
  .review-card {
    flex: 1 1 auto;
    width: 100%;
    aspect-ratio: auto;
    min-height: 50px;
  }
  /* 倒计时小卡 */
  .cd-mini {
    flex: 0 0 88px;
    width: 88px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 2px;
    padding: 5px 7px;
    background: #f5e9e3;
    border: 1px solid #e8d3c9;
    border-radius: 12px;
    text-decoration: none;
  }
  .cm-label {
    font-size: 11px;
    color: var(--ink-2);
  }
  .cm-main {
    font-size: 19px;
    font-weight: 600;
    line-height: 1.2;
    color: var(--ink);
  }
  .cm-main i {
    font-style: normal;
    font-size: 12px;
    font-weight: 400;
    color: var(--ink-2);
    margin-left: 2px;
  }
  .cm-title {
    font-size: 11px;
    color: var(--ink-2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* 回顾卡里的字也放大一点 */
  .review-card .rc-label {
    font-size: 11px;
  }
  .review-card .rc-month b {
    font-size: 26px;
  }
  /* 问候区缩小，倒计时靠右 */
  .hello {
    align-items: flex-start;
    gap: 10px;
    /* 往上收一点 */
    margin-bottom: 8px;
  }
  .hello-left {
    flex: 1;
    min-width: 0;
  }
  /* 日期药丸不显示 */
  .today {
    display: none;
  }
  .hi-greet {
    font-size: 24px;
    letter-spacing: -0.2px;
  }
  .hi {
    font-size: 15px;
  }
  .quote {
    font-size: 12px;
  }
  /* 拆掉中间层，所有卡片按 order 排序 */
  .grid-main {
    gap: 12px;
  }
  .col-main,
  .stack {
    display: contents;
  }
  /* 统计与回顾同一行：统计在左，回顾在右 */
  .stats-row {
    order: 1;
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
  }
  .wx {
    order: 2;
    /* 收紧与统计的间距 */
    margin-top: -8px;
    padding: 10px 12px 8px;
    /* 去掉白底、边框和阴影 */
    background: transparent;
    border: none;
    box-shadow: none;
  }
  /* .stack .panel 的 108px 最小高度优先级更高，得压过它 */
  .stack .wx {
    min-height: 0;
  }
  .pair {
    flex: 0 0 104px;
    display: flex;
  }
  .panel-sched {
    order: 4;
  }
  .grid-sub {
    order: 5;
  }
  .otd {
    order: 5;
  }
  .panel-recent {
    order: 6;
  }
  .panel-due {
    order: 7;
  }
  /* 计划进度排到今日事件前面 */
  .grid-sub > :last-child {
    order: -1;
  }
  .wx-row {
    gap: 8px;
    margin-top: 10px;
  }
  .wx-item {
    gap: 3px;
    padding: 6px 0 4px;
  }
  .wx-ico {
    width: 18px;
    height: 18px;
  }
  /* 手机上不显示标题、日期和本月统计 */
  .wx-head {
    display: none;
  }
  .wx-row {
    margin-top: 0;
  }
  .wx .col-count,
  .wx-foot {
    display: none;
  }
  /* 原来的大倒计时卡在手机上不出现 */
  .cd {
    display: none;
  }
}

/* ── 手机：四张列表卡高度贴合内容 ── */
@media (max-width: 640px) {
  /* 计划进度与今日事件：加一点最小高度 */
  .grid-sub > .panel {
    min-height: 128px;
    padding: 13px 15px;
  }
  .panel-recent,
  .panel-due {
    min-height: 0;
    padding: 13px 15px;
  }
  .grid-sub > .panel .none,
  .panel-recent .none,
  .panel-due .none {
    margin: 10px 0;
  }
}
</style>
