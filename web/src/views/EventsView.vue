<!-- 事件页：左列表右详情，记录已发生的事 -->
<template>
  <section class="page">
    <header class="head">
      <!-- 页头：标题 + 说明 + 新建 -->
      <div class="head-text">
        <div class="head-line">
          <h2 class="title">事件</h2>
          <!-- 加载完才显示计数 -->
          <span v-if="!loading && !error" class="count">共 {{ total }} 条</span>
        </div>
        <p class="sub">记录发生过的事</p>
      </div>
      <el-button type="primary" class="new-btn" @click="openCreate">新建事件</el-button>
    </header>

    <!-- 筛选条 -->
    <div class="filters">
      <el-input
        v-model="keywordInput"
        class="f-keyword"
        placeholder="搜索标题"
        clearable
        @input="onKeywordInput"
        @clear="onKeywordClear"
      />

      <div class="chips">
        <button type="button" class="chip" :class="{ on: !tag }" @click="setTag(null)">
          全部
        </button>
        <button
          v-for="t in EVENT_TAGS"
          :key="t"
          type="button"
          class="chip"
          :class="{ on: tag === t }"
          @click="setTag(t)"
        >
          <span class="dot" :style="{ background: TAG_COLOR[t] }" />{{ t }}
        </button>
      </div>

      <!-- 定宽壳子包日期框 -->
      <div class="f-date">
        <!-- 日期直接存字符串 -->
        <el-date-picker
          :model-value="dateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          start-placeholder="开始"
          end-placeholder="结束"
          unlink-panels
          @update:model-value="onDateChange"
        />
      </div>

      <el-button v-if="hasFilter" link class="clear-btn" @click="clearFilters">
        清除筛选
      </el-button>
    </div>

    <!-- 状态一：加载中 -->
    <div v-if="loading && !list.length" class="panel state">
      <el-skeleton :rows="6" animated />
    </div>

    <!-- 状态二：加载失败 -->
    <div v-else-if="error" class="panel state">
      <p class="state-title">加载失败了</p>
      <p class="state-tip">{{ error }}</p>
      <el-button @click="load">重试</el-button>
    </div>

    <!-- 状态三：空状态 -->
    <div v-else-if="!list.length" class="panel state">
      <p class="state-title">{{ hasFilter ? '没有符合条件的事件' : '还没有记录' }}</p>
      <p class="state-tip">
        {{ hasFilter ? '试试放宽条件，或清除筛选。' : '记下第一件值得记住的事。' }}
      </p>
      <el-button v-if="hasFilter" @click="clearFilters">清除筛选</el-button>
      <el-button v-else type="primary" @click="openCreate">新建第一条</el-button>
    </div>

    <!-- 主体：左列表 + 右详情 -->
    <div v-else class="body">
      <!-- 左：列表滚动区 -->
      <div ref="listEl" class="list-col" @scroll.passive="onScroll">
        <article
          v-for="item in list"
          :key="item.id"
          class="ev"
          :class="{ on: item.id === selectedId }"
          @click="select(item)"
        >
          <!-- 时间 + 心情 -->
          <div class="ev-top">
            <span class="when">{{ formatWhen(item) }}</span>
            <span class="mood" :title="item.mood">{{ moodFace(item.mood) }}</span>
          </div>

          <!-- 标题，命中高亮 -->
          <h3 class="ev-title">
            <span
              v-for="(seg, i) in highlight(item.title)"
              :key="i"
              :class="{ hl: seg.hit }"
            >{{ seg.t }}</span>
          </h3>

          <!-- 地点 -->
          <p class="ev-loc">{{ item.location }}</p>

          <!-- 标签 -->
          <span class="tag">
            <span class="dot" :style="{ background: TAG_COLOR[item.tag] }" />{{ item.tag }}
          </span>
        </article>

        <p v-if="loadingMore" class="list-tip">加载中…</p>
        <p v-else-if="list.length >= total" class="list-tip">— 已经到底了 —</p>
      </div>

      <!-- 右：详情 -->
      <div class="detail-col">
        <div v-if="!detail" class="panel state">
          <p class="state-title">还没有选中事件</p>
          <p class="state-tip">从左边点一条，这里会显示它的全部信息。</p>
        </div>

        <div v-else class="panel detail">
          <!-- 创建时间 -->
          <p class="created">创建于 {{ formatCreated(detail.createdAt) }}</p>

          <h3 class="d-title">{{ detail.title }}</h3>

          <div class="d-tags">
            <span class="tag">
              <span class="dot" :style="{ background: TAG_COLOR[detail.tag] }" />{{ detail.tag }}
            </span>
          </div>

          <hr class="line" />

          <dl class="meta">
            <div class="meta-row">
              <dt>发生时间</dt>
              <dd>{{ formatWhen(detail) }}</dd>
            </div>
            <div class="meta-row">
              <dt>发生地点</dt>
              <dd>{{ detail.location }}</dd>
            </div>
            <div class="meta-row">
              <dt>重要度</dt>
              <dd class="stars">
                <!-- 实心 / 空心表示点亮 -->
                <span
                  v-for="n in 5"
                  :key="n"
                  class="star"
                  :class="{ on: n <= detail.importance }"
                >{{ n <= detail.importance ? '★' : '☆' }}</span>
              </dd>
            </div>
            <div class="meta-row">
              <dt>心情</dt>
              <dd class="mood-line">
                <span class="mood">{{ moodFace(detail.mood) }}</span>{{ detail.mood }}
              </dd>
            </div>
          </dl>

          <!-- 没有详情就不渲染 -->
          <template v-if="detail.content">
            <hr class="line" />
            <p class="d-label">详情</p>
            <p class="d-content">{{ detail.content }}</p>
          </template>

          <div class="actions">
            <el-button @click="openEdit">编辑</el-button>
            <el-button @click="onDelete">删除</el-button>
          </div>
        </div>
      </div>
    </div>

    <EventFormDialog v-model="dialogVisible" :event="editing" @saved="onSaved" />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import {
  deleteEvent,
  getEvent,
  listEvents,
  type EventItem,
  type ListEventsQuery,
} from '@/api/events'
import EventFormDialog from '@/components/EventFormDialog.vue'
import {
  EVENT_TAGS,
  TAG_COLOR,
  formatCreated,
  formatWhen,
  moodFace,
  type EventTag,
} from '@/constants/event'
import { usePageCache } from '@/stores/pageCache'

