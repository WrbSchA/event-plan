<!-- 计划页：左列表右详情，管理计划与步骤 -->
<template>
  <section class="page">
    <header class="head">
      <!-- 页头：标题 + 说明 + 新建 -->
      <div class="head-text">
        <div class="head-line">
          <h2 class="title">计划</h2>
          <!-- 加载完才显示计数 -->
          <span v-if="!loading && !error" class="count">共 {{ total }} 条</span>
        </div>
        <p class="sub">记录未来的计划</p>
      </div>
      <el-button type="primary" class="new-btn" @click="openCreate">新建计划</el-button>
    </header>

    <!-- 状态筛选，值存在 URL -->
    <div class="tabs">
      <button type="button" class="chip" :class="{ on: !statusFilter }" @click="setStatusFilter(null)">
        全部
      </button>
      <button
        v-for="s in PLAN_STATUS_LIST"
        :key="s"
        type="button"
        class="chip"
        :class="{ on: statusFilter === s }"
        @click="setStatusFilter(s)"
      >
        {{ PLAN_STATUS[s].label }}
      </button>

      <!-- 排序下拉 -->
      <div ref="sortWrap" class="sort-wrap">
        <button type="button" class="sort-trigger" :class="{ on: sortOpen }" @click="sortOpen = !sortOpen">
          {{ sortLabel }}
          <span v-if="sort !== 'created-desc'" class="arrow" :class="{ down: isDesc }"></span>
          <span class="caret" :class="{ up: sortOpen }"></span>
        </button>

        <!-- 悬浮卡片 -->
        <div v-if="sortOpen" class="sort-menu">
          <button
            v-for="opt in SORT_OPTIONS"
            :key="opt.key"
            type="button"
            class="sort-item"
            :class="{ on: sortKey === opt.key }"
            @click="pickSort(opt.key)"
          >
            <span>{{ opt.label }}</span>
            <span v-if="sortKey === opt.key" class="arrow" :class="{ down: isDesc }"></span>
          </button>
        </div>
      </div>
    </div>

    <!-- 状态一：加载中 -->
    <div v-if="loading" class="panel">
      <el-skeleton :rows="4" animated />
    </div>

    <!-- 状态二：加载失败 -->
    <div v-else-if="error" class="panel state">
      <p class="state-title">加载失败了</p>
      <p class="state-tip">{{ error }}</p>
      <el-button @click="load">重试</el-button>
    </div>

    <!-- 状态三：空状态 -->
    <div v-else-if="!list.length" class="panel state">
      <p class="state-title">{{ statusFilter ? '这个状态下还没有计划' : '还没有计划' }}</p>
      <p class="state-tip">
        {{ statusFilter ? '换个状态看看，或者新建一个。' : '把想做成的事拆成几步。' }}
      </p>
      <el-button type="primary" @click="openCreate">新建计划</el-button>
    </div>

    <!-- 主体：左列表 + 右详情 -->
    <div v-else class="body">
      <div class="list-col">
        <article
          v-for="p in sortedList"
          :key="p.id"
          class="p-card"
          :class="{ on: p.id === selectedId }"
          @click="selectCard(p.id)"
        >
          <!-- 时间 + 状态 -->
          <div class="p-top">
            <span class="p-time">{{ dateRange(p) }}</span>
            <span class="p-status" :class="p.status.toLowerCase()">
              {{ PLAN_STATUS[p.status].label }}
            </span>
          </div>

          <h3 class="p-title">{{ p.title }}</h3>

          <div class="p-foot">
            <!-- 进度条 -->
            <el-progress
              v-if="p.stepCount > 0"
              :percentage="percentOf(p)"
              :stroke-width="6"
              :show-text="false"
              color="#4d4744"
              class="p-bar"
            />
            <span v-else class="p-bar-empty">还没有步骤</span>
            <span class="p-count">{{ p.doneCount }}/{{ p.stepCount }} 步</span>
          </div>
        </article>
      </div>

      <div class="detail-col">
        <!-- 详情加载中 -->
        <div v-if="detailLoading" class="panel">
          <el-skeleton :rows="6" animated />
        </div>

        <div v-else-if="!detail" class="panel empty-detail">
          <p>从左边选一个计划，这里看详情</p>
        </div>

        <div v-else class="panel detail">
          <!-- 顶部：创建时间 + 操作 -->
          <div class="d-top">
            <span class="created">创建于 {{ createdPill(detail.createdAt) }}</span>
            <div class="d-actions">
              <button type="button" class="link" @click="openEdit">编辑</button>
              <span class="sep">|</span>
              <button type="button" class="link danger" @click="onDelete">删除</button>
            </div>
          </div>

          <h3 class="d-title">{{ detail.title }}</h3>

          <!-- 状态切换 -->
          <div class="d-pills">
            <button
              v-for="s in PLAN_STATUS_LIST"
              :key="s"
              type="button"
              class="pill-btn"
              :class="{ on: detail.status === s }"
              @click="setStatus(s)"
            >
              {{ PLAN_STATUS[s].label }}
            </button>
          </div>

          <p v-if="detail.description" class="d-desc">{{ detail.description }}</p>

          <!-- 进度块 -->
          <div class="progress-block">
            <div class="pct">
              <span class="pct-num">{{ percent }}%</span>
              <span class="pct-label">完成度</span>
            </div>
            <div class="pct-right">
              <div class="pct-dates">
                <span>开始 {{ fullDate(detail.startDate) }}</span>
                <!-- 逾期标红 -->
                <span :class="{ over: isOverdue(detail) }">截止 {{ fullDate(detail.dueDate) }}</span>
              </div>
              <el-progress
                :percentage="percent"
                :stroke-width="8"
                :show-text="false"
                color="#4d4744"
              />
            </div>
          </div>

          <hr class="line" />

          <!-- 整单完成 -->
          <div
            v-if="detail.steps.length && detail.status !== 'DROPPED'"
            class="all-row"
            :class="{ 'is-full': allDone }"
          >
            <el-checkbox
              :model-value="allDone"
              :indeterminate="partial"
              :disabled="completing"
              @change="toggleAll"
            >
              全部完成
            </el-checkbox>
            <span class="all-hint">{{ doneCount }}/{{ detail.steps.length }}</span>
          </div>

          <div class="steps-head">
            <span class="steps-title">步骤</span>
            <!-- 步骤计数 -->
            <span class="steps-hint">{{ doneCount }}/{{ detail.steps.length }} 步</span>
          </div>

          <p v-if="!detail.steps.length" class="steps-empty">还没有步骤，在下面加一个吧。</p>

          <ul v-else class="steps">
            <li v-for="s in detail.steps" :key="s.id" class="step" :class="{ done: s.isDone }">
              <!-- 单步勾选 -->
              <el-checkbox
                :model-value="s.isDone"
                :disabled="pending.has(s.id)"
                @change="toggle(s)"
              />
              <span class="step-text">{{ s.content }}</span>
              <!-- 完成日期 -->
              <span v-if="s.doneAt" class="step-day">{{ shortDay(s.doneAt) }}</span>
            </li>
          </ul>

          <div class="add-row">
            <el-input
              v-model="newStep"
              placeholder="加一步，回车确认"
              maxlength="500"
              :disabled="adding"
              @keyup.enter="onAddStep"
            />
            <el-button type="primary" :loading="adding" :disabled="!newStep.trim()" @click="onAddStep">
              添加
            </el-button>
          </div>
        </div>
      </div>
    </div>

    <!-- 新建与编辑共用弹窗 -->
    <PlanFormDialog v-model="dialogVisible" :plan="editing" @saved="onSaved" />
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  addStep,
  deletePlan,
  getPlan,
  listPlans,
  setPlanDone,
  setStepDone,
  updatePlan,
  PLAN_STATUS,
  PLAN_STATUS_LIST,
  type PlanDetail,
  type PlanItem,
  type PlanStatus,
  type PlanStepItem,
} from '@/api/plans'
import PlanFormDialog from '@/components/PlanFormDialog.vue'
import { usePageCache } from '@/stores/pageCache'

