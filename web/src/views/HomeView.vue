<template>
  <section>
    <header class="head">
      <h2 class="title">Hello , {{ auth.user?.nickname }}</h2>
      <span class="date">{{ todayLabel }}</span>
    </header>

    <!-- ① 加载中 -->
    <div v-if="loading" class="panel">
      <el-skeleton :rows="4" animated />
    </div>

    <!-- ② 出错：首页是概览，任一块拉不到就整页报错，比"半死不活"清楚 -->
    <div v-else-if="error" class="panel state">
      <p class="state-title">加载失败了</p>
      <p class="state-tip">{{ error }}</p>
      <el-button @click="load">重试</el-button>
    </div>

    <!-- ③ 正常：左日程 / 右事件+计划
         ★ 这里不再有"整页空态"：
           日程卡本身要一直显示（它自带空态），
           用整页空态会把"创建今日日程"的入口也藏起来 -->
    <div v-else class="layout2">
      <!-- ── 左：今日日程 ── -->
      <div class="panel plan-card">
        <div class="col-head">
          <!-- 标题可点：跳"全部日程" -->
          <router-link class="col-title col-link" to="/day-plans">
            今日日程 →
          </router-link>
          <span v-if="planItems.length" class="col-count">{{ planItems.length }} 项</span>
        </div>

        <!-- 空态本身也是入口。
             ★ 删掉下面那个「创建今日日程」按钮后，空表就无处可点了，
               所以把空态做成一个虚线框：看起来像"还没填的表格"，
               点一下就打开弹窗 -->
        <div
          v-if="!planItems.length"
          class="sheet-empty"
          @click="dialogVisible = true"
        >
          <span class="empty-plus">+</span>
          <span>今天还没有安排，点这里排一张</span>
        </div>

        <!-- 表格化：外层一圈黑框，内部用黑线分出「时间 | 内容」两列和每一行。
             ★ 用 <table> 而不是 div：
               表格的边框合并（border-collapse）能保证相邻两格共用一条线，
               用 div 手画边框，两条 1px 挨着会变成 2px，看起来粗细不均 -->
        <div v-else class="sheet">
          <table class="sheet-table">
            <tbody>
              <!-- 点任意一行都能打开弹窗（只读或编辑由弹窗自己判断） -->
              <tr
                v-for="it in planItems"
                :key="it.id"
                @click="dialogVisible = true"
              >
                <td class="sheet-time">{{ it.startTime }}–{{ it.endTime }}</td>
                <td class="sheet-text">{{ it.content }}</td>
              </tr>
            </tbody>
          </table>
        </div>

      </div>

      <!-- ── 右：事件 + 计划 ── -->
      <div class="right">
        <div class="panel">
          <div class="col-head">
            <span class="col-title">今天</span>
            <router-link class="more" to="/events">全部 →</router-link>
          </div>
          <p v-if="!todayEvents.length" class="none">今天还没有记录</p>
          <ul v-else class="list">
            <li
              v-for="e in todayEvents"
              :key="e.id"
              class="row"
              @click="router.push(`/events/${e.id}`)"
            >
              <span class="time">{{ timeOf(e.happenedAt) }}</span>
              <!-- 色点：第一个标签的颜色，没有标签就用中性灰 -->
              <span class="dot" :style="{ background: e.tags[0]?.color ?? '#c8c8cd' }" />
              <span class="text">{{ e.title }}</span>
            </li>
          </ul>
        </div>

        <div class="panel">
          <div class="col-head">
            <span class="col-title">进行中的计划</span>
            <router-link class="more" to="/plans">全部 →</router-link>
          </div>
          <p v-if="!doingPlans.length" class="none">还没有进行中的计划</p>
          <ul v-else class="list">
            <li
              v-for="p in doingPlans"
              :key="p.id"
              class="row"
              @click="router.push(`/plans/${p.id}`)"
            >
              <span class="text">{{ p.title }}</span>
              <span class="steps">{{ p.doneCount }}/{{ p.stepCount }}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <!-- 弹窗：同一个组件，今天可编辑。
         date 传今天，readonly 不传（默认 false） -->
    <DayPlanDialog v-model="dialogVisible" :date="todayKey" @saved="refreshPlan" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { listEvents, type EventItem } from '@/api/events'
import { listPlans, type PlanItem } from '@/api/plans'
import { useAuthStore } from '@/stores/auth'
import { getDayPlan, type DayPlanItem } from '@/api/dayPlans'
import DayPlanDialog from '@/components/DayPlanDialog.vue'