const route = useRoute()
const router = useRouter()

// 每页 12 条
const PAGE_SIZE = 12

// 列表状态
const list = ref<EventItem[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)      // 首屏加载（控制骨架屏）
const loadingMore = ref(false)  // 追加下一页
const error = ref<string | null>(null)

// 选中与详情分开存
const selectedId = ref<number | null>(null)
const detail = ref<EventItem | null>(null)

// 弹窗
const dialogVisible = ref(false)
const editing = ref<EventItem | null>(null)

// 筛选状态，从 URL 派生
const keyword = ref('')
const tag = ref<EventTag | null>(null)
const dateRange = ref<[string, string] | null>(null)

// 输入框防抖缓冲值
const keywordInput = ref('')
let keywordTimer: ReturnType<typeof setTimeout> | undefined
let keywordAt = 0

const listEl = ref<HTMLElement>()

const hasFilter = computed(() =>
  Boolean(keyword.value || tag.value || dateRange.value),
)

// URL 与筛选状态

function readQuery() {
  keyword.value = typeof route.query.keyword === 'string' ? route.query.keyword : ''
  // 值不同才回填输入框
  if (keyword.value !== keywordInput.value) keywordInput.value = keyword.value

  const t = route.query.tag
  tag.value = EVENT_TAGS.includes(t as EventTag) ? (t as EventTag) : null

  const from = route.query.from
  const to = route.query.to
  dateRange.value =
    typeof from === 'string' && typeof to === 'string' && from && to ? [from, to] : null
}

// 当前筛选条件，用来判断缓存是否还对得上
function filterKey() {
  return [
    keyword.value,
    tag.value ?? '',
    dateRange.value?.[0] ?? '',
    dateRange.value?.[1] ?? '',
  ].join('|')
}

