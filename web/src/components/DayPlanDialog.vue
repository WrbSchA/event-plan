<template>
  <!-- :model-value + @update:model-value 就是 v-model 的手动展开。
       为什么要手动：我们还需要在关闭时做清理（重置到 5 行），
       直接写 v-model 的话父组件的值一改，子组件没有机会介入 -->
  <el-dialog
    :model-value="modelValue"
    :title="locked ? `${date} 的日程` : `安排 ${date}`"
    width="700px"
    :close-on-click-modal="false"
    class="dp-dialog"
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
    @open="onOpen"
  >
    <!-- 加载中：打开弹窗时要去拉这一天已有的数据 -->
    <div v-if="loading" class="loading">
      <el-skeleton :rows="5" animated />
    </div>

    <template v-else>
      <!-- 锁定的表要说明原因，否则用户会以为是页面坏了 -->
      <p v-if="locked" class="lock-tip">
        这张表已经是过去了，只能看，不能改。
      </p>

      <div class="rows" @input="onRowsInput" @keydown.esc="onRowsEsc">
        <!-- 示例行：先说清楚这一行该长什么样。
             用纯文字而不是"禁用的输入框"——禁用框看起来像坏掉的控件 -->
        <div v-if="!locked" class="row row-demo">
          <span class="idx">例</span>
          <span class="demo-t">08:00</span>
          <span class="dash">-</span>
          <span class="demo-t">09:00</span>
          <span class="demo-c">跑步</span>
        </div>

        <!-- ★ :key="row.key" 必须是稳定值，不能用 index：
             删行或排序之后 index 会变，Vue 会复用错行，
             表现是"删掉第 2 行，第 3 行的文字跳到了第 2 行" -->
        <div v-for="(row, i) in rows" :key="row.key" class="row">
          <span class="idx">{{ i + 1 }}</span>

          <!-- ★ 用 el-select 而不是 el-time-picker：
               Element 的时间面板是"滚一下就写值"的 —— 滚动即提交，
               OK 只是关面板，Cancel 才是还原。所以会出现
               "没点 OK 值就填进去了"，这个交互没法通过配置改掉。
               换成下拉列表：点哪一项才算选中，不点就什么都没有；
               想填 12:03 这种非 15 分钟的值，直接在框里打字回车，
               allow-create 会把它加成一项 -->
          <el-select
            v-model="row.start"
            :data-sel="`${row.key}-start`"
            class="t"
            filterable
            allow-create
            default-first-option
            :reserve-keyword="false"
            placeholder="开始"
            :popper-class="`dp-pop dp-pop-${row.key}-start`"
            :disabled="locked"
            @change="clearTyped(row.key, 'start')"
            @visible-change="(v: boolean) => onPanelToggle(v, i, 'start')"
          >
            <el-option v-for="t in TIME_OPTIONS" :key="t" :label="t" :value="t" />
          </el-select>
          <span class="dash">-</span>
          <el-select
            v-model="row.end"
            :data-sel="`${row.key}-end`"
            class="t"
            filterable
            allow-create
            default-first-option
            :reserve-keyword="false"
            placeholder="结束"
            :popper-class="`dp-pop dp-pop-${row.key}-end`"
            :disabled="locked"
            @change="clearTyped(row.key, 'end')"
            @visible-change="(v: boolean) => onPanelToggle(v, i, 'end')"
          >
            <el-option v-for="t in TIME_OPTIONS" :key="t" :label="t" :value="t" />
          </el-select>

          <el-input
            v-model="row.content"
            class="c"
            placeholder="这个时间段做什么"
            maxlength="200"
            :disabled="locked"
            @keyup.enter="addRow"
          />

          <!-- 删行按钮在每行右边。只剩一行时隐藏：
               表格至少要留一行，否则用户会看到一片空白，不知道怎么加回来 -->
          <el-button
            v-if="!locked && rows.length > 1"
            class="del"
            link
            type="danger"
            @click="removeRow(i)"
          >
            ×
          </el-button>
        </div>
      </div>

      <div v-if="!locked" class="tools">
        <el-button link type="primary" @click="addRow">+ 加一行</el-button>
        <!-- 手动整理：替代了"失焦自动重排"。
             用户点了才动，不会在打字中途把行抽走 -->
        <el-button link @click="sortByTime">按时间整理</el-button>
        <el-button link @click="resetRows">重置</el-button>
        <span class="hint">最多 30 行</span>
      </div>
    </template>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">关闭</el-button>

      <!-- 只读模式只给"删除"，不给"保存" -->
      <el-button
        v-if="locked && plan"
        type="danger"
        plain
        :loading="removing"
        @click="onDelete"
      >
        删除这张表
      </el-button>

      <el-button
        v-else-if="!locked"
        type="primary"
        :loading="saving"
        @click="onSave"
      >
        保存
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { TIME_OPTIONS, normalizeTime } from '@/constants/time'
import {
  deleteDayPlan,
  getDayPlan,
  saveDayPlan,
  type DayPlan,
  type SaveDayPlanItem
} from '@/api/dayPlans'

