<template>
  <!-- :close-on-click-modal="false" 防止手滑点外面把填了一半的表单关掉 -->
  <el-dialog
    v-model="visible"
    :title="isEdit ? '编辑事件' : '新建事件'"
    width="560px"
    :close-on-click-modal="false"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-position="top">
      <!-- ① 发生事件 -->
      <el-form-item label="发生事件" prop="title">
        <el-input
          v-model="form.title"
          placeholder="一句话说清发生了什么"
          maxlength="25"
          show-word-limit
        />
      </el-form-item>

      <!-- ② 发生时间：单天/跨天 + 可选的起止时分 -->
      <el-form-item label="发生时间" prop="startDate">
        <div class="time-box">
          <!-- 第一行：单天/跨天 + 日期（跨天是两个日期） -->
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

            <!-- 只有跨天模式才出现第二个日期。
                 这样"两个日期框"本身就是跨天的视觉表达，不用读文字 -->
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

          <!-- 第二行：具体时间开关 + 展开后的起止时间 -->
          <div class="time-row" @input="onTimeInput" @keydown.esc="onTimeEsc">
            <el-button link class="toggle-time" @click="toggleTime">
              {{ form.withTime ? '− 收起具体时间' : '+ 添加具体时间' }}
            </el-button>

            <!-- ★ el-select 而不是 el-time-picker：
                 后者是"滚一下就写值"的（滚动即提交，OK 只负责关面板），
                 会出现"没点 OK 时间就进去了"。下拉列表点哪项才算选中。
                 12:03 这种不在 15 分钟序列上的值，打字 + 回车即可 -->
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

      <!-- ③ 发生地点：三个常用地点 + 输入框 -->
      <el-form-item label="发生地点" prop="location">
        <div class="place-box">
          <!-- 点 chip 是"覆盖"输入框，不是追加：
               用户点「学校」的意思是"就在学校"，不是"学校+原来输入的字"。
               覆盖之后还能继续编辑，比如改成「学校图书馆三楼」 -->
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

      <!-- ④ 标签：四个固定选项，默认「学习」 -->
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

      <!-- ⑤ 重要度：五颗星 -->
      <el-form-item label="重要度">
        <!-- el-rate 默认是金黄色 #F7BA2A，在米色纸上像贴了张便利贴。
             用米色往深调出来的暖棕，未点亮用发丝线的颜色 -->
        <el-rate
          v-model="form.importance"
          :max="5"
          :colors="RATE_COLORS"
          void-color="#E6DED8"
        />
      </el-form-item>

      <!-- ⑥ 心情：四个颜文字 -->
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

      <!-- ⑦ 详情 -->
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
      <!-- :loading 会自动禁用按钮，配合 onSubmit 里的双保险 -->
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

// defineModel 是 Vue 3.4+ 的语法糖：
// 父组件写 <EventFormDialog v-model="visible" />，这里就能直接读写
const visible = defineModel<boolean>({ required: true })
// 传了一条事件 = 编辑模式，什么都不传 = 新建模式
const props = defineProps<{ event?: EventItem | null }>()
const isEdit = computed(() => Boolean(props.event))
// ★ 把保存后的那条事件回传给父组件：
//   父组件要靠 id 决定"保存完选中哪一条"，
//   只 emit 一个空信号的话，它得再去列表里猜哪条是新的
const emit = defineEmits<{ saved: [event: EventItem] }>()

const formRef = ref<FormInstance>()
const submitting = ref(false)

// 地点快捷选项：用户 80% 的事件发生在这三个地方
const PLACES = ['学校', '公司', '家']
// 星星的三档颜色（Element 会按 value 取中间那档，这里三档同色）
const RATE_COLORS = ['#A99584', '#A99584', '#A99584']