// 列表缓存
const CACHE_KEY = 'events'
type EventsCache = {
  key: string
  list: EventItem[]
  total: number
  page: number
  selectedId: number | null
  detail: EventItem | null
}

const pageCache = usePageCache()
// 有缓存时，下一次刷新不显示骨架屏
let silent = false
// 只在首次进入时尝试恢复
let restored = false

// 用缓存垫上：筛选条件不一致就不用
function restoreCache() {
  const c = pageCache.get<EventsCache>(CACHE_KEY)
  if (!c || c.key !== filterKey()) return
  list.value = c.list
  total.value = c.total
  page.value = c.page
  selectedId.value = c.selectedId
  detail.value = c.detail
  silent = true
}

// 写入缓存
function saveCache() {
  pageCache.set(CACHE_KEY, {
    key: filterKey(),
    list: list.value,
    total: total.value,
    page: page.value,
    selectedId: selectedId.value,
    detail: detail.value,
  })
}

// 判断 query 是否等价
function sameQuery(next: Record<string, string>, cur: Record<string, unknown>) {
  const a = Object.keys(next).sort()
  const b = Object.keys(cur)
    .filter((k) => typeof cur[k] === 'string' && cur[k])
    .sort()
  if (a.length !== b.length) return false
  return a.every((k, i) => k === b[i] && next[k] === cur[k])
}

function applyFilters(
  patch: Record<string, string | number | null | undefined>,
  opts: { replace?: boolean } = {},
) {
  // 复制当前 query
  const next: Record<string, string> = {}
  for (const [k, v] of Object.entries(route.query)) {
    if (typeof v === 'string' && v) next[k] = v
  }
  // 覆盖本次变化
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === undefined || v === '') delete next[k]
    else next[k] = String(v)
  }
  // 条件没变就不跳转
  if (sameQuery(next, route.query)) return

  // 换筛选时去掉 id
  const target = { name: 'events', query: next }
  if (opts.replace) router.replace(target)
  else router.push(target)
}

function setTag(t: EventTag | null) {
  // 再点一次取消筛选
  applyFilters({ tag: tag.value === t ? null : t })
}

function onKeywordInput() {
  clearTimeout(keywordTimer)
  keywordTimer = setTimeout(() => {
    const now = Date.now()
    // 1.2 秒内算同一次搜索
    const ongoing = now - keywordAt < 1200
    keywordAt = now
    applyFilters({ keyword: keywordInput.value.trim() }, { replace: ongoing })
  }, 300)
}

function onKeywordClear() {
  clearTimeout(keywordTimer)
  keywordAt = 0
  applyFilters({ keyword: null })
}

function onDateChange(v: [string, string] | null) {
  if (!v || !v[0] || !v[1]) {
    applyFilters({ from: null, to: null })
    return
  }
  // 日期原样写进 URL
  applyFilters({ from: v[0], to: v[1] })
}

function clearFilters() {
  router.push({ name: 'events' })
}

// 加载

function buildQuery(p: number): ListEventsQuery {
  return {
    page: p,
    size: PAGE_SIZE,
    // 空值传 undefined
    keyword: keyword.value || undefined,
    tag: tag.value ?? undefined,
    from: dateRange.value?.[0],
    to: dateRange.value?.[1],
  }
}

async function load() {
  // 有缓存时静默刷新，不闪骨架屏
  const quiet = silent
  silent = false
  if (!quiet) {
    loading.value = true
    error.value = null
  }
  try {
    const data = await listEvents(buildQuery(1))
    list.value = data.list
    total.value = data.total
    page.value = 1
    await pickSelection()
    error.value = null
    saveCache()
  } catch (e) {
    // 静默刷新失败时保留旧数据
    if (!quiet) {
      const err = e as { response?: { data?: { message?: string } } }
      error.value = err.response?.data?.message ?? '加载失败，请检查后端是否在运行'
      list.value = []
      total.value = 0
      detail.value = null
      selectedId.value = null
    }
  } finally {
    // 结束加载
    loading.value = false
  }
  await nextTick()
  maybeFill()
}

