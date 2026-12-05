<template>
  <section class="page">
    <header class="head">
      <!-- 标题和说明竖排成一块：说明文字占第二行，
           但 head-text 的第一行仍是标题，所以外层 baseline 对齐的
           行为不变 —— 计数和按钮还停在原来那条线上 -->
      <div class="head-text">
        <div class="head-line">
          <h2 class="title">计划</h2>
          <!-- 计数只在「加载完且没出错」时显示，否则会出现 0 条的错误暗示 -->
          <span v-if="!loading && !error" class="count">共 {{ total }} 条</span>
        </div>
        <p class="sub">记录未来的计划</p>
      </div>
      <el-button type="primary" class="new-btn" @click="openCreate">新建计划</el-button>
    </header>

    <!-- 状态胶囊：本质是筛选器，值住进 URL，刷新不会丢 -->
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
    </div>

    <!-- ① 首次加载 -->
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
    <div v-else-if="!list.length" class="panel state">
      <p class="state-title">{{ statusFilter ? '这个状态下还没有计划' : '还没有计划' }}</p>
      <p class="state-tip">
        {{ statusFilter ? '换个状态看看，或者新建一个。' : '把想做成的事拆成几步。' }}
      </p>
      <el-button type="primary" @click="openCreate">新建计划</el-button>
    </div>

    <!-- ④ 主体：左列表 + 右详情 -->
    <div v-else class="body">
      <div class="list-col">
        <article
          v-for="p in list"
          :key="p.id"
          class="p-card"
          :class="{ on: p.id === selectedId }"
          @click="selectCard(p.id)"
        >
          <!-- 第一行：时间药丸 + 状态 -->
          <div class="p-top">
            <span class="p-time">{{ dateRange(p) }}</span>
            <span class="p-status" :class="p.status.toLowerCase()">
              {{ PLAN_STATUS[p.status].label }}
            </span>
          </div>

          <h3 class="p-title">{{ p.title }}</h3>

          <div class="p-foot">
            <!-- percentage 必须是整数，Math.round 兜住 -->
            <el-progress
              v-if="p.stepCount > 0"
              :percentage="percentOf(p)"
              :stroke-width="6"
              :show-text="false"
              color="#323232"
              class="p-bar"
            />
            <span v-else class="p-bar-empty">还没有步骤</span>
            <span class="p-count">{{ p.doneCount }}/{{ p.stepCount }} 步</span>
          </div>
        </article>
      </div>

      <div class="detail-col">
        <!-- 选中了但还在加载 -->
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

          <!-- 状态：点一下就切，比"打开弹窗再选"少两步 -->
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

          <!-- 进度块：左边大数字，右边开始/截止 + 进度条 -->
          <div class="progress-block">
            <div class="pct">
              <span class="pct-num">{{ percent }}%</span>
              <span class="pct-label">完成度</span>
            </div>
            <div class="pct-right">
              <div class="pct-dates">
                <span>开始 {{ fullDate(detail.startDate) }}</span>
                <!-- 逾期用陶土红：整站只有这一种"要你立刻处理"的信号 -->
                <span :class="{ over: isOverdue(detail) }">截止 {{ fullDate(detail.dueDate) }}</span>
              </div>
              <el-progress
                :percentage="percent"
                :stroke-width="8"
                :show-text="false"
                color="#323232"
              />
            </div>
          </div>

          <hr class="line" />

          <!-- 整单完成：勾上就把所有步骤一起勾上，再点一下全部撤销。
               半选（部分完成）用横杠表示，不假装"已完成"，也不空着像"没动" -->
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
            <!-- 步数从上面那排状态胶囊挪到这里：它描述的是"步骤"，
                 放在状态旁边会被读成"第四种状态" -->
            <span class="steps-hint">{{ doneCount }}/{{ detail.steps.length }} 步</span>
          </div>

          <p v-if="!detail.steps.length" class="steps-empty">还没有步骤，在下面加一个吧。</p>

          <ul v-else class="steps">
            <li v-for="s in detail.steps" :key="s.id" class="step" :class="{ done: s.isDone }">
              <!-- ★ 用 :model-value + @change 而不是 v-model：
                   v-model 会直接改 s.isDone，绕过我们的乐观更新和防连点逻辑 -->
              <el-checkbox
                :model-value="s.isDone"
                :disabled="pending.has(s.id)"
                @change="toggle(s)"
              />
              <span class="step-text">{{ s.content }}</span>
              <!-- 打勾那天：和回顾里的"本月推进"同一个口径，
                   看得到日期，才知道这一步是哪天推的 -->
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

    <!-- 新建/编辑共用同一个弹窗：传 plan 就是编辑 -->
    <PlanFormDialog v-model="dialogVisible" :plan="editing" @saved="onSaved" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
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

