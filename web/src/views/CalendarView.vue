<template>
  <section>
    <header class="head">
      <div class="head-left">
        <div class="head-text">
          <h2 class="title">日历</h2>
          <p class="sub">标记重要的日子</p>
        </div>
        <!-- 回顾入口放在这里而不是侧边栏：你正看着这个月的格子，
             点进去看到的就是同一个月的统计，语境是连着的。
             加进侧边栏会变成第六个入口，这个站就成了功能集合。
             做成小卡片而不是文字链：文字链在 26px 的标题旁边太没存在感 -->
        <router-link class="review-link" :to="`/review/${month}`">
          本月回顾 <span class="rl-go">→</span>
        </router-link>
      </div>
      <div class="nav">
        <el-button size="small" @click="shiftMonth(-1)">←</el-button>
        <span class="ym">{{ ymLabel }}</span>
        <el-button size="small" @click="shiftMonth(1)">→</el-button>
        <el-button size="small" link @click="goToday">回到本月</el-button>
      </div>
    </header>

    <!-- 常驻表单：选中哪一天，这里就编辑哪一天的重要日子
         为什么不放在格子里做内联输入：
           ① 格子单击已经是"选中"，再放输入框就有两个动作抢同一块区域
           ② 42 个格子里塞 input，Tab 序列和手机键盘都会遭殃
           ③ 表单挪到上面，修改和删除有了固定的位置，不用去格子里找 -->
    <div class="mile-bar">
      <el-date-picker
        v-model="form.date"
        type="date"
        value-format="YYYY-MM-DD"
        :clearable="false"
        placeholder="选一天"
        class="mile-date"
        @change="onDatePick"
      />
      <el-input
        v-model="form.title"
        class="mile-title"
        maxlength="12"
        placeholder="重要日子，例如 英语六级"
        clearable
        @keyup.enter="save"
      />
      <el-checkbox v-model="form.yearly" class="mile-yearly">每年</el-checkbox>
      <el-button type="primary" :disabled="!canSave" :loading="saving" @click="save">
        保存
      </el-button>
      <!-- 删除只在"载入已有条目"时出现。
           对着空表单放一个删除按钮，用户第一反应是"删的是什么" -->
      <el-button v-if="editingId !== null" class="mile-del" @click="remove">删除</el-button>
    </div>

    <!-- 出错：日历没有"空态"，因为它永远有 30 个格子。
         所以只需要"加载失败"这一种表现，不需要骨架屏（格子本身就是骨架） -->
    <div v-if="error" class="panel state">
      <p class="state-title">加载失败了</p>
      <p class="state-tip">{{ error }}</p>
      <el-button @click="load">重试</el-button>
    </div>

    <div v-else class="panel" :class="{ dim: loading }">
      <!-- 星期表头。周一开头，和下面的 offset 算法必须一致 -->
      <div class="weekdays">
        <span v-for="w in WEEKDAYS" :key="w">{{ w }}</span>
      </div>

      <!-- ★ 列固定 7 个，行数动态。
           用 grid 而不是 table：格子宽度自动均分，加事件不用管对齐 -->
      <div
        class="grid"
        :style="{ gridTemplateRows: `repeat(${rows}, minmax(84px, auto))` }"
      >
        <div
          v-for="c in cells"
          :key="c.key"
          class="cell"
          :class="{ out: !c.inMonth, today: c.key === todayKey, sel: c.key === selected }"
          @click="selectDay(c.key)"
        >
          <!-- 日期数字 + 农历小字同一行：
               和平常的日历一样，数字是主角，农历是备注 -->
          <div class="dayline">
            <span class="day">{{ c.day }}</span>
            <span v-if="c.lunar" class="lunar" :class="c.lunarKind">{{ c.lunar }}</span>
          </div>

          <div class="items">
            <!-- 重要日子：一格最多两条，多的让用户点开那天看。
                 两条以上会把格子撑高，整行跟着变，比"少显示一条"更难看 -->
            <span
              v-for="m in dayMilestones(c.key).slice(0, 2)"
              :key="m.id"
              class="mile"
              :title="m.title + (m.yearly ? '（每年）' : '')"
              @click.stop="pick(m)"
            >
              {{ m.title }}
            </span>

            <!-- 事件从"一条条铺开"退成一行计数。
                 它还在，但不再和重要日子抢同一块位置；
                 点它仍然是原来的行为：去事件页筛这一天 -->
            <span
              v-if="dayEvents(c.key).length"
              class="ev-count"
              @click.stop="openDay(c.key)"
            >
              · {{ dayEvents(c.key).length }} 个事件
            </span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { listCalendar, type CalendarEventItem } from '@/api/events'