// 追加下一页
async function loadMore() {
  if (loadingMore.value || loading.value) return
  if (list.value.length >= total.value) return

  loadingMore.value = true
  try {
    const next = page.value + 1
    const data = await listEvents(buildQuery(next))
    // 展开追加，避免重建
    list.value.push(...data.list)
    total.value = data.total
    page.value = next

    // 空页把总数对齐
    if (data.list.length === 0) total.value = list.value.length
    saveCache()
  } catch {
    // 保留已有数据
  } finally {
    loadingMore.value = false
  }
  await nextTick()
  maybeFill()
}

// 内容不满一屏时主动加载
function maybeFill() {
  const el = listEl.value
  if (!el) return
  if (list.value.length >= total.value) return
  if (el.scrollHeight <= el.clientHeight + 8) loadMore()
}

function onScroll() {
  const el = listEl.value
  if (!el) return
  // 距底部 120px 预加载
  if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) loadMore()
}

// 选中

function selectLocal(item: EventItem) {
  selectedId.value = item.id
  detail.value = item
}

// 决定进来选中哪条
async function pickSelection() {
  const raw = route.params.id
  const wanted = typeof raw === 'string' ? Number(raw) : NaN

  if (Number.isInteger(wanted) && wanted > 0) {
    const hit = list.value.find((x) => x.id === wanted)
    if (hit) {
      selectLocal(hit)
      return
    }
    try {
      const { event } = await getEvent(wanted)
      // 只填右侧，不动列表
      selectedId.value = event.id
      detail.value = event
      return
    } catch {
      // 静默退回第一条
    }
  }

  const first = list.value[0] ?? null
  selectedId.value = first?.id ?? null
  detail.value = first
}

function select(item: EventItem) {
  selectLocal(item)
  // 已在地址上就不跳
  if (String(route.params.id) === String(item.id)) return
  // replace 不堆历史
  router.replace({ name: 'events', params: { id: String(item.id) }, query: route.query })
  saveCache()
}

// 新建 / 编辑 / 删除

function openCreate() {
  editing.value = null
  dialogVisible.value = true
}

function openEdit() {
  editing.value = detail.value
  dialogVisible.value = true
}

async function onSaved(ev: EventItem) {
  // 保存后重拉并选中
  await router.replace({ name: 'events', params: { id: String(ev.id) }, query: route.query })
  await load()
}

