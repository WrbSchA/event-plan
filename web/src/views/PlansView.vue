<template>
  <section>
    <header class="head">
      <h2 class="title">计划</h2>
      <span v-if="!loading && !error" class="count">共 {{ total }} 条</span>
      <el-button type="primary" style="margin-left: auto" @click="dialogVisible = true">
        新建计划
      </el-button>
    </header>

    <!-- 状态标签页：本质是筛选器，值住进 URL，刷新不会丢 -->
    <div class="tabs">
      <el-radio-group :model-value="statusFilter" @update:model-value="onStatusChange">
        <!-- 第一个是「全部」，值是空字符串（表示不筛） -->
        <el-radio-button value="">全部</el-radio-button>
        <!-- 后面三个从映射表生成，和弹窗共用同一份中文 -->
        <el-radio-button v-for="s in PLAN_STATUS_LIST" :key="s" :value="s">
          {{ PLAN_STATUS[s].label }}
        </el-radio-button>
      </el-radio-group>
    </div>

    <!-- ① 加载中 -->
    <div v-if="loading" class="panel">
      <el-skeleton :rows="4" animated />
    </div>

    <!-- ② 出错 -->
    <div v-else-if="error" class="panel state">
      <p class="state-title">加载失败了</p>
      <p class="state-tip">{{ error }}</p>
      <el-button @click="load">重试</el-button>
    </div>

    <!-- ③ 空态：分「一条都没有」和「这个状态没有」 -->
    <div v-else-if="list.length === 0" class="panel state">
      <p class="state-title">
        {{ statusFilter ? '这个状态下还没有计划' : '还没有计划' }}
      </p>
      <p class="state-tip">
        {{ statusFilter ? '换个状态看看，或者新建一个。' : '把想做成的事拆成几步。' }}
      </p>
      <el-button type="primary" @click="dialogVisible = true">新建计划</el-button>
    </div>

    <!-- ④ 正常 -->
    <template v-else>
      <div class="cards">
                <!-- ★ 整行可点：比"只有标题是链接"好点得多 -->
        <article v-for="p in list" :key="p.id" class="card" @click="router.push(`/plans/${p.id}`)">
          <div class="card-head">
            <h3 class="card-title">{{ p.title }}</h3>
            <!-- 状态胶囊：颜色和文案都来自映射表 -->
            <span
              class="pill"
              :style="{ color: PLAN_STATUS[p.status].color, background: PLAN_STATUS[p.status].bg }"
            >
              {{ PLAN_STATUS[p.status].label }}
            </span>
            <!-- 日期挪到卡片右上角：margin-left:auto 是把自己推到这一行最右边的开关 -->
            <span v-if="p.startDate || p.dueDate" class="card-date">
              {{ p.startDate || '未定' }} → {{ p.dueDate || '未定' }}
            </span>
          </div>

          <p v-if="p.description" class="card-desc">{{ p.description }}</p>

          <div class="card-meta">
            <!-- ★ 逾期判断：'YYYY-MM-DD' 字符串可以直接比大小
                 不需要 new Date()，因为 ISO 日期格式的字典序 = 时间序 -->
            <span v-if="isOverdue(p)" class="overdue">已逾期</span>
            <span class="steps-count">{{ p.doneCount }}/{{ p.stepCount }} 步</span>
          </div>

          <!-- percentage 必须是整数，Math.round 兜住 -->
          <el-progress
            v-if="p.stepCount > 0"
            :percentage="percent(p)"
            :stroke-width="6"
            :show-text="false"
          />
        </article>
      </div>

      <div v-if="total > size" class="pager">
        <el-pagination
          layout="prev, pager, next"
          :current-page="page"
          :page-size="size"
          :total="total"
          background
          @current-change="goPage"
        />
      </div>
    </template>

    <PlanFormDialog v-model="dialogVisible" @saved="onSaved" />
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { listPlans, PLAN_STATUS, PLAN_STATUS_LIST, type PlanItem, type PlanStatus } from '@/api/plans'
import PlanFormDialog from '@/components/PlanFormDialog.vue'

const route = useRoute()
const router = useRouter()

const list = ref<PlanItem[]>([])
const total = ref(0)
const loading = ref(false)
const error = ref<string | null>(null)
const dialogVisible = ref(false)

const page = ref(1)
const size = ref(10)
// '' 表示「全部」，其余是三个状态之一
const statusFilter = ref<'' | PlanStatus>('')

// URL 是唯一真相：参数从 query 读
function readQuery() {
  const p = Math.floor(Number(route.query.page))
  const s = Math.floor(Number(route.query.size))
  page.value = Number.isFinite(p) && p >= 1 ? p : 1
  size.value = Number.isFinite(s) && s >= 1 && s <= 50 ? s : 10

  // 只认三个合法值，其它（包括 undefined）一律当"全部"
  // ★ 用 PLAN_STATUS_LIST.includes 而不是 `st in PLAN_STATUS`：
  //   `in` 会连原型链一起查，传个 `?status=toString` 会返回 true，然后把脏值发给后端
  const st = route.query.status
  statusFilter.value =
    typeof st === 'string' && PLAN_STATUS_LIST.includes(st as PlanStatus)
      ? (st as PlanStatus)
      : ''
}