const route = useRoute()
const router = useRouter()

// 计划一次全取，上限 50 条
const PAGE_SIZE = 50

const list = ref<PlanItem[]>([])
const total = ref(0)
const loading = ref(false)
const error = ref<string | null>(null)

// 空串表示全部
const statusFilter = ref<'' | PlanStatus>('')

// 选中与详情分开存
const selectedId = ref<number | null>(null)
const detail = ref<PlanDetail | null>(null)
const detailLoading = ref(false)

const dialogVisible = ref(false)
const editing = ref<PlanDetail | null>(null)

const newStep = ref('')
const adding = ref(false)
// 请求中的步骤，防连点
const pending = ref<Set<number>>(new Set())

// 从步骤派生完成数
const doneCount = computed(() => detail.value?.steps.filter((s) => s.isDone).length ?? 0)

// 全部完成 / 部分完成
const allDone = computed(() => {
  const steps = detail.value?.steps
  return !!steps && steps.length > 0 && steps.every((s) => s.isDone)
})
const partial = computed(() => doneCount.value > 0 && !allDone.value)

// 整单请求加锁
const completing = ref(false)

const percent = computed(() => {
  // 总步骤数
  const n = detail.value?.steps.length ?? 0
  if (n === 0) return 0
  return Math.round((doneCount.value / n) * 100)
})