import {
  createMilestone,
  deleteMilestone,
  listMilestones,
  updateMilestone,
  type MilestoneItem,
} from '@/api/milestones'
import { dayInfo, type DayKind } from '@/utils/lunar'
import { occurrencesBetween, type Occurrence } from '@/utils/milestone'

const route = useRoute()
const router = useRouter()

// 表头：周一开头。
// ★ 如果这里改成周日开头，下面的 offset 也要跟着改成 firstWeekday
//   两处必须配套，改一个不改另一个，整个日历会整体错位一天
const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

const events = ref<CalendarEventItem[]>([])
const loading = ref(false)
const error = ref<string | null>(null)

function pad(n: number) {
  return String(n).padStart(2, '0')
}

// 年 + 月(1~12) → 'YYYY-MM'
function toMonthKey(y: number, m1: number) {
  return `${y}-${pad(m1)}`
}

// ★ 日期 → 'YYYY-MM-DD'，必须用本地时区
// 不能用 toISOString().slice(0, 10)：
//   东八区凌晨 0~8 点的事件，UTC 还停在前一天，会整整错一天
function toDateKey(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// 当前看的是哪个月，'YYYY-MM'
// 先给本月，避免首帧里 split('') 拿到空串算出 NaN
const now = new Date()
const month = ref(toMonthKey(now.getFullYear(), now.getMonth() + 1))

// ── 从 URL 读 month；没有或非法就用本月
// ★ 不把"本月"写回 URL：用户第一次进来是 /calendar，
//   不自动补成 /calendar?month=2026-11，否则一进页面就多一条历史记录，
//   按后退键会停在"没有 month 的 /calendar"，看起来像没反应
function readQuery() {
  const raw = route.query.month
  if (typeof raw === 'string' && /^\d{4}-\d{2}$/.test(raw)) {
    const m1 = Number(raw.slice(5))
    if (m1 >= 1 && m1 <= 12) {
      month.value = raw
      return
    }
  }
  const n = new Date()
  month.value = toMonthKey(n.getFullYear(), n.getMonth() + 1)
}

// ── 42 格（或 35 格）的核心
const cells = computed(() => {
  const [y, m] = month.value.split('-').map(Number)
  // ★ getDay(): 周日 = 0，周六 = 6
  const firstWeekday = new Date(y!, m! - 1, 1).getDay()
  // ★ 转成"周一 = 0"：周日(0) → 6，周一(1) → 0
  //   不加这一步，日历整体错位，而且每个月错的位置还不一样
  const offset = (firstWeekday + 6) % 7
  // ★ 当月天数：下个月的第 0 天，就是本月最后一天
  const daysInMonth = new Date(y!, m!, 0).getDate()
  // 行数向上取整，避免出现"一整行都是下个月"
  const total = Math.ceil((offset + daysInMonth) / 7) * 7

  const out: {
    key: string
    day: number
    inMonth: boolean
    lunar: string
    lunarKind: DayKind
  }[] = []
  for (let i = 0; i < total; i++) {
    // ★ 用 Date 的借位：1 - offset 可能是 0 或负数，
    //   new Date(2026, 10, -5) 会自动变成 2026-10-26
    //   跨年也一样：new Date(2026, 0, -1) → 2025-12-30
    const d = new Date(y!, m! - 1, 1 - offset + i)
    // 农历/节气/节日：上下月的格子也照算，不然月初第一行会空一半
    const info = dayInfo(d)
    out.push({
      key: toDateKey(d),
      day: d.getDate(),
      // getMonth() 是 0~11，和 m - 1 比
      inMonth: d.getMonth() === m! - 1,
      lunar: info.text,
      lunarKind: info.kind,
    })
  }
  return out
})

const rows = computed(() => cells.value.length / 7)

// ── 一条事件只挂到"开始那一天"的格子上
// 跨天事件不在中间那几天重复出现：一个三天的会议在三个格子各画一条，
// 既占满了格子，又要靠"哪条有字、哪条是空带"去分辨它是同一条，读起来很累。
// 现在只在第一天出现，剩下几天由用户点开那天看（或直接看网格外的列表）
const byDate = computed(() => {
  const map: Record<string, CalendarEventItem[]> = {}
  for (const e of events.value) {
    const arr = map[e.startDate]
    if (arr) arr.push(e)
    else map[e.startDate] = [e]
  }
  return map
})

// 模板里查某天的事件。包一层是为了让模板不用写 `?? []`
function dayEvents(key: string): CalendarEventItem[] {
  return byDate.value[key] ?? []
}

const ymLabel = computed(() => {
  const [y, m] = month.value.split('-').map(Number)
  // 这里的 ! 和上面同一原因：noUncheckedIndexedAccess 让解构值可能是 undefined
  return `${y!} 年 ${m!} 月`
})

const todayKey = toDateKey(new Date())

// ─────────────────────────────────────────────────────────────
// 重要日子
//
// 三个状态撑起整个交互，没有第四个：
//   selected  选中哪一格（表单永远对应这一天）
//   editingId null = 新建；有值 = 正在改那一条
//   form      表单本身
// 表单常驻在日历上方，所以不需要"打开弹窗"这一步，
// 也就不存在"点格子到底是弹窗还是选中"的二义
// ─────────────────────────────────────────────────────────────
const milestones = ref<MilestoneItem[]>([])
const selected = ref<string>(todayKey)
const editingId = ref<number | null>(null)
const saving = ref(false)
const form = reactive({ date: todayKey, title: '', yearly: false })

const canSave = computed(() => !!form.date && form.title.trim().length > 0)

// 本月网格里每一天的重要日子。
// 只算网格范围（含上下月那几格），因为用户看得到的就这些
const mileByDate = computed(() => {
  const map: Record<string, Occurrence[]> = {}
  const first = cells.value[0]
  const last = cells.value[cells.value.length - 1]
  if (!first || !last) return map

  for (const o of occurrencesBetween(milestones.value, first.key, last.key)) {
    const arr = map[o.occurDate]
    if (arr) arr.push(o)
    else map[o.occurDate] = [o]
  }
  return map
})

function dayMilestones(key: string): Occurrence[] {
  return mileByDate.value[key] ?? []
}

// 点格子 = 选中。
// 一天只有一条时顺手载入表单（少点一次）；有两条以上就不猜，
// 让用户点那一格里的某条 —— 猜错比多点一次烦
function selectDay(key: string) {
  selected.value = key
  const list = dayMilestones(key)
  const only = list[0]
  if (only && list.length === 1) {
    fillForm(only)
    return
  }
  clearForm(key)
}

// 点格子里的那条米色条 = 编辑那一条
function pick(m: Occurrence) {
  selected.value = m.occurDate
  fillForm(m)
}

function fillForm(m: Occurrence) {
  editingId.value = m.id
  form.date = m.occurDate
  form.title = m.title
  form.yearly = m.yearly
}

// 回到"新建"态。默认保留当前日期 —— 保存成功后也要保留，
// 因为同一天常有第二条（一天两场考试、生日和纪念日同天）
function clearForm(date = form.date) {
  editingId.value = null
  form.date = date
  form.title = ''
  form.yearly = false
}

// 从日期框选了一天：选中的格子和显示的月份都要跟着走，
// 否则会存到"看不见的那一天"上去
function onDatePick(v: string | null) {
  if (!v) return
  selected.value = v
  const m = v.slice(0, 7)
  if (m !== month.value) router.push({ query: { month: m } })
}

async function save() {
  if (!canSave.value || saving.value) return
  saving.value = true
  const payload = { title: form.title.trim(), date: form.date, yearly: form.yearly }
  try {
    if (editingId.value !== null) {
      const { milestone } = await updateMilestone(editingId.value, payload)
      const i = milestones.value.findIndex((m) => m.id === milestone.id)
      if (i >= 0) milestones.value[i] = milestone
      else milestones.value.push(milestone)
    } else {
      const { milestone } = await createMilestone(payload)
      milestones.value.push(milestone)
    }
    clearForm()
    ElMessage.success('已保存')
  } finally {
    saving.value = false
  }
}

async function remove() {
  if (editingId.value === null) return
  const id = editingId.value
  try {
    // 删除不可撤销，所以要走一次确认；和计划页删除同一套做法
    await ElMessageBox.confirm('删掉这条重要日子？', '确认删除', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return // 点了取消
  }

  await deleteMilestone(id)
  milestones.value = milestones.value.filter((m) => m.id !== id)
  clearForm()
  ElMessage.success('已删除')
}

async function load() {
  // ★ 请求范围要覆盖**整个网格**，不是"当月 1 号到月底"。
  //   只查当月的话，第一行那几格（属于上月）永远是空的，
  //   用户会以为"那天没记录"，其实是没查
  const first = cells.value[0]
  const last = cells.value[cells.value.length - 1]
  if (!first || !last) return

  // 直接传 'YYYY-MM-DD'：日期字段不带时分，
  // 也就不需要再算"当天 0 点 / 23:59:59" 这种边界
  loading.value = true
  error.value = null
  try {
    // 两个接口互不依赖，并行发。重要日子是全量的（含每年的重复），
    // 日期区间由前端展开 —— 数据量只有几十条，没必要为它再加一个区间接口
    const [evRes, msRes] = await Promise.all([
      listCalendar(first.key, last.key),
      listMilestones(),
    ])
    events.value = evRes.list
    milestones.value = msRes
  } catch (e) {
    const err = e as { response?: { data?: { message?: string } } }
    error.value = err.response?.data?.message ?? '加载失败，请检查后端是否在运行'
    events.value = []
    milestones.value = []
  } finally {
    loading.value = false
  }
}

// 翻月：用 Date 的借位处理跨年
// 12 月 + 1 → new Date(2026, 12, 1) → 2027-01-01
function shiftMonth(delta: number) {
  const [y, m] = month.value.split('-').map(Number)
  const d = new Date(y!, m! - 1 + delta, 1)
  router.push({ query: { month: toMonthKey(d.getFullYear(), d.getMonth() + 1) } })
}

function goToday() {
  const n = new Date()
  router.push({ query: { month: toMonthKey(n.getFullYear(), n.getMonth() + 1) } })
}

// 点格子里的"· N 个事件"：去事件页并只筛这一天。
// 沿用第六天就做好的筛选（from / to），不新建一个"当日视图"页面。
// ★ 格子本身现在负责"选中"，所以这个入口挪到了计数这一行上
function openDay(key: string) {
  router.push({
    path: '/events',
    query: {
      // 筛选参数就是日期本身，不用再转 ISO
      from: key,
      to: key,
    },
  })
}

watch(
  () => route.query.month,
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
  /* ★ 原来是 center：左块多了"标题 + 说明"两行之后，右下的月份按钮组
     会被垂直居中到两行之间，看起来像掉下去了。
     改 flex-start + 各自 margin-top，让右边仍对齐在"标题那一行" */
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 16px;
}
/* 左半边：标题 + 回顾入口卡。gap 14 让卡片离标题有一指距离，
   又不至于远到像两个不相干的东西 */
.head-left {
  display: flex;
  /* 同 .head：回顾卡只跟标题那一行对齐，不被说明文字拉到中间 */
  align-items: flex-start;
  gap: 14px;
  min-width: 0;
}
/* 标题 + 说明：竖排。不写 gap，用 sub 的 margin-top 控制那一档 */
.head-text {
  display: flex;
  flex-direction: column;
}
/* 一行说明：比计数再淡一档、比正文小一号 */
.sub {
  margin: 3px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--ink-3);
}
.title {
  /* 26px / 600：和事件页标题同一档。
     以前是 20px / 500，五个页面的标题大小各异，切页面会"跳一下" */
  font-size: 26px;
  font-weight: 600;
  margin: 0;
  color: var(--ink);
}
.nav {
  display: flex;
  align-items: center;
  gap: 8px;
  /* 24px 的小按钮在 26px 字号的标题行（行盒约 31px）里居中，往下 4px */
  margin-top: 4px;
}
.ym {
  font-size: 14px;
  min-width: 110px;
  text-align: center;
}
/* 回顾入口：和标题并排的小卡片。
   用浅陶土底而不是白卡 —— 白卡放在米色纸上跟没放一样，
   暖色块才是"这里有个入口"的信号 */
.review-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  /* 26px = 标题的字面高度，不是它的行盒。
     上一版用 32（行盒高）还是显得卡片比字"胖"，直接压到字号高度 */
  height: 26px;
  /* 26px 的卡片在 31px 的标题行盒里居中，往下 3px 才和字的中线齐平 */
  margin-top: 3px;
  padding: 0 12px;
  border-radius: 7px;
  background: #f5e9e3;
  border: 1px solid #e8d3c9;
  font-size: 14px;
  font-weight: 500;
  line-height: 1;
  color: var(--ink);
  text-decoration: none;
  transition:
    background 0.15s,
    border-color 0.15s,
    color 0.15s;
}
.review-link:hover {
  background: #efdfd8;
  border-color: #d9bdb1;
  color: var(--ink);
  text-decoration: none;
}
/* 箭头单独拿出来：比文字大半号，hover 时右移 2px，卡片本身不动 */
.rl-go {
  font-size: 15px;
  color: var(--ink-2);
  transition:
    transform 0.15s,
    color 0.15s;
}
.review-link:hover .rl-go {
  color: var(--ink);
  transform: translateX(2px);
}

