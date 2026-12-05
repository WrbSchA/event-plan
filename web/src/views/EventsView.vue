<template>
  <section class="page">
    <header class="head">
      <!-- 标题和说明竖排成一块：说明文字占第二行，
           但 head-text 的第一行仍是标题，所以外层 baseline 对齐的
           行为不变 —— 计数和按钮还停在原来那条线上 -->
      <div class="head-text">
        <div class="head-line">
          <h2 class="title">事件</h2>
          <!-- 计数只在「加载完且没出错」时显示，否则会出现 0 条的错误暗示 -->
          <span v-if="!loading && !error" class="count">共 {{ total }} 条</span>
        </div>
        <p class="sub">记录发生过的事</p>
      </div>
      <el-button type="primary" class="new-btn" @click="openCreate">新建事件</el-button>
    </header>

    <!-- ── 筛选条：一行排布 —— 搜索 / 标签 chip / 日期范围 / 清除
         顺序就是 DOM 顺序，所以要一行就得按这个顺序写；
         标签夹在中间，两头的控件才是"固定宽度"的锚点 -->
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

      <!-- 外面套一层定宽 div：直接给 el-date-picker 写 width 会和
           Element 自己的 .el-date-editor.el-input__wrapper 打权重官司，
           套一层壳子最省事，壳子宽度说了算 -->
      <div class="f-date">
        <!-- value-format 让 v-model 直接是 'YYYY-MM-DD' 字符串，
             不产生 Date，也就没有时区把日期挪一天的问题 -->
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

    <!-- ① 首次加载：骨架屏。有数据之后的翻页只用列表底部的小提示，
         否则滚到底就整块变骨架屏，看着像页面崩了 -->
    <div v-if="loading && !list.length" class="panel state">
      <el-skeleton :rows="6" animated />
    </div>

    <!-- ② 出错 -->
    <div v-else-if="error" class="panel state">
      <p class="state-title">加载失败了</p>
      <p class="state-tip">{{ error }}</p>
      <el-button @click="load">重试</el-button>
    </div>

    <!-- ③ 空态分两种：真没有 / 筛没了。
         混在一起的话，用户筛空了会以为"我的数据都没了" -->
    <div v-else-if="!list.length" class="panel state">
      <p class="state-title">{{ hasFilter ? '没有符合条件的事件' : '还没有记录' }}</p>
      <p class="state-tip">
        {{ hasFilter ? '试试放宽条件，或清除筛选。' : '记下第一件值得记住的事。' }}
      </p>
      <el-button v-if="hasFilter" @click="clearFilters">清除筛选</el-button>
      <el-button v-else type="primary" @click="openCreate">新建第一条</el-button>
    </div>

    <!-- ④ 主从布局：左列表 + 右详情 -->
    <div v-else class="body">
      <!-- 左：滚动容器。★ 滚动只发生在这一列里，
           这样右侧详情不会跟着滚走 -->
      <div ref="listEl" class="list-col" @scroll.passive="onScroll">
        <article
          v-for="item in list"
          :key="item.id"
          class="ev"
          :class="{ on: item.id === selectedId }"
          @click="select(item)"
        >
          <!-- 第一行：发生时间 + 心情 -->
          <div class="ev-top">
            <span class="when">{{ formatWhen(item) }}</span>
            <span class="mood" :title="item.mood">{{ moodFace(item.mood) }}</span>
          </div>

          <!-- 第二行：发生事件（搜索命中处高亮） -->
          <h3 class="ev-title">
            <span
              v-for="(seg, i) in highlight(item.title)"
              :key="i"
              :class="{ hl: seg.hit }"
            >{{ seg.t }}</span>
          </h3>

          <!-- 第三行：发生地点 -->
          <p class="ev-loc">{{ item.location }}</p>

          <!-- 第四行：标签 -->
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
          <!-- 创建时间：小字放在最上面，它是最不重要的信息 -->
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
                <!-- ★ 实心 / ☆ 空心：用字符本身区分"点亮"，不靠颜色深浅。
                     之前用同一种 ★ 配浅色，浅色和米色底几乎分不出来，
                     看着像"五颗都选了但后两颗褪色了" -->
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

          <!-- 详情为空时整块不渲染：留一个空的"详情"标题只是噪音 -->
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

const route = useRoute()
const router = useRouter()

