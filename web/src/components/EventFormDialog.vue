<!-- 事件弹窗：新建或编辑一条事件 -->
<template>
  <!-- 点击遮罩不关闭 -->
  <el-dialog
    v-model="visible"
    :title="isEdit ? '编辑事件' : '新建事件'"
    width="560px"
    class="event-dialog"
    :close-on-click-modal="false"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-position="top">
      <!-- 发生事件 -->
      <el-form-item label="发生事件" prop="title">
        <el-input
          v-model="form.title"
          placeholder="一句话说清发生了什么"
          maxlength="25"
          show-word-limit
        />
      </el-form-item>

      <!-- 发生时间 -->
      <el-form-item label="发生时间" prop="startDate">
        <div class="time-box">
          <!-- 单天/跨天与日期 -->
          <div class="time-row">
            <el-radio-group v-model="form.mode" size="small">
              <el-radio-button value="single">单天</el-radio-button>
              <el-radio-button value="range">跨天</el-radio-button>
            </el-radio-group>

            <el-date-picker
              v-model="form.startDate"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="选择日期"
              class="date-pick"
            />

            <!-- 跨天时才有结束日期 -->
            <template v-if="form.mode === 'range'">
              <span class="tilde">—</span>
              <el-date-picker
                v-model="form.endDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="结束日期"
                :disabled-date="beforeStart"
                class="date-pick"
              />
            </template>
          </div>

          <!-- 具体时间开关 -->
          <div class="time-row" @input="onTimeInput" @keydown.esc="onTimeEsc">
            <el-button link class="toggle-time" @click="toggleTime">
              {{ form.withTime ? '− 收起具体时间' : '+ 添加具体时间' }}
            </el-button>

            <!-- 起止时间下拉 -->
            <template v-if="form.withTime">
              <el-select
                v-model="form.startTime"
                data-sel="ev-start"
                class="time-pick"
                filterable
                allow-create
                default-first-option
                :reserve-keyword="false"
                placeholder="开始"
                @change="clearTypedEv('start')"
                @visible-change="(v: boolean) => !v && commitTyped('start')"
              >
                <el-option v-for="t in TIME_OPTIONS" :key="t" :label="t" :value="t" />
              </el-select>
              <span class="tilde">—</span>
              <el-select
                v-model="form.endTime"
                data-sel="ev-end"
                class="time-pick"
                filterable
                allow-create
                default-first-option
                :reserve-keyword="false"
                placeholder="结束（可空）"
                @change="clearTypedEv('end')"
                @visible-change="(v: boolean) => !v && commitTyped('end')"
              >
                <el-option v-for="t in TIME_OPTIONS" :key="t" :label="t" :value="t" />
              </el-select>
            </template>
          </div>

          <p class="hint">
            {{ timeHint }}
          </p>
        </div>
      </el-form-item>

      <!-- 发生地点 -->
      <el-form-item label="发生地点" prop="location">
        <div class="place-box">
          <!-- 常用地点，点击覆盖输入 -->
          <div class="chips">
            <button
              v-for="p in PLACES"
              :key="p"
              type="button"
              class="chip"
              :class="{ on: form.location === p }"
              @click="form.location = p"
            >
              {{ p }}
            </button>
          </div>
          <el-input
            v-model="form.location"
            placeholder="比如：学校图书馆三楼"
            maxlength="50"
            show-word-limit
          />
        </div>
      </el-form-item>

      <!-- 标签 -->
      <el-form-item label="标签">
        <div class="chips">
          <button
            v-for="t in EVENT_TAGS"
            :key="t"
            type="button"
            class="chip"
            :class="{ on: form.tag === t }"
            @click="form.tag = t"
          >
            <span class="dot" :style="{ background: TAG_COLOR[t] }" />{{ t }}
          </button>
        </div>
      </el-form-item>

      <!-- 重要度 -->
      <el-form-item label="重要度">
        <!-- 五颗星 -->
        <el-rate
          v-model="form.importance"
          :max="5"
          :colors="RATE_COLORS"
          void-color="#E6DED8"
        />
      </el-form-item>

      <!-- 心情 -->
      <el-form-item label="心情">
        <div class="chips">
          <button
            v-for="m in EVENT_MOODS"
            :key="m.key"
            type="button"
            class="chip mood"
            :class="{ on: form.mood === m.key }"
            @click="form.mood = m.key"
          >
            <span class="face">{{ m.face }}</span>{{ m.key }}
          </button>
        </div>
      </el-form-item>

      <!-- 详情 -->
      <el-form-item label="详情">
        <el-input
          v-model="form.content"
          type="textarea"
          :rows="4"
          maxlength="1000"
          show-word-limit
          placeholder="可以不填"
        />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <!-- 保存 -->
      <el-button type="primary" :loading="submitting" @click="onSubmit">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import {
  createEvent,
  updateEvent,
  type CreateEventInput,
  type EventItem,
} from '@/api/events'
import {
  EVENT_MOODS,
  EVENT_TAGS,
  TAG_COLOR,
  monthDay,
  type EventMood,
  type EventTag,
} from '@/constants/event'
import { TIME_OPTIONS, normalizeTime } from '@/constants/time'