/* ── 常驻表单：选中哪一天，就在这里改哪一天 ── */
.mile-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  margin-bottom: 12px;
  background: var(--surface);
  border: 1px solid var(--card-border);
  border-radius: 12px;
}
/* 日期固定宽：它不随内容伸缩，右边输入框的宽度才稳定 */
.mile-date {
  flex: 0 0 150px;
  width: 150px;
}
.mile-title {
  flex: 1 1 auto;
  min-width: 120px;
}
.mile-yearly {
  flex: 0 0 auto;
  margin-right: 4px;
}
/* 删除：描边 + 陶土红。重量低于"保存"，但位置固定，不用去别处找 */
.mile-del {
  color: var(--danger);
  border-color: var(--danger);
}
.mile-del:hover,
.mile-del:focus {
  color: var(--danger);
  border-color: var(--danger);
  background: rgba(166, 90, 74, 0.08);
}
.panel {
  background: var(--surface);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  padding: 16px;
  /* 小屏幕上 7 列会很挤，允许横向滚动而不是把字压碎 */
  overflow-x: auto;
  /* ★ 原来这里写了两条 transition，后一条会把前一条整个覆盖，
     结果 opacity 的过渡根本没生效（翻月时是"啪"一下变暗）。
     transition 是简写属性，多条必须合成一条，用逗号分隔 */
  transition:
    opacity 0.15s ease,
    box-shadow 0.22s ease;
  box-shadow: var(--shadow-card);
}
/* 翻月/切换时轻微变暗：告诉用户"还在加载"，
   比闪一下空白好，也比整页骨架屏轻 */