// 每页 12 条：滚动加载一屏大约 6 条，12 条能保证"滚一次就补上"，
// 又不会一次拉太多导致首屏慢
const PAGE_SIZE = 12

// ── 列表状态
const list = ref<EventItem[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)      // 首屏加载（控制骨架屏）
const loadingMore = ref(false)  // 追加下一页
const error = ref<string | null>(null)

// ── 选中与详情
// 两个 ref 是有意分开的：
//   selectedId 决定左边哪张卡高亮
//   detail 决定右边显示什么
// 大多数时候两者一致，但"从首页带 id 进来、那条却不在当前页"时，
// detail 会有值而 selectedId 对应的卡片根本不在列表里
const selectedId = ref<number | null>(null)
const detail = ref<EventItem | null>(null)

// ── 弹窗
const dialogVisible = ref(false)
const editing = ref<EventItem | null>(null)

// ── 筛选状态：全部从 URL 派生（URL 是唯一真相）
const keyword = ref('')
const tag = ref<EventTag | null>(null)
const dateRange = ref<[string, string] | null>(null)

// 输入框自己的缓冲值：敲字时先变它，防抖后才写回 URL。
// 直接用 keyword 绑输入框会和"URL 回填"打架，光标会往末尾跳
const keywordInput = ref('')
let keywordTimer: ReturnType<typeof setTimeout> | undefined
let keywordAt = 0

const listEl = ref<HTMLElement>()

const hasFilter = computed(() =>
  Boolean(keyword.value || tag.value || dateRange.value),
)

// ─────────────────────────────────────────────────────────────
// 一、URL ⇄ 筛选状态
// ─────────────────────────────────────────────────────────────

function readQuery() {
  keyword.value = typeof route.query.keyword === 'string' ? route.query.keyword : ''
  // ★ 只在"和输入框不一致"时回填。
  //   无条件回填的后果：用户正在打字，任何一个原因触发了 readQuery，
  //   输入框就被重置成 URL 里那个旧值
  if (keyword.value !== keywordInput.value) keywordInput.value = keyword.value

  const t = route.query.tag
  tag.value = EVENT_TAGS.includes(t as EventTag) ? (t as EventTag) : null

  const from = route.query.from
  const to = route.query.to
  dateRange.value =
    typeof from === 'string' && typeof to === 'string' && from && to ? [from, to] : null
}

// 两个 query 是否等价：只比非空的字符串值，忽略参数顺序。
// 用来挡住"选了同一个标签又点一次"这种空跳转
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
  // 1. 先复制当前 query，否则"改一个条件"会把其它条件全清掉
  const next: Record<string, string> = {}
  for (const [k, v] of Object.entries(route.query)) {
    if (typeof v === 'string' && v) next[k] = v
  }
  // 2. 覆盖本次变化。★ undefined 要一起判：
  //    el-select 点小叉清空时回传的是 undefined 而不是 null
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === undefined || v === '') delete next[k]
    else next[k] = String(v)
  }
  // 3. 条件没变就不动历史，避免重复条目
  if (sameQuery(next, route.query)) return

  // 4. 换筛选条件时，地址栏上的 /events/:id 要一起去掉：
  //    新旧筛选下"当前这条"可能根本不在结果里，留在地址上会让人困惑
  const target = { name: 'events', query: next }
  if (opts.replace) router.replace(target)
  else router.push(target)
}

function setTag(t: EventTag | null) {
  // 再点一次已选中的标签 = 取消筛选
  applyFilters({ tag: tag.value === t ? null : t })
}

