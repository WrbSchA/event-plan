<template>
  <section>
    <!-- ① 问候 + 名言：独立于白纸之外，直接浮在粉蓝渐变上 -->
    <header class="hello">
      <div class="hello-left">
        <!-- 问候语单独用一个 span：它要比昵称大一号，
             所以不能整个 <h2> 一起改字号（那样昵称也会跟着变大） -->
        <h2 class="hi">
          <span class="hi-greet">{{ greeting }}，</span>{{ auth.user?.nickname }}
        </h2>
        <!-- 名言：按"一年中的第几天"取模，同一天刷新不会变 -->
        <p class="quote">{{ quote }}</p>
      </div>
      <span class="today">{{ todayLabel }}</span>
    </header>

    <!-- ★ 一整块白底画布：统计和所有卡片都在这同一张"纸"上。
         高度由内容撑开（不写 height），内容多了它自己变高；
         里面每张卡仍保留自己的边框 —— 这叫"纸 + 便签"，
         不是"盒子套盒子" -->
    <div class="canvas">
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
            <span class="stat-num is-today">{{ items.length }}</span>
            <span class="stat-unit">件事项</span>
          </div>
          <div class="stat">
            <span class="stat-label">已完成</span>
            <span class="stat-num is-done">{{ doneCount }}</span>
            <span class="stat-unit">件事项</span>
          </div>
          <div class="stat">
            <span class="stat-label">进行中计划</span>
            <span class="stat-num">{{ coveringPlans.length }}</span>
            <span class="stat-unit">个目标</span>
          </div>
        </div>

        <!-- ③ 左：今日日程 / 右：今日事件 + 计划进度（竖着叠） -->
        <div class="grid-main">
          <!-- panel-fill：让这张卡和右列两张卡的总高度对齐，
               并且让里面的虚线框吃掉多出来的高度 -->
          <div class="panel panel-fill">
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

          <!-- 右列：两块竖着叠，所以外面套一个 stack；
               grid 的 align-items: start 只对齐"列"，列内部要用自己的 gap -->
          <div class="stack">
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
                    color="#2563eb"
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

        <!-- ④ 左：最近记录 / 右：即将到期 -->
        <div class="grid-main">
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
/* 问候区：在白纸外面，直接浮在渐变上，所以一张卡片的属性都不写
   （白底 / 圆角 / 边框 / 阴影全无） */
.hello {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  /* 20px：和下面那张白纸之间的距离。白纸自己有边框和阴影，
     这里再大就会显得两块不相干 */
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
  color: #2b2b33;
  /* 原来这里是暗红色 rgba(67,2,2,.18)：那是配粉蓝渐变底的，
     现在底色换成纯白，暖红阴影会在字下面留一圈"脏印"，
     所以换成中性的蓝灰——在纯白上只留一点厚度，不发黄不发红 */
  text-shadow: 0 2px 4px rgba(60, 80, 110, 0.16);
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
  color: #6b6b78;
  margin: 0;
}
.hr{
  color:#2563eb;
}
.today {
  flex-shrink: 0;
  font-size: 12px;
  color: #4d0505;
  background: #fffdf1;
  border: 1px solid #e8d7b0;
  border-radius: 999px;
  padding: 3px 10px;
  text-shadow: 0 2px 3px rgba(74, 1, 1, 0.2);
}

/* ── 大白底画布 ──
   一整块包住所有内容；不写 height，高度由内容撑开。
   ★ 为什么给边框而不是纯白块：背景是粉蓝渐变，
     纯白块和背景之间没有"边界"，看起来像页面变色而不是一张纸 */
.canvas {
  /* 纯白底。高度由内容撑开（不写 height），
     内容多了它自己变长 */
  background: #fff;
  border: 1px solid var(--card-border);
  border-radius: 16px;
  padding: 24px;
  box-shadow: var(--shadow-card);
}