// ── 父组件传进来的
const props = withDefaults(
  defineProps<{
    modelValue: boolean
    // 'YYYY-MM-DD'
    date: string
    // 父组件可以先声明"这张表是只读的"，
    // 但最终以服务端返回的 editable 为准（见 locked）
    readonly?: boolean
  }>(),
  { readonly: false }
)

const emit = defineEmits<{
  (e: 'update:modelValue', v: boolean): void
  (e: 'saved'): void
  (e: 'deleted'): void
}>()

// 一行在界面上的形状。key 只给 v-for 用，不发给后端
type Row = {
  key: number
  start: string
  end: string
  content: string
  // ★ 勾选状态必须跟着行走。
  //   保存是"整表替换"（后端先删光再重建），
  //   这里不带上去的话，改完时间一保存，今天的勾全会消失
  isDone: boolean
}

// 自增序号：给每一行一个永远不会重复的 key。
// 不用 index 的原因见模板里的注释
let seq = 0
function newRow(): Row {
  seq += 1
  return { key: seq, start: '', end: '', content: '', isDone: false }
}

const rows = ref<Row[]>([])
const plan = ref<DayPlan | null>(null)
const loading = ref(false)
const saving = ref(false)
const removing = ref(false)

// ─────────────────────────────────────────────────────────────
// 面板打开时滚到哪一格
//
// el-select 的下拉默认从 00:00 开始滚，而排日程时人总是接着上一段写，
// 所以打开时手动把它滚到"该停的位置"。
// ★ 只滚位置，不动值：点哪一项才算选中
// ─────────────────────────────────────────────────────────────

// 该停在哪：开始框 = 上一行的结束；结束框 = 本行的开始
function anchorText(i: number, kind: 'start' | 'end'): string | null {
  if (kind === 'end') return rows.value[i]?.start || null
  return rows.value[i - 1]?.end || null
}

// 记下"正在打、还没按回车"的文字。
// ★ 不能等面板关了再去读输入框：Element 在 expanded 变成 false 的
//   同一个 tick 里就把内部 inputValue 清空了（watch(() => expanded)），
//   等 nextTick 读到的永远是空串 —— 这正是"点外部就变回开始"的原因。
//   所以边打边记，关闭时从记录里取。
const typedText: Record<string, string> = {}

function onRowsInput(e: Event) {
  const el = e.target as HTMLInputElement | null
  if (!el || el.tagName !== 'INPUT') return
  const key = el.closest<HTMLElement>('[data-sel]')?.dataset.sel
  if (!key) return
  typedText[key] = el.value
}

// 真的选中了某一项 → 记录作废，别再用它把选中的值覆盖掉
function clearTyped(rowKey: number, kind: 'start' | 'end') {
  delete typedText[`${rowKey}-${kind}`]
}

