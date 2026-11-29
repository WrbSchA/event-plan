<template>
  <section>
    <header class="head">
      <!-- 返回「今天」。
           ★ 用 router-link 而不是 el-button + router.back()：
             ① 它渲染成 <a href="/">，可以中键新开、可以右键复制链接
             ② router.back() 是"回上一页"，用户从别处直接进来时
                （比如刷新、从收藏夹打开）会退到浏览器首页甚至退不出去；
                这里语义明确是"去哪里"，不是"退一步" -->
      <router-link class="back" to="/" title="回到今天">←</router-link>
      <h2 class="title">全部日程</h2>
      <span v-if="!loading && !error" class="count">共 {{ total }} 张</span>
      <!-- margin-left: auto 把按钮顶到最右，不用再套一层 flex:1 的占位 -->
      <el-button
        type="primary"
        style="margin-left: auto"
        @click="openDate(todayKey)"
      >
        今天的日程
      </el-button>
    </header>

    <div v-if="loading" class="panel">
      <el-skeleton :rows="4" animated />
    </div>

    <div v-else-if="error" class="panel state">
      <p class="state-title">加载失败了</p>
      <p class="state-tip">{{ error }}</p>
      <el-button @click="load">重试</el-button>
    </div>

    <div v-else-if="list.length === 0" class="panel state">
      <p class="state-title">还没有任何日程</p>
      <p class="state-tip">回「今天」排一张，这里就会多一个格子。</p>
      <el-button type="primary" @click="router.push('/')">回今天</el-button>
    </div>

    <template v-else>
      <div class="cards">
        <article
          v-for="d in list"
          :key="d.id"
          class="card"
          @click="openDate(d.planDate)"
        >
          <div class="card-head">
            <!-- 只显示年月日，按需求来 -->
            <h3 class="card-date">{{ d.planDate }}</h3>
            <span v-if="d.editable" class="pill">今天</span>
          </div>

          <!-- 一行小字：条数 + 首末时间。
               如果嫌多，删掉这行对功能没有任何影响 -->
          <p class="card-meta">
            {{ d.itemCount }} 项
            <template v-if="d.firstStart"> · {{ d.firstStart }}–{{ d.lastEnd }}</template>
          </p>

          <div class="card-foot">
            <!-- ★ @click.stop 必须加：
                 按钮在卡片内部，不阻止冒泡会同时触发卡片的 openDate，
                 用户点删除会先弹出详情弹窗 -->
            <el-button link type="danger" @click.stop="onDelete(d)">删除</el-button>
          </div>
        </article>
      </div>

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

    <!-- 只读弹窗：readonly 传 true，
         但弹窗内部还会看服务端返回的 editable，
         今天的表从这里打开依然可编辑（符合"今天可改"） -->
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

const list = ref<DayPlanSummary[]>([])
const total = ref(0)
const page = ref(1)
const size = ref(12)
const loading = ref(false)
const error = ref<string | null>(null)

const dialogVisible = ref(false)
const activeDate = ref('')

// 今天的 date key，用于"今天的日程"按钮
const todayKey = computed(() => {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
})

function openDate(date: string) {
  activeDate.value = date
  dialogVisible.value = true
}

async function load() {
  loading.value = true
  error.value = null
  try {
    const res = await listDayPlans({ page: page.value, size: size.value })
    list.value = res.list
    total.value = res.total
    // 删掉最后一页的最后一张后，当前页可能已经空了，
    // 这时自动退回上一页，避免用户看到"空白页 + 还有 1 页"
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

function onPageChange(p: number) {
  page.value = p
  load()
}

async function onDelete(d: DayPlanSummary) {
  try {
    await ElMessageBox.confirm(`删除 ${d.planDate} 的整张日程？删除后不能恢复。`, '删除日程', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    })
  } catch {
    // 点取消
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

// 登录态变了就重新拉（和其他页面一致）
watch(
  () => auth.user?.id,
  () => {
    if (auth.user) load()
  },
  { immediate: true }
)
</script>

<style scoped>
.head {
  display: flex;
  /* baseline 让 20px 的标题和 13px 的「共 N 张」按文字底部对齐。
     注意：加了圆形返回按钮之后，它不能用 baseline（会歪），
     所以要给它单独写 align-self: center —— 见下面的 .back */
  align-items: baseline;
  gap: 10px;
  margin-bottom: 16px;
}
/* 返回按钮：一个 28px 的浅色圆钮。
   为什么不用 el-button：Element 的按钮有固定高度和左右 padding，
   在这里会把标题行撑高、也让「←」和标题的视觉重量失衡 */
.back {
  /* ★ 抵消父级的 align-items: baseline。
     baseline 对齐时，这个圆钮的"基线"是它内部文字的基线，
     它会被往下推一截，看上去比标题低半行 */
  align-self: center;
  flex-shrink: 0;
  /* 固定尺寸 + flex 居中：让 ← 正好落在圆心 */
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  /* 半透明白：背景是粉蓝渐变，纯白会显得太亮、边缘太硬 */
  background: rgba(255, 255, 255, 0.7);
  border: 1px solid var(--card-border);
  color: var(--ink-2);
  /* <a> 默认带下划线，必须清掉 */
  text-decoration: none;
  font-size: 16px;
  /* line-height: 1 让"←"这个字形垂直居中得准；
     不写的话继承 1.5，箭头会偏上 */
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
  /* 26px / 600：和其它四个页面统一（原本 20px / 500，
     切页面时标题会突然变小） */
  font-size: 26px;
  font-weight: 600;
  margin: 0;
  color: var(--ink);
}
.count {
  font-size: 13px;
  color: var(--ink-3);
}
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

/* 卡片墙：最小 180px，宽了就多排几张，不用写媒体查询 */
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
  /* 常态不投阴影：一面墙 12 张卡，条条都浮会显得脏。
     你截图里喜欢的那种"浮起"，本来就是悬停状态 */
  box-shadow: none;
}
/* 悬停时浮起来一点：卡片可点，要给反馈 */
.card:hover {
  /* 日期卡片也是可点的，悬停同样用深蓝边框，
     和事件/计划页保持一致的手感 */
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
  /* 等宽数字：几个日期并排时位数对齐，不会"11 比 9 宽" */
  font-variant-numeric: tabular-nums;
}
.pill {
  font-size: 11px;
  color: var(--ink);
  background: var(--beige-soft);
  border-radius: 999px;
  padding: 1px 8px;
}
.card-meta {
  font-size: 12px;
  color: var(--ink-3);
  margin: 6px 0 10px;
}
.card-foot {
  display: flex;
  justify-content: flex-end;
}
.pager {
  display: flex;
  justify-content: center;
  margin-top: 20px;
}
</style>