/* ── 卡片 ── */
.panel {
  /* 底色 #fffefb：比纯白暖一点点，几乎看不出黄。
     卡片现在没有边框，所以底色和画布的 #fff 之间只差这一丝暖调，
     分界主要靠下面那层柔和投影——这也是为什么影子不能太重：
     太重会像一圈脏边，太轻卡片就"浮不起来" */
  background: #fffefb;
  /* 没有 border 了：卡片和背景的分界交给下面的柔和投影。
     好处是卡片边缘不再有"画出来的一圈线"，
     在淡黄 / 白色这种低对比配色里，实线边框会显得生硬 */
  border-radius: 12px;
  /* 22/24 比原来的 18/20 松一档：卡片之间有 24px 空隙，
     卡片内部再挤着，整页会显得"框多内容少" */
  padding: 22px 24px;
  /* ★ 让每张卡都"长一点"。不写 height 只写 min-height：
     写死 height 的话，日程条目一多内容就会被裁掉。
     注意项目里没有全局 box-sizing:border-box，
     所以这个 150px 是"内容区"高度，实际卡片 ≈ 150 + 44 = 194px
     （没有边框，所以比之前少 2px） */
  min-height: 150px;
  /* ★ 去掉实线边框，改用柔和投影分层。
     没有边框之后，卡片和背景的分界只剩"底色差 + 影子"，
     所以影子必须够柔（低透明度 + 大模糊），硬一点就会比边框还重 */
  box-shadow: var(--shadow-soft);
}

/* 左列那张卡：拉伸到与右列两张卡的总高一致 */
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
  color: #999;
  margin: 0 0 16px;
}

/* ── 统计：不再是卡片，只是画布上的三列文字 ── */
.stats {
  display: grid;
  /* repeat(3, 1fr) 而不是 auto-fit：这里固定就是三块，
     窄屏用下面的媒体查询改成 1 列 */
  grid-template-columns: repeat(3, 1fr);
  /* 24px：三块之间现在没有边框分隔，全靠间距区分，
     间距太小会连成一片 */
  gap: 28px;
  /* 36px：和下面第一张卡片拉开距离。24px 时统计行看着像"第一张卡的一部分"，
     拉开之后才读成"概览 + 内容"两层 */
  margin-bottom: 36px;
  /* 上内边距 14px：让这行文字离画布顶边远一点，
     和 24px 的画布内边距叠起来 ≈ 38px */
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
  color: #8a8a94;
}
.stat-num {
  /* 34px：原来 28px，在三段式里偏小（上下都被小字夹着，数字撑不起中心） */
  font-size: 34px;
  font-weight: 600;
  line-height: 1.15;
  color: #1a1a1a;
  /* 等宽数字：1 和 11 宽度一样，数字变化时不会左右跳 */
  font-variant-numeric: tabular-nums;
}
/* 今日安排：蓝。用主题色，和"今天"这条线呼应 */
.stat-num.is-today {
  color: #2563eb;
}
/* 已完成：绿。整个站点里绿色只表示"达成"，别用在别处 */
.stat-num.is-done {
  color: #1d7a3e;
}
.stat-unit {
  font-size: 14px;
  color: #8a8a94;
}

/* ── 双列区 ── */
.grid-main {
  display: grid;
  grid-template-columns: 3fr 2fr;
  /* 24px：卡片之间要"隔得更开"。12~16px 时两块看着像同一组的上下半，
     24px 才读成"两块独立的内容" */
  gap: 24px;
  margin-bottom: 24px;
  /* ★ stretch（默认值）而不是 start：左列的卡片会被拉到和右列一样高。
     之前写的 start 让每张卡只按自己的内容高度显示，所以左边总是矮一截 */
  align-items: stretch;
}
/* 画布里最后一行不再留底边距，否则会和画布底部内边距叠成一大块空白 */
.canvas > .grid-main:last-child {
  margin-bottom: 0;
}
/* 右列竖着叠两张卡：grid 的 gap 只管"列与列"，
   列内部要用自己的 gap 控制上下间距 */
