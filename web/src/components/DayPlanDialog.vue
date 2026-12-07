<!-- 日程弹窗：编辑某天的时间段行 -->
<template>
  <!-- 手动展开 v-model -->
  <el-dialog
    :model-value="modelValue"
    :title="locked ? `${date} 的日程` : `安排 ${date}`"
    width="700px"
    :close-on-click-modal="false"
    class="dp-dialog"
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
    @open="onOpen"
  >
    <!-- 加载中 -->
    <div v-if="loading" class="loading">
      <el-skeleton :rows="5" animated />
    </div>

    <template v-else>
      <!-- 只读提示 -->
      <p v-if="locked" class="lock-tip">
        这张表已经是过去了，只能看，不能改。
      </p>

      <div class="rows" @input="onRowsInput" @keydown.esc="onRowsEsc">
        <!-- 示例行 -->
        <div v-if="!locked" class="row row-demo">
          <span class="idx">例</span>
          <span class="demo-t">08:00</span>
          <span class="dash">-</span>
          <span class="demo-t">09:00</span>
          <span class="demo-c">跑步</span>
        </div>

        <!-- 行 key，保持稳定 -->
        <div v-for="(row, i) in rows" :key="row.key" class="row">
          <span class="idx">{{ i + 1 }}</span>

          <!-- 开始时间下拉 -->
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

          <!-- 删行，只剩一行时隐藏 -->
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
        <!-- 按时间整理 -->
        <el-button link @click="sortByTime">按时间整理</el-button>
        <el-button link @click="resetRows">重置</el-button>
        <span class="hint">最多 30 行</span>
      </div>
    </template>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">关闭</el-button>

      <!-- 只读模式只有删除 -->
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

// 父组件传入
const props = withDefaults(
  defineProps<{
    modelValue: boolean
    // 日期，YYYY-MM-DD
    date: string
    // 只读提示，最终以服务端为准
    readonly?: boolean
  }>(),
  { readonly: false }
)

const emit = defineEmits<{
  (e: 'update:modelValue', v: boolean): void
  (e: 'saved'): void
  (e: 'deleted'): void
}>()

// 表格行，key 只给 v-for 用
type Row = {
  key: number
  start: string
  end: string
  content: string
  // 勾选状态，保存时一起提交
  isDone: boolean
}

// 自增 key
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

// 面板打开时滚到该停的位置

// 滚动目标：上一行结束或本行开始
function anchorText(i: number, kind: 'start' | 'end'): string | null {
  if (kind === 'end') return rows.value[i]?.start || null
  return rows.value[i - 1]?.end || null
}

// 记录输入框里未提交的文字
const typedText: Record<string, string> = {}

function onRowsInput(e: Event) {
  const el = e.target as HTMLInputElement | null
  if (!el || el.tagName !== 'INPUT') return
  const key = el.closest<HTMLElement>('[data-sel]')?.dataset.sel
  if (!key) return
  typedText[key] = el.value
}

// 选中后清掉记录
function clearTyped(rowKey: number, kind: 'start' | 'end') {
  delete typedText[`${rowKey}-${kind}`]
}

// Esc 放弃输入
function onRowsEsc(e: KeyboardEvent) {
  const key = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-sel]')?.dataset.sel
  if (key) delete typedText[key]
}

// 面板开合时滚动或收下输入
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
  // 非法时间不动，保存时提示
  if (!v) return
  if (kind === 'start') row.start = v
  else row.end = v
}