const router = useRouter()
const auth = useAuthStore()

const todayEvents = ref<EventItem[]>([])
const doingPlans = ref<PlanItem[]>([])
const loading = ref(false)
const error = ref<string | null>(null)
const planItems = ref<DayPlanItem[]>([])
const dialogVisible = ref(false)

const todayKey = computed(() => {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
})

const todayLabel = computed(() => {
  const d = new Date()
  const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${week[d.getDay()]}`
})

// ISO 串 → 'HH:mm'
// 用本地时区（getHours），不是 UTC
function timeOf(iso: string) {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function load() {
  loading.value = true
  error.value = null

  // ★ 「今天」是本地时区的一天。
  //   不能用 toISOString().slice(0,10) 拼 —— 那是 UTC 的今天，
  //   东八区凌晨 0~8 点会查错日子
  const now = new Date()
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)

  try {
    // ★ Promise.all 并行：三个请求互不依赖，串行就是白等两个往返
    const [evRes, planRes, dpRes] = await Promise.all([
      listEvents({
        page: 1,
        size: 10,
        from: from.toISOString(),
        to: to.toISOString(),
      }),
      listPlans({ page: 1, size: 5, status: 'DOING' }),
      getDayPlan(todayKey.value),
    ])
    todayEvents.value = evRes.list
    doingPlans.value = planRes.list
    // plan 可能是 null（今天还没排），这时就是空数组
    planItems.value = dpRes.plan?.items ?? []
  } catch (e) {
    const err = e as { response?: { data?: { message?: string } } }
    error.value = err.response?.data?.message ?? '加载失败，请检查后端是否在运行'
    todayEvents.value = []
    doingPlans.value = []
  } finally {
    loading.value = false
  }
}

// 弹窗保存后只重拉日程这一块。
// ★ 不调 load()：那会把整页打回 skeleton，
//   用户刚保存完却看到整页闪一下，像出错了
async function refreshPlan() {
  try {
    const { plan } = await getDayPlan(todayKey.value)
    planItems.value = plan?.items ?? []
  } catch {
    // 拦截器已提示，保持旧数据即可
  }
}

// 登录态变了就重新拉（首次进入、退出后再登录都能触发）
watch(
  () => auth.user?.id,
  () => {
    if (auth.user) load()
  },
  { immediate: true },
)
</script>

<style scoped>
.head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 20px;
}
.title {
  font-size: 20px;
  font-weight: 500;
  color: #f7f7fa;
  margin: 0;
  text-shadow: 0 3px 3px rgba(74, 1, 1, 0.35);
}
.date {
  font-size: 13px;
  color: #4d0505;
  background: #fffdf1;
  text-shadow: 0 3px 3px rgba(74, 1, 1, 0.35);
  border: 1px solid #661111;
}
.panel {
  background: #fcf6f6;
  border: 1px solid var(--card-border);
  border-radius: 12px;
  padding: 20px;
  /* 首页只有三张大卡，密度低，适合常驻一层轻阴影。
     颜色统一走 theme.css 的冷色系 ——
     原来这里的 rgba(39,3,75) 是偏紫的暗色，压在粉蓝底上发脏 */
  box-shadow: var(--shadow-card);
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
.actions {
  display: flex;
  justify-content: center;
  gap: 8px;
}
/* 左日程 / 右事件+计划。
   3fr 2fr 是"按比例分剩余空间"，比 60% 40% 好：
   它会自动扣掉 gap，不会出现两栏加起来超过 100% 而换行 */
.layout2 {
  display: grid;
  grid-template-columns: 3fr 2fr;
  gap: 16px;
  align-items: start;
}
/* 窄屏堆叠。1000px 是"两栏都还放得下时间列"的经验值 */
@media (max-width: 1000px) {
  .layout2 {
    grid-template-columns: 1fr;
  }
}
/* 右栏本身是一列两卡 */
.right {
  display: grid;
  gap: 16px;
}
.col-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding-bottom: 10px;
  border-bottom: 1px solid #f0f0f3;
  margin-bottom: 8px;
}
.col-title {
  font-size: 14px;
  font-weight: 500;
}
.more {
  font-size: 12px;
  color: #2563eb;
  text-decoration: none;
}
.more:hover {
  text-decoration: underline;
}
.none {
  font-size: 13px;
  color: #aaa;
  margin: 16px 0;
  text-align: center;
}
.list {
  list-style: none;
  margin: 0;
  padding: 0;
}
.row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 6px;
  border-radius: 6px;
  /* 不写的话鼠标是箭头，用户不知道这行能点 */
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
.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}
.text {
  font-size: 13px;
  color: #333;
  /* min-width: 0 + 三件套，长标题出省略号而不是撑破卡片 */
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
}
.steps {
  font-size: 12px;
  color: #999;
  flex-shrink: 0;
}
/* ── 今日日程 ── */
.col-count {
  font-size: 12px;
  color: #999;
}
/* router-link 默认是蓝色带下划线，做标题要清掉 */
.col-link {
  text-decoration: none;
  color: #333;
}
.col-link:hover {
  color: #2563eb;
}

/* ── 日程表格 ──────────────────────────────────────────────
   结构：.sheet（黑框）> table（只有内部分隔线）
   为什么要分成两层：
     外框只画一次（1px），单元格只画「内部」的线和横线，
     这样四边永远不会出现"外框 + 单元格边框"叠成 2px 的情况
   ───────────────────────────────────────────────────────── */
.sheet {
  /* 外框用全站统一的天蓝。
     原来是 #000：黑色表格框在粉蓝底上像"截图里的黑白配图"，
     和卡片的柔和调子完全脱节 */
  border: 1px solid var(--card-border);
  /* 直角：表格要的就是"方格本"那种硬边，
     圆角会让外框四个角和里面的直线接不上（内侧的线是方的） */
  background: #fff;
}
.sheet-table {
  width: 100%;
  /* collapse：相邻单元格共用一条边。
     用 separate 的话，两个单元格的 1px 边框会并排贴着，看起来像 2px */
  border-collapse: collapse;
  /* fixed：列宽由我们指定，长内容不会把时间列挤窄 */
  table-layout: fixed;
}
.sheet-table td {
  padding: 9px 12px;
  font-size: 13px;
  /* 内容默认顶对齐会显得上部拥挤，垂直居中更像表格 */
  vertical-align: middle;
}
/* 竖线：时间列与内容列之间。
   td + td 只命中第二列及以后，所以不用给第一列写 border-right，
   也不用写 :last-child 之类去清最后一条 */
.sheet-table td + td {
  border-left: 1px solid var(--card-line);
}
/* 横线：每一行之间。
   tr + tr 让第一行上方不加线（外套的 1px 已经是它的上边了） */
.sheet-table tr + tr td {
  border-top: 1px solid var(--card-line);
}
/* 时间列：固定 120px，等宽数字。
   等宽数字的作用：00:00 和 11:11 宽度一致，冒号能上下对齐 */
.sheet-time {
  width: 120px;
  font-weight: 600;
  /* 主题蓝：和「今日日程 →」「编辑今日日程」同一色，
     整张卡片里的链接/强调统一用一个蓝，不要出现两种蓝 */
  color: #2563eb;
  font-variant-numeric: tabular-nums;
  /* 时间不允许折行，"09:00–11:00" 断成两行就很难看 */
  white-space: nowrap;
}
/* 内容列：允许折行。
   不用省略号是因为日程内容通常很短，折成两行比截断更好读；
   真遇到超长内容，表格行会自己变高，不会溢出到框外 */
.sheet-text {
  color: #333;
  line-height: 1.5;
  /* 长英文/链接不换行会撑破 fixed 布局，这个属性强制断词 */
  word-break: break-word;
}
/* 整行可点：整行变色比只有文字变色更能表达"这一行是个整体" */
.sheet-table tbody tr {
  cursor: pointer;
  transition: background 0.15s;
}
.sheet-table tbody tr:hover td {
  background: #f7f8fa;
}

/* 空表：虚线框 + 一行提示。
   形状和上面的表格一致（直角、占满宽度），
   让"还没排"和"排好了"是同一个位置的两种状态，而不是两个模块 */
.sheet-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 22px 12px;
  /* 虚线：传达"这是占位，还没填"。
     实线会被误认成一张空表格 */
  border: 1px dashed var(--card-border);
  color: #999;
  font-size: 13px;
  cursor: pointer;
  transition:
    border-color 0.15s,
    color 0.15s,
    background 0.15s;
}
/* 悬停变蓝：告诉用户这里可点，颜色和表格里的时间列同一个蓝 */
.sheet-empty:hover {
  border-color: var(--card-border-hover);
  color: var(--card-border-hover);
  background: #f7faff;
}
.empty-plus {
  font-size: 16px;
  /* line-height: 1 防止加号把行高撑高，导致文字和加号不居中对齐 */
  line-height: 1;
}
</style>