function onKeywordInput() {
  clearTimeout(keywordTimer)
  keywordTimer = setTimeout(() => {
    const now = Date.now()
    // 1.2 秒内又改了搜索词 → 还算同一次搜索，用 replace 覆盖当前那条历史，
    // 否则每停一下就打出一条历史记录，后退键要按十几次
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
  // 日期已经是 'YYYY-MM-DD'，原样写进 URL。
  // 以前要手动把结束日推到 23:59:59，现在日期不带时分，那一步彻底不需要了
  applyFilters({ from: v[0], to: v[1] })
}

function clearFilters() {
  router.push({ name: 'events' })
}

// ─────────────────────────────────────────────────────────────
// 二、加载
// ─────────────────────────────────────────────────────────────

function buildQuery(p: number): ListEventsQuery {
  return {
    page: p,
    size: PAGE_SIZE,
    // 空值一律传 undefined —— axios 会自动丢掉，
    // 传 '' 会变成 ?keyword=，虽然后端洗得掉，但没必要让它多干这活
    keyword: keyword.value || undefined,
    tag: tag.value ?? undefined,
    from: dateRange.value?.[0],
    to: dateRange.value?.[1],
  }
}

async function load() {
  loading.value = true
  error.value = null
  try {
    const data = await listEvents(buildQuery(1))
    list.value = data.list
    total.value = data.total
    page.value = 1
    await pickSelection()
  } catch (e) {
    // 拦截器已经弹过 toast，这里只负责把页面切到错误态
    const err = e as { response?: { data?: { message?: string } } }
    error.value = err.response?.data?.message ?? '加载失败，请检查后端是否在运行'
    list.value = []
    total.value = 0
    detail.value = null
    selectedId.value = null
  } finally {
    // ★ 必须放 finally：放 try 里的话，一抛错 loading 永远是 true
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
    // ★ push 展开而不是 list.value = [...]：
    //   整体替换会让所有卡片重新创建，滚动位置和动画都会跳
    list.value.push(...data.list)
    total.value = data.total
    page.value = next

    // 兜底：后端说"还有 N 条"但这一页返回 0 条（数据刚好被删掉了），
    // 就把总数对齐到实际长度。不对齐的话 maybeFill 会一直认为
    // "还没填满一屏"，然后无限发请求
    if (data.list.length === 0) total.value = list.value.length
  } catch {
    // 拦截器已提示，保留已有数据，用户可以再滚一次重试
  } finally {
    loadingMore.value = false
  }
  await nextTick()
  maybeFill()
}

// 内容还没填满一屏时，滚动事件永远不会触发，
// 于是"还有更多"永远加载不出来。这里主动补一次
function maybeFill() {
  const el = listEl.value
  if (!el) return
  if (list.value.length >= total.value) return
  if (el.scrollHeight <= el.clientHeight + 8) loadMore()
}

function onScroll() {
  const el = listEl.value
  if (!el) return
  // 距底部 120px 就开始加载，用户滚到底时数据一般已经到了
  if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) loadMore()
}

// ─────────────────────────────────────────────────────────────
// 三、选中
// ─────────────────────────────────────────────────────────────

function selectLocal(item: EventItem) {
  selectedId.value = item.id
  detail.value = item
}

// 决定"进来时选中哪一条"：
//   ① 地址上有 /events/:id 且这条在当前列表里 → 选它
//   ② 地址上有 id 但不在当前页（比如从首页点进来一条很老的）→ 单独拉这一条
//   ③ 都没有 → 默认选第一条（这就是"事件页默认选中第一条"）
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
      // 只填右侧，不动左边列表：它可能在第 3 页，硬塞进来会破坏排序
      selectedId.value = event.id
      detail.value = event
      return
    } catch {
      // 不存在 / 不属于当前用户：静默退回第一条
    }
  }

  const first = list.value[0] ?? null
  selectedId.value = first?.id ?? null
  detail.value = first
}

function select(item: EventItem) {
  selectLocal(item)
  // 已经在地址上就不重复跳转（vue-router 会报 NavigationDuplicated）
  if (String(route.params.id) === String(item.id)) return
  // ★ replace 而不是 push：点卡片只是"切换右侧显示",
  //   不该在浏览器历史里堆 20 条记录
  router.replace({ name: 'events', params: { id: String(item.id) }, query: route.query })
}

// ─────────────────────────────────────────────────────────────
// 四、新建 / 编辑 / 删除
// ─────────────────────────────────────────────────────────────

function openCreate() {
  editing.value = null
  dialogVisible.value = true
}

function openEdit() {
  editing.value = detail.value
  dialogVisible.value = true
}

async function onSaved(ev: EventItem) {
  // 保存后重拉第一页并选中这一条。
  // 不直接把 ev 塞进本地列表：编辑可能改了日期，排序位置会变，
  // 只在本地改一处会留下一个"位置不对"的列表
  await router.replace({ name: 'events', params: { id: String(ev.id) }, query: route.query })
  await load()
}