async function scrollPanel(i: number, kind: 'start' | 'end') {
  const target = anchorText(i, kind)
  const row = rows.value[i]
  if (!target || !row) return
  // 已有值就不滚动
  if (kind === 'end' ? row.end : row.start) return

  const selector = `.dp-pop-${row.key}-${kind}`
  const apply = () => {
    const pop = document.querySelector<HTMLElement>(selector)
    // 找下拉滚动容器
    const wrap = pop?.querySelector<HTMLElement>('.el-scrollbar__wrap, .el-select-dropdown__wrap')
    if (!wrap) return
    // 取不大于目标的最后一项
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
  // 动画结束后补一次
  window.setTimeout(apply, 180)
}

// 只读：父组件标记或服务端不可编辑
const locked = computed(() => props.readonly || (plan.value !== null && !plan.value.editable))

// 每次打开重新拉数据
async function onOpen() {
  // 先铺 5 行空行
  rows.value = Array.from({ length: 5 }, () => newRow())
  plan.value = null
  loading.value = true

  try {
    const { plan: data } = await getDayPlan(props.date)
    plan.value = data
    // 有数据就整表替换空行
    if (data && data.items.length > 0) {
      rows.value = data.items.map((it) => {
        seq += 1
        return {
          key: seq,
          start: it.startTime,
          end: it.endTime,
          content: it.content,
          // 读入勾选状态
          isDone: it.isDone
        }
      })
    }
  } catch {
    // 拦截器已提示，保留空行
  } finally {
    loading.value = false
  }
}

function addRow() {
  // 上限与后端一致
  if (rows.value.length >= 30) {
    ElMessage.warning('一天最多 30 行')
    return
  }
  // 新行不填时间
  rows.value.push(newRow())
}

function removeRow(i: number) {
  rows.value.splice(i, 1)
}

// 按开始时间升序，空的沉底
function sortByTime() {
  // 复制后排序，空时间排最后
  rows.value = [...rows.value].sort((a, b) => {
    const ka = a.start || '99:99'
    const kb = b.start || '99:99'
    return ka.localeCompare(kb)
  })
}

async function resetRows() {
  // 重置前先确认
  try {
    await ElMessageBox.confirm('会清空当前所有行，恢复成 5 行空白。确定吗？', '重置日程', {
      type: 'warning',
      confirmButtonText: '重置',
      cancelButtonText: '取消'
    })
  } catch {
    // 取消就返回
    return
  }
  rows.value = Array.from({ length: 5 }, () => newRow())
}

// 保存整表
async function onSave() {
  // 收集填过的行
  const filled = rows.value.filter((r) => r.start || r.end || r.content.trim())

  // 逐行校验并提示行号
  for (let i = 0; i < rows.value.length; i++) {
    const r = rows.value[i]!
    const touched = r.start || r.end || r.content.trim()
    if (!touched) continue

    if (!r.start || !r.end) {
      ElMessage.warning(`第 ${i + 1} 行还没选完整的时间段`)
      return
    }
    // 补齐零后再比较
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
    // 补零后字符串比较即时间序
    if (r.start >= r.end) {
      ElMessage.warning(`第 ${i + 1} 行的结束时间必须晚于开始时间`)
      return
    }
  }

  // 前端先查时间重叠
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
    // 带上勾选状态
    isDone: r.isDone
  }))

  // 空表保存前先确认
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
    // 成功才关闭弹窗
    emit('update:modelValue', false)
  } catch {
    // 拦截器已提示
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

/* 每一行 */
.row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 0;
}

/* 示例行 */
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
/* 宽度与时间下拉一致 */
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

/* 序号列 */
.idx {
  width: 18px;
  flex-shrink: 0;
  font-size: 12px;
  color: var(--ink-3);
  text-align: right;
}

/* 时间下拉，禁止压缩 */
.t {
  width: 108px;
  flex-shrink: 0;
}

.dash {
  color: var(--ink-3);
  flex-shrink: 0;
}

/* 内容输入框 */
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

<!-- 弹窗挂在 body 上，scoped 选不到，只能用全局样式做手机适配 -->
<style>
@media (max-width: 640px) {
  .el-dialog.dp-dialog {
    /* 桌面是 700px，手机上必然横向溢出 */
    width: calc(100vw - 20px);
    margin: 5vh auto 12px;
    border-radius: 16px;
  }
  .el-dialog.dp-dialog .el-dialog__header {
    padding: 16px 14px 8px;
  }
  .el-dialog.dp-dialog .el-dialog__body {
    padding: 4px 12px 12px;
    /* 行多了在弹窗内滚动，不把整页撑长 */
    max-height: 70vh;
    overflow-y: auto;
  }
  .el-dialog.dp-dialog .el-dialog__footer {
    padding: 8px 14px 14px;
  }

  /* 一行放不下「开始 - 结束 + 内容」，先允许换行 */
  .el-dialog.dp-dialog .rows .row,
  .el-dialog.dp-dialog .rows .row-demo {
    flex-wrap: wrap;
    padding: 6px 0;
    row-gap: 4px;
  }

  /* 时间下拉缩窄，让「开始 - 结束」能完整占住第一行 */
  .el-dialog.dp-dialog .rows .row .t,
  .el-dialog.dp-dialog .rows .row-demo .demo-t {
    width: 88px;
  }

  /* 内容输入框换到第二行、占满整行——这是解决右侧被裁的关键 */
  .el-dialog.dp-dialog .rows .row .c,
  .el-dialog.dp-dialog .rows .row-demo .demo-c {
    flex: 1 0 100%;
    order: 10;
  }

  /* 每行之间加一条浅虚线，换行后几条记录不会糊在一起 */
  .el-dialog.dp-dialog .rows .row {
    border-bottom: 1px dashed var(--hairline);
  }
  .el-dialog.dp-dialog .rows .row:last-child {
    border-bottom: none;
  }
  .el-dialog.dp-dialog .rows .row .idx {
    width: 14px;
  }

  /* 底部工具行允许折行，别挤出屏幕 */
  .el-dialog.dp-dialog .tools {
    gap: 12px;
    flex-wrap: wrap;
  }
}
</style>