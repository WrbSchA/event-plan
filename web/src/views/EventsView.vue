<template>
  <section>
    <header class="head">
      <h2 class="title">事件</h2>
      <!-- 计数只在「加载完且没出错」时显示，否则会出现 0 条的错误暗示 -->
      <span v-if="!loading && !error" class="count">共 {{ total }} 条</span>
      <!-- margin-left: auto 把它推到最右，和标题分开 -->
      <el-button type="primary" style="margin-left: auto" @click="dialogVisible = true">
        新建事件
      </el-button>
    </header>
    <!-- ── 工具栏：所有筛选条件最终都会变成 URL 上的参数
         宽度类名（f-keyword 等）写在 <style> 里，因为 el-input 的 style 会被内部元素吃掉-->
    <div class="toolbar">
      <el-input 
        v-model="keywordInput"
        class="f-keyword"
        placeholder="搜索标题或正文"
        clearable
        @input="onKeywordInput"
        @clear="onKeywordClear"
      />
      <!-- ★ :model-value + @update:model-value：值由 URL 派生，不由组件自己决定 -->
       <el-select
        :model-value="tagId"
        class="f-tag"
        placeholder="全部标签"
        clearable
        @update:model-value="onTagChange"
      >
        <el-option v-for="t in tagOptions" :key="t.id" :label="t.name" :value="t.id" />
    </el-select>
    <!-- daterange 的 v-model 值是 [Date, Date] | null
           unlink-panels 让左右两个月能独立翻页 -->
      <el-date-picker
        :model-value="dateRange"
        class="f-date"
        type="daterange"
        start-placeholder="开始"
        end-placeholder="结束"
        unlink-panels
        @update:model-value="onDateChange"
      />

      <el-select
        :model-value="importance"
        class="f-imp"
        placeholder="重要度"
        clearable
        @update:model-value="onImportanceChange"
      >
        <!-- v-for 遍历数字直接得到 1~5 -->
        <el-option v-for="n in 5" :key="n" :label="`${n} 星`" :value="n" />
      </el-select>

      <!-- 只有真的在筛的时候才显示，平时不占位置 -->
      <el-button v-if="hasFilter" link type="primary" @click="clearFilters">清除筛选</el-button>
    </div>

    <!-- ① loading：v-if / v-else-if 链从上往下匹配，只会命中一个分支 -->
    <div v-if="loading" class="panel">
      <!-- el-skeleton 是骨架屏，比一句「加载中」体验好得多 -->
      <el-skeleton :rows="5" animated />
    </div>

    <!-- ② error：有错误信息就显示错误态，并提供重试 -->
    <div v-else-if="error" class="panel state">
      <p class="state-title">加载失败了</p>
      <p class="state-tip">{{ error }}</p>
      <el-button @click="load">重试</el-button>
    </div>

    <!-- 空态要分两种：
         ① 真的一条都没有 → 引导去创建
         ② 有数据但没筛出来 → 引导去放宽条件
         混在一起的话，用户筛空了会以为"我的数据都没了" -->
    <div v-else-if="list.length === 0" class="panel state">
      <p class="state-title">{{ hasFilter ? '没有符合条件的事件' : '还没有记录' }}</p>
      <p class="state-tip">
        {{ hasFilter ? '试试放宽条件，或清除筛选。' : '记下第一件值得记住的事。' }}
      </p>
      <el-button v-if="hasFilter" @click="clearFilters">清除筛选</el-button>
      <el-button v-else type="primary" @click="dialogVisible = true">新建第一条</el-button>
    </div>

    <!-- ④ success：template 不会渲染成真实标签，只是个逻辑包裹 -->
    <template v-else>
      <div class="rows">
        <!-- :key 用 id 而不是数组下标：下标在翻页时会重复，导致 Vue 复用错组件 -->
        <!-- ★ 路径是 /events/:id（复数，和路由表一致）
             写成 /event/101 不会被任何路由匹配，直接掉进最后的兜底规则
             { path: '/:pathMatch(.*)*', redirect: '/' }，所以你看到的是"跳到首页" -->
        <article v-for="item in list" :key="item.id" class="row" @click="router.push(`/events/${item.id}`)">
          <div class="row-main">
            <div class="row-head">
              <h3 class="row-title">{{ item.title }}</h3>
              <!-- :style 传对象，键名用驼峰；borderColor 会被转成 border-color -->
              <span
                v-for="t in item.tags"
                :key="t.id"
                class="tag"
                :style="{ color: t.color, borderColor: t.color }"
              >
                {{ t.name }}
              </span>
            </div>
            <!-- content 可能是 null，用 || 给个占位文案，避免渲染出空白 -->
            <p class="row-content">{{ item.content || '（无正文）' }}</p>
          </div>
          <div class="row-meta">
            <span>{{ formatDate(item.happenedAt) }}</span>
            <span v-if="item.category" class="cat">{{ item.category }}</span>
          </div>
        </article>
      </div>

      <!-- 只有一页时不显示分页器，省得用户疑惑「为什么点了没反应」 -->
      <div v-if="total > size" class="pager">
        <!-- current-change 回传的参数就是被点击的页码数字 -->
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
    <!-- v-model 绑开关，@created 监听"建好了" -->
    <EventFormDialog v-model="dialogVisible" @saved="onCreated" />
  </section>