// 弹窗开关，v-model
const visible = defineModel<boolean>({ required: true })
// 传事件即编辑，否则新建
const props = defineProps<{ event?: EventItem | null }>()
const isEdit = computed(() => Boolean(props.event))
// 保存后回传事件
const emit = defineEmits<{ saved: [event: EventItem] }>()

const formRef = ref<FormInstance>()
const submitting = ref(false)

// 常用地点
const PLACES = ['学校', '公司', '家']
// 星星颜色
const RATE_COLORS = ['#A99584', '#A99584', '#A99584']

const form = reactive({
  title: '',
  mode: 'single' as 'single' | 'range',
  withTime: false,
  // 日期用字符串，避免时区偏移
  startDate: '',
  endDate: '',
  startTime: '',
  endTime: '',
  location: '',
  tag: '学习' as EventTag,
  mood: '开心' as EventMood,
  importance: 3,
  content: '',
})

// 表单校验规则
const rules: FormRules = {
  title: [{ required: true, message: '请填写发生事件', trigger: 'blur' }],
  startDate: [{ required: true, message: '请选择日期', trigger: 'change' }],
  location: [{ required: true, message: '请填写发生地点', trigger: 'blur' }],
}

// 禁用早于开始日期的日子
function beforeStart(d: Date): boolean {
  if (!form.startDate) return false
  const [y, m, dd] = form.startDate.split('-').map(Number)
  return d.getTime() < new Date(y!, m! - 1, dd!).getTime()
}

// 实时预览当前时间组合
const timeHint = computed(() => {
  if (!form.startDate) return '先选日期'
  const day = monthDay(form.startDate)
  if (form.mode === 'range') {
    if (!form.endDate) return '跨天事件需要选结束日期'
    const end = monthDay(form.endDate)
    if (!form.withTime) return `${day} – ${end}（跨天）`
    if (!form.startTime) return '打开具体时间后，开始时间必填'
    return `${day} ${form.startTime} – ${end}${form.endTime ? ' ' + form.endTime : ''}`
  }
  if (!form.withTime) return `${day}（全天）`
  if (!form.startTime) return '打开具体时间后，开始时间必填'
  return form.endTime
    ? `${day} ${form.startTime}–${form.endTime}`
    : `${day} ${form.startTime}`
})

// 开关具体时间，收起时清空
function toggleTime() {
  form.withTime = !form.withTime
  if (!form.withTime) {
    form.startTime = ''
    form.endTime = ''
  }
}

// 打开时填充表单
function fillForm() {
  const e = props.event
  // 清掉上次校验提示
  formRef.value?.clearValidate()

  if (!e) {
    // 新建：填默认值
    const d = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    form.title = ''
    form.mode = 'single'
    form.withTime = false
    form.startDate = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    form.endDate = ''
    form.startTime = ''
    form.endTime = ''
    form.location = ''
    form.tag = '学习'
    form.mood = '开心'
    form.importance = 3
    form.content = ''
    return
  }

  // 编辑：回填数据
  form.title = e.title
  form.mode = e.endDate ? 'range' : 'single'
  form.withTime = Boolean(e.startTime)
  form.startDate = e.startDate
  form.endDate = e.endDate ?? ''
  form.startTime = e.startTime ?? ''
  form.endTime = e.endTime ?? ''
  form.location = e.location
  form.tag = e.tag
  form.mood = e.mood
  form.importance = e.importance
  form.content = e.content ?? '' // null → ''，不然输入框里会显示 "null"
}

// 打开时重置表单
watch(visible, (open) => {
  if (open) fillForm()
})

// 边打边记，收起时提交
const typedText: Record<string, string> = {}

