<template>
  <section>
    <!-- 顶部固定是"返回 + 操作"，四态里都存在，所以放在状态判断外面 -->
    <header class="head">
      <el-button link @click="router.push('/plans')">← 返回列表</el-button>
      <div v-if="plan" class="actions">
        <el-button @click="dialogVisible = true">编辑</el-button>
        <el-button type="danger" plain @click="onDelete">删除</el-button>
      </div>
    </header>

    <!-- ① loading -->
    <div v-if="loading" class="panel">
      <el-skeleton :rows="5" animated />
    </div>

    <!-- ② 不存在：和"出错"分开，因为重试也没用 -->
    <div v-else-if="notFound" class="panel state">
      <p class="state-title">这个计划不存在</p>
      <p class="state-tip">可能已经被删除，或者链接里的 id 不对。</p>
      <el-button type="primary" @click="router.push('/plans')">回到列表</el-button>
    </div>

    <!-- ③ 出错 -->
    <div v-else-if="error" class="panel state">
      <p class="state-title">加载失败了</p>
      <p class="state-tip">{{ error }}</p>
      <el-button @click="load">重试</el-button>
    </div>

    <!-- ④ 正常 -->
    <div v-else-if="plan" class="panel detail">
      <h1 class="detail-title">{{ plan.title }}</h1>

      <!-- 状态胶囊：点击直接切换，比"点开下拉再选"少一次交互 -->
      <div class="status-row">
        <button
          v-for="s in PLAN_STATUS_LIST"
          :key="s"
          type="button"
          class="pill-btn"
          :class="{ on: plan.status === s }"
          :style="plan.status === s ? { color: PLAN_STATUS[s].color, background: PLAN_STATUS[s].bg } : {}"
          @click="setStatus(s)"
        >
          {{ PLAN_STATUS[s].label }}
        </button>
      </div>

      <div class="meta">
        <!-- 日期可能为空，整块用 v-if 包住 -->
        <span v-if="plan.startDate || plan.dueDate" class="dates">
          {{ plan.startDate || '未定' }} → {{ plan.dueDate || '未定' }}
        </span>
        <span v-if="isOverdue" class="overdue">已逾期</span>
        <span>{{ doneCount }}/{{ plan.steps.length }} 步</span>
      </div>

      <el-progress
        v-if="plan.steps.length"
        :percentage="percent"
        :stroke-width="8"
        :show-text="false"
        class="bar"
      />

      <p v-if="plan.description" class="desc">{{ plan.description }}</p>

      <!-- ── 步骤列表 ── -->
      <div class="steps-head">
        <span class="steps-title">步骤</span>
        <span class="steps-hint">{{ doneCount }}/{{ plan.steps.length }}</span>
      </div>

      <p v-if="plan.steps.length === 0" class="steps-empty">
        还没有步骤，在下面加一个吧。
      </p>

      <ul v-else class="steps">
        <li
          v-for="s in plan.steps"
          :key="s.id"
          class="step"
          :class="{ done: s.isDone }"
        >
          <!-- ★ 用 :model-value + @change 而不是 v-model：
               v-model 会直接改 s.isDone，绕过我们的乐观更新和防连点逻辑 -->
          <el-checkbox
            :model-value="s.isDone"
            :disabled="pending.has(s.id)"
            @change="toggle(s)"
          />
          <span class="step-text">{{ s.content }}</span>
        </li>
      </ul>

      <!-- ── 加一步 ── -->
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

    <!-- 编辑复用新建时的那个弹窗，把 plan 传进去就变成编辑模式 -->
    <PlanFormDialog v-model="dialogVisible" :plan="plan" @saved="load" />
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
  setStepDone,
  updatePlan,
  PLAN_STATUS,
  PLAN_STATUS_LIST,
  type PlanDetail,
  type PlanStatus,
  type PlanStepItem,
} from '@/api/plans'
import PlanFormDialog from '@/components/PlanFormDialog.vue'

const route = useRoute()
const router = useRouter()

const plan = ref<PlanDetail | null>(null)
const loading = ref(false)
// 404 单独一档：这是"这条不存在"，不是"网络坏了"，重试没有意义
const notFound = ref(false)
const error = ref<string | null>(null)

const dialogVisible = ref(false)
const newStep = ref('')
const adding = ref(false)
// 正在请求中的 stepId 集合：用来 disable 那一行，防止同一行被连点两次
// 用 ref<Set> 而不是普通对象，是因为模板里要 .has(id)
const pending = ref<Set<number>>(new Set())

// ── 从本地 steps 派生，不另外存一份计数
// 这样"勾选 → 进度条 → 3/5 步"三者永远一致，
// 不会出现"勾了但进度没动"这种自相矛盾的界面
const doneCount = computed(() => plan.value?.steps.filter((s) => s.isDone).length ?? 0)

const percent = computed(() => {
  const total = plan.value?.steps.length ?? 0
  if (total === 0) return 0
  // el-progress 的 percentage 必须是 0~100 的整数，Math.round 兜住
  return Math.round((doneCount.value / total) * 100)
})