// Esc = 放弃这次输入
function onRowsEsc(e: KeyboardEvent) {
  const key = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-sel]')?.dataset.sel
  if (key) delete typedText[key]
}

// 面板打开 / 收起时各做一件事：
//   打开 → 滚到该停的位置（不碰值）
//   收起 → 收下用户"打了一半"的时间（点外部关闭时也能保留）
function onPanelToggle(visible: boolean, i: number, kind: 'start' | 'end') {
  const row = rows.value[i]
  if (!row) return

  if (visible) {
    scrollPanel(i, kind)
    return
  }

  const key = `${row.key}-${kind}`
  const text = (typedText[key] ?? '').trim()
  delete typedText[key]
  if (!text) return
  const v = normalizeTime(text)
  // 打成 '25:00'、'下午三点' 这种就先不动，保存时会用行号提示
  if (!v) return
  if (kind === 'start') row.start = v
  else row.end = v
}

async function scrollPanel(i: number, kind: 'start' | 'end') {
  const target = anchorText(i, kind)
  const row = rows.value[i]
  if (!target || !row) return
  // 这一格已经有值了就别抢：el-select 自己会滚到选中项，
  // 我们再滚过去反而把用户看到的位置挪走
  if (kind === 'end' ? row.end : row.start) return

  const selector = `.dp-pop-${row.key}-${kind}`
  const apply = () => {
    const pop = document.querySelector<HTMLElement>(selector)
    // Element 的 select 下拉用 el-scrollbar 包着列表；
    // 不同小版本类名略有差别，两个都试，找不到就安静退出
    const wrap = pop?.querySelector<HTMLElement>('.el-scrollbar__wrap, .el-select-dropdown__wrap')
    if (!wrap) return
    // 选项按时间升序排，取"不大于目标"的最后一项：
    // 目标是 09:37 时落在 09:30，不会跳到一个无关的位置
    let best: HTMLElement | null = null
    for (const item of pop!.querySelectorAll<HTMLElement>('.el-select-dropdown__item')) {
      const txt = item.textContent?.trim() ?? ''
      if (/^\d{2}:\d{2}$/.test(txt) && txt <= target) best = item
    }
    if (!best) return
    const wr = wrap.getBoundingClientRect()
    const ir = best.getBoundingClientRect()
    wrap.scrollTop += ir.top - wr.top - wr.height / 2 + ir.height / 2
  }

  await nextTick()
  apply()
  // 下拉是 zoom 动画进场的，动画结束前算出来的位置会偏，补一次（幂等）
  window.setTimeout(apply, 180)
}

// ★ 能不能改，由两件事共同决定：
//   ① 父组件的提示（比如从历史卡片打开）
//   ② 服务端返回的 editable（唯一权威）
//   服务端说不能改，前端就一定不能改；
//   服务端说能改，但父组件说是历史视图，也按只读处理
const locked = computed(() => props.readonly || (plan.value !== null && !plan.value.editable))

// ─────────────────────────────────────────────────────────────
// 每次打开都重新拉一次数据。
// ★ 不要在 created 里拉：组件是复用的，关掉再打开另一天时，
//   created 不会再跑，你会看到上一天的内容
// ─────────────────────────────────────────────────────────────
async function onOpen() {
  // 先摆 5 行空行：即使接口很慢，用户也能立刻开始填
  rows.value = Array.from({ length: 5 }, () => newRow())
  plan.value = null
  loading.value = true

  try {
    const { plan: data } = await getDayPlan(props.date)
    plan.value = data
    // 有数据就用数据库里的整表替换掉那 5 行空行；
    // 没有数据就保持 5 行空行
    if (data && data.items.length > 0) {
      rows.value = data.items.map((it) => {
        seq += 1
        return {
          key: seq,
          start: it.startTime,
          end: it.endTime,
          content: it.content,
          // 把勾选状态读进来，保存时再原样交回去
          isDone: it.isDone
        }
      })
    }
  } catch {
    // 错误提示已由拦截器统一弹出，这里保持"5 行空行"让用户还能填
  } finally {
    loading.value = false
  }
}