</template>

<script setup lang="ts">
// ref:Vue 的响应式引用——值变了界面自动更新,watch:Vue 的监听器——监视某个值，变了就执行回调
import { computed,onMounted,onUnmounted,ref, watch } from 'vue'
// useRoute 读当前路由信息（含 query），useRouter 用来跳转 / 改地址,use 前缀 = Vue 组合式函数约定
import { useRoute, useRouter } from 'vue-router'
import { listEvents, type EventItem } from '@/api/events'
import EventFormDialog from '@/components/EventFormDialog.vue'
// 标签下拉的选项来源
import { listTags, type TagItem } from '@/api/tags'
// 读
const route = useRoute()
// 写
const router = useRouter()

// 四个状态，缺一个就会在某种情况下白屏
const list = ref<EventItem[]>([])         // 数据
const total = ref(0)                      // 总数（分页器用）
const loading = ref(false)                // 加载中
const error = ref<string | null>(null)    // 错误信息，null 表示没出错

const page = ref(1)      // 当前页（从 URL 同步过来，不独立维护）
const size = ref(10)     // 每页条数
const dialogVisible=ref(false)
// ── 筛选状态：全部从 URL 派生，不独立维护（URL 是唯一真相）
const keyword = ref('')                       // 已生效的搜索词
const tagId = ref<number | null>(null)
const importance = ref<number | null>(null)
const dateRange = ref<[Date, Date] | null>(null)

// 输入框自己的缓冲值：用户敲字时先变它，防抖后才写回 URL
// 为什么不直接用 keyword 绑输入框？因为 URL 回填时会和用户的输入打架
const keywordInput = ref('')
let keywordTimer: ReturnType<typeof setTimeout> | undefined

// 下拉选项
const tagOptions = ref<TagItem[]>([])

// 有没有在筛：决定"清除筛选"按钮和空态文案
const hasFilter = computed(
  () => Boolean(keyword.value || tagId.value || importance.value || dateRange.value),
)

// "abc" / undefined / "" 都返回 null，调用方不用到处判空
function parseDate(v:unknown): Date | null{
  // 这是===变成了!==, !v 实际是 !('' 或 非空字符串) → 只拦住空字符串
  if(typeof v !== 'string' || !v){
    return null
  }
  const d=new Date(v)
  // new Date('abc') 不会抛异常 —— 它返回一个"值为 NaN 的 Date 对象"，isNaN 会隐式转换，产生误判。Number.isNaN 只判断值本身是不是 NaN
  return Number.isNaN(d.getTime()) ? null : d
}
// URL 是唯一真相源：参数从 query 读，不在本地另存一份
function readQuery() {
  // Number(undefined) 是 NaN，Number("abc") 也是 NaN，所以要先判 NaN
  const p = Math.floor(Number(route.query.page))
  const s = Math.floor(Number(route.query.size))
  // 用户可能手改地址栏成 ?page=-5，这里做兜底，不让非法值传到后端
  page.value = Number.isFinite(p) && p >= 1 ? p : 1
  size.value = Number.isFinite(s) && s >= 1 && s <= 50 ? s : 10
  // 搜索词
  keyword.value=typeof route.query.keyword ==='string' ? route.query.keyword : ''
  // ★ 只在"和输入框不一致"时回填。
  //   无条件回填的后果：用户正在打字，任何一个原因触发了 readQuery，
  //   输入框就被重置成 URL 里那个旧值，光标还会跳到末尾
  if (keyword.value !==keywordInput.value){
    keywordInput.value=keyword.value
  }
  // tagId / importance：URL 上是字符串，转不动就当成"没筛"
  const t = Number(route.query.tagId)
  tagId.value = Number.isInteger(t) && t > 0 ? t : null

  const i = Number(route.query.importance)
  importance.value = Number.isInteger(i) && i >= 1 && i <= 5 ? i : null

  // 日期：两个都合法才算一个完整范围
  const from = parseDate(route.query.from)
  const to = parseDate(route.query.to)
  dateRange.value = from && to ? [from, to] : null
}