async function onDelete() {
  const cur = detail.value
  if (!cur) return

  try {
    // 用户点「取消」会 reject，必须 try/catch，
    // 否则控制台冒一个 Uncaught (in promise)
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

  // 本地摘掉这一条：不整页重拉，视觉上更快
  const idx = list.value.findIndex((x) => x.id === cur.id)
  if (idx >= 0) list.value.splice(idx, 1)
  total.value = Math.max(0, total.value - 1)

  // 选下一条；没有就选上一条；都没有就清空
  const next = list.value[idx] ?? list.value[idx - 1] ?? null
  if (next) {
    selectLocal(next)
    router.replace({ name: 'events', params: { id: String(next.id) }, query: route.query })
  } else {
    selectedId.value = null
    detail.value = null
    router.replace({ name: 'events', query: route.query })
    // 本地空了但总数还有（别的页有数据）→ 重新拉一页补上
    if (total.value > 0) await load()
  }
}

// ─────────────────────────────────────────────────────────────
// 五、搜索高亮
// ─────────────────────────────────────────────────────────────

// 把标题按关键词切成若干段，命中段打标记。
// ★ 不用 v-html + replace：那等于把用户输入的字符串当 HTML 拼进页面，
//   标题里有一个 < 就会破版（而且这是 XSS 的入口）。
//   切成数组交给 Vue 渲染，文本永远是文本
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

// ─────────────────────────────────────────────────────────────
// 六、监听
// ─────────────────────────────────────────────────────────────

// 筛选条件变化 → 重拉第一页
// ★ 依赖数组必须覆盖"所有会进请求的筛选参数"：
//   漏一个的症状就是"地址栏变了、列表没动"，而且极难查
watch(
  () => [
    route.query.keyword,
    route.query.tag,
    route.query.from,
    route.query.to,
  ],
  () => {
    readQuery()
    load()
  },
  { immediate: true },
)

// 地址上的 id 变化（点卡片、首页跳进来、浏览器后退）→ 只切选中，不重拉列表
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
/* ── 整页：三段竖排，中间那段吃掉剩余高度 ──
   height: 100% 能生效，是因为 AppLayout 的 .content 有确定高度
   （flex: 1 + min-height: 0）。这样滚动只发生在列表和详情里，
   页面本身不滚，左侧导航也不会跟着跑 */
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
/* 一行说明：比计数再淡一档、比正文小一号。
   它的作用是"在还没点任何东西之前，先告诉你这一页放什么"，
   所以不该和计数争注意力 */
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

/* ── 筛选条 ── */
.filters {
  display: flex;
  align-items: center;
  /* 16px 是最小间距（挤的时候用），平时由中间的 .chips 把多余空间吃掉，
     所以实际看到的"空格"会远大于 16px */
  gap: 16px;
  flex-wrap: wrap;
  /* 两端对齐：搜索贴左、日期贴右，中间那组由 .chips 撑开 */
  justify-content: space-between;
  padding: 10px 14px;
  background: var(--surface);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  flex-shrink: 0;
}
.f-keyword {
  /* 240px：比上一版 145px 宽回来——现在一行放得下了，
     搜索框是最常用的控件，宽一点能看清输入的关键词。
     0 1 = 不放大、可压缩，窗口窄时它可以先缩 */
  flex: 0 1 240px;
  min-width: 130px;
}
/* 定宽壳子：flex 写在这里，宽度才由我们说了算 */
.f-date {
  /* 260px：比 235 再长一点，两个日期之间不会贴在一起。
     右边留白由 .filters 的 padding: 10px 14px 负责，
     和左边搜索框距边框的 14px 一模一样 */
  flex: 0 1 260px;
  min-width: 0;
}
/* ★ 这一行才是真正生效的那条：
   Element 自己写了 .el-date-editor.el-input__wrapper { width: var(--el-date-editor-width) }，
   权重是 (0,2,0)；光写 .f-date 权重不够，必须加到 (0,3,0) 才压得住。
   :deep() 编译出来是 .f-date[data-v-x] .el-date-editor，正好三级 */
.f-date :deep(.el-date-editor) {
  width: 100%;
  /* ★ 必须写 border-box：Element 没有全局 box-sizing 重置，
     .el-range-editor 是 content-box，width:100% 之后再叠上
     左右各 8px 内边距和 1px 边框，实际会比壳子宽 18px，
     于是从右侧"顶出去"——就是你截图里日期框压到卡片边框上的原因 */
  box-sizing: border-box;
  /* 有些浏览器会给 .el-range-editor 一个默认 min-width，
     不归零的话壳子 260px、子元素还是会撑出去 */
  min-width: 0;
}
.f-date :deep(.el-range-input) {
  /* 12px：和 chip 的字号一致，整条筛选栏的字体才是一条基线 */
  font-size: 12px;
}
.f-date :deep(.el-range-separator) {
  /* 默认的分隔符占 24px 宽，压到 4px 能把两头日期让出来 */
  padding: 0 4px;
  font-size: 12px;
}
.f-date :deep(.el-range-editor) {
  /* 默认左右各 10px 内边距，12px 字号下用不到那么多 */
  padding: 0 8px;
}
.clear-btn {
  /* 不用 margin-left:auto：外层已经是 space-between，
     它天然会被推到最右 */
  font-size: 12px;
  color: var(--ink-2);
}

/* ── chip：筛选条和卡片里共用一套长相 ── */
.chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  /* ★ 中间这组负责"占满整行"：
     flex:1 把左右两头的空隙全吃掉，再用 justify-content:center
     把五个标签摆在这块区域的中间。
     这样搜索和日期不动，中间自然空出一大段，视觉上就是"太宽了、摊开了" */
  flex: 1 1 auto;
  justify-content: center;
  min-width: 0;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  /* 左右 10px：一行放得下了，不用再为省宽度委屈它们 */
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
/* 选中：深灰实底 + 米白字，和侧边栏选中项同一套语言 */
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

/* ── 主体：左列表 380px，右详情吃掉剩余 ── */
.body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 380px minmax(0, 1fr);
  /* 行高也钉成 1fr：和计划页一致，两边的列表都是"列内滚动"，
     不会因为条目变多就把整行撑高、把滚动条推回页面级 */
  grid-template-rows: minmax(0, 1fr);
  gap: 20px;
}
.list-col {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  /* 给滚动条留位置，否则最后一张卡会被压住半个 */
  padding-right: 6px;
}
.detail-col {
  overflow-y: auto;
  padding-right: 6px;
}