function onTimeInput(e: Event) {
  const el = e.target as HTMLInputElement | null
  if (!el || el.tagName !== 'INPUT') return
  const key = el.closest<HTMLElement>('[data-sel]')?.dataset.sel
  if (!key) return
  typedText[key] = el.value
}

// 选中后清掉记录
function clearTypedEv(kind: 'start' | 'end') {
  delete typedText[`ev-${kind}`]
}

// Esc 放弃输入
function onTimeEsc(e: KeyboardEvent) {
  const key = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-sel]')?.dataset.sel
  if (key) delete typedText[key]
}

function commitTyped(kind: 'start' | 'end') {
  const key = `ev-${kind}`
  const text = (typedText[key] ?? '').trim()
  delete typedText[key]
  if (!text) return
  const v = normalizeTime(text)
  if (!v) return
  if (kind === 'start') form.startTime = v
  else form.endTime = v
}

async function onSubmit() {
  // 防重复提交
  if (submitting.value) return

  const ok = await formRef.value?.validate().catch(() => false)
  if (!ok) return

  // 跨天额外校验
  if (form.mode === 'range') {
    if (!form.endDate) {
      ElMessage.warning('跨天事件要选结束日期')
      return
    }
    if (form.endDate < form.startDate) {
      // 字符串比较即日期比较
      ElMessage.warning('结束日期不能早于开始日期')
      return
    }
    if (form.endDate === form.startDate) {
      // 同一天按单天处理
      form.mode = 'single'
      form.endDate = ''
    }
  }

  if (form.withTime) {
    if (!form.startTime) {
      ElMessage.warning('请选择开始时间')
      return
    }
    // 补齐零后再比较
    const s = normalizeTime(form.startTime)
    const e = form.endTime ? normalizeTime(form.endTime) : null
    if (!s || (form.endTime && !e)) {
      ElMessage.warning('时间要写成 HH:mm，比如 09:30')
      return
    }
    form.startTime = s
    if (e) form.endTime = e
    // 结束须晚于开始
    if (!form.endDate && e && e <= s) {
      ElMessage.warning('结束时间要晚于开始时间')
      return
    }
  }

  // 组装请求体，空值传 null
  const payload: CreateEventInput = {
    title: form.title.trim(),
    content: form.content.trim() || null,
    startDate: form.startDate,
    startTime: form.withTime ? form.startTime : null,
    endDate: form.mode === 'range' ? form.endDate : null,
    // 未填时间就传 null
    endTime: form.withTime && form.endTime ? form.endTime : null,
    location: form.location.trim(),
    tag: form.tag,
    mood: form.mood,
    importance: form.importance,
  }

  submitting.value = true
  try {
    const current = props.event
    const res = current
      ? await updateEvent(current.id, payload)
      : await createEvent(payload)
    ElMessage.success(current ? '已保存' : '已添加')
    visible.value = false
    emit('saved', res.event)
  } catch {
    // 拦截器已提示，弹窗保持打开
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
/* 时间区 */
.time-box {
  width: 100%;
}
.time-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
/* 两行时间之间留距 */
.time-row + .time-row {
  margin-top: 8px;
}
.date-pick {
  width: 148px;
}
.time-pick {
  width: 118px;
}
.tilde {
  color: var(--ink-3);
  font-size: 12px;
}
.toggle-time {
  font-size: 12px;
  padding: 0;
}
.hint {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--ink-3);
  /* 等宽数字防抖 */
  font-variant-numeric: tabular-nums;
}

/* 地点 / 标签 / 心情 */
.place-box {
  width: 100%;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 11px;
  font-size: 12px;
  color: var(--ink-2);
  background: var(--surface);
  /* 发丝线边框 */
  border: 1px solid var(--hairline);
  border-radius: 999px;
  cursor: pointer;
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
}
/* 选中时圆点变浅 */
.chip.on .dot {
  background: #fdfbf9 !important;
}

/* 颜文字等宽 */
.mood .face {
  font-family: ui-monospace, Consolas, 'Courier New', monospace;
  font-size: 11px;
  letter-spacing: -0.2px;
}
</style>

<!-- 弹窗挂在 body 上，只能用全局样式收窄 -->
<style>
@media (max-width: 640px) {
  .el-dialog.event-dialog {
    width: calc(100vw - 32px);
    margin: 12vh auto 24px;
    border-radius: 16px;
  }
  .el-dialog.event-dialog .el-dialog__body {
    padding: 8px 18px 18px;
  }
}
</style>