async function load() {
  loading.value = true
  // 清空上一次错误
  error.value = null
  try {
    // 成功路径
    const data = await listEvents({ 
      page: page.value, 
      size: size.value,
      // 空值一律传 undefined —— axios 会自动丢弃，
      // 传 '' 会变成 ?keyword=，虽然后端洗得掉，但没必要让它多干这活
      keyword: keyword.value || undefined,
      tagId: tagId.value ?? undefined,
      importance: importance.value ?? undefined,
      // 边界在写 URL 时已经算好了（见 onDateChange），这里直接取
      from: dateRange.value?.[0].toISOString(),
      to: dateRange.value?.[1].toISOString(),
    })
    list.value = data.list
    total.value = data.total
    // 页码越界（手改 URL、或数据被删少了）：退回第一页
    // 不处理的话用户会看到「共 20 条」却显示「还没有记录」
    // 这页没数据，但是总共有数据，而且不是第一页就跳转到第一页
    if (data.list.length === 0 && data.total > 0 && page.value > 1) {
      goPage(1)
    }
  } catch (e) {
    // 拦截器已经弹过 toast，这里只负责把页面切到错误态
    // as 断言成"有 response 属性的对象"，才能访问。
    const err = e as { response?: { data?: { message?: string } } }
    error.value = err.response?.data?.message ?? '加载失败，请检查后端是否在运行'
    list.value = []
    total.value = 0
  } finally {
    // ★ 必须放 finally：放 try 里的话，一抛错 loading 永远是 true，页面永远转圈
    loading.value = false
  }
}

function goPage(p: number) {
  // replace 而不是 push：翻页不该在浏览器历史里堆 20 条记录
  // 用 push 的话，用户按后退键要按很多次才能回到上一页
  router.replace({ query: { ...route.query, page: String(p) } })
}

// 两个 query 是否等价：只比非空的字符串值，忽略参数顺序
// 用来挡住"选了同一个标签又点一次"这种空跳转，否则历史里会堆重复记录
function sameQuery(next: Record<string, string>, cur: Record<string, unknown>) {
  const a = Object.keys(next).sort()
  const b = Object.keys(cur)
    .filter((k) => typeof cur[k] === 'string' && cur[k])
    .sort()
  if (a.length !== b.length) return false
  return a.every((k, i) => k === b[i] && next[k] === cur[k])
}

// ★ 把筛选条件写进 URL —— 写进去就等于"生效了"
//   patch 里的 null / undefined / '' 都表示"清除这个条件"
function applyFilters(
  patch: Record<string, string | number | null | undefined>,
  opts: { replace?: boolean } = {},
) {
  // 1. 先复制当前 query，否则"改一个条件"会把其它条件全清掉
  const next: Record<string, string> = {}
  for (const [k, v] of Object.entries(route.query)) {
    if (typeof v === 'string' && v) next[k] = v
  }

  // 2. 覆盖本次变化
  // ★ undefined 必须一起判：el-select 点小叉清空时回传的是 undefined 而不是 null，
  //   只判 null 的话 String(undefined) 会把 ?tagId=undefined 原样写进地址栏
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === undefined || v === '') delete next[k]
    else next[k] = String(v)
  }

  // 3. ★ 换筛选条件必须回第 1 页
  //    不回的话：第 3 页 + 只有 5 条结果 → 空列表，用户以为搜索坏了
  next.page = '1'

  // 4. 条件没变就不动历史，避免重复条目
  if (sameQuery(next, route.query)) return

  // 5. ★ push 而不是 replace：每改一次条件留一条历史记录，
  //    后退键才会一个条件一个条件地退回去，而不是一下跳回「今天」
  //    （翻页仍然用 replace，见 goPage；同一次搜索的连续输入也压成一条，见 onKeywordInput）
  if (opts.replace) router.replace({ query: next })
  else router.push({ query: next })
}