.dim {
  opacity: 0.55;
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
.weekdays {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 1px;
  margin-bottom: 6px;
  min-width: 640px;
}
.weekdays span {
  font-size: 12px;
  color: var(--ink-3);
  text-align: center;
  padding: 4px 0;
}
.grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  /* 列之间留 1px，靠背景色透出来当分割线，比给每个格子加 border 干净 */
  gap: 1px;
  background: var(--hairline);
  border: 1px solid var(--card-border);
  border-radius: 8px;
  overflow: hidden;
  min-width: 640px;
}
.cell {
  background: var(--surface);
  padding: 6px;
  /* 不写的话鼠标是箭头，用户不知道格子能点 */
  cursor: pointer;
  transition: background 0.15s;
  /* min-width: 0 让内部的长标题能出省略号，而不是把格子撑宽 */
  min-width: 0;
}
.cell:hover {
  /* 浅到几乎看不出的灰：日历格子本来就密，
     hover 一重就会变成"一格一格在闪" */
  background: rgba(50, 50, 50, 0.035);
}
/* 非本月：整个格子压暗，一眼能区分
   ★ 必须是不透明色。原来写 rgba(50,50,50,0.02) 时，
     底下 .grid 的米色格缝会透上来，实际渲染成 #e2dad4（偏重）。
     这里直接给实色，比那个透出来的颜色浅一点点 */