async function onDelete() {
  const cur = detail.value
  if (!cur) return

  try {
    // 取消要 catch
    await ElMessageBox.confirm(`删除「${cur.title}」？`, '删除事件', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }

  try {
    await deleteEvent(cur.id)
  } catch {
    return // 拦截器已提示
  }

  // 本地移除这一条
  const idx = list.value.findIndex((x) => x.id === cur.id)
  if (idx >= 0) list.value.splice(idx, 1)
  total.value = Math.max(0, total.value - 1)

  // 选相邻一条
  const next = list.value[idx] ?? list.value[idx - 1] ?? null
  if (next) {
    selectLocal(next)
    router.replace({ name: 'events', params: { id: String(next.id) }, query: route.query })
  } else {
    selectedId.value = null
    detail.value = null
    router.replace({ name: 'events', query: route.query })
    // 补拉一页
    if (total.value > 0) await load()
  }
}

// 搜索高亮

// 按关键词切段高亮
function highlight(text: string) {
  const kw = keyword.value.trim()
  if (!kw) return [{ t: text, hit: false }]

  const out: { t: string; hit: boolean }[] = []
  const lower = text.toLowerCase()
  const k = kw.toLowerCase()
  let i = 0
  while (i < text.length) {
    const idx = lower.indexOf(k, i)
    if (idx < 0) {
      out.push({ t: text.slice(i), hit: false })
      break
    }
    if (idx > i) out.push({ t: text.slice(i, idx), hit: false })
    out.push({ t: text.slice(idx, idx + k.length), hit: true })
    i = idx + k.length
  }
  return out
}

// 监听

// 筛选变化重拉第一页
watch(
  () => [
    route.query.keyword,
    route.query.tag,
    route.query.from,
    route.query.to,
  ],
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

// 地址 id 变化只切选中
watch(
  () => route.params.id,
  (id) => {
    const n = typeof id === 'string' ? Number(id) : NaN
    if (!Number.isInteger(n) || n <= 0) return
    if (selectedId.value === n) return
    const hit = list.value.find((x) => x.id === n)
    if (hit) selectLocal(hit)
    else pickSelection()
  },
)

onUnmounted(() => clearTimeout(keywordTimer))
</script>

<style scoped>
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

/* 筛选条 */
.filters {
  display: flex;
  align-items: center;
  /* 最小间距 */
  gap: 16px;
  flex-wrap: wrap;
  /* 两端对齐 */
  justify-content: space-between;
  padding: 10px 14px;
  background: var(--surface);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  flex-shrink: 0;
}
.f-keyword {
  /* 搜索框宽度 */
  flex: 0 1 240px;
  min-width: 130px;
}
/* 定宽壳子 */
.f-date {
  /* 日期框宽度 */
  flex: 0 1 260px;
  min-width: 0;
}
/* 覆盖 Element 日期宽度 */
.f-date :deep(.el-date-editor) {
  width: 100%;
  /* 必须 border-box */
  box-sizing: border-box;
  /* 清掉默认 min-width */
  min-width: 0;
}
.f-date :deep(.el-range-input) {
  /* 和 chip 同字号 */
  font-size: 12px;
}
.f-date :deep(.el-range-separator) {
  /* 压缩分隔符宽度 */
  padding: 0 4px;
  font-size: 12px;
}
.f-date :deep(.el-range-editor) {
  /* 缩小内边距 */
  padding: 0 8px;
}
.clear-btn {
  /* 自动靠右 */
  font-size: 12px;
  color: var(--ink-2);
}

/* chip 通用样式 */
.chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  /* 中间组占满整行 */
  flex: 1 1 auto;
  justify-content: center;
  min-width: 0;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  /* 左右内边距 */
  padding: 3px 10px;
  font-size: 12px;
  color: var(--ink-2);
  background: transparent;
  border: 1px solid var(--hairline);
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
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
.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  background: var(--ink-3);
}
.chip.on .dot {
  background: #fdfbf9 !important;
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
.list-col {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  /* 给滚动条留位置 */
  padding-right: 6px;
}
.detail-col {
  overflow-y: auto;
  padding-right: 6px;
}

/* 事件卡 */
.ev {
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
.ev::before {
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
.ev:hover {
  border-color: var(--ink-3);
}
.ev.on {
  background: var(--beige);
  border-color: var(--beige);
}
.ev.on::before {
  background: var(--ink);
}

.ev-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}
/* 发生时间药丸 */
.when {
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
.ev.on .when {
  background: rgba(255, 255, 255, 0.62);
}

/* 心情圆圈 */
.mood {
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--surface);
  border: 1px solid var(--hairline);
  font-family: ui-monospace, Consolas, 'Courier New', monospace;
  font-size: 11px;
  letter-spacing: -0.3px;
  color: var(--ink-2);
}
.ev.on .mood {
  background: rgba(255, 255, 255, 0.62);
}

.ev-title {
  margin: 0 0 6px;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--ink);
  /* 两行截断 */
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
/* 搜索命中高亮 */
.hl {
  background: var(--beige);
  border-radius: 2px;
  padding: 0 1px;
}
.ev.on .hl {
  background: rgba(255, 255, 255, 0.75);
}

.ev-loc {
  margin: 0 0 8px;
  font-size: 12px;
  color: var(--ink-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 1px 8px;
  font-size: 11px;
  color: var(--ink-2);
  background: var(--beige-soft);
  border-radius: 999px;
}
.ev.on .tag {
  background: rgba(255, 255, 255, 0.62);
}

.list-tip {
  margin: 4px 0 8px;
  text-align: center;
  font-size: 12px;
  color: var(--ink-3);
}

/* 右侧详情 */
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
  color: var(--ink);
}
.state-tip {
  font-size: 13px;
  color: var(--ink-3);
  margin: 0 0 16px;
}
.detail {
  padding: 28px 30px;
}
.created {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
}
.d-title {
  margin: 0 0 12px;
  font-size: 24px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--ink);
  word-break: break-word;
}
.d-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.line {
  border: none;
  border-top: 1px solid var(--hairline);
  margin: 18px 0;
}
.meta {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
/* 左标签右值 */
.meta-row {
  display: grid;
  grid-template-columns: 84px minmax(0, 1fr);
  gap: 12px;
  font-size: 13px;
  line-height: 1.6;
}
.meta-row dt {
  color: var(--ink-3);
}
.meta-row dd {
  margin: 0;
  color: var(--ink);
  word-break: break-word;
}
/* 提高选择器权重 */
.meta-row dd.stars {
  /* 星距 */
  letter-spacing: 3px;
  font-size: 14px;
  color: #cbbfb5;
}
.star.on {
  color: #a99584;
}
.mood-line {
  display: flex;
  align-items: center;
  gap: 8px;
}
.d-label {
  margin: 0 0 8px;
  font-size: 12px;
  color: var(--ink-3);
}
.d-content {
  margin: 0;
  font-size: 13px;
  line-height: 1.8;
  color: var(--ink-2);
  /* 保留换行 */
  white-space: pre-wrap;
  word-break: break-word;
}
.actions {
  display: flex;
  gap: 8px;
  margin-top: 24px;
}

/* 窄屏单列 */
@media (max-width: 1100px) {
  .page {
    height: auto;
  }
  .body {
    grid-template-columns: 1fr;
    /* 撤销行高限制 */
    grid-template-rows: auto;
  }
  .list-col {
    /* 列表高度上限 */
    max-height: 46vh;
  }
  .detail-col {
    overflow: visible;
  }
}

/* ── 手机：搜索框与时间药丸缩小 ── */
@media (max-width: 640px) {
  .f-keyword {
    flex: 0 1 168px;
  }
  .f-keyword :deep(.el-input__wrapper) {
    min-height: 30px;
    padding: 0 10px;
  }
  /* 16px 是 iOS 不自动放大的下限 */
  .f-keyword :deep(.el-input__inner) {
    font-size: 16px;
  }
  .when {
    font-size: 11px;
    padding: 1px 7px;
  }
}

/* ── 手机：卡片压扁，标签并到标题行 ── */
@media (max-width: 640px) {
  .ev {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas:
      "top top"
      "title tag";
    gap: 2px 8px;
    padding: 9px 11px 9px 15px;
  }
  .ev-top {
    grid-area: top;
    margin-bottom: 2px;
  }
  .ev-title {
    grid-area: title;
    margin: 0;
    font-size: 14px;
  }
  /* 地点不显示 */
  .ev-loc {
    display: none;
  }
  /* 标签挪到标题右边 */
  .ev .tag {
    grid-area: tag;
    align-self: center;
  }
}

/* ── 手机：筛选条压扁，搜索与日期同行 ── */
@media (max-width: 640px) {
  .filters {
    padding: 8px 10px;
    gap: 8px;
  }
  /* 搜索框和日期框各占一半，排第一行 */
  .f-keyword {
    order: 1;
    flex: 1 1 0;
    min-width: 0;
  }
  .f-keyword :deep(.el-input__wrapper) {
    min-height: 30px;
    padding: 0 8px;
  }
  .f-date {
    order: 2;
    flex: 1 1 0;
    min-width: 0;
  }
  .f-date :deep(.el-range-editor) {
    min-height: 30px;
  }
  /* 标签胶囊换到第二行 */
  .chips {
    order: 3;
    flex: 0 0 100%;
    gap: 5px;
  }
  .chip {
    padding: 3px 10px;
    font-size: 11px;
  }
  .clear-btn {
    order: 4;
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
    /* 列表固定 45vh，超出自己滚 */
    height: 45vh;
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