// 防抖：300ms 内不再输入才真正写 URL
// ★ 连续输入算"同一次搜索"，用 replace 覆盖当前那条记录
//   不这么做的话：每打一个字停一下就 push 一条历史，后退键要按十几次才退得出去
let keywordAt = 0
function onKeywordInput() {
  clearTimeout(keywordTimer)
  keywordTimer = setTimeout(() => {
    const now = Date.now()
    const ongoing = now - keywordAt < 1200 // 1.2s 内又改了搜索词 → 还是同一次搜索
    keywordAt = now
    // trim 放在这里而不是 parse 时：用户打空格不该触发一次请求
    applyFilters({ keyword: keywordInput.value.trim() }, { replace: ongoing })
  }, 300)
}

// 点输入框右边的小叉：立刻清掉，不用等防抖
// （如果只留 onKeywordInput，用户点完清空要等 300ms 才生效，会觉得卡）
function onKeywordClear() {
  clearTimeout(keywordTimer)
  keywordAt = 0 // 清空是动作的结束，下次输入重新算一次新搜索
  applyFilters({ keyword: null })
}

// ★ 参数类型带上 undefined：点小叉清空时 el-select 回传的是 undefined
function onTagChange(v: number | null | undefined) {
  applyFilters({ tagId: v })
}

function onImportanceChange(v: number | null | undefined) {
  applyFilters({ importance: v })
}

function onDateChange(v: [Date, Date] | null) {
  // 清空日期
  if (!v || !v[0] || !v[1]) {
    applyFilters({ from: null, to: null })
    return
  }
  // ★ 结束日期必须推到当天 23:59:59.999
  //   el-date-picker 给的是当天 00:00:00，
  //   直接 toISOString 会变成"到 11-09 零点为止"，
  //   用户选「11-01 ~ 11-09」，11-09 全天的事件全都不见了
  const endOfDay = new Date(v[1])
  endOfDay.setHours(23, 59, 59, 999)

  applyFilters({ from: v[0].toISOString(), to: endOfDay.toISOString() })
}

// 清除所有筛选：只留页码（等价于回到刚进页面时的状态）
function clearFilters() {
  // 用 push：清空也是一次动作，按后退键应该能把刚才的条件找回来
  router.push({ query: { page: '1' } })
}

// 子组件只告诉我们"建好了"，怎么刷新由我们决定
function onCreated(){
  // 新事件按 happenedAt 倒序，一定落在第 1 页
  // 如果当前停在第 2 页，用户看不到它，会以为没保存成功
  if (page.value !==1){
    goPage(1)  // 改 URL → watch 触发 → load()，不用手动再调一次
  }else{
    load()   // 已经在第 1 页，直接重拉
  }  
}

// 监听 URL，URL 一变就重载。immediate 让首次进入也走这条路径
// ★ 依赖数组必须覆盖"所有会进请求的参数"：
//   漏一个的症状就是"地址栏变了、列表没动"，而且极难查
watch(
  () => [
    route.query.page,
    route.query.size,
    route.query.keyword,
    route.query.tagId,
    route.query.from,
    route.query.to,
    route.query.importance,
  ],
  () => {
    readQuery()
    load()
  },
  { immediate: true },
)