.stack {
  display: grid;
  gap: 24px;
  align-content: start;
}
@media (max-width: 1000px) {
  .grid-main {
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
  border-bottom: 1px solid #f3eff1;
}
.card-title {
  /* 16px / 600：原来 14px / 500 在淡黄卡片上偏轻，
     和下面 13px 的正文差得太少，标题读起来像"加粗的正文"。
     16px 和正文拉开 3px、字重多一档，才形成"标题—内容"的层级 */
  font-size: 16px;
  font-weight: 600;
  color: #2b2b33;
  /* 字号变大后行高会被压，给一点行高防止和下面的分隔线贴太近 */
  line-height: 1.4;
}
.more {
  font-size: 12px;
  color: #2563eb;
  text-decoration: none;
}
.more:hover {
  text-decoration: underline;
}
.col-count {
  font-size: 12px;
  color: #9a9aa4;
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
  border: 1.5px solid #c9c9d2;
  background: #fff;
  color: #fff;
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
  border-color: #2563eb;
}
.tick.on {
  background: #2563eb;
  border-color: #2563eb;
}
.sched-time {
  flex-shrink: 0;
  width: 104px;
  font-size: 12px;
  font-weight: 500;
  color: #2563eb;
  font-variant-numeric: tabular-nums;
}
.sched-text {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: #333;
  cursor: pointer;
  /* 长内容换行，不用省略号：日程通常很短，折行比截断好读 */
  word-break: break-word;
  /* ★ 色块只包内容：勾选圈和时间在 flex 前面，各占固定宽度，
     剩下的这一格填满，所以色块天然从"时间右边"开始、到卡片右缘结束 */
  padding: 8px 12px;
  border-radius: 8px;
  /* 奇数条：浅粉。无边框，只靠底色 */
  background: #fdf0f3;
  transition:
    background 0.15s,
    color 0.15s;
}
/* 偶数条：浅蓝。:nth-child 写在"行"上、作用在"内容"上 ——
   因为交替的节奏由行的顺序决定，而颜色只刷在内容块上 */
.sched-row:nth-child(even) .sched-text {
  background: #eef5fd;
}
.sched-text:hover {
  color: #2563eb;
}
/* 已完成：文字划掉 + 变灰。
   只改颜色不加删除线的话，勾了和没勾在一屏里很难分辨 */
.sched-row.is-done .sched-text {
  color: #b0b0b8;
  text-decoration: line-through;
}
.sched-row.is-done .sched-time {
  color: #b9b9c4;
}

/* 空态：虚线框，整块可点 */
.sheet-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 22px 12px;
  border: 1px dashed var(--card-border);
  color: #999;
  font-size: 13px;
  cursor: pointer;
  transition:
    border-color 0.15s,
    color 0.15s,
    background 0.15s;
}
.sheet-empty:hover {
  border-color: var(--card-border-hover);
  color: var(--card-border-hover);
  background: #f7faff;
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
  background: #f7f8fa;
}
.time {
  font-size: 12px;
  color: #999;
  flex-shrink: 0;
  width: 40px;
}
.recent-date {
  font-size: 12px;
  color: #999;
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
  color: #333;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
}
.due {
  flex-shrink: 0;
  font-size: 12px;
  color: #8a8a94;
}
/* 逾期用红色：整个界面里唯一"需要你立刻处理"的信号 */
.due.over {
  color: #d93a3a;
  font-weight: 500;
}
.none {
  font-size: 13px;
  color: #aaa;
  margin: 14px 0;
  text-align: center;
}
.inline-link {
  color: #2563eb;
  text-decoration: none;
}
.inline-link:hover {
  text-decoration: underline;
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
  background: #f7f8fa;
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
  color: #333;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.plan-count {
  flex-shrink: 0;
  font-size: 12px;
  color: #999;
}
.hint-line {
  margin: 10px 0 0;
  padding-top: 10px;
  border-top: 1px dashed #ececf0;
  font-size: 12px;
  color: #9a9aa4;
}
</style>
