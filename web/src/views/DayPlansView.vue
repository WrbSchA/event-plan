<!-- 全部日程页：按日期列出所有日程，点卡片查看/编辑 -->
<template>
  <section>
    <!-- 页头：返回 + 标题 + 总数 + 今天的日程 -->
    <header class="head">
      <!-- 返回今天 -->
      <router-link class="back" to="/" title="回到今天">←</router-link>
      <h2 class="title">全部日程</h2>
      <span v-if="!loading && !error" class="count">共 {{ total }} 张</span>
      <!-- 顶到最右 -->
      <el-button
        type="primary"
        style="margin-left: auto"
        @click="openDate(todayKey)"
      >
        今天的日程
      </el-button>
    </header>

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
    <div v-else-if="list.length === 0" class="panel state">
      <p class="state-title">还没有任何日程</p>
      <p class="state-tip">回「今天」排一张，这里就会多一个格子。</p>
      <el-button type="primary" @click="router.push('/')">回今天</el-button>
    </div>

    <!-- 卡片墙 -->
    <template v-else>
      <div class="cards">
        <article
          v-for="d in list"
          :key="d.id"
          class="card"
          @click="openDate(d.planDate)"
        >
          <div class="card-head">
            <!-- 日期 -->
            <h3 class="card-date">{{ d.planDate }}</h3>
            <!-- 今天小标 -->
            <span v-if="d.editable" class="pill">今天</span>
          </div>

          <!-- 条数 + 首末时间 -->
          <p class="card-meta">
            {{ d.itemCount }} 项
            <template v-if="d.firstStart"> · {{ d.firstStart }}–{{ d.lastEnd }}</template>
          </p>

          <div class="card-foot">
            <!-- 阻止冒泡，否则点删除会同时打开详情 -->
            <el-button link type="danger" @click.stop="onDelete(d)">删除</el-button>
          </div>
        </article>
      </div>

      <!-- 分页 -->
      <div v-if="total > size" class="pager">
        <el-pagination
          layout="prev, pager, next"
          :current-page="page"
          :page-size="size"
          :total="total"
          background
          @current-change="onPageChange"
        />
      </div>
    </template>

    <!-- 详情弹窗：今天的可编辑，其余只读 -->
    <DayPlanDialog v-model="dialogVisible" :date="activeDate" @deleted="load" @saved="load" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { deleteDayPlan, listDayPlans, type DayPlanSummary } from '@/api/dayPlans'
import DayPlanDialog from '@/components/DayPlanDialog.vue'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const auth = useAuthStore()

// 列表状态
const list = ref<DayPlanSummary[]>([])
const total = ref(0)
const page = ref(1)
const size = ref(12)
const loading = ref(false)
const error = ref<string | null>(null)

// 弹窗状态
const dialogVisible = ref(false)
const activeDate = ref('')

// 今天的日期，YYYY-MM-DD
const todayKey = computed(() => {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
})

// 打开某天的详情
function openDate(date: string) {
  activeDate.value = date
  dialogVisible.value = true
}

// 拉当前页数据
async function load() {
  loading.value = true
  error.value = null
  try {
    const res = await listDayPlans({ page: page.value, size: size.value })
    list.value = res.list
    total.value = res.total
    // 页码越界时回退一页
    if (list.value.length === 0 && page.value > 1) {
      page.value -= 1
      await load()
    }
  } catch (e) {
    const err = e as { response?: { data?: { message?: string } } }
    error.value = err.response?.data?.message ?? '加载失败，请检查后端是否在运行'
    list.value = []
  } finally {
    loading.value = false
  }
}

// 翻页
function onPageChange(p: number) {
  page.value = p
  load()
}

// 删除整张日程
async function onDelete(d: DayPlanSummary) {
  try {
    await ElMessageBox.confirm(`删除 ${d.planDate} 的整张日程？删除后不能恢复。`, '删除日程', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    })
  } catch {
    // 取消
    return
  }

  try {
    await deleteDayPlan(d.id)
    ElMessage.success('已删除')
    await load()
  } catch {
    // 拦截器已提示
  }
}

// 登录态变化时重新加载
watch(
  () => auth.user?.id,
  () => {
    if (auth.user) load()
  },
  { immediate: true }
)
</script>

<style scoped>
/* 页头 */
.head {
  display: flex;
  /* 标题与计数按文字基线对齐 */
  align-items: baseline;
  gap: 10px;
  margin-bottom: 16px;
}
/* 返回按钮 */
.back {
  /* 抵消父级 baseline 对齐 */
  align-self: center;
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.7);
  border: 1px solid var(--card-border);
  color: var(--ink-2);
  text-decoration: none;
  font-size: 16px;
  line-height: 1;
  transition:
    background 0.15s,
    color 0.15s;
}
.back:hover {
  background: var(--surface);
  color: var(--ink);
}
.title {
  font-size: 26px;
  font-weight: 600;
  margin: 0;
  color: var(--ink);
}
.count {
  font-size: 13px;
  color: var(--ink-3);
}

/* 状态面板 */
.panel {
  background: var(--surface);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  padding: 20px 24px;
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
  color: var(--ink-3);
  margin: 0 0 16px;
}

/* 卡片墙：自适应网格，最小 180px */
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 14px;
}
.card {
  background: var(--surface);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  padding: 14px 16px;
  cursor: pointer;
  transition:
    border-color 0.18s,
    box-shadow 0.22s,
    transform 0.22s;
  /* 悬停才浮起 */
  box-shadow: none;
}
.card:hover {
  border-color: var(--card-border-hover);
  box-shadow: var(--shadow-hover);
  transform: translateY(var(--raise));
}
.card:active {
  transform: translateY(0);
  box-shadow: var(--shadow-active);
}
.card-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.card-date {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
  /* 等宽数字，日期对齐 */
  font-variant-numeric: tabular-nums;
}
/* 今天小标 */
.pill {
  font-size: 11px;
  color: var(--ink);
  background: var(--beige-soft);
  border-radius: 999px;
  padding: 1px 8px;
}
/* 条数 + 首末时间 */
.card-meta {
  font-size: 12px;
  color: var(--ink-3);
  margin: 6px 0 10px;
}
/* 删除按钮靠右 */
.card-foot {
  display: flex;
  justify-content: flex-end;
}

/* 分页 */
.pager {
  display: flex;
  justify-content: center;
  margin-top: 20px;
}
</style>