async function load() {
  loading.value = true
  error.value = null
  try {
    const data = await listPlans({
      page: page.value,
      size: size.value,
      // '' 要转成 undefined，否则会拼出 ?status= 空参数
      status: statusFilter.value || undefined,
    })
    list.value = data.list
    total.value = data.total
    // 页码越界：数据被删少了，退回第一页
    if (data.list.length === 0 && data.total > 0 && page.value > 1) {
      goPage(1)
    }
  } catch (e) {
    const err = e as { response?: { data?: { message?: string } } }
    error.value = err.response?.data?.message ?? '加载失败，请检查后端是否在运行'
    list.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

function goPage(p: number) {
  router.replace({ query: { ...route.query, page: String(p) } })
}

// 换状态：回第 1 页，用 push 留一条历史（后退键能退回上一个标签页）
// el-radio-group 回传的类型很宽（string | number | boolean | undefined），
// 这里收窄一次：只认三个合法状态，其余一律当「全部」
function onStatusChange(v: string | number | boolean | undefined) {
  const st =
    typeof v === 'string' && PLAN_STATUS_LIST.includes(v as PlanStatus)
      ? (v as PlanStatus)
      : ''
  const next: Record<string, string> = { page: '1' }
  if (st) next.status = st
  router.push({ query: next })
}

// 新建成功后：新计划按 createdAt 倒序，一定在第 1 页
function onSaved() {
  if (page.value !== 1) {
    goPage(1)
  } else if (statusFilter.value) {
    // 当前在「已完成」这类标签页里，新建的是「进行中」，看不到
    // 直接跳回「全部」，否则用户会以为没保存成功
    router.push({ query: { page: '1' } })
  } else {
    load()
  }
}

// 本地日期字符串：'YYYY-MM-DD'
function todayStr() {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// 只有「进行中」且截止日已过才算逾期
// 注意 p.dueDate 是 string | null，&& 链保证它非空才比较
function isOverdue(p: PlanItem) {
  return p.status === 'DOING' && !!p.dueDate && p.dueDate < todayStr()
}

function percent(p: PlanItem) {
  if (p.stepCount === 0) return 0
  return Math.round((p.doneCount / p.stepCount) * 100)
}

watch(
  () => [route.query.page, route.query.size, route.query.status],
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
  align-items: baseline;
  gap: 12px;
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
.count {
  font-size: 13px;
  color: var(--ink-3);
}
.tabs {
  margin-bottom: 16px;
}
.panel {
  background: var(--surface);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  padding: 24px;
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
.cards {
  display: flex;
  flex-direction: column;
  /* 和事件页保持一致：12px，给阴影留出缝隙 */
  gap: 12px;
}
.card {
  background: var(--surface);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  padding: 16px 20px;
  /* ★ 不写 cursor，鼠标还是箭头，用户不知道这卡片能点 */
  cursor: pointer;
  /* 常态不投阴影：列表密度高，条条都浮会变成视觉噪音 */
  box-shadow: none;
  /* 只列要动的属性。写 all 会让布局属性也做动画，长列表滚动掉帧 */
  transition:
    border-color 0.18s ease,
    box-shadow 0.22s ease,
    transform 0.22s ease;
}
.card:hover {
  border-color: var(--card-border-hover);
  box-shadow: var(--shadow-hover);
  transform: translateY(var(--raise));
}
/* 按下时收回位移、阴影变小，点击才有"按到"的手感 */
.card:active {
  transform: translateY(0);
  box-shadow: var(--shadow-active);
}
.card:focus-visible {
  outline: none;
  border-color: var(--card-border-hover);
  box-shadow: var(--card-ring);
}
.card-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 6px;
}
.card-title {
  font-size: 14px;
  font-weight: 500;
  margin: 0;
  /* min-width: 0 + 三件套，长标题才会出省略号而不是撑破卡片 */
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* 卡片右上角的日期：
   margin-left:auto 在 flex 里的作用是"吃掉左边剩下的所有空间"，
   于是它被推到这一行的最右侧，标题和胶囊往左靠 */
.card-date {
  margin-left: auto;
  flex-shrink: 0;        /* 标题超长时，被压缩的是标题，日期宽度不变 */
  font-size: 12px;
  font-weight: 600;
  color: var(--ink);        /* 黑色，和下面 .card-meta 的 var(--ink-3) 拉开层次 */
  letter-spacing: 0.2px;
  background: var(--beige);
}
.pill {
  /* flex-shrink: 0 让胶囊不被压缩，缩的只可能是标题 */
  flex-shrink: 0;
  font-size: 11px;
  padding: 1px 8px;
  border-radius: 10px;
}
.card-desc {
  font-size: 13px;
  color: var(--ink-2);
  line-height: 1.6;
  margin: 0 0 8px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.card-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  color: var(--ink-3);
  margin-bottom: 8px;
}
.overdue {
  color: var(--danger);
}
.pager {
  display: flex;
  justify-content: center;
  margin-top: 24px;
}
</style>