.cell.out {
  background: #eae4de;
}
/* ★ 必须单独写一条 hover。
   .cell.out 和 .cell:hover 的权重都是 0-2-0（两个类），
   而 .cell.out 写在后面 —— 同权重下后者生效，
   所以上/下月格子永远保持 #eae4de，hover 那条根本轮不到它。
   权重相同时靠"谁在后面"决胜，这是最容易被忽略的一种覆盖 */
.cell.out:hover {
  background: #e3dcd5;
}
.cell.out .day {
  color: rgba(50, 50, 50, 0.25);
}
/* 今天：日期数字变成蓝底圆点 */
.cell.today .day {
  background: var(--ink);
  color: #fff;
  border-radius: 50%;
  width: 20px;
  height: 20px;
  line-height: 20px;
  text-align: center;
  display: inline-block;
}
/* 日期数字 + 农历同一行。
   margin-bottom 从 .day 挪到这里：原来挂在数字上，
   现在数字和农历并排，行间距该由这一行整体决定 */
.dayline {
  display: flex;
  align-items: center;
  gap: 6px;
  /* 和"今天"那个 20px 的黑圆点同高，否则今天的格子会比别的矮一截 */
  min-height: 20px;
  margin-bottom: 4px;
}
.day {
  font-size: 12px;
  color: var(--ink-2);
  display: inline-block;
  flex-shrink: 0;
}
/* 农历 / 节气 / 节日：一格只放得下一行，超长就省略 */
.lunar {
  font-size: 11px;
  line-height: 1;
  color: var(--ink-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* 节日用陶土红：这是整页唯一需要"抬头看一眼"的信息，
   和逾期用的是同一个色，不额外引入新色相 */
.lunar.fest {
  color: var(--danger);
}
/* 节气比农历日重一档，但不抢节日的红 */
.lunar.term {
  color: var(--ink-2);
}
/* ★ opacity 而不是 color：上面三条按 kind 各给了颜色，
   这里只想让上下月的格子淡下去，改成 color 会和那三条打架 */
.cell.out .lunar {
  opacity: 0.5;
}
/* 选中：米色底 + 2px 深灰内描边，两层都要。
   只改底色，在深灰条旁边看不出来；只描边，在 1px 格缝里又太细。
   ★ 写在 .cell.out 之后：同权重（0-2-0），后写的赢，
     否则上下月的格子选中了还是灰的 */
.cell.sel {
  background: var(--beige-soft);
  box-shadow: inset 0 0 0 2px var(--ink);
}
.items {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
/* 重要日子 = 陶土红实底 + 暖白字。
   为什么不是深灰：深灰是"今天的圆点"和主按钮的语言，
   一整块压在格子里会像被按下的按钮；陶土红是这套配色里唯一的强调色，
   用来标"这一天有件事"正好，而且和首页倒计时卡是同一个语汇 */
.mile {
  display: block;
  max-width: 100%;
  /* 22px 行高 + 12px 字：11px 时它只是"一行字"，加到 12/22 才像一条"事项"。
     再高就会把格子撑开（两条就是 44px），22 是"看得清"和"塞得下"的分界 */
  height: 22px;
  line-height: 22px;
  padding: 0 8px;
  font-size: 12px;
  font-weight: 500;
  color: #fdf7f4;
  background: var(--danger);
  border-radius: 4px;
  /* 一条 12 字的标题在 90px 的格子里必然放不下，省略号是唯一体面的处理 */
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition: background 0.15s;
}
.mile:hover {
  background: #95503f;
}
/* 事件从"一条条铺开"退成一行计数：
   它还在，但不再和重要日子抢位置。11px 灰字，是这一格里最轻的一层 */
.ev-count {
  font-size: 11px;
  line-height: 1.4;
  color: var(--ink-3);
  cursor: pointer;
}
.ev-count:hover {
  color: var(--ink);
}
</style>