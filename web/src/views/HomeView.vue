<template>
  <section>
    <!-- ① 问候 + 名言：直接写在米色纸上，不套卡片 -->
    <header class="hello">
      <!-- 日期挪到问候语前面：它是一行"时间戳"，
           读的时候应该是"先定位到今天，再说下午好" -->
      <span class="today">{{ todayLabel }}</span>
      <div class="hello-left">
        <!-- 问候语单独用一个 span：它要比昵称大一号，
             所以不能整个 <h2> 一起改字号（那样昵称也会跟着变大） -->
        <h2 class="hi">
          <span class="hi-greet">{{ greeting }}，</span>{{ auth.user?.nickname }}
        </h2>
        <!-- 名言：按"一年中的第几天"取模，同一天刷新不会变 -->
        <p class="quote">{{ quote }}</p>
      </div>
    </header>

    <!-- ★ 内容容器：只负责把 loading / 出错 / 正常三种状态包在一起。
         米色主题下页面本身就是"纸"，不再需要一层白底画布 -->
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
        <!-- ③ 主体：两列。左列 = 统计 + 今日日程 + 并排的两张卡；
             右列 = 倒计时 + 最近记录 + 即将到期。
             统计原来横跨整页，现在收进左列，和右列的倒计时同一条水平线起步 -->
        <div class="grid-main">
          <!-- 左列：统计在最上面，下面依次是今日日程、并排的两张卡 -->
          <div class="col-main">
            <!-- 统计三块靠左站成一排，右边留出回顾卡的入口。
                 三个 1fr 会把它们摊满整行，读起来像表格；
                 定宽之后它们是一组"今日概览"，右边那张卡才是一个独立的东西 -->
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

              <!-- 回顾入口：放在统计旁边，和这一组数字同高。
                   不放右上角的文字链 —— 那个位置太容易被忽略。
                   做成正方形：宽卡在这个位置会显得"空"，方块更像一枚卡片 -->
              <router-link class="review-card" :to="`/review/${monthKey}`">
                <span class="rc-label">本月回顾</span>
                <span class="rc-month"><b>{{ monthNumber }}</b><i>月</i></span>
                <span class="rc-go">→</span>
              </router-link>
            </div>

            <!-- panel-fill：让"点这里排一张"的虚线框吃掉卡片多出来的高度 -->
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
                  <!-- 勾选圆框：只改"完成"这个状态，不打开弹窗 -->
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
                  <!-- 点文字才进编辑：整行可点的话，勾选会变得很难点中 -->
                  <span class="sched-text" @click="dialogVisible = true">{{ it.content }}</span>
                </li>
              </ul>
            </div>

            <!-- 下半：两张卡并排。.grid-sub 是独立的一层 grid，
                 所以它和上面那张今日日程之间用 gap 分隔，不会被挤成一列 -->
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
                    <!-- 没填具体时间的事件显示"全天"，
                         而不是硬凑一个 00:00（那会被误读成凌晨发生） -->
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

                <!-- 被"涵盖今天"这个条件筛掉的那部分，要有一句话交代，
                     否则用户会以为计划丢了 -->
                <p v-if="unscheduledCount" class="hint-line">
                  另有 {{ unscheduledCount }} 个计划未设定日期
                  <router-link class="inline-link" to="/plans">去补日期 →</router-link>
                </p>
              </div>
            </div>
          </div>

          <!-- 右列：两块竖着叠。
               grid 的 gap 只管"列与列"，列内部要用自己的 gap -->
          <div class="stack">
            <!-- 倒计时：整页唯一一块米色实底。
                 白卡铺在米色纸上，反过来用一次米色块，比任何字号、
                 阴影都显眼，而且不需要引入第三种颜色 -->
            <div class="cd">
              <div class="cd-head">
                <span class="cd-label">倒计时</span>
                <router-link class="cd-link" to="/calendar">去日历 →</router-link>
              </div>

              <template v-if="head">
                <!-- 数字 / 标题 / 日期包成一块：卡片里让它竖向居中、横向靠左 -->
                <div class="cd-main">
                  <p v-if="headDays === 0" class="cd-today">就是今天</p>
                  <p v-else class="cd-num">
                    <b>{{ headDays }}</b><i>天</i><span class="cd-after">后</span>
                  </p>
                  <p class="cd-title">{{ head.title }}</p>
                  <p class="cd-date">
                    {{ head.occurDate }}<template v-if="head.yearly"> · 每年</template>
                  </p>

                  <!-- 右下角两颗空心星：polygon 和注册页背景那颗完全一样，
                       只是缩到卡片尺度。右边那颗位置略高、略大，
                       两颗一样高会像复制粘贴 -->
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

            <!-- 今日天气：一天一个值，点一下即存。
                 不做"今日心情"是因为心情已经挂在每条事件上（EVENT_MOODS），
                 再来一个"今天的心情"就有两个真相 -->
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
                      <!-- 云：三个圆 + 一条圆角矩形，同色填充拼成一朵。
                           不描边是为了避免圆与矩形交界处露出接缝 -->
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

            <!-- 去年今天：只在去年这一天有记录时出现。
                 没有就不渲染 —— 空态会让"回头看"变成"这里什么都没有" -->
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

            <div class="panel">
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

            <div class="panel">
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

    <!-- 日程弹窗：今天可编辑；历史只读由弹窗自己按 editable 判断 -->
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

