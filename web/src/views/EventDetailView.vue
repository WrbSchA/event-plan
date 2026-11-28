<template>
  <section>
    <!-- 顶部固定是"返回 + 操作"，任何时候都可用 -->
    <header class="head">
      <el-button link @click="router.push('/events')">← 返回列表</el-button>
      <div v-if="event" class="actions">
        <el-button @click="dialogVisible = true">编辑</el-button>
        <el-button type="danger" plain @click="onDelete">删除</el-button>
      </div>
    </header>

    <!-- ① loading -->
    <div v-if="loading" class="panel">
      <el-skeleton :rows="4" animated />
    </div>

    <!-- ② 不存在：和"出错"分开，因为重试也没用 -->
    <div v-else-if="notFound" class="panel state">
      <p class="state-title">这条事件不存在</p>
      <p class="state-tip">可能已经被删除，或者链接里的 id 不对。</p>
      <el-button type="primary" @click="router.push('/events')">回到列表</el-button>
    </div>

    <!-- ③ 出错 -->
    <div v-else-if="error" class="panel state">
      <p class="state-title">加载失败了</p>
      <p class="state-tip">{{ error }}</p>
      <el-button @click="load">重试</el-button>
    </div>

    <!-- ④ 正常 -->
    <article v-else-if="event" class="panel detail">
      <h1 class="detail-title">{{ event.title }}</h1>

      <div class="meta">
        <span>{{ formatDate(event.happenedAt) }}</span>
        <span v-if="event.category" class="cat">{{ event.category }}</span>
        <!-- 重要度用星号重复输出，比写"重要度：4"直观 -->
        <span class="stars">{{ '★'.repeat(event.importance) }}</span>
      </div>

      <div v-if="event.tags.length" class="tags">
        <span
          v-for="t in event.tags"
          :key="t.id"
          class="tag"
          :style="{ color: t.color, borderColor: t.color }"
        >
          {{ t.name }}
        </span>
      </div>

      <!-- 列表页截断成两行，详情页才完整显示 -->
      <p class="content">{{ event.content || '（没有正文）' }}</p>
    </article>

    <!-- 编辑复用同一个弹窗组件：把 event 传进去就自动变成编辑模式 -->
    <EventFormDialog v-model="dialogVisible" :event="event" @saved="load" />
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { deleteEvent, getEvent, type EventItem } from '@/api/events'
import EventFormDialog from '@/components/EventFormDialog.vue'

const route = useRoute()
const router = useRouter()

const event = ref<EventItem | null>(null)
const loading = ref(false)
// 单独用一个 notFound 标记，因为 404 需要完全不同的界面（不是"重试"能解决的）
const notFound = ref(false)
const error = ref<string | null>(null)

const dialogVisible = ref(false)

async function load() {
  // route.params.id 是字符串，先转数字
  const id = Number(route.params.id)
  if (!Number.isInteger(id) || id <= 0) {
    notFound.value = true
    return
  }

  loading.value = true
  error.value = null
  notFound.value = false
  try {
    event.value = (await getEvent(id)).event
  } catch (e) {
    const err = e as { response?: { status?: number; data?: { message?: string } } }
    // 404 单独处理：这是"这条不存在"，不是"网络坏了"
    if (err.response?.status === 404) {
      notFound.value = true
    } else {
      error.value = err.response?.data?.message ?? '加载失败'
    }
    event.value = null
  } finally {
    loading.value = false
  }
}

// 监听 id 变化而不是只在 onMounted 里拉：
// 这样从 /events/101 直接点另一个链接到 /events/102 时也能正确刷新
// （组件会被复用，不会重新 mounted）
watch(
  () => route.params.id,
  () => load(),
  { immediate: true },
)

async function onDelete() {
  const current = event.value
  if (!current) return

  try {
    // confirm 返回 Promise：点确定 resolve，点取消 / 按 ESC reject
    await ElMessageBox.confirm(
      `删掉「${current.title}」？删除后无法恢复。`,
      '确认删除',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    return   // 用户取消，什么都不做（这不是错误）
  }

  try {
    await deleteEvent(current.id)
    ElMessage.success('已删除')
    // 详情页的主体已经没了，留在原地只会看到一个错误页，所以主动回列表
    router.push('/events')
  } catch {
    /* 拦截器已提示 */
  }
}

function formatDate(iso: string) {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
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
}
.meta {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  color: var(--ink-3);
  margin-bottom: 16px;
}
.cat {
  background: rgba(50, 50, 50, 0.05);
  border-radius: 4px;
  padding: 1px 6px;
}
.stars {
  color: var(--danger);
  letter-spacing: 2px;
}
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 20px;
}
.tag {
  font-size: 11px;
  padding: 1px 7px;
  border: 1px solid;
  border-radius: 10px;
}
.content {
  font-size: 14px;
  line-height: 1.9;
  color: var(--ink);
  margin: 0;
  /* pre-wrap 保留用户输入的换行，否则多段正文会挤成一行 */
  white-space: pre-wrap;
  word-break: break-word;
}
</style>