// 组件卸载时清掉待触发的防抖回调，避免"页面已经走了还发一次请求"
onUnmounted(() => clearTimeout(keywordTimer))
// 格式化时间，传入 ISO 字符串，返回 YYYY-MM-DD HH:mm
function formatDate(iso: string) {
  const d = new Date(iso)
  // 把数字补成两位，（总长度2，不够在前面补0）
  const pad = (n: number) => String(n).padStart(2, '0')
  // +1是因为返回0-11月
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
// 标签下拉只需要拉一次。放在 onMounted 而不是 watch 里，
// 因为标签列表和筛选条件无关，切筛选不该重新拉
onMounted(async () => {
  try {
    tagOptions.value = (await listTags()).list
  } catch {
    /* 标签拉不到不影响列表本身，拦截器已经提示过了 */
  }
})
</script>

<style scoped>
.head {
  display: flex;
  align-items: baseline;
  gap: 12px;
  margin-bottom: 20px;
}
.title {
  /* 26px / 600：五个页面统一。原来这里是 25px / 500 还带字阴影，
     其它页是 20px / 500，切一次页面标题就变一次大小 */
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
.rows {
  display: flex;
  flex-direction: column;
  /* 12px 而不是 10px：阴影需要在缝隙里"呼吸"，
     缝隙太窄时相邻两条的阴影会连成一片灰带，看起来就是"脏" */
  gap: 12px;
}
.row {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  padding: 16px 20px;
  background: var(--surface);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  /* ★ <article> 天生是普通文本容器，鼠标移上去是箭头，用户看不出这里能点
     cursor: pointer 才会变成"小手"，这是可点击卡片的最低成本提示 */
  cursor: pointer;
  /* ★ 常态不投阴影：一屏 8~10 条，条条都有阴影的话，
     每条都在"浮"，页面像蒙了一层噪点。
     列表里靠边框区分就够，浮动留给悬停 */
  box-shadow: none;
  /* 只列要动的属性，不写 all —— all 会让布局属性也做动画，长列表滚动掉帧 */
  transition:
    border-color 0.18s ease,
    box-shadow 0.22s ease,
    transform 0.22s ease;
}
/* hover 单独写一条规则，不挤在上面那条里：
   :hover 是"状态"，和基础样式混在一起会导致"移出鼠标后样式回不去"的错觉 */
.row:hover {
  /* 深蓝：和"常态天蓝"拉开明度差，一眼看出"这条被指到了" */
  border-color: var(--card-border-hover);
  box-shadow: var(--shadow-hover);
  /* 上浮 2px：配合阴影变大，才有"拿起来"的错觉。
     只改阴影不位移的话，看起来像阴影突然加重 */
  transform: translateY(var(--raise));
}
/* 按下：位移归零、阴影收小。这一步是"手感"的关键——
   没有 :active，点击就像点在图片上，没有反馈 */
.row:active {
  transform: translateY(0);
  box-shadow: var(--shadow-active);
}
/* 键盘 Tab 聚焦时也给出同样的提示：
   只用鼠标做悬停反馈，键盘用户会彻底失去"我在哪"的信息 */
.row:focus-visible {
  outline: none;
  border-color: var(--card-border-hover);
  box-shadow: var(--card-ring);
}
.row-main {
  /* ★ 少了这一行，长文本会把整个卡片撑破，省略号永远不生效
     flex 子项默认 min-width: auto，意思是「不能小于内容宽度」 */
  min-width: 0;
}
.row-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.row-title {
  font-size: 14px;
  font-weight: 500;
  margin: 0;
  /* 单行三件套：不换行 + 溢出隐藏 + 省略号 */
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tag {
  /* flex-shrink: 0 让标签不参与压缩，缩的只可能是标题 */
  flex-shrink: 0;
  font-size: 11px;
  padding: 1px 7px;
  border: 1px solid;
  border-radius: 10px;
}
.row-content {
  font-size: 13px;
  color: var(--ink-2);
  line-height: 1.6;
  margin: 0;
  /* 多行截断：显示两行后加省略号 */
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.row-meta {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  font-size: 12px;
  color: var(--ink);
  background: var(--beige);
  height: 20px;
}
.cat {
  background: rgba(50, 50, 50, 0.05);
  border-radius: 4px;
  padding: 1px 6px;
}
.pager {
  display: flex;
  justify-content: center;
  margin-top: 24px;
}
.toolbar {
  display: flex;
  align-items: center;
  /* 相邻元素间距 */
  gap: 10px;
  /* 窗口窄的时候换行，不然控件会被挤成一条缝 */
  flex-wrap: wrap;
  /* 底部留16px的间距，与下面的列表内容分开 */
  margin-bottom: 16px;
}
/* 给每个控件固定宽度，而不是让它自己撑开：
   宽度不定的话，筛选条件一变控件位置就跳，看着很烦 */
.f-keyword {
  width: 220px;
}
.f-tag {
  width: 140px;
}
.f-date {
  width: 240px;
}
.f-imp {
  width: 110px;
}
</style>