const router = useRouter()
const auth = useAuthStore()

// ── 数据
const items = ref<DayPlanItem[]>([])
const todayEvents = ref<EventItem[]>([])
const recentEvents = ref<EventItem[]>([])
const plans = ref<PlanItem[]>([])
const milestones = ref<MilestoneItem[]>([])
const dayLog = ref<DayLogResult | null>(null)
// 去年今天的记录；null = 还没查回来，空数组 = 去年这天什么都没有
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

// ★ 今天的 'YYYY-MM-DD'，本地时区。
//   不用 toISOString().slice(0,10)：那是 UTC 的今天，
//   东八区凌晨会差一天，弹窗会去拉昨天的表
const todayKey = computed(() => toKey(new Date()))

const todayLabel = computed(() => {
  const d = new Date()
  const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${week[d.getDay()]}`
})

// 本月回顾的地址参数：'YYYY-MM'，和 review 路由的 :month 对齐
const monthKey = computed(() => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
})
// 卡片上显示的"12 月"。不用 monthKey 切字符串：那个是给路由用的格式，
// 显示层要的是去掉前导零的月份数字
const monthNumber = computed(() => new Date().getMonth() + 1)

// ── 问候语：按时段切换
// 12 点前是早上，18 点前是下午，之后是晚上
const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 12) return '早上好'
  if (h < 18) return '下午好'
  return '晚上好'
})

// ── 名言：固定数组 + 按"一年中的第几天"取模
// ★ 不用 Math.random()：刷新一次换一句会显得很随意，
//   而且用户会一直刷新去找"更好听的那句"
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
  // 今年第一天的时间戳，除以一天的毫秒数 = 今年已过多少天
  const start = new Date(d.getFullYear(), 0, 1).getTime()
  const dayOfYear = Math.floor((d.getTime() - start) / 86400000)
  // ! 非空断言：取模的结果一定在 0..length-1 之间
  return QUOTES[dayOfYear % QUOTES.length]!
})

// ── 统计
// 已完成的条数 = 手动勾选的条数，和时间无关。
// 这是"晚上 10 点也说你完成了 5 件"那个坑的解药
const doneCount = computed(() => items.value.filter((it) => it.isDone).length)

// ── "今天涉及的计划"：日期范围覆盖今天
// 规则：startDate 为空视为"没有起点"，dueDate 为空视为"没有终点"；
// 两者都空 = 未排期，不算"涵盖今天"（否则这个筛选就没意义了）
const coveringPlans = computed(() => {
  const t = todayKey.value
  return plans.value.filter((p) => {
    if (!p.startDate && !p.dueDate) return false
    if (p.startDate && p.startDate > t) return false
    if (p.dueDate && p.dueDate < t) return false
    return true
  })
})

// 被筛掉的未排期计划数量，用来在卡片底部提示一行
const unscheduledCount = computed(
  () => plans.value.filter((p) => !p.startDate && !p.dueDate).length
)

function percent(p: PlanItem) {
  // 没有步骤的计划算 0%，不要除零
  if (!p.stepCount) return 0
  return Math.round((p.doneCount / p.stepCount) * 100)
}

// ── 即将到期：dueDate 在 7 天内（含已逾期）
function daysUntil(dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number)
  // 用年月日构造本地零点，不要 new Date('2026-12-01')（那是 UTC）
  const target = new Date(y!, m! - 1, d!)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((target.getTime() - today.getTime()) / 86400000)
}

const expiringPlans = computed(() =>
  plans.value
    .filter((p) => p.dueDate && daysUntil(p.dueDate) <= 7)
    // 越紧急越靠前；字符串比较对 'YYYY-MM-DD' 就是日期比较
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

// ── 时间格式化
// 'YYYY-MM-DD' → '11/26'。
// ★ 直接切字符串，不 new Date()：日期没有时刻，
//   转成 Date 再取月日会被时区影响
function shortDateKey(key: string) {
  const [, m, d] = key.split('-')
  return `${Number(m)}/${Number(d)}`
}

// ── 勾选 / 取消勾选
// 乐观更新：先改界面，再发请求；失败回滚。
// 这样点下去立刻有反馈，不用等一个来回
async function toggleItem(it: DayPlanItem) {
  const next = !it.isDone
  it.isDone = next
  try {
    await toggleDayPlanItem(it.id, next)
  } catch {
    it.isDone = !next
    // 错误提示由 api/client.ts 的拦截器统一弹出（403 = 历史不可改）
  }
}

// ── 倒计时：最近的三条重要日子
// 展开（yearly 滚年份）、排序、截断都在 util 里，这里只取结果。
// ★ 只留"今天及以后"：过期的日子挂在首页上只是噪音，
//   它们仍然留在日历里，翻回去还看得见
const upcomingMiles = computed(() => upcoming(milestones.value, todayKey.value, 3))
const head = computed(() => upcomingMiles.value[0] ?? null)
const restMiles = computed(() => upcomingMiles.value.slice(1))
const headDays = computed(() =>
  head.value ? daysBetween(todayKey.value, head.value.occurDate) : 0,
)

// ── 天气
// 当月小结：按 WEATHERS 的固定顺序排，不按天数排 ——
// 顺序固定的小字读起来像"这月的天气构成"，按天数排会每次刷新都在变
const wxStats = computed(() => {
  const s = dayLog.value?.stats ?? {}
  return WEATHERS.filter((w) => (s[w] ?? 0) > 0).map((w) => `${w} ${s[w]}`)
})

const wxSaving = ref(false)

// 点一下即存；点已经选中的那个 = 取消。
// 没有"保存"按钮：单值选择不存在填一半的状态，多一次点击只是多一次机会点错
async function pickWeather(w: string) {
  if (wxSaving.value) return
  const next = dayLog.value?.weather === w ? null : w
  wxSaving.value = true
  try {
    // 后端直接把最新的"当天 + 当月统计"一起返回来，
    // 省掉一次"写完再查"，也避免两次请求之间数据不一致
    dayLog.value = await setWeather(todayKey.value, next)
  } catch {
    // 拦截器已经弹过提示，这里只负责解锁按钮
  } finally {
    wxSaving.value = false
  }
}

// ── 加载
async function load() {
  loading.value = true
  error.value = null

  // ★ 日期筛选现在只用 'YYYY-MM-DD'：
  //   事件的排序键是"发生日期"，不是时刻，所以不需要再算
  //   "当天 00:00 / 23:59:59" 这种边界，也就不会有时区坑
  const today = todayKey.value
  // 近 7 天：7 天前 ~ 昨天（今天的事件在上面的卡片里已经列过了，
  // 两块都列今天会让人以为系统重复显示了）
  const weekAgo = toKey(new Date(Date.now() - 7 * 86400000))
  const yesterday = toKey(new Date(Date.now() - 86400000))

  try {
    // 五个请求互不依赖，并行发，总耗时 = 最慢的那个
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
      // size 50：一次拉够进行中的计划，前端再按"是否涵盖今天"筛。
      // 个人项目计划量很小，不值得为它再加一个日期筛选接口
      listPlans({ page: 1, size: 50, status: 'DOING' }),
      // 重要日子全量（含每年的重复），"最近三条"在前端算
      listMilestones()
    ])

    items.value = dp.plan?.items ?? []
    todayEvents.value = todayRes.list
    recentEvents.value = recentRes.list
    plans.value = planRes.list
    milestones.value = mileRes
  } catch (e) {
    const err = e as { response?: { data?: { message?: string } } }
    error.value = err.response?.data?.message ?? '加载失败，请检查后端是否在运行'
    items.value = []
    todayEvents.value = []
    recentEvents.value = []
    plans.value = []
    milestones.value = []
  } finally {
    loading.value = false
  }
}

// 弹窗保存后只刷新日程这一块：
// 调 load() 会把整页打回 skeleton，用户刚保存完就看到整页闪一下
async function refreshPlan() {
  try {
    const { plan } = await getDayPlan(todayKey.value)
    items.value = plan?.items ?? []
  } catch {
    // 拦截器已提示，保留旧数据
  }
}

// 天气单独发一次，不并进上面那个 Promise.all。
// ★ 理由：Promise.all 是"全成或全败"，天气接口一旦出问题
//   （比如后端还是旧版本、路由 404），整页会连日程和最近记录一起变成错误态。
//   一块装饰性的小卡没这个资格把整页拖下水
async function loadWeather() {
  try {
    dayLog.value = await getDayLog(todayKey.value)
  } catch {
    // 拦截器已提示；卡片保持空态即可，不影响其他块
  }
}

// 去年今天：和天气一样单独发，失败就整块不显示
async function loadOnThisDay() {
  try {
    onThisDay.value = await getOnThisDay()
  } catch {
    onThisDay.value = null
  }
}

// 登录态变了就重新拉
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
/* ── 问候区 ── */
/* 问候区：不属于任何卡片，是纸上的"页眉文字"，
   所以白底 / 圆角 / 边框 / 阴影一个都不写 */
.hello {
  display: flex;
  /* 日期药丸要和"问候 + 名言"这两行整体垂直居中，
     所以是 center 而不是 flex-start（后者会让药丸贴着第一行顶部） */
  align-items: center;
  gap: 16px;
  margin-bottom: 20px;
}
.hello-left {
  min-width: 0;
}
.hi {
  /* 20px 是"昵称"的字号，保持原样。问候语在 .hi-greet 里单独放大 */
  font-size: 18px;
  font-weight: 500;
  /* 行高跟着最大的那个字走（26px × 1.3 ≈ 34px），
     写死 20px 的话，大的那部分会顶破行盒、和下面的名言贴在一起 */
  line-height: 1.3;
  margin: 0 0 4px;
  color: var(--ink);
  /* 字阴影去掉了：米色纸本身没有"光"，字再带阴影就像贴上去的。
     这套配色靠字重和字号拉层次，不靠投影 */
}
/* 只放大"早上好/下午好/晚上好"这三个字，
   昵称仍是 20px —— 一大一小形成主次，比整行一样粗更有层次 */
.hi-greet {
  font-size: 35px;
  font-weight: 600;
  /* 字号变大后默认字间距会显得松散，收一点更紧凑 */
  letter-spacing: -0.5px;
}
/* 名言是装饰，字号必须小于标题，颜色要退到次要层级 */
.quote {
  font-size: 13px;
  color: var(--ink-2);
  margin: 0;
}
.today {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--ink);
  /* 米色小药丸：用主色本身做底色，比"白底 + 彩色边框"更贴这套配色 */
  background: var(--beige);
  border-radius: 999px;
  padding: 4px 12px;
  font-variant-numeric: tabular-nums;
}

/* ── 卡片 ── */
.panel {
  /* 卡片比纸再亮一档：米色纸 #F7F2ED 上放 #FCFAF8 的卡，
     差异很小但足够"浮起来"，这是这套双色配色唯一的层次手段。
     没有边框，全靠底色差 + 下面那层柔和投影 */
  background: var(--surface);
  border-radius: 12px;
  /* 22/24 比原来的 18/20 松一档：卡片之间有 24px 空隙，
     卡片内部再挤着，整页会显得"框多内容少" */
  padding: 22px 24px;
  /* ★ 让每张卡都"长一点"。不写 height 只写 min-height：
     写死 height 的话，日程条目一多内容就会被裁掉 */
  min-height: 150px;
  box-shadow: var(--shadow-soft);
}

/* 今日日程：比别的卡高一大截。
   它是整页的主体（今天怎么过），而"最近记录/即将到期"只是两条便签，
   两者同高的话，视线会被平均分配 */
.panel-sched {
  /* 240 → 320 → 360：它是这一页的主体（今天怎么过），
     而"今日事件/计划进度"只是两张附注卡。
     它和下面那两张卡的高度差要拉得开，视线才不会平均分配 */
  min-height: 360px;
}
/* 右列两张便签：压扁。
   ★ 只覆盖 min-height，不动 .panel 本身的 150px。
     （今日事件 / 计划进度 那两张在 .grid-sub 里，自己另写了 200px） */
.stack .panel {
  min-height: 108px;
}
.panel-fill {
  display: flex;
  flex-direction: column;
}
/* 里面没有内容时，让虚线框吃掉剩下的高度，
   否则卡片被拉高后，下半截是一片空白色块 */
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

/* ── 统计：不是卡片，只是纸上的三列文字 ── */
.stats-row {
  display: flex;
  align-items: stretch;
  /* ★ 不再用 space-between：那会把左列多出来的宽度全塞进"统计 ←→ 回顾卡"
     这道缝里，宽屏下能撑到 100px 以上，看着像两块东西被硬拉开。
     改成 flex-end：整组（三块统计 + 回顾卡）一起靠右站，
     多出来的空白留在左边，组内间距就只剩下面这个 gap */
  justify-content: flex-end;
  /* 80：三块统计自己收成一组之后，和回顾入口之间留一道明显更宽的缝，
     让人一眼看出"左边三个是一组数字，右边那个是入口" */
  gap: 80px;
  /* 这一层是 .col-main 的网格子项，和"今日日程"的距离由那层的 gap 管，
     这里不能再写 margin-bottom（会和 gap 叠加成 48px） */
  margin: 0;
}
.stats {
  /* 关键：这里用 flex-basis 定宽，而不是只靠 max-width 封顶。
     原来写 flex: 1 1 auto + max-width，实际宽度 = min(可用空间, max-width)；
     左列本来就不宽的时候，可用空间已经小于 max-width，
     于是 600 → 560 → 520 一路调下去页面纹丝不动。
     改成 0 1 480px：宽度由这 480 说话，一定生效 */
  display: flex;
  justify-content: space-between;
  gap: 28px;
  flex: 0 1 480px;
  min-width: 0;
  max-width: 480px;
  margin: 0;
  /* 上下各留 12/10px：数字放大之后，贴边会显得闷；
     这一层再加上问候语的 20px，上边空隙大约 32px */
  padding: 12px 0 10px;
}
/* 回顾入口：正方形小卡。
   aspect-ratio 而不是写死 height：宽高永远相等，
   以后改 flex-basis 一个数就够，不会变成矩形。
   align-self: center 让它和统计那组"视觉中线"对齐，
   不跟着 flex 的 stretch 被拉成长条 */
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
  /* 浅陶土：和页面的米色纸、卡片的白都拉开一档，
     让它在统计旁边像个"盖了印的入口"，不再是又一张白卡 */
  background: #f5e9e3;
  border: 1px solid #e8d3c9;
  border-radius: 12px;
  text-decoration: none;
  transition:
    background 0.15s,
    border-color 0.15s;
}
.review-card:hover {
  background: #efdfd8;
  border-color: #d9bdb1;
}
.rc-label {
  font-size: 12px;
  /* 底色变暖之后，原来的浅灰压不住了，提一档 */
  color: var(--ink-2);
}
/* 月份是这张卡的"内容"，字号要压过标签一档以上。
   26px 在 100px 的方块里，数字顶部到边缘还剩约 14px 呼吸空间 */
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
/* 箭头放右下角：方块里没有横向空间让它和月份同排 */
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
  /* ★ 居中：去掉卡片后，"原来卡片的正中间"就是这个格子本身的正中 */
  align-items: center;
  text-align: center;
  /* 4px 是"同一组"的呼吸感：再大就不是一个整体，再小标题和数字会黏在一起 */
  gap: 4px;
  /* 不让 flex 压缩或拉伸：每块的宽度就是"进行中计划"这几个字的宽度 */
  flex: 0 0 auto;
}
/* 顺序：标题（14px 灰）→ 数字（34px）→ 单位（14px 灰）。
   标题和单位同字号同颜色，把数字夹在中间，视线会先落在数字上 */
.stat-label {
  font-size: 15px;
  color: var(--ink-2);
}
.stat-num {
  /* 34 → 40px：它是这一块的视觉重心，搬进左列之后周围更空，得撑得住 */
  font-size: 40px;
  font-weight: 600;
  line-height: 1.15;
  color: var(--ink);
  /* 等宽数字：1 和 11 宽度一样，数字变化时不会左右跳 */
  font-variant-numeric: tabular-nums;
}
/* 三个数字现在同色。
   双色体系里没有"第三个颜色"可以标记"已完成"，
   而且数字本身有标签（已完成 / 进行中），不需要靠颜色区分 */
.stat-unit {
  font-size: 15px;
  color: var(--ink-2);
}

/* ── 主体栅格：左 2 份 / 右 1 份 ──
   左边要装"一张宽卡 + 下面两张并排"，右边只装两张窄卡，
   所以比例给 2:1，而不是原来那种两块差不多的 3:2 */
.grid-main {
  /* 分栏线要绝对定位到两列中间，所以这一层要定位上下文 */
  position: relative;
  display: grid;
  grid-template-columns: 2fr 1fr;
  /* 24px：卡片之间要"隔得更开"。12~16px 时两块看着像同一组的上下半，
     24px 才读成"两块独立的内容" */
  gap: 24px;
  /* 列之间按自身内容高度排，不互相拉扯 */
  align-items: start;
}
/* 分栏竖线：画在两列之间那条 24px 缝的正中，不占布局。
   位置 = 左列宽度（去掉缝后的 2/3）+ 半个缝。
   用伪元素而不是给左列加 border-right，
   是因为 border 会把线贴在左列卡片边缘，看着像卡片的边而不是分栏 */
.grid-main::after {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  /* 2px：1px 在这个底色上无论如何都偏细。
     线变宽后 left 往前收 1px，让线的中心仍然落在缝的正中 */
  left: calc((100% - 24px) * 2 / 3 + 11px);
  width: 2px;
  /* 亮陶土而不是纯白：白线是"高光"，偏灰的边线又显脏；
     这一档是把主题里的浅陶土提亮，属于同一个色系里的"亮面" */
  background: var(--hairline);
  pointer-events: none;
}
/* 主区最后一行不再留底边距 */
.grid-main:last-child {
  margin-bottom: 0;
}
/* 左列：里面再分成上下两段（今日日程 / 两张小卡） */
.col-main {
  display: grid;
  gap: 24px;
  align-content: start;
}
/* 左列的下半段：今日事件 + 计划进度并排。
   ★ 这是独立的一层 grid：如果直接把两张卡塞进 .col-main，
     它们会变成上下两行，而不是左右并排 */
.grid-sub {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
  align-items: stretch;
}
/* 并排的两张卡（今日事件 / 计划进度）：150 → 200。
   ★ 只覆盖 min-height，不动 .panel 本身的 150px —— 那个值还管着
     窄屏堆叠时的观感；这两张卡只在"并排"这个布局里需要更高。
   align-items: stretch 保证两张始终等高，不会因为条目数量不同长成阶梯 */
.grid-sub .panel {
  min-height: 200px;
}
/* 右列竖着叠两张卡：grid 的 gap 只管"列与列"，
   列内部要用自己的 gap 控制上下间距 */
.stack {
  display: grid;
  gap: 24px;
  align-content: start;
}
@media (max-width: 1000px) {
  /* 窄屏：两列变一列，并排的小卡也叠起来 */
  .grid-main,
  .grid-sub {
    grid-template-columns: 1fr;
  }
  /* 单列之后没有"两列中间的缝"，分栏线必须撤掉，
     否则它会横在页面中间 */
  .grid-main::after {
    display: none;
  }
  /* 窄屏没有横向空间给回顾卡，让它掉到统计下面。
     仍然保持方块，只是靠左放（撑满宽度会变成一个横向的长条） */
  .stats-row {
    flex-direction: column;
    /* 竖排之后 flex-end 会把整组压到底部，这里改回起头 */
    justify-content: flex-start;
    gap: 16px;
  }
  .review-card {
    flex: 0 0 100px;
    align-self: flex-start;
  }
  .stats {
    /* 窄屏竖着排：横向的 600 封顶没意义了，撤掉 */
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
  /* 10px：标题变大后，8px 会让文字和下面那条发丝线挤在一起 */
  padding-bottom: 10px;
  border-bottom: 1px solid var(--hairline);
}
.card-title {
  /* 16px / 600：原来 14px / 500 在卡片上偏轻，
     和下面 13px 的正文差得太少，标题读起来像"加粗的正文"。
     16px 和正文拉开 3px、字重多一档，才形成"标题—内容"的层级 */
  font-size: 16px;
  font-weight: 600;
  color: var(--ink);
  /* 字号变大后行高会被压，给一点行高防止和下面的分隔线贴太近 */
  line-height: 1.4;
}
.more {
  font-size: 12px;
  color: var(--ink);
  /* ★ 链接必须有下划线：整套配色只有两个颜色，
     再用颜色区分"能不能点"已经没空间了，只能靠下划线 */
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
/* 标题下面那行小操作 */
.card-tools {
  margin: 6px 0 2px;
}

/* ── 日程行 ── */
.sched {
  list-style: none;
  margin: 0;
  padding: 0;
  /* 6px：色块之间只留一条细缝，因为色块自己已经有内边距了，
     这里再大就会显得一条一条断得很开 */
  display: flex;
  flex-direction: column;
  gap: 6px;
}
/* 一行 = 勾选圈 + 时间 + 内容色块。
   ★ 这一层不再有底色和内边距：颜色只给"内容"，勾选和时间留在外面 */
.sched-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
/* 勾选圆框：18px 是一个"能点中"的下限，再小就会频繁点空 */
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
/* 勾上 = 深灰实心 + 米白对勾。
   这是整页唯一的"反转"，所以它一眼就能被找到 */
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
  /* 长内容换行，不用省略号：日程通常很短，折行比截断好读 */
  word-break: break-word;
  /* ★ 色块只包内容：勾选圈和时间在 flex 前面，各占固定宽度，
     剩下的这一格填满，所以色块天然从"时间右边"开始、到卡片右缘结束 */
  padding: 8px 12px;
  border-radius: 8px;
  /* 奇数条：米色块（比卡片底深一档），无边框，只靠底色 */
  background: var(--beige-soft);
  transition:
    background 0.15s,
    color 0.15s;
}
/* 偶数条：直接用卡片底色，看起来就是"没有色块"。
   :nth-child 写在"行"上、作用在"内容"上 ——
   因为交替的节奏由行的顺序决定，而颜色只刷在内容块上 */
.sched-row:nth-child(even) .sched-text {
  background: transparent;
}
/* 内容可点：没有颜色可用，就用下划线表达 */
.sched-text:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}
/* 已完成：文字划掉 + 退到 40% 深度。
   不用第三个颜色，只用明度——这是双色体系里表达"过去了"的标准做法 */
.sched-row.is-done .sched-text {
  color: rgba(50, 50, 50, 0.4);
  text-decoration: line-through;
}
.sched-row.is-done .sched-time {
  color: rgba(50, 50, 50, 0.4);
}

/* 空态：虚线框，整块可点 */
.sheet-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 22px 12px;
  /* 虚线用比发丝线深一档的米灰：发丝线是"边框"，虚线是"这里可以点"，
     两者权重不一样，不能同一个颜色 */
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

/* ── 去年今天：一条窄带，不是卡片 ── */
/* 左边一道陶土色细线是它唯一的"重"，其余都和纸贴平：
   它是一条批注，不该和旁边的卡片争高度 */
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
/* 标题只给一行：这条带子的作用是"提醒你去年这天写过什么"，
   不是把内容再读一遍 */
.otd-line {
  font-size: 12px;
  color: var(--ink-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ── 通用列表行（今日事件 / 最近记录 / 即将到期） ── */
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
/* 交替色块：和「今日日程」同一套语言 —— 奇数条米色、偶数条透明。
   用 :nth-child 而不是在模板里算索引，排序/筛选变了也不用管。
   ★ 顺序有讲究：下面 .row:hover 权重相同、写在后面，
     所以悬停时它会盖掉这条；奇数条的悬停再由
     .row:nth-child(odd):hover 单独接管 */
.row:nth-child(odd) {
  background: var(--beige-soft);
}
.row:hover {
  background: rgba(50, 50, 50, 0.045);
}
/* 奇数条悬停：在米色上再压一档。
   不写这条的话，鼠标一上去会从米色跳成灰，闪一下 */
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
/* 逾期：全站唯一破例的第三个颜色（陶土红）。
   整个界面只有"需要你立刻处理"这一件事配得上用彩色 */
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
  /* 同样靠下划线表示"能点" */
  text-decoration: underline;
  text-underline-offset: 3px;
}
.inline-link:hover {
  color: var(--ink-2);
}

/* ── 计划进度 ── */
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
/* ── 进度条 ──
   el-progress 的"轨道色"默认是 Element 的灰蓝 #ebeef5，
   在这套米色里是外来色，必须覆盖成米色 */
:deep(.el-progress-bar__outer) {
  background: var(--beige);
}

/* ── 倒计时卡 ──
   整页唯一一块"反过来"的色块：白卡铺在米色纸上，
   这一块是米色铺在白卡群里。不用加字号、不用加阴影，
   它天然就是第一眼看到的东西 */
.cd {
  /* 比 --beige 提亮一档：#ddd0c8 → #e6dbd4。
     不直接用 --beige-soft(#efe7e1)，那个已经用在日程交替行上，
     卡片会和底下的白卡糊成一片，失去"整页唯一色块"的身份 */
  background: #e6dbd4;
  border-radius: 12px;
  padding: 20px 22px 18px;
  /* 240：字放大（数字 68px）之后内容自己大约 240，这个值刚好兜住，
     再多就会重新出现"中间空一块" */
  min-height: 240px;
  /* 竖向排列，好让下面那组"后两条"用 margin-top: auto 贴近底部 */
  display: flex;
  flex-direction: column;
}
.cd-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}
/* 中间那块：吃掉抬头和底部之间的全部空间，
   自己竖向居中、横向靠左 —— 数字落在卡片的正中偏左，
   而不是像原来那样贴在抬头下面、底下空一大块 */
.cd-main {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
  min-height: 0;
  /* 星星要绝对定位在这一块里，所以这里必须是定位上下文。
     挂在 .cd-main 而不是 .cd：这样星星永远落在"日期下方、分隔线上方"，
     下面的后两条有几行都不会被压到 */
  position: relative;
  /* 往上：底部多留 32px，居中的中心点就上移 16px。
     不用负 margin 或 transform，是因为那两种写法会溢出卡片边界 */
  padding-bottom: 32px;
  /* 往右：比卡片自身的 22px 内边距再多 16px，数字不贴左边线 */
  padding-left: 16px;
}
/* 右下角的装饰星：用"比卡片底更亮的暖白"描边，
   像纸纹一样压在右下角。
   ★ 卡片底从 #ddd0c8 提到 #e6dbd4 之后，0.85 的暖白几乎看不见了，
     所以透明度提到 0.95 —— 底变亮，线条本身也得更亮才追得上 */
.cd-star {
  position: absolute;
  color: rgba(255, 253, 250, 0.95);
  /* 发光：两层 drop-shadow（0 偏移 = 四面均匀外扩）。
     第一层 4px 紧贴描边，负责"线在亮"；
     第二层 12px 散得开，负责"周围有光晕"。
     只写一层的话，要么像描边加粗，要么像一块雾，
     两层叠起来才像灯从纸里透出来。
     ★ 用 filter 而不是 box-shadow：星星是 SVG 描边，
       矩形阴影会照着元素方框画，只有 drop-shadow 认形状 */
  filter: drop-shadow(0 0 4px rgba(255, 252, 246, 0.95))
    drop-shadow(0 0 12px rgba(255, 244, 228, 0.6));
  /* 一闪一闪：和注册页 `.star-outline` 的 star-glow 同一个思路
     （透明度 + 缩放 + 轻微转动），但幅度收小：
     那两颗星在注册页占满整屏，这里只有 36/48px，
     照抄 9deg 会像在晃。8 秒一轮、两颗错开相位，
     才不会看成一盏在闪的灯 */
  transform-origin: 50% 50%;
  animation: cd-twinkle 8s ease-in-out infinite;
  /* 告诉浏览器这一层会反复变，提前提成合成层，避免每帧重绘卡片 */
  will-change: opacity, transform;
  /* 纯装饰，不能拦住点击（否则会挡住"去日历"之类的元素） */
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
/* 系统开了"减少动态效果"时停掉：这是纯装饰，
   没有任何信息藏在动画里，停掉不损失任何东西 */
@media (prefers-reduced-motion: reduce) {
  .cd-star {
    animation: none;
    opacity: 1;
    transform: none;
  }
}
/* 左边那颗：小、低。
   两颗各用一套时长 + 负延迟 —— 负延迟让动画"从中间开始"，
   进页面第一眼就是错开的，而不是同时亮起 */
.cd-star-a {
  right: 66px;
  bottom: 6px;
  width: 42px;
  height: 42px;
  animation-duration: 8s;
  animation-delay: -1.6s;
}
/* 右边那颗：略大、略高 —— 两颗等高会像复制粘贴。
   右边那颗右边缘 6、占 56 宽（到 62），左边那颗从 66 起，
   中间只剩 4px。right 值必须跟着尺寸反向调小，
   因为锚点在右边，尺寸一涨整颗会往左长 */
.cd-star-b {
  right: 6px;
  bottom: 22px;
  width: 56px;
  height: 56px;
  /* 比左边那颗快 1.5 秒：周期不成整数倍，两颗永远不会同时到最亮 */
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
/* 大数字：这一页唯一的大号字。tabluar-nums 保证 7 和 1 占同样宽，
   数字每天变的时候卡片不会横向抖 */
.cd-num {
  /* 不再写上外边距：这一块整体是竖向居中的，靠 margin 定位会把它推歪 */
  margin: 0;
  line-height: 1;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.cd-num b {
  /* 68 → 80：它是整张卡唯一的主角，和标题之间拉开两档才立得住 */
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
/* 到期当天不放 0：0 天读起来像"已经过完了"，"就是今天"才是那个意思 */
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
/* 后面两条：两行小字，不抢大数字的注意力 */
.cd-list {
  list-style: none;
  /* auto 顶到底：卡片被 min-height 拉高后，空出来的位置落在"日期"和
     "后两条"之间，而不是全堆在卡片最下面 */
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
  /* auto 上下：空态也竖向居中。否则卡片有 240px 高，
     一行字吊在最上面，看起来像加载失败 */
  margin: auto 0;
  font-size: 13px;
  color: var(--ink-2);
}

/* ── 今日天气 ──
   沿用 .panel 的白底 / 圆角 / 投影，只把内边距收一档：
   它比另外两张便签矮，用 22/24 会让四个图标上下都空出一截。
   min-height: 0 是为了盖掉 .panel 的 150px —— 这张卡由内容定高 */
.wx {
  padding: 18px 24px 14px;
  min-height: 0;
}
/* 不用 .card-head：那个类自带一条下边线，而这张卡的唯一分隔线在底部
   （标题下面紧跟图标，中间加一条线会把四选一和标题切开） */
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
/* 四个等宽：flex: 1 1 0 里的"0"很重要，
   basis 写成 auto 的话每个按钮会按自己的文字宽度分配，四格右对齐不齐 */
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
/* 选中 = 米色实底 + 深灰图标，和日历里"重要日子条"的选中语言一致：
   双色体系里只有实底填充能表达"这个被选中了" */
.wx-item.on {
  background: var(--beige-soft);
  border-color: var(--beige);
  color: var(--ink);
}
.wx-item.on .wx-name {
  font-weight: 600;
}
/* 保存中的 90ms 内锁住按钮，避免连点产生两次 PUT */
.wx-item:disabled {
  cursor: default;
  opacity: 0.65;
}
/* 键盘走到这里要看得见：纯图标按钮没有文本框，没有焦点圈就等于丢了位置 */
.wx-item:focus-visible {
  outline: 2px solid var(--ink);
  outline-offset: 1px;
}
.wx-ico {
  width: 26px;
  height: 26px;
  /* 未选中是浅暖灰，不是深灰：四个深灰图形会抢走"倒计时数字"的注意力 */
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
</style>