const route = useRoute()
const router = useRouter()

// 计划总量很小，一次全取。取 50 是接口允许的上限，
// 不翻页：左栏本来就只有一列，翻页器塞不下，也没必要
const PAGE_SIZE = 50

const list = ref<PlanItem[]>([])
const total = ref(0)
const loading = ref(false)
const error = ref<string | null>(null)

// '' 表示「全部」，其余是三个状态之一
const statusFilter = ref<'' | PlanStatus>('')

// 选中与详情分开存：selectedId 决定左边谁高亮，detail 决定右边显示什么。
// 从首页带 id 进来、那条却不在当前筛选结果里时，两者会不一致
const selectedId = ref<number | null>(null)
const detail = ref<PlanDetail | null>(null)
const detailLoading = ref(false)

const dialogVisible = ref(false)
const editing = ref<PlanDetail | null>(null)

const newStep = ref('')
const adding = ref(false)
// 正在请求中的 stepId：用来 disable 那一行，防止同一行被连点两次
const pending = ref<Set<number>>(new Set())

// ── 从 detail.steps 派生，不另存一份计数
// 这样"勾选 → 进度条 → 2/5 步"永远一致
const doneCount = computed(() => detail.value?.steps.filter((s) => s.isDone).length ?? 0)

// 整单完成的两个状态：
//   allDone  —— 有步骤且全勾上，总框实心
//   partial  —— 勾了一部分，总框显示横杠（indeterminate）
// 空计划不算完成：否则一个还没写步骤的计划会顶着"已完成"
const allDone = computed(() => {
  const steps = detail.value?.steps
  return !!steps && steps.length > 0 && steps.every((s) => s.isDone)
})
const partial = computed(() => doneCount.value > 0 && !allDone.value)

// 一次整单请求在飞的时候锁住，避免连点两下发两次事务
const completing = ref(false)

const percent = computed(() => {
  // ★ 这里的变量别叫 total，会和外层那个 total ref 同名（读代码时容易看错）
  const n = detail.value?.steps.length ?? 0
  if (n === 0) return 0
  return Math.round((doneCount.value / n) * 100)
})

// ─────────────────────────────────────────────────────────────
// 一、时间格式化
// ─────────────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0')

