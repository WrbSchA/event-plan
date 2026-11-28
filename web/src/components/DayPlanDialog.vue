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

      <div class="rows">
        <!-- ★ :key="row.key" 必须是稳定值，不能用 index：
             删行或排序之后 index 会变，Vue 会复用错行，
             表现是"删掉第 2 行，第 3 行的文字跳到了第 2 行" -->
        <div v-for="(row, i) in rows" :key="row.key" class="row">
          <span class="idx">{{ i + 1 }}</span>

          <!-- ★ el-time-select：只能从下拉里选，不能手输。
               天然不可能出现 25:00 / 09:7 这种脏值。
               step="00:15"：每 15 分钟一个选项，一天最多 96 个，
               拉下来不算长，又够用 -->
          <el-time-select
            v-model="row.start"
            class="t"
            start="00:00"
            end="23:45"
            step="00:15"
            placeholder="开始"
            :disabled="locked"
          />
          <span class="dash">-</span>
          <el-time-select
            v-model="row.end"
            class="t"
            start="00:15"
            end="23:45"
            step="00:15"
            placeholder="结束"
            :disabled="locked"
          />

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
import { computed, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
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