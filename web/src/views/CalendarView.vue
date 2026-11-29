<template>
  <section>
    <header class="head">
      <h2 class="title">日历</h2>
      <div class="nav">
        <el-button size="small" @click="shiftMonth(-1)">←</el-button>
        <span class="ym">{{ ymLabel }}</span>
        <el-button size="small" @click="shiftMonth(1)">→</el-button>
        <el-button size="small" link @click="goToday">回到本月</el-button>
      </div>
    </header>

    <!-- 出错：日历没有"空态"，因为它永远有 30 个格子。
         所以只需要"加载失败"这一种表现，不需要骨架屏（格子本身就是骨架） -->
    <div v-if="error" class="panel state">
      <p class="state-title">加载失败了</p>
      <p class="state-tip">{{ error }}</p>
      <el-button @click="load">重试</el-button>
    </div>

    <div v-else class="panel" :class="{ dim: loading }">
      <!-- 星期表头。周一开头，和下面的 offset 算法必须一致 -->
      <div class="weekdays">
        <span v-for="w in WEEKDAYS" :key="w">{{ w }}</span>
      </div>

      <!-- ★ 列固定 7 个，行数动态。
           用 grid 而不是 table：格子宽度自动均分，加事件不用管对齐 -->
      <div
        class="grid"
        :style="{ gridTemplateRows: `repeat(${rows}, minmax(92px, auto))` }"
      >
        <div
          v-for="c in cells"
          :key="c.key"
          class="cell"
          :class="{ out: !c.inMonth, today: c.key === todayKey }"
          @click="openDay(c.key)"
        >
          <span class="day">{{ c.day }}</span>

          <div class="items">
            <!-- 一格最多显示 3 条，多的折成"+N 更多" -->
            <span
              v-for="slot in dayEvents(c.key).slice(0, 3)"
              :key="slot.e.id"
              class="item"
              :class="{ cont: !slot.isStart }"
              :style="{ borderLeftColor: TAG_COLOR[slot.e.tag] }"
              :title="slot.e.title"
              @click.stop="openEvent(slot.e.id)"
            >
              <!-- 跨天事件只有第一天显示标题，后面几天是一条空白色带。
                   每天都把标题写一遍，一个三天的会议会把格子挤满 -->
              <template v-if="slot.isStart">{{ slot.e.title }}</template>
            </span>

            <!-- ★ 用 button 而不是 span：
                 它现在是真的可点的（点它 = 看这一天全部），
                 span 不能 Tab 到、也没有默认的可点语义。
                 @click.stop 是必须的：它在 .cell 内部，
                 不阻止冒泡会同时触发格子的 openDay，虽然结果一样，
                 但那样"点事件条"和"点 +N"就分不开了 -->
            <button
              v-if="dayEvents(c.key).length > 3"
              type="button"
              class="more"
              @click.stop="openDay(c.key)"
            >
              +{{ dayEvents(c.key).length - 3 }} 更多
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { listCalendar, type CalendarEventItem } from '@/api/events'
import { TAG_COLOR } from '@/constants/event'

const route = useRoute()
const router = useRouter()

// 表头：周一开头。
// ★ 如果这里改成周日开头，下面的 offset 也要跟着改成 firstWeekday
//   两处必须配套，改一个不改另一个，整个日历会整体错位一天
const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

const events = ref<CalendarEventItem[]>([])
const loading = ref(false)
const error = ref<string | null>(null)

function pad(n: number) {
  return String(n).padStart(2, '0')
}

// 年 + 月(1~12) → 'YYYY-MM'
function toMonthKey(y: number, m1: number) {
  return `${y}-${pad(m1)}`
}