// ISO 字符串 → '11月29日 09:30'
// createdAt 是带时分秒的绝对时刻，new Date 出来就是本地时间，可以直接取
function createdPill(iso: string) {
  const d = new Date(iso)
  return `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

// 'YYYY-MM-DD' → '2026-11-30'；null → '未定'
// 后端给的就是'年月日'字符串，原样用即可。
// ★ 不要 new Date：'2026-11-30' 会被当成 UTC 零点，
//   在 UTC+8 是 08:00 没错，但换个负时区就会退回前一天
function fullDate(s: string | null) {
  return s ?? '未定'
}

// 卡片药丸：'2026-11-30 - 2026-12-04'
// 老数据可能只有一边有值（截止日期是后来才改成必填的），
// 缺的那头显示"未定"，不要拼出 'null - 2026-12-04'
function dateRange(p: PlanItem) {
  return `${p.startDate ?? '未定'} - ${p.dueDate ?? '未定'}`
}

// 本地日期字符串；'YYYY-MM-DD' 的字典序等于时间序，可以直接比大小
function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function isOverdue(p: PlanItem) {
  return p.status === 'DOING' && !!p.dueDate && p.dueDate < todayStr()
}

// 列表项自己没有 steps 数组，只有算好的计数
function percentOf(p: PlanItem) {
  if (p.stepCount === 0) return 0
  return Math.round((p.doneCount / p.stepCount) * 100)
}

// ─────────────────────────────────────────────────────────────
// 二、筛选（URL 是唯一真相）
// ─────────────────────────────────────────────────────────────

function readQuery() {
  // 只认三个合法值。用 includes 而不是 `in`：
  // `in` 会查原型链，传 ?status=toString 会返回 true
  const st = route.query.status
  statusFilter.value =
    typeof st === 'string' && PLAN_STATUS_LIST.includes(st as PlanStatus)
      ? (st as PlanStatus)
      : ''
}

function setStatusFilter(s: PlanStatus | null) {
  // 再点一次已选中的 = 取消筛选
  const next = statusFilter.value === (s ?? '') ? null : s
  router.push({ name: 'plans', query: next ? { status: next } : {} })
}

// ─────────────────────────────────────────────────────────────
// 三、加载
// ─────────────────────────────────────────────────────────────

async function load() {
  loading.value = true
  error.value = null
  try {
    const data = await listPlans({
      page: 1,
      size: PAGE_SIZE,
      status: statusFilter.value || undefined,
    })
    list.value = data.list
    total.value = data.total
  } catch (e) {
    const err = e as { response?: { data?: { message?: string } } }
    error.value = err.response?.data?.message ?? '加载失败，请检查后端是否在运行'
    list.value = []
    total.value = 0
  } finally {
    // ★ 必须放 finally：放 try 里的话，一抛错 loading 永远是 true
    loading.value = false
  }
  ensureSelection()
}

async function loadDetail(id: number) {
  detailLoading.value = true
  try {
    detail.value = (await getPlan(id)).plan
  } catch {
    // 拦截器已经弹过提示；这里只把右侧清空，别让上一次的详情留在屏幕上
    detail.value = null
  } finally {
    detailLoading.value = false
  }
}

// 决定右边显示哪一条：
//   ① 地址栏有 id → 就显示那一条（哪怕它不在当前筛选结果里）
//   ② 地址栏没有 id → 选中的那条还在列表里就继续用它，否则选第一条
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
  // 只改地址，剩下的交给下面监听 route.params.id 的那段：
  // 单一入口，避免"点了卡片"和"地址变了"两条路径各写一遍加载逻辑
  router.push(`/plans/${id}`)
}

// ─────────────────────────────────────────────────────────────
// 四、详情里的操作
// ─────────────────────────────────────────────────────────────

// 勾选 / 取消一步：乐观更新
async function toggle(step: PlanStepItem) {
  const p = detail.value
  if (!p) return
  if (pending.value.has(step.id)) return

  const next = !step.isDone
  step.isDone = next
  pending.value.add(step.id)

  try {
    const { plan: fresh } = await setStepDone(p.id, step.id, next)
    // 只同步状态：手快连点两行时，后回来的响应不能把另一行的勾冲掉
    p.status = fresh.status
    // 列表上的 2/5 也要跟着变，否则左边卡片还是旧数字
    syncListCounts(fresh)
  } catch {
    step.isDone = !next
  } finally {
    pending.value.delete(step.id)
  }
}

// 整单勾选 / 撤销
async function toggleAll() {
  const p = detail.value
  if (!p || completing.value) return
  completing.value = true
  const next = !allDone.value
  try {
    const { plan: fresh } = await setPlanDone(p.id, next)
    // 一次动作改了所有步骤 + 状态 + 完成日期，整份替换最省心，
    // 逐条乐观更新反而会和中途失败的状态打架
    detail.value = fresh
    const hit = list.value.find((x) => x.id === fresh.id)
    if (hit) {
      hit.status = fresh.status
      hit.doneAt = fresh.doneAt
    }
    syncListCounts(fresh)
  } catch {
    /* 拦截器已提示 */
  } finally {
    completing.value = false
  }
}

// '2026-12-04' → '12/04'：步骤行右边只放得下这么多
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
    /* 拦截器已提示 */
  }
}

async function onAddStep() {
  const p = detail.value
  const text = newStep.value.trim()
  if (!p || !text || adding.value) return

  adding.value = true
  try {
    // 后端返回完整详情：往「已完成」的计划里加步骤会把它退回「进行中」
    const { plan: fresh } = await addStep(p.id, text)
    detail.value = fresh
    syncListCounts(fresh)
    newStep.value = ''
  } catch {
    /* 拦截器已提示，输入框内容保留，用户可以直接重试 */
  } finally {
    adding.value = false
  }
}

// 把详情的状态/计数同步到左边那张卡上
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
    // 用户点了取消。★ 必须 catch：不接会冒 Uncaught (in promise)
    return
  }

  try {
    await deletePlan(p.id)
    ElMessage.success('已删除')
    selectedId.value = null
    detail.value = null
    // 先回列表地址（带上筛选条件），再刷数据
    await router.replace({ name: 'plans', query: route.query })
    await load()
  } catch {
    /* 拦截器已提示 */
  }
}

// ─────────────────────────────────────────────────────────────
// 五、新建 / 编辑
// ─────────────────────────────────────────────────────────────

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
  // 新建后回到「全部」，否则在「已完成」标签页下新建的「进行中」看不见
  if (route.query.status) {
    await router.replace({ name: 'plans' })
  }
  await load()

  if (isCreate) {
    // 新建的一定排在第一位（按创建时间倒序）。
    // 不自动选中的话，用户刚写完，右边还是别人的详情，会以为没保存成功
    const first = list.value[0]
    if (first) router.push(`/plans/${first.id}`)
    return
  }
  // 编辑保存后右侧要跟着变
  if (selectedId.value) await loadDetail(selectedId.value)
}

// ─────────────────────────────────────────────────────────────
// 六、监听
// ─────────────────────────────────────────────────────────────

// 筛选条件变了 → 重拉列表（load 里会顺带修正选中项）
watch(
  () => route.query.status,
  () => {
    readQuery()
    load()
  },
  { immediate: true },
)

// 地址上的 id 变了（点卡片、首页跳进来、浏览器后退）→ 只换右边，不重拉列表
watch(
  () => route.params.id,
  () => ensureSelection(),
)
</script>

<style scoped>
/* ── 整页：三段竖排，中间那段吃掉剩余高度 ──
   和事件页同一套：滚动只发生在列表和详情内部，页面本身不滚 */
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
/* 标题 + 说明：竖排。不写 gap，用 sub 的 margin-top 控制那一档，
   因为它比"块间距"小得多（3px），用 gap 会显得两块被分开 */
.head-text {
  display: flex;
  flex-direction: column;
}
/* 第一行：标题 + 计数，两者仍然基线对齐（和改动前完全一致） */
.head-line {
  display: flex;
  align-items: baseline;
  gap: 12px;
}
/* 一行说明：比计数再淡一档、比正文小一号 */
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
  /* 原来是 align-self: center（当时这一行只有标题一行，效果就是和标题齐）。
     现在标题下面多了一行说明，center 会把按钮压到两行之间，
     改成 flex-start 让它继续和标题那一行对齐 */
  align-self: flex-start;
}

/* ── 状态胶囊 ── */
.tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.chip {
  font-size: 12px;
  padding: 4px 14px;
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
/* 选中：深灰实底 + 米白字，和侧边栏选中项同一套语言 */
.chip.on {
  background: var(--ink);
  border-color: var(--ink);
  color: #fdfbf9;
}

/* ── 通用卡片 ── */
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

/* ── 主体：左列表 380px，右详情吃掉剩余 ── */
.body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 380px minmax(0, 1fr);
  /* ★ 行也要写死成 1fr：只写列的话，这一行的高度由内容决定，
     列表一长就把整行撑高，滚动跑到外层 .content 上，
     左边这条列反而不会自己滚（也就没有滚动条） */
  grid-template-rows: minmax(0, 1fr);
  gap: 20px;
}
/* 滚动条本身的样子在 theme.css 里统一定义，事件页共用同一套，
   这里只管"滚不滚"和给滚动条留出位置 */
.list-col {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  /* 给滚动条留位置，否则最后一张卡会被压住半个 */
  padding-right: 6px;
  /* 滚到底时最后一张卡离底边不贴死 */
  padding-bottom: 2px;
}
.detail-col {
  overflow-y: auto;
  padding-right: 6px;
}

/* ── 左侧的计划卡：和事件卡 .ev 同一套骨架 ──
   第一行时间药丸 + 状态，第二行目标，第三行进度条 + 2/5 步 */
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
/* 选中时左边那条深灰竖条：用伪元素而不是 border-left / inset 阴影 ——
   border 会让卡片宽度跟着变 3px，inset 阴影画出来是直角、盖不住圆角 */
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
/* 选中态：米色实底。双色体系里只有"整块换底色"能表达选中，改边框太弱 */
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
/* 时间药丸：和事件卡 .when 完全一致（12px / beige-soft / 1px 8px） */
.p-time {
  font-size: 12px;
  color: var(--ink-2);
  background: var(--beige-soft);
  border-radius: 999px;
  padding: 1px 8px;
  /* 等宽数字：时间变化时药丸宽度不变，整列看起来才整齐 */
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* 选中卡的底就是米色，药丸要换个更亮的底才看得见 */
.p-card.on .p-time {
  background: rgba(255, 255, 255, 0.62);
}
/* 状态：和事件卡 .tag 一样是"无边框的浅米药丸"，不再描边 */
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
/* 已完成 / 已放弃：只用明度区分，不加第二种颜色 */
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
  /* 两行截断：目标最多 25 字，一条卡最多占两行 */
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
/* 轨道颜色在 theme.css 里统一给了 --beige-soft；
   只有"选中卡"这一种情况要单独处理：它整块是米色，
   浅米轨道等于看不见，换成半透明白 */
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

/* ── 右侧详情 ── */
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
/* 用文字链接而不是按钮：这里是次要操作，两个灰字比两个带框的按钮轻 */
.link {
  border: none;
  background: none;
  padding: 0;
  font-size: 12px;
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
/* 当前状态：实底深灰，一眼看出"我现在是这个状态" */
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
  /* pre-wrap 保留用户输入的换行 */
  white-space: pre-wrap;
  word-break: break-word;
}

/* 进度块：左边大数字，右边日期 + 条 */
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
  color: var(--ink);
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
  /* 13px：11px 在这个位置上几乎读不出来，
     而"开始 / 截止"是这一页唯一告诉用户"还有多久"的信息 */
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

/* ── 步骤 ── */
/* ── 整单完成 ── */
/* 一条浅米底的横条：它是"整张单"的操作，不该和下面每一行步骤长得一样 */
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
/* 全部勾上之后底再深一点，和"部分完成"区分开 */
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
/* 勾掉之后：灰字 + 划线，一眼能看出做完了 */
.step.done .step-text {
  color: var(--ink-3);
  text-decoration: line-through;
}
/* 步骤右侧的打勾日期：靠右、顶部对齐（.step 是 flex-start） */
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

/* 窄屏：左栏堆到上面，详情在下面 */
@media (max-width: 1000px) {
  .body {
    grid-template-columns: 1fr;
    /* ★ 必须把上面那行 minmax(0, 1fr) 撤掉：
       单列时左右两栏变成上下两行，还留着一行 1fr 的话，
       列表会占满高度，详情被压成一条缝 */
    grid-template-rows: auto;
    overflow-y: auto;
  }
  .list-col,
  .detail-col {
    overflow: visible;
  }
}
</style>