// 时间格式化

const pad = (n: number) => String(n).padStart(2, '0')

// 格式化创建时间
function createdPill(iso: string) {
  const d = new Date(iso)
  return `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

// 日期为空显示未定
function fullDate(s: string | null) {
  return s ?? '未定'
}

// 起止日期范围
function dateRange(p: PlanItem) {
  return `${p.startDate ?? '未定'} - ${p.dueDate ?? '未定'}`
}

// 今天的日期字符串
function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function isOverdue(p: PlanItem) {
  return p.status === 'DOING' && !!p.dueDate && p.dueDate < todayStr()
}

// 列表项的进度
function percentOf(p: PlanItem) {
  if (p.stepCount === 0) return 0
  return Math.round((p.doneCount / p.stepCount) * 100)
}

// 筛选

function readQuery() {
  // 读取 URL 里的状态
  const st = route.query.status
  statusFilter.value =
    typeof st === 'string' && PLAN_STATUS_LIST.includes(st as PlanStatus)
      ? (st as PlanStatus)
      : ''
  // 读取排序，非法值回落到默认
  const so = route.query.sort
  const allowed: SortMode[] = [
    'created-asc',
    'created-desc',
    'due-asc',
    'due-desc',
    'progress-asc',
    'progress-desc',
  ]
  sort.value = allowed.includes(so as SortMode) ? (so as SortMode) : 'created-desc'
}

// 排序
type SortKey = 'created' | 'due' | 'progress'
type SortMode = `${SortKey}-asc` | `${SortKey}-desc`

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'created', label: '按创建时间' },
  { key: 'due', label: '按截止时间' },
  { key: 'progress', label: '按完成进度' },
]

const sort = ref<SortMode>('created-desc')
// 下拉开关
const sortOpen = ref(false)
// 当前维度
const sortKey = computed(() => sort.value.split('-')[0] as SortKey)
// 是否降序
const isDesc = computed(() => sort.value.endsWith('desc'))

// 触发器文案：默认时不显示维度
const sortLabel = computed(() => {
  if (sort.value === 'created-desc') return '默认'
  const hit = SORT_OPTIONS.find((o) => o.key === sortKey.value)
  return hit ? hit.label.replace('按', '') : '默认'
})

// 展示用列表：排序不改变原始顺序
const sortedList = computed(() => {
  const arr = [...list.value]
  const dir = isDesc.value ? -1 : 1

  if (sortKey.value === 'due') {
    arr.sort((a, b) => {
      // 没有截止日期的沉底
      if (!a.dueDate) return 1
      if (!b.dueDate) return -1
      if (a.dueDate === b.dueDate) return 0
      return a.dueDate < b.dueDate ? -dir : dir
    })
  } else if (sortKey.value === 'progress') {
    arr.sort((a, b) => {
      const pa = percentOf(a)
      const pb = percentOf(b)
      if (pa === pb) return 0
      return pa < pb ? dir : -dir
    })
  } else {
    arr.sort((a, b) => {
      if (a.createdAt === b.createdAt) return 0
      return a.createdAt < b.createdAt ? -dir : dir
    })
  }
  return arr
})

// 切换排序，默认排序不写进地址
function setSort(next: SortMode) {
  sort.value = next
  router.replace({
    name: 'plans',
    query: { ...route.query, sort: next === 'created-desc' ? undefined : next },
  })
}

// 选一项：再点同一项就翻转方向
function pickSort(key: SortKey) {
  if (sortKey.value === key) {
    setSort(`${key}-${isDesc.value ? 'asc' : 'desc'}` as SortMode)
  } else {
    // 新选时给个舒服的默认方向：截止日期最近在前，其余高/新在前
    setSort(`${key}-${key === 'due' ? 'asc' : 'desc'}` as SortMode)
  }
  sortOpen.value = false
}

// 点外面关掉下拉
const sortWrap = ref<HTMLElement | null>(null)
function onDocClick(e: MouseEvent) {
  if (!sortOpen.value) return
  if (sortWrap.value && !sortWrap.value.contains(e.target as Node)) sortOpen.value = false
}
onMounted(() => document.addEventListener('click', onDocClick))
onUnmounted(() => document.removeEventListener('click', onDocClick))

// 列表缓存
const CACHE_KEY = 'plans'
type PlansCache = {
  key: string
  list: PlanItem[]
  total: number
  selectedId: number | null
  detail: PlanDetail | null
}

const pageCache = usePageCache()
// 有缓存时，下一次刷新不显示骨架屏
let silent = false
// 只在首次进入时尝试恢复
let restored = false

// 用缓存垫上：筛选条件不一致就不用
function restoreCache() {
  const c = pageCache.get<PlansCache>(CACHE_KEY)
  if (!c || c.key !== statusFilter.value) return
  list.value = c.list
  total.value = c.total
  selectedId.value = c.selectedId
  detail.value = c.detail
  silent = true
}

// 写入缓存
function saveCache() {
  pageCache.set(CACHE_KEY, {
    key: statusFilter.value,
    list: list.value,
    total: total.value,
    selectedId: selectedId.value,
    detail: detail.value,
  })
}

function setStatusFilter(s: PlanStatus | null) {
  // 再点一次取消筛选
  const next = statusFilter.value === (s ?? '') ? null : s
  router.push({ name: 'plans', query: next ? { status: next } : {} })
}

// 加载

async function load() {
  // 有缓存时静默刷新，不闪骨架屏
  const quiet = silent
  silent = false
  if (!quiet) {
    loading.value = true
    error.value = null
  }
  try {
    const data = await listPlans({
      page: 1,
      size: PAGE_SIZE,
      status: statusFilter.value || undefined,
    })
    list.value = data.list
    total.value = data.total
    error.value = null
    saveCache()
  } catch (e) {
    // 静默刷新失败时保留旧数据
    if (!quiet) {
      const err = e as { response?: { data?: { message?: string } } }
      error.value = err.response?.data?.message ?? '加载失败，请检查后端是否在运行'
      list.value = []
      total.value = 0
    }
  } finally {
    // 结束加载
    loading.value = false
  }
  ensureSelection()
}

async function loadDetail(id: number) {
  detailLoading.value = true
  try {
    detail.value = (await getPlan(id)).plan
    saveCache()
  } catch {
    // 清空详情
    detail.value = null
  } finally {
    detailLoading.value = false
  }
}

// 决定右侧显示哪条
async function ensureSelection() {
  const id = Number(route.params.id)
  if (Number.isInteger(id) && id > 0) {
    if (selectedId.value !== id || !detail.value) {
      selectedId.value = id
      await loadDetail(id)
    }
    return
  }

  if (selectedId.value && list.value.some((p) => p.id === selectedId.value)) return

  const first = list.value[0]
  if (!first) {
    selectedId.value = null
    detail.value = null
    return
  }
  selectedId.value = first.id
  await loadDetail(first.id)
}

function selectCard(id: number) {
  if (id === selectedId.value) return
  // 只改地址，统一走监听
  router.push(`/plans/${id}`)
}

// 详情操作

// 勾选单步
async function toggle(step: PlanStepItem) {
  const p = detail.value
  if (!p) return
  if (pending.value.has(step.id)) return

  const next = !step.isDone
  step.isDone = next
  pending.value.add(step.id)

  try {
    const { plan: fresh } = await setStepDone(p.id, step.id, next)
    // 只同步状态
    p.status = fresh.status
    // 同步列表计数
    syncListCounts(fresh)
  } catch {
    step.isDone = !next
  } finally {
    pending.value.delete(step.id)
  }
}

// 整单勾选
async function toggleAll() {
  const p = detail.value
  if (!p || completing.value) return
  completing.value = true
  const next = !allDone.value
  try {
    const { plan: fresh } = await setPlanDone(p.id, next)
    // 整份替换详情
    detail.value = fresh
    const hit = list.value.find((x) => x.id === fresh.id)
    if (hit) {
      hit.status = fresh.status
      hit.doneAt = fresh.doneAt
    }
    syncListCounts(fresh)
  } catch {
    // 拦截器已提示
  } finally {
    completing.value = false
  }
}

// 步骤日期，月/日
function shortDay(d: string) {
  return d.slice(5).replace('-', '/')
}

// 手动切状态
async function setStatus(s: PlanStatus) {
  const p = detail.value
  if (!p || p.status === s) return
  try {
    await updatePlan(p.id, { status: s })
    p.status = s
    const hit = list.value.find((x) => x.id === p.id)
    if (hit) hit.status = s
  } catch {
    // 拦截器已提示
  }
}

async function onAddStep() {
  const p = detail.value
  const text = newStep.value.trim()
  if (!p || !text || adding.value) return

  adding.value = true
  try {
    // 用返回的详情覆盖
    const { plan: fresh } = await addStep(p.id, text)
    detail.value = fresh
    syncListCounts(fresh)
    newStep.value = ''
  } catch {
    // 保留输入内容
  } finally {
    adding.value = false
  }
}

// 同步列表里的状态与计数
function syncListCounts(p: PlanDetail) {
  const hit = list.value.find((x) => x.id === p.id)
  if (!hit) return
  hit.status = p.status
  hit.stepCount = p.steps.length
  hit.doneCount = p.steps.filter((s) => s.isDone).length
}

async function onDelete() {
  const p = detail.value
  if (!p) return

  try {
    await ElMessageBox.confirm(
      `删掉「${p.title}」？计划下的步骤会一起消失，无法恢复。`,
      '确认删除',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    // 用户取消
    return
  }

  try {
    await deletePlan(p.id)
    ElMessage.success('已删除')
    selectedId.value = null
    detail.value = null
    // 回列表再刷新
    await router.replace({ name: 'plans', query: route.query })
    await load()
  } catch {
    // 拦截器已提示
  }
}

// 新建 / 编辑

function openCreate() {
  editing.value = null
  dialogVisible.value = true
}

function openEdit() {
  editing.value = detail.value
  dialogVisible.value = true
}

async function onSaved() {
  const isCreate = !editing.value
  // 新建后回到全部
  if (route.query.status) {
    await router.replace({ name: 'plans' })
  }
  await load()

  if (isCreate) {
    // 新建后选中第一条
    const first = list.value[0]
    if (first) router.push(`/plans/${first.id}`)
    return
  }
  // 编辑后刷新详情
  if (selectedId.value) await loadDetail(selectedId.value)
}

// 监听

// 筛选变化重拉列表
watch(
  () => route.query.status,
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

// 地址 id 变化只换右侧
watch(
  () => route.params.id,
  () => ensureSelection(),
)
</script>

<style scoped>
/* 勾选框：选中态换成胶囊底色 */
:deep(.el-checkbox__input.is-checked .el-checkbox__inner),
:deep(.el-checkbox__input.is-checked .el-checkbox__inner:hover),
:deep(.el-checkbox__input.is-indeterminate .el-checkbox__inner) {
  background-color: #4d4744;
  border-color: #4d4744;
}
/* 整页布局 */
.page {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.head {
  display: flex;
  align-items: baseline;
  gap: 12px;
  flex-shrink: 0;
}
.title {
  font-size: 26px;
  font-weight: 600;
  margin: 0;
  color: var(--ink);
}
/* 标题与说明竖排 */
.head-text {
  display: flex;
  flex-direction: column;
}
/* 标题行 */
.head-line {
  display: flex;
  align-items: baseline;
  gap: 12px;
}
/* 一行说明 */
.sub {
  margin: 3px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--ink-3);
}
.count {
  font-size: 13px;
  color: var(--ink-3);
}
.new-btn {
  margin-left: auto;
  /* 按钮与标题对齐 */
  align-self: flex-start;
}

/* 状态筛选 */
.tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.chip {
  font-size: 12px;
  padding: 4px 14px;
  /* 不换行，宽度不够就压缩间距 */
  white-space: nowrap;
  color: var(--ink-2);
  background: transparent;
  border: 1px solid var(--hairline);
  border-radius: 999px;
  cursor: pointer;
  transition:
    background 0.15s,
    color 0.15s,
    border-color 0.15s;
}
.chip:hover {
  border-color: var(--ink-3);
}
/* 选中态 */
.chip.on {
  background: var(--ink);
  border-color: var(--ink);
  color: #fdfbf9;
}
/* 排序下拉 */
.sort-wrap {
  position: relative;
  margin-left: 20px;
}
.sort-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  padding: 4px 12px;
  color: #fdfbf9;
  background: #4d4744;
  border: 1px solid #4d4744;
  border-radius: 999px;
  cursor: pointer;
  transition: opacity 0.15s;
}
.sort-trigger:hover,
.sort-trigger.on {
  opacity: 0.86;
}
/* 展开小三角 */
.caret {
  width: 0;
  height: 0;
  border-left: 3px solid transparent;
  border-right: 3px solid transparent;
  border-top: 4px solid currentColor;
  transition: transform 0.15s;
}
.caret.up {
  transform: rotate(180deg);
}
/* 悬浮卡片 */
.sort-menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 30;
  min-width: 170px;
  padding: 6px;
  background: var(--surface);
  border: 1px solid var(--hairline);
  border-radius: 12px;
  box-shadow: var(--shadow-card);
}
.sort-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 8px 10px;
  border: none;
  background: transparent;
  border-radius: 8px;
  font-size: 13px;
  color: var(--ink-2);
  cursor: pointer;
  text-align: left;
  transition:
    background 0.15s,
    color 0.15s;
}
.sort-item:hover {
  background: var(--beige-soft);
  color: var(--ink);
}
.sort-item.on {
  color: var(--ink);
  font-weight: 500;
}
/* 排序方向三角 */
.arrow {
  display: inline-block;
  width: 0;
  height: 0;
  margin-left: 5px;
  border-left: 3.5px solid transparent;
  border-right: 3.5px solid transparent;
  border-bottom: 5px solid currentColor;
  vertical-align: middle;
  transition: transform 0.15s;
}
/* 倒三角 */
.arrow.down {
  transform: rotate(180deg);
}

/* 通用面板 */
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

/* 主体两栏 */
.body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 380px minmax(0, 1fr);
  /* 行高钉死，列内滚动 */
  grid-template-rows: minmax(0, 1fr);
  gap: 20px;
}
/* 列表列 */
.list-col {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  /* 给滚动条留位置 */
  padding-right: 6px;
  /* 底部留白 */
  padding-bottom: 2px;
}
.detail-col {
  overflow-y: auto;
  padding-right: 6px;
}

/* 计划卡 */
.p-card {
  position: relative;
  padding: 12px 14px 12px 18px;
  background: var(--surface);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  cursor: pointer;
  transition:
    background 0.15s,
    border-color 0.15s;
}
/* 选中竖条 */
.p-card::before {
  content: '';
  position: absolute;
  left: 0;
  top: 10px;
  bottom: 10px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: transparent;
  transition: background 0.15s;
}
.p-card:hover {
  border-color: var(--ink-3);
}
/* 选中态 */
.p-card.on {
  background: var(--beige);
  border-color: var(--beige);
}
.p-card.on::before {
  background: var(--ink);
}

.p-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}
/* 时间药丸 */
.p-time {
  font-size: 12px;
  color: var(--ink-2);
  background: var(--beige-soft);
  border-radius: 999px;
  padding: 1px 8px;
  /* 等宽数字 */
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* 选中时药丸底色 */
.p-card.on .p-time {
  background: rgba(255, 255, 255, 0.62);
}
/* 状态药丸 */
.p-status {
  flex-shrink: 0;
  font-size: 11px;
  padding: 1px 8px;
  border-radius: 999px;
  color: var(--ink-2);
  background: var(--beige-soft);
  white-space: nowrap;
}
.p-card.on .p-status {
  background: rgba(255, 255, 255, 0.62);
}
/* 已完成 / 已放弃 */
.p-status.done,
.p-status.dropped {
  color: var(--ink-3);
}
.p-title {
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
  margin: 0 0 10px;
  color: var(--ink);
  /* 两行截断 */
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
.p-foot {
  display: flex;
  align-items: center;
  gap: 8px;
}
.p-bar {
  flex: 1;
  min-width: 0;
}
/* 选中时进度条轨道 */
.p-card.on .p-bar :deep(.el-progress-bar__outer) {
  background: rgba(255, 255, 255, 0.55);
}
.p-bar-empty {
  flex: 1;
  font-size: 11px;
  color: var(--ink-3);
}
.p-count {
  flex-shrink: 0;
  font-size: 11px;
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
}

/* 右侧详情 */
.empty-detail {
  display: grid;
  place-items: center;
  min-height: 200px;
  color: var(--ink-3);
  font-size: 13px;
}
.detail {
  padding: 26px 28px;
}
.d-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.created {
  font-size: 12px;
  color: var(--ink-3);
}
.d-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
/* 文字链接 */
.link {
  border: none;
  background: none;
  padding: 0;
  font-size: 14px;
  color: var(--ink-2);
  cursor: pointer;
}
.link:hover {
  color: var(--ink);
  text-decoration: underline;
}
.link.danger:hover {
  color: var(--danger);
}
.sep {
  color: var(--hairline);
  font-size: 12px;
}
.d-title {
  font-size: 24px;
  font-weight: 600;
  line-height: 1.4;
  margin: 6px 0 12px;
  color: var(--ink);
  word-break: break-word;
}
.d-pills {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
}
.pill-btn {
  border: 1px solid var(--hairline);
  background: transparent;
  color: var(--ink-3);
  font-size: 12px;
  padding: 2px 12px;
  border-radius: 999px;
  cursor: pointer;
  transition:
    border-color 0.15s,
    color 0.15s,
    background 0.15s;
}
.pill-btn:hover {
  border-color: var(--ink-3);
  color: var(--ink);
}
/* 当前状态 */
.pill-btn.on {
  background: var(--ink);
  border-color: var(--ink);
  color: #fdfbf9;
  cursor: default;
}

.d-desc {
  font-size: 13px;
  line-height: 1.8;
  color: var(--ink-2);
  margin: 0 0 16px;
  /* 保留换行 */
  white-space: pre-wrap;
  word-break: break-word;
}

/* 进度块 */
.progress-block {
  display: flex;
  align-items: flex-end;
  gap: 20px;
  padding: 4px 0 18px;
}
.pct {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex-shrink: 0;
}
.pct-num {
  font-size: 34px;
  font-weight: 600;
  line-height: 1.1;
  color: #4d4744;
  font-variant-numeric: tabular-nums;
}
.pct-label {
  font-size: 11px;
  color: var(--ink-3);
}
.pct-right {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.pct-dates {
  display: flex;
  justify-content: space-between;
  /* 开始 / 截止 */
  font-size: 13px;
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}
.pct-dates .over {
  color: var(--danger);
  font-weight: 600;
}
.line {
  border: none;
  height: 1px;
  background: var(--hairline);
  margin: 0 0 14px;
}

/* 步骤 */
/* 整单完成横条 */
.all-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 6px 12px;
  margin-bottom: 14px;
  border-radius: 8px;
  background: var(--beige-soft);
  transition: background 0.15s;
}
/* 全部完成 */
.all-row.is-full {
  background: #eadfd6;
}
.all-hint {
  font-size: 12px;
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}

.steps-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 6px;
}
.steps-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
}
.steps-hint {
  font-size: 13px;
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
}
.steps-empty {
  font-size: 13px;
  color: var(--ink-3);
  margin: 0 0 16px;
}
.steps {
  list-style: none;
  margin: 0 0 16px;
  padding: 0;
}
.step {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 9px 0;
  border-bottom: 1px solid rgba(50, 50, 50, 0.05);
}
.step:last-child {
  border-bottom: none;
}
.step-text {
  font-size: 13px;
  line-height: 1.7;
  color: var(--ink);
  word-break: break-word;
  transition: color 0.15s;
}
/* 完成后样式 */
.step.done .step-text {
  color: var(--ink-3);
  text-decoration: line-through;
}
/* 完成日期 */
.step-day {
  margin-left: auto;
  flex-shrink: 0;
  padding-top: 3px;
  font-size: 11px;
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
}
.add-row {
  display: flex;
  gap: 8px;
}

/* 窄屏单列 */
@media (max-width: 1000px) {
  .body {
    grid-template-columns: 1fr;
    /* 单列时撤销行高 */
    grid-template-rows: auto;
    overflow-y: auto;
  }
  .list-col,
  .detail-col {
    overflow: visible;
  }
}

/* ── 手机：筛选胶囊与排序按钮压紧，保证一行 ── */
@media (max-width: 640px) {
  .tabs {
    gap: 6px;
  }
  .chip {
    font-size: 11px;
    padding: 3px 9px;
  }
  .sort-wrap {
    margin-left: 8px;
  }
  .sort-trigger {
    font-size: 11px;
    padding: 3px 10px;
    gap: 4px;
  }
}

/* ── 手机：详情按屏底固定，两页对齐 ── */
@media (max-width: 640px) {
  .page {
    height: auto;
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .list-col {
    /* 比事件页多 90px，让详情下移到同一高度 */
    height: calc(45vh + 60px);
    overflow-y: auto;
    padding-right: 0;
  }
  .detail-col {
    /* 详情不内部滚动，随页面整体下滑 */
    overflow: visible;
    padding-right: 0;
  }
  /* 计划卡压扁 */
  .p-card {
    padding: 9px 11px 9px 15px;
  }
}
</style>