// ★ 日期 → 'YYYY-MM-DD'，必须用本地时区
// 不能用 toISOString().slice(0, 10)：
//   东八区凌晨 0~8 点的事件，UTC 还停在前一天，会整整错一天
function toDateKey(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// 'YYYY-MM-DD' → 下一天。
// 用 Date 的"借位"能力：new Date(2026, 10, 31) 会自动变成 12 月 1 日，
// 跨月跨年都不用自己判
function nextDay(key: string) {
  const [y, m, d] = key.split('-').map(Number)
  return toDateKey(new Date(y!, m! - 1, d! + 1))
}

// 当前看的是哪个月，'YYYY-MM'
// 先给本月，避免首帧里 split('') 拿到空串算出 NaN
const now = new Date()
const month = ref(toMonthKey(now.getFullYear(), now.getMonth() + 1))

// ── 从 URL 读 month；没有或非法就用本月
// ★ 不把"本月"写回 URL：用户第一次进来是 /calendar，
//   不自动补成 /calendar?month=2026-11，否则一进页面就多一条历史记录，
//   按后退键会停在"没有 month 的 /calendar"，看起来像没反应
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

// ── 42 格（或 35 格）的核心
const cells = computed(() => {
  const [y, m] = month.value.split('-').map(Number)
  // ★ getDay(): 周日 = 0，周六 = 6
  const firstWeekday = new Date(y!, m! - 1, 1).getDay()
  // ★ 转成"周一 = 0"：周日(0) → 6，周一(1) → 0
  //   不加这一步，日历整体错位，而且每个月错的位置还不一样
  const offset = (firstWeekday + 6) % 7
  // ★ 当月天数：下个月的第 0 天，就是本月最后一天
  const daysInMonth = new Date(y!, m!, 0).getDate()
  // 行数向上取整，避免出现"一整行都是下个月"
  const total = Math.ceil((offset + daysInMonth) / 7) * 7

  const out: { key: string; day: number; inMonth: boolean }[] = []
  for (let i = 0; i < total; i++) {
    // ★ 用 Date 的借位：1 - offset 可能是 0 或负数，
    //   new Date(2026, 10, -5) 会自动变成 2026-10-26
    //   跨年也一样：new Date(2026, 0, -1) → 2025-12-30
    const d = new Date(y!, m! - 1, 1 - offset + i)
    out.push({
      key: toDateKey(d),
      day: d.getDate(),
      // getMonth() 是 0~11，和 m - 1 比
      inMonth: d.getMonth() === m! - 1,
    })
  }
  return out
})

const rows = computed(() => cells.value.length / 7)

// 一个格子里要画的东西：事件本身 + "这是不是它的第一天"
// 跨天事件会在它覆盖的每一天各出现一次，只有第一天带标题
type Slot = { e: CalendarEventItem; isStart: boolean }

// ── 把事件"铺"到它覆盖的每一天
// 用 computed 而不是在模板里逐格过滤：
// 42 格 × 每条事件 = 几百次遍历，而且每次重渲染都重算
const byDate = computed(() => {
  const map: Record<string, Slot[]> = {}
  for (const e of events.value) {
    const start = e.startDate
    const end = e.endDate ?? start

    let cur = start
    // ★ 上限 60 天：万一有人建了一条跨几年的事件，
    //   不设上限会把内存铺满（也让日历卡死）
    for (let guard = 0; guard < 60 && cur <= end; guard++) {
      const slot: Slot = { e, isStart: cur === start }
      const arr = map[cur]
      if (arr) arr.push(slot)
      else map[cur] = [slot]
      cur = nextDay(cur)
    }
  }
  return map
})

// 模板里查某天的事件。包一层是为了让模板不用写 `?? []`
function dayEvents(key: string): Slot[] {
  return byDate.value[key] ?? []
}

const ymLabel = computed(() => {
  const [y, m] = month.value.split('-').map(Number)
  // 这里的 ! 和上面同一原因：noUncheckedIndexedAccess 让解构值可能是 undefined
  return `${y!} 年 ${m!} 月`
})

const todayKey = toDateKey(new Date())

async function load() {
  // ★ 请求范围要覆盖**整个网格**，不是"当月 1 号到月底"。
  //   只查当月的话，第一行那几格（属于上月）永远是空的，
  //   用户会以为"那天没记录"，其实是没查
  const first = cells.value[0]
  const last = cells.value[cells.value.length - 1]
  if (!first || !last) return

  // 直接传 'YYYY-MM-DD'：日期字段不带时分，
  // 也就不需要再算"当天 0 点 / 23:59:59" 这种边界
  loading.value = true
  error.value = null
  try {
    events.value = (await listCalendar(first.key, last.key)).list
  } catch (e) {
    const err = e as { response?: { data?: { message?: string } } }
    error.value = err.response?.data?.message ?? '加载失败，请检查后端是否在运行'
    events.value = []
  } finally {
    loading.value = false
  }
}

// 翻月：用 Date 的借位处理跨年
// 12 月 + 1 → new Date(2026, 12, 1) → 2027-01-01
function shiftMonth(delta: number) {
  const [y, m] = month.value.split('-').map(Number)
  const d = new Date(y!, m! - 1 + delta, 1)
  router.push({ query: { month: toMonthKey(d.getFullYear(), d.getMonth() + 1) } })
}

function goToday() {
  const n = new Date()
  router.push({ query: { month: toMonthKey(n.getFullYear(), n.getMonth() + 1) } })
}

// 点格子：跳到事件列表，并只筛这一天
// ★ 复用第六天已经做好的筛选（from / to），不新建一个"当日视图"页面
function openDay(key: string) {
  router.push({
    path: '/events',
    query: {
      // 现在筛选参数就是日期本身，不用再转 ISO
      from: key,
      to: key,
    },
  })
}

// 点事件：跳到事件页并选中这一条（详情在右侧面板里显示）
function openEvent(id: number) {
  router.push(`/events/${id}`)
}

watch(
  () => route.query.month,
  () => {
    readQuery()
    load()
  },
  { immediate: true },
)
</script>

<style scoped>
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}
.title {
  /* 26px / 600：和事件页标题同一档。
     以前是 20px / 500，五个页面的标题大小各异，切页面会"跳一下" */
  font-size: 26px;
  font-weight: 600;
  margin: 0;
  color: var(--ink);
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
}
.panel {
  background: var(--surface);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  padding: 16px;
  /* 小屏幕上 7 列会很挤，允许横向滚动而不是把字压碎 */
  overflow-x: auto;
  /* ★ 原来这里写了两条 transition，后一条会把前一条整个覆盖，
     结果 opacity 的过渡根本没生效（翻月时是"啪"一下变暗）。
     transition 是简写属性，多条必须合成一条，用逗号分隔 */
  transition:
    opacity 0.15s ease,
    box-shadow 0.22s ease;
  box-shadow: var(--shadow-card);
}
/* 翻月/切换时轻微变暗：告诉用户"还在加载"，
   比闪一下空白好，也比整页骨架屏轻 */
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
  /* 列之间留 1px，靠背景色透出来当分割线，比给每个格子加 border 干净 */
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
  /* 不写的话鼠标是箭头，用户不知道格子能点 */
  cursor: pointer;
  transition: background 0.15s;
  /* min-width: 0 让内部的长标题能出省略号，而不是把格子撑宽 */
  min-width: 0;
}
.cell:hover {
  /* 浅到几乎看不出的灰：日历格子本来就密，
     hover 一重就会变成"一格一格在闪" */
  background: rgba(50, 50, 50, 0.035);
}
/* 非本月：整个格子压暗，一眼能区分 */
.cell.out {
  background: rgba(50, 50, 50, 0.02);
}
.cell.out .day {
  color: rgba(50, 50, 50, 0.25);
}
/* 今天：日期数字变成蓝底圆点 */
.cell.today .day {
  background: var(--ink);
  color: #fff;
  border-radius: 50%;
  width: 20px;
  height: 20px;
  line-height: 20px;
  text-align: center;
  display: inline-block;
}
.day {
  font-size: 12px;
  color: var(--ink-2);
  display: inline-block;
  margin-bottom: 4px;
}
.items {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
/* 一条事件 = 左边一条色带 + 标题 */
.item {
  font-size: 11px;
  line-height: 1.5;
  padding: 1px 5px;
  background: rgba(50, 50, 50, 0.04);
  border-left: 2px solid var(--ink);
  border-radius: 3px;
  color: var(--ink-2);
  /* 三件套：长标题出省略号，不换行不撑破格子 */
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: background 0.15s;
}
.item:hover {
  background: var(--beige-soft);
}
/* 跨天事件的"后续天"：只留一条细色带，不写标题。
   写标题的话，一个三天的会议会在三个格子里出现三次同样的字。
   height 写 10px 而不是跟着行高走，是为了让它看起来像
   "一条被拉长的带子"，而不是"一条空记录" */
.item.cont {
  height: 10px;
  padding: 0 5px;
  background: rgba(50, 50, 50, 0.03);
  border-radius: 0 3px 3px 0;
}
/* 「+N 更多」：从"灰色小字"改成"可点的蓝色链接"。
   原来它是 var(--ink-3) 的静态文字，看起来只是计数，
   但点下去会跳当天列表——视觉和行为的承诺不一致，用户会觉得莫名其妙。
   现在：蓝色 + hover 底色 + 下划线，一眼就知道能点 */
.more {
  font-size: 11px;
  color: var(--ink);
  padding: 1px 6px;
  margin-top: 1px;
  text-align: left;
  /* button 默认带边框和灰底，先全部清掉再自己画 */
  background: none;
  border: none;
  border-radius: 3px;
  cursor: pointer;
  transition: background 0.15s;
}
.more:hover {
  background: var(--beige-soft);
  text-decoration: underline;
}
</style>