/* ── 左侧卡片：四行 ── */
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
/* 选中时左边那条深灰色条：用伪元素而不是 border-left，
   这样它不会影响圆角，也不会让卡片宽度跟着变 */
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
/* 发生时间：米色小药丸 */
.when {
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
/* 选中卡片的底色就是米色，药丸要换个更亮的底才看得见 */
.ev.on .when {
  background: rgba(255, 255, 255, 0.62);
}

/* 心情：圆圈里一个颜文字 */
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
  /* 两行截断：标题可能很长，一行会截掉关键信息，三行又会把卡片撑太高 */
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
/* 搜索命中的字：用米色底标出来。
   不用黄底黑字那种荧光笔——这个站只有米色和深灰 */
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

/* ── 右侧详情 ── */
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
/* 左标签右值的两列：84px 是"发生地点"四个字的宽度 + 间隙 */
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
/* ★ 选择器必须写成 .meta-row dd.stars（而不是 .stars）：
   .meta-row dd 是两级选择器（0,1,1），.stars 只有一级（0,1,0），
   所以只写 .stars 的话颜色会被 .meta-row dd 的深灰盖掉，
   结果是"未选中的星星变成深灰实心"——就是之前那个黑星星 */
.meta-row dd.stars {
  /* letter-spacing 让五颗星均匀散开：用 flex 也行，
     但星星是文字，字距是它自己的排版属性，用文字属性控制更自然 */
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
  /* 保留用户敲的换行和空格，否则段落会挤成一大坨 */
  white-space: pre-wrap;
  word-break: break-word;
}
.actions {
  display: flex;
  gap: 8px;
  margin-top: 24px;
}

/* ── 窄屏：两列压成一列，页面恢复整体滚动 ── */
@media (max-width: 1100px) {
  .page {
    height: auto;
  }
  .body {
    grid-template-columns: 1fr;
    /* 单列时左右变上下两行，把行高限制撤掉，交给内容自己撑 */
    grid-template-rows: auto;
  }
  .list-col {
    /* 列表给一个上限，否则 12 条会把详情推到屏幕外很远 */
    max-height: 46vh;
  }
  .detail-col {
    overflow: visible;
  }
}
</style>