function addRow() {
  // 上限和后端 zod 的 max(30) 保持一致：
  // 前端不设限的话，用户加到 31 行才被后端拒，白填
  if (rows.value.length >= 30) {
    ElMessage.warning('一天最多 30 行')
    return
  }
  // 新行不填任何时间：只要空着，时间面板打开时就会自己停到
  // 上一行的结束时间（见 scrollPanel），不用把值写进来
  rows.value.push(newRow())
}

function removeRow(i: number) {
  rows.value.splice(i, 1)
}

// 手动排序：按开始时间升序，没选时间的行沉底（保持原有相对顺序）
function sortByTime() {
  // 先复制再排，避免直接改动响应式数组时出现半截重排的中间态。
  // 空时间用 '99:99' 代替参与比较——所有合法时间都排在它前面
  rows.value = [...rows.value].sort((a, b) => {
    const ka = a.start || '99:99'
    const kb = b.start || '99:99'
    return ka.localeCompare(kb)
  })
}

async function resetRows() {
  // 重置是"清掉我正在编辑的内容"，属于破坏性操作，
  // 用 confirm 拦一下；用户点取消就什么都不发生
  try {
    await ElMessageBox.confirm('会清空当前所有行，恢复成 5 行空白。确定吗？', '重置日程', {
      type: 'warning',
      confirmButtonText: '重置',
      cancelButtonText: '取消'
    })
  } catch {
    // 点"取消"会走 reject，这里吞掉即可（否则控制台一条 unhandled rejection）
    return
  }
  rows.value = Array.from({ length: 5 }, () => newRow())
}

// ─────────────────────────────────────────────────────────────
// 保存
// ─────────────────────────────────────────────────────────────
async function onSave() {
  // 收集"用户真的动过"的行。
  // 三个字段全空 = 用户没填，直接丢掉，不落库
  const filled = rows.value.filter((r) => r.start || r.end || r.content.trim())

  // 逐行校验：只填一半的行最容易出错，报错要给出行号
  for (let i = 0; i < rows.value.length; i++) {
    const r = rows.value[i]!
    const touched = r.start || r.end || r.content.trim()
    if (!touched) continue

    if (!r.start || !r.end) {
      ElMessage.warning(`第 ${i + 1} 行还没选完整的时间段`)
      return
    }
    // 手输的可能是 '9:5'，先补零成 '09:05' 再比较；
    // 补不出来（'25:00'、'下午三点'）就当场拦下
    const ns = normalizeTime(r.start)
    const ne = normalizeTime(r.end)
    if (!ns || !ne) {
      ElMessage.warning(`第 ${i + 1} 行的时间要写成 HH:mm，比如 09:30`)
      return
    }
    r.start = ns
    r.end = ne
    if (!r.content.trim()) {
      ElMessage.warning(`第 ${i + 1} 行还没写计划`)
      return
    }
    // 字符串比较：'HH:mm' 补零后字典序就是时间序
    if (r.start >= r.end) {
      ElMessage.warning(`第 ${i + 1} 行的结束时间必须晚于开始时间`)
      return
    }
  }

  // 前端也做一次重叠校验：让用户在这里就看到问题，
  // 而不是等后端返回 400 再把弹窗内容清掉（后端校验才是最终防线）
  const sorted = [...filled].sort((a, b) => a.start.localeCompare(b.start))
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i]!.start < sorted[i - 1]!.end) {
      ElMessage.warning(`时间段重叠：${sorted[i - 1]!.start}-${sorted[i - 1]!.end} 和 ${sorted[i]!.start}-${sorted[i]!.end}`)
      return
    }
  }

  const items: SaveDayPlanItem[] = sorted.map((r) => ({
    startTime: r.start,
    endTime: r.end,
    content: r.content.trim(),
    // 勾选状态一起交回去，否则整表替换会把它清掉
    isDone: r.isDone
  }))

  // 空表保存 = 清空这张表。
  // 这是破坏性操作，先确认一次，别让用户误点"保存"就没了
  if (items.length === 0 && plan.value) {
    try {
      await ElMessageBox.confirm('所有行都是空的，保存后这张日程会被清空。确定吗？', '清空日程', {
        type: 'warning',
        confirmButtonText: '清空',
        cancelButtonText: '取消'
      })
    } catch {
      return
    }
  }

  saving.value = true
  try {
    await saveDayPlan(props.date, items)
    ElMessage.success(items.length ? '日程已保存' : '日程已清空')
    emit('saved')
    // 保存成功才关闭。失败时留在弹窗里，用户填的内容还在
    emit('update:modelValue', false)
  } catch {
    // 拦截器已提示（403 会显示"只有今天的日程可以修改"）
  } finally {
    saving.value = false
  }
}