// 本地日期字符串：'YYYY-MM-DD'
// 不 new Date(dueDate) 是因为 'YYYY-MM-DD' 的字典序就等于时间序，直接比更稳
function todayStr() {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const isOverdue = computed(() => {
  const p = plan.value
  return !!p && p.status === 'DOING' && !!p.dueDate && p.dueDate < todayStr()
})

async function load() {
  // route.params.id 是字符串，先转数字
  const id = Number(route.params.id)
  if (!Number.isInteger(id) || id <= 0) {
    notFound.value = true
    plan.value = null
    return
  }

  loading.value = true
  error.value = null
  notFound.value = false
  try {
    plan.value = (await getPlan(id)).plan
  } catch (e) {
    const err = e as { response?: { status?: number; data?: { message?: string } } }
    if (err.response?.status === 404) {
      notFound.value = true
    } else {
      error.value = err.response?.data?.message ?? '加载失败'
    }
    plan.value = null
  } finally {
    loading.value = false
  }
}

// ★ 监听 id 而不是只在 onMounted 里拉一次：
//   /plans/1 → /plans/2 时组件会被复用，不会重新 mounted，
//   只写 onMounted 的话第二个计划会显示第一个的数据
watch(
  () => route.params.id,
  () => load(),
  { immediate: true },
)

// ── 勾选 / 取消一步：乐观更新
async function toggle(step: PlanStepItem) {
  const p = plan.value
  if (!p) return
  // 同一行正在请求中，直接忽略（防连点）
  if (pending.value.has(step.id)) return

  const next = !step.isDone

  // ① 先改界面：复选框立刻响应，不等网络
  step.isDone = next
  pending.value.add(step.id)

  try {
    // ② 再发请求。后端会把状态联动一起算好（全部勾完 → DONE）
    const { plan: fresh } = await setStepDone(p.id, step.id, next)
    // ③ 只同步"状态"
    //   ★ 不要写 p.steps = fresh.steps：
    //     如果你手快连点了两行，先回来的那个响应会把另一行的勾冲掉，
    //     界面闪一下再回来。本地 steps 才是用户最新的意图
    p.status = fresh.status
  } catch {
    // ④ 失败回滚：界面回到点击前的样子
    step.isDone = !next
  } finally {
    pending.value.delete(step.id)
  }
}

// ── 手动切换状态
async function setStatus(s: PlanStatus) {
  const p = plan.value
  if (!p || p.status === s) return

  try {
    await updatePlan(p.id, { status: s })
    // 这里没有乐观更新：状态只有一个，改错了整页的观感都会错，
    // 等请求回来再改更稳
    p.status = s
  } catch {
    /* 拦截器已提示 */
  }
}

// ── 加一步
async function onAddStep() {
  const p = plan.value
  const text = newStep.value.trim()
  if (!p || !text || adding.value) return

  adding.value = true
  try {
    // 后端返回完整详情：因为往「已完成」的计划里加步骤会把它退回「进行中」
    const { plan: fresh } = await addStep(p.id, text)
    plan.value = fresh
    newStep.value = ''
  } catch {
    /* 拦截器已提示，输入框内容保留，用户可以直接重试 */
  } finally {
    adding.value = false
  }
}

// ── 删除
async function onDelete() {
  const p = plan.value
  if (!p) return

  try {
    // confirm 返回 Promise：点确定 resolve，点取消 / 按 ESC reject
    await ElMessageBox.confirm(
      `删掉「${p.title}」？计划下的步骤会一起消失，无法恢复。`,
      '确认删除',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    // 用户点了取消。★ 必须 catch：
    // 不接的话控制台会冒 Uncaught (in promise)，
    // 而且"取消"是正常操作，不是错误
    return
  }

  try {
    await deletePlan(p.id)
    ElMessage.success('已删除')
    // 主体已经没了，留在原地只会看到"这个计划不存在"，主动回列表
    router.push('/plans')
  } catch {
    /* 拦截器已提示 */
  }
}
</script>

<style scoped>
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}
.actions {
  display: flex;
  gap: 8px;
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
.detail {
  padding: 32px;
}
.detail-title {
  font-size: 22px;
  font-weight: 500;
  margin: 0 0 12px;
  line-height: 1.4;
  /* 长标题要能换行，不能撑破面板 */
  word-break: break-word;
}
.status-row {
  display: flex;
  gap: 8px;
  margin-bottom: 14px;
}
.pill-btn {
  /* 用 button 重置样式：默认有边框和背景，先清掉 */
  border: 1px solid var(--card-border);
  background: var(--surface);
  color: var(--ink-3);
  font-size: 12px;
  padding: 2px 12px;
  border-radius: 12px;
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s;
}
.pill-btn:hover {
  border-color: var(--beige);
  color: var(--ink);
}
/* 当前状态：颜色由 inline style 给，这里只管形状 */
.pill-btn.on {
  border-color: transparent;
  font-weight: 500;
  cursor: default;
}
.meta {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  color: var(--ink-3);
  margin-bottom: 10px;
}
.overdue {
  color: var(--danger);
}
.bar {
  margin-bottom: 16px;
}
.desc {
  font-size: 14px;
  line-height: 1.9;
  color: var(--ink);
  margin: 0 0 24px;
  /* pre-wrap 保留用户输入的换行，否则多段描述会挤成一行 */
  white-space: pre-wrap;
  word-break: break-word;
}
.steps-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--hairline);
  margin-bottom: 12px;
}
.steps-title {
  font-size: 14px;
  font-weight: 500;
}
.steps-hint {
  font-size: 12px;
  color: var(--ink-3);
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
  padding: 8px 0;
}
.step-text {
  font-size: 14px;
  line-height: 1.6;
  color: var(--ink);
  /* 长内容要能换行 */
  word-break: break-word;
  transition: color 0.15s;
}
/* ★ 勾掉之后：灰字 + 划线，一眼能看出做完了 */
.step.done .step-text {
  color: var(--ink-3);
  text-decoration: line-through;
}
.add-row {
  display: flex;
  gap: 8px;
}
</style>