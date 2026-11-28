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
        <!-- ② 统计：不再是三张卡，只是画布上的三列文字，各自居中 -->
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

        <!-- ③ 主体：左边一大列（今日日程 + 下面并排的今日事件/计划进度），
             右边一窄列（最近记录 + 即将到期） -->
        <div class="grid-main">
          <!-- 左列：上下两段，上面是今日日程，下面是并排的两张卡 -->
          <div class="col-main">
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
                    <span class="time">{{ timeOf(e.happenedAt) }}</span>
                    <span class="dot" :style="{ background: e.tags[0]?.color ?? '#c8c8cd' }" />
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
                  <span class="recent-date">{{ shortDate(e.happenedAt) }}</span>
                  <span class="dot" :style="{ background: e.tags[0]?.color ?? '#c8c8cd' }" />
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
import { listEvents, type EventItem } from '@/api/events'
import { listPlans, type PlanItem } from '@/api/plans'
import { getDayPlan, toggleDayPlanItem, type DayPlanItem } from '@/api/dayPlans'
import DayPlanDialog from '@/components/DayPlanDialog.vue'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const auth = useAuthStore()

// ── 数据
const items = ref<DayPlanItem[]>([])
const todayEvents = ref<EventItem[]>([])
const recentEvents = ref<EventItem[]>([])
const plans = ref<PlanItem[]>([])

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
function timeOf(iso: string) {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
function shortDate(iso: string) {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()}`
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

// ── 加载
async function load() {
  loading.value = true
  error.value = null

  const now = new Date()
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
  const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
  // 近 7 天：从 7 天前的 0 点 到 昨天 23:59:59（不含今天）
  const weekAgo = new Date(dayStart.getTime() - 7 * 86400000)
  const yesterdayEnd = new Date(dayStart.getTime() - 1)

  try {
    // 四个请求互不依赖，并行发，总耗时 = 最慢的那个
    const [dp, todayRes, recentRes, planRes] = await Promise.all([
      getDayPlan(todayKey.value),
      listEvents({
        page: 1,
        size: 20,
        from: dayStart.toISOString(),
        to: dayEnd.toISOString()
      }),
      listEvents({
        page: 1,
        size: 5,
        from: weekAgo.toISOString(),
        to: yesterdayEnd.toISOString()
      }),
      // size 50：一次拉够进行中的计划，前端再按"是否涵盖今天"筛。
      // 个人项目计划量很小，不值得为它再加一个日期筛选接口
      listPlans({ page: 1, size: 50, status: 'DOING' })
    ])

    items.value = dp.plan?.items ?? []
    todayEvents.value = todayRes.list
    recentEvents.value = recentRes.list
    plans.value = planRes.list
  } catch (e) {
    const err = e as { response?: { data?: { message?: string } } }
    error.value = err.response?.data?.message ?? '加载失败，请检查后端是否在运行'
    items.value = []
    todayEvents.value = []
    recentEvents.value = []
    plans.value = []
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

// 登录态变了就重新拉
watch(
  () => auth.user?.id,
  () => {
    if (auth.user) load()
  },
  { immediate: true }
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
  min-height: 240px;
}
/* 右列两张便签：压扁。
   ★ 只覆盖 min-height，不动 .panel 本身的 150px —— 那个值还管着
     今日事件 / 计划进度那两张卡 */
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
.stats {
  display: grid;
  /* repeat(3, 1fr) 而不是 auto-fit：这里固定就是三块，
     窄屏用下面的媒体查询改成 1 列 */
  grid-template-columns: repeat(3, 1fr);
  /* 28px：三块之间没有边框分隔，全靠间距区分 */
  gap: 28px;
  /* 36px：和下面第一张卡片拉开距离，才读成"概览 + 内容"两层 */
  margin-bottom: 36px;
  /* 上内边距 14px：让这行文字离问候语远一点 */
  padding: 14px 0 6px;
}
.stat {
  display: flex;
  flex-direction: column;
  /* ★ 居中：去掉卡片后，"原来卡片的正中间"就是这个格子本身的正中 */
  align-items: center;
  text-align: center;
  /* 4px 是"同一组"的呼吸感：再大就不是一个整体，再小标题和数字会黏在一起 */
  gap: 4px;
}
/* 顺序：标题（14px 灰）→ 数字（34px）→ 单位（14px 灰）。
   标题和单位同字号同颜色，把数字夹在中间，视线会先落在数字上 */
.stat-label {
  font-size: 14px;
  color: var(--ink-2);
}
.stat-num {
  /* 34px：原来 28px，在三段式里偏小（上下都被小字夹着，数字撑不起中心） */
  font-size: 34px;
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
  font-size: 14px;
  color: var(--ink-2);
}

/* ── 主体栅格：左 2 份 / 右 1 份 ──
   左边要装"一张宽卡 + 下面两张并排"，右边只装两张窄卡，
   所以比例给 2:1，而不是原来那种两块差不多的 3:2 */
.grid-main {
  display: grid;
  grid-template-columns: 2fr 1fr;
  /* 24px：卡片之间要"隔得更开"。12~16px 时两块看着像同一组的上下半，
     24px 才读成"两块独立的内容" */
  gap: 24px;
  /* 列之间按自身内容高度排，不互相拉扯 */
  align-items: start;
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
  .stats {
    grid-template-columns: 1fr;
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
.row:hover {
  background: rgba(50, 50, 50, 0.04);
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
</style>