async function onDelete() {
  if (!plan.value) return
  try {
    await ElMessageBox.confirm(`删除 ${props.date} 的整张日程？删除后不能恢复。`, '删除日程', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }

  removing.value = true
  try {
    await deleteDayPlan(plan.value.id)
    ElMessage.success('已删除')
    emit('deleted')
    emit('update:modelValue', false)
  } catch {
    // 拦截器已提示
  } finally {
    removing.value = false
  }
}
</script>

<style scoped>
.loading {
  padding: 8px 0;
}

.lock-tip {
  font-size: 12px;
  color: var(--danger);
  background: var(--beige-soft);
  border: 1px solid rgba(50, 50, 50, 0.12);
  border-radius: 6px;
  padding: 6px 10px;
  margin: 0 0 12px;
}

/* 每一行：序号 + 开始 + 分隔符 + 结束 + 内容 + 删除 */
.row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 0;
}

/* ── 示例行：先告诉用户这一行该长什么样 ──
   pointer-events: none —— 它不是控件，点它什么都不该发生；
   用纯文字而不是禁用状态的输入框，禁用框看起来像坏了 */
.row-demo {
  font-size: 13px;
  color: var(--ink-3);
  padding-bottom: 8px;
  margin-bottom: 4px;
  border-bottom: 1px dashed var(--hairline);
  pointer-events: none;
  user-select: none;
}
.row-demo .idx {
  font-size: 11px;
  letter-spacing: 0;
}
/* 宽度和 .t（时间下拉）一致，左缩进 12px 对齐下拉里文字的位置 */
.demo-t {
  width: 108px;
  flex-shrink: 0;
  box-sizing: border-box;
  padding-left: 12px;
  font-variant-numeric: tabular-nums;
}
.demo-c {
  flex: 1;
  min-width: 0;
}

/* 固定宽度的序号列，让下面的时间选择框能对齐 */
.idx {
  width: 18px;
  flex-shrink: 0;
  font-size: 12px;
  color: var(--ink-3);
  text-align: right;
}

/* ★ flex-shrink: 0 不能少：
   不加的话空间不够时时间框会被压扁，"09:00" 变成 "09:..."
   而它是下拉框，压扁了根本没法用 */
.t {
  width: 108px;
  flex-shrink: 0;
}

.dash {
  color: var(--ink-3);
  flex-shrink: 0;
}

/* 内容框吃掉剩余宽度 */
.c {
  flex: 1;
  min-width: 0;
}

.del {
  flex-shrink: 0;
  font-size: 16px;
  line-height: 1;
  padding: 0 4px;
}

.tools {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed var(--hairline);
}

.hint {
  margin-left: auto;
  font-size: 12px;
  color: var(--ink-3);
}
</style>