const form = reactive({
  title: '',
  mode: 'single' as 'single' | 'range',
  withTime: false,
  // ★ 日期用字符串（'YYYY-MM-DD'）而不是 Date：
  //   el-date-picker 配 value-format="YYYY-MM-DD" 时 v-model 就是字符串，
  //   全程不碰 Date，也就不会有时区把日期挪一天的问题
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

// 日期规则：
// 跨天时结束日期是必填的，而且不能早于开始日期。
// 用 validator 而不是两个独立规则，因为"结束日期合不合法"取决于开始日期
const rules: FormRules = {
  title: [{ required: true, message: '请填写发生事件', trigger: 'blur' }],
  startDate: [{ required: true, message: '请选择日期', trigger: 'change' }],
  location: [{ required: true, message: '请填写发生地点', trigger: 'blur' }],
}

// 跨天时，早于开始日期的日子不可选。
// disabled-date 收到的是"本地零点"的 Date，所以用本地构造来比
function beforeStart(d: Date): boolean {
  if (!form.startDate) return false
  const [y, m, dd] = form.startDate.split('-').map(Number)
  return d.getTime() < new Date(y!, m! - 1, dd!).getTime()
}

// 时间框下面那行小字：把"现在这一组值会被理解成什么"实时告诉用户。
// 这一行省掉了三种显示规则的文档，也让用户能自查填对没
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

// 打开/收起具体时间。
// 收起时要把时间清空，否则用户看着"没有具体时间"，
// 保存出去的却是上一次填的 14:00 —— 这种"看不见的脏数据"最难查
function toggleTime() {
  form.withTime = !form.withTime
  if (!form.withTime) {
    form.startTime = ''
    form.endTime = ''
  }
}

// 每次打开弹窗时决定表单里填什么
function fillForm() {
  const e = props.event
  // 清掉上一次校验留下的红字，否则会出现"改完了红字还在"
  formRef.value?.clearValidate()

  if (!e) {
    // 新建：日期默认今天，标签默认学习，心情默认开心（都是使用频率最高的）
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

  // 编辑：把已有数据回填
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

// 只在打开时重置，关闭时不动（关闭动画期间还要渲染内容，
// 立刻清空会让用户看到表单"闪一下变空"）
watch(visible, (open) => {
  if (open) fillForm()
})

// 面板收起时，把输入框里"打了一半"的时间收下来。
// allow-create 只在按回车时创建选项，点外部就直接丢了 ——
// 用户会以为"我明明填了 12:03，怎么一保存没了"。
// ★ 不能等面板关了再去读输入框：Element 在 expanded 变 false 的同一个 tick
//   里就把内部 inputValue 清空了，读到的永远是空串。所以边打边记。
const typedText: Record<string, string> = {}

function onTimeInput(e: Event) {
  const el = e.target as HTMLInputElement | null
  if (!el || el.tagName !== 'INPUT') return
  const key = el.closest<HTMLElement>('[data-sel]')?.dataset.sel
  if (!key) return
  typedText[key] = el.value
}

// 真的选中了某一项 → 记录作废，别让它覆盖选中的值
function clearTypedEv(kind: 'start' | 'end') {
  delete typedText[`ev-${kind}`]
}

// Esc = 放弃这次输入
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
  // 双保险：按钮有 loading，但回车也可能触发
  if (submitting.value) return

  const ok = await formRef.value?.validate().catch(() => false)
  if (!ok) return

  // 跨天的额外校验：这三条不适合写在 rules 里（它们跨两个字段），
  // 与其写三个笨重的 validator，不如在这里集中判一次
  if (form.mode === 'range') {
    if (!form.endDate) {
      ElMessage.warning('跨天事件要选结束日期')
      return
    }
    if (form.endDate < form.startDate) {
      // 字符串比较对 'YYYY-MM-DD' 就是日期比较
      ElMessage.warning('结束日期不能早于开始日期')
      return
    }
    if (form.endDate === form.startDate) {
      // 同一天其实不算跨天，直接纠正成单天，比报错友好
      form.mode = 'single'
      form.endDate = ''
    }
  }

  if (form.withTime) {
    if (!form.startTime) {
      ElMessage.warning('请选择开始时间')
      return
    }
    // 下拉允许手输（allow-create），所以进来的是 '9:5' 这种也要收；
    // 先补零成 'HH:mm' 再比较，否则 '9:5' 和 '09:05' 会被当成两个不同的值，
    // "结束晚于开始"的判断会直接失效
    const s = normalizeTime(form.startTime)
    const e = form.endTime ? normalizeTime(form.endTime) : null
    if (!s || (form.endTime && !e)) {
      ElMessage.warning('时间要写成 HH:mm，比如 09:30')
      return
    }
    form.startTime = s
    if (e) form.endTime = e
    // 同一天、都填了时间 → 结束必须晚于开始
    if (!form.endDate && e && e <= s) {
      ElMessage.warning('结束时间要晚于开始时间')
      return
    }
  }

  // 组装请求体。★ 所有"可选但为空"的字段统一传 null，
  // 不传 ''：后端 zod 只认 null / 省略，'' 会被判成格式错误
  const payload: CreateEventInput = {
    title: form.title.trim(),
    content: form.content.trim() || null,
    startDate: form.startDate,
    startTime: form.withTime ? form.startTime : null,
    endDate: form.mode === 'range' ? form.endDate : null,
    // 结束时间只在"打开了具体时间且填了"时提交，
    // 否则会变成"14:00 到空字符串"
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
    // 拦截器已经弹过提示，这里保持弹窗打开，让用户改
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
/* ── 时间区：两行竖排 ── */
.time-box {
  width: 100%;
}
.time-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
/* 第二行和第一行之间留一点距离，否则两组控件会连成一片 */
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
  /* 等宽数字：时间变化时这行字不会左右抖 */
  font-variant-numeric: tabular-nums;
}

/* ── 地点 / 标签 / 心情：统一的 chip 组 ── */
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
  /* 用发丝线而不是深色边：四个并排的深色边框会抢走表单本身 */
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
/* 选中态：深灰实底 + 米白字，和侧边栏选中项同一套语言 */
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
/* 选中时小圆点要变浅，否则深色点压在深色底上看不见 */
.chip.on .dot {
  background: #fdfbf9 !important;
}

/* 颜文字：等宽字体让 >u< / T-T / `^´ / ·-· 四个宽度一致 */
.mood .face {
  font-family: ui-monospace, Consolas, 'Courier New', monospace;
  font-size: 11px;
  letter-spacing: -0.2px;
}
</style>
