<template>
  <!-- 计划弹窗,: ->v-bind单向绑定 -->
  <el-dialog
    v-model="visible"
    :title="props.plan ? '编辑计划' : '新建计划'"
    width="560px"
    :close-on-click-modal="false"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-position="top"> 
      <el-form-item label="目标" prop="title">
        <el-input v-model="form.title" placeholder="想做成什么事" maxlength="25" show-word-limit />
      </el-form-item>

      <el-form-item label="描述" prop="description">
        <el-input
         v-model="form.description"
         type="textarea"
         :rows="3"
         maxlength="200"
         show-word-limit
         placeholder="可以不填" />
      </el-form-item>

      <div class="date-row">
        <el-form-item label="开始日期" class="date-item">
          <!-- ★ value-format：v-model 拿到的直接是 'YYYY-MM-DD' 字符串
               不写的话拿到的是 Date 对象，toISOString() 一换算就会差一天 -->
          <el-date-picker
            v-model="form.startDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="默认今天" />
        </el-form-item>
        <!-- 截止日期必填：prop + rules 里的 dueDate 才会出现红色星号 -->
        <el-form-item label="截止日期" prop="dueDate" class="date-item">
          <el-date-picker
            v-model="form.dueDate"
            type="date"
            value-format="YYYY-MM-DD"
            :disabled-date="beforeStart"
            placeholder="必填" />
        </el-form-item>
      </div>

      <el-form-item label="状态">
        <!-- 遍历 PLAN_STATUS_LIST 生成单选按钮：以后改文案只改 PLAN_STATUS，模板不用动 -->
        <el-radio-group v-model="form.status">
          <el-radio-button v-for="s in PLAN_STATUS_LIST" :key="s" :value="s">
            {{ PLAN_STATUS[s].label }}
          </el-radio-button>
        </el-radio-group>
      </el-form-item>
        
      <!-- ★ 编辑模式下不显示步骤区：
       步骤有 isDone 状态，如果在编辑里增删，"整体替换"会把勾选状态全丢掉。
       步骤的增删和勾选都放在详情页，各走各的接口 -->
      <el-form-item v-if="!props.plan" label="步骤">
        <div class="steps">
          <!-- ★ :key 用 s.id 而不是下标 i
               用下标的话，删除中间一行会让下面几行的输入内容错位 -->
        <div v-for="(s,i) in form.steps" :key="s.id" class="step-row">
          <span class="step-no">{{ i+1 }}</span>
          <el-input
            v-model="s.content"
            placeholder="这一步要做什么"
            maxlength="500"
            @keyup.enter="addStep" />
          <el-button link type="danger" @click="removeStep(i)">删除</el-button>
        </div>
        <el-button link type="primary" :disabled="form.steps.length>=20" @click="addStep">
          + 添加一步
        </el-button>
        </div>
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible=false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="onSubmit">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { reactive,ref,watch } from 'vue';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import {
  createPlan,
  updatePlan,
  PLAN_STATUS,
  PLAN_STATUS_LIST,
  type PlanDetail,
  type PlanStatus,
} from '@/api/plans'

// ★ 不传 plan = 新建，传了 = 编辑。
//   可选 props 让一个组件干两件事，比复制一份 PlanEditDialog 更不容易走偏
const props = defineProps<{
  plan?: PlanDetail | null
}>()
const visible=defineModel<boolean>({required:true})
const emit=defineEmits<{saved:[]}>()
const formRef=ref<FormInstance>()
const submitting=ref(false)
let stepSeq=1

const form = reactive({
  title: '',
  description: '',
  // 日期用 string | null：value-format 给字符串，清空时给 null
  startDate: null as string | null,
  dueDate: null as string | null,
  status: 'DOING' as PlanStatus,
  // ★ 每一行是 { id, content } 而不是纯字符串
  //   因为 v-model 只能绑"对象的属性"，绑不了 v-for 的字符串别名
  steps: [{ id: stepSeq++, content: '' }] as { id: number; content: string }[],
})

const rules: FormRules = {
  title: [{ required: true, message: '请填写目标', trigger: 'blur' }],
  // ★ 必填规则挂在 dueDate 上，element 才会给这个 label 画红色星号
  dueDate: [{ required: true, message: '请选择截止日期', trigger: 'change' }],
}

// 本地日期字符串：'YYYY-MM-DD'
// 不能用 toISOString().slice(0,10)：北京时间早上 8 点前会算成昨天
function todayStr() {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// 截止日期不能早于开始日期。
// 返回 true = 这一天被禁用
function beforeStart(d: Date) {
  if (!form.startDate) return false
  const pad = (n: number) => String(n).padStart(2, '0')
  const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  return key < form.startDate
}

function addStep() {
  if (form.steps.length >= 20) return
  form.steps.push({ id: stepSeq++, content: '' })
}

function removeStep(i: number) {
  // 至少留一行，否则界面上出现一个空白的「步骤」区域，用户不知道从哪加
  if (form.steps.length === 1) {
    form.steps[0]!.content = ''
    return
  }
  form.steps.splice(i, 1)
}
// ★ 弹窗每次打开都要重新填一遍，所以监听 visible 变成 true，
//   不能用 onMounted —— 组件只在第一次创建时 mounted 一次，
//   之后再打开弹窗它是复用的，onMounted 不会再跑。
//   症状：第二次打开时看到的是上一次的内容
watch(visible, (open) => {
  if (!open) return

  const p = props.plan
  if (p) {
    // 编辑：把这条计划的数据灌进表单
    form.title = p.title
    // ★ 数据库是 string | null，表单用 ''。
    //   原因是 el-input 的 v-model 传 null 会显示成 "null" 四个字母
    form.description = p.description ?? ''
    // 日期本来就是 'YYYY-MM-DD' 字符串或 null，直接对上，不需要转换
    form.startDate = p.startDate
    form.dueDate = p.dueDate
    form.status = p.status
    // 不清空 steps：编辑模式下这一步区域根本不显示，
    // 而且清空它会导致下次新建时是空的——下面 else 分支会处理
  } else {
    // 新建：全部清空，回到初始状态
    form.title = ''
    form.description = ''
    // ★ 开始日期默认填今天：用户不改就是"今天开始"，
    //   和"选填"不矛盾 —— 选填指的是"可以改成别的日子或清空"，
    //   而清空之后后端还会兜底成今天
    form.startDate = todayStr()
    form.dueDate = null
    form.status = 'DOING'
    stepSeq = 1
    form.steps = [{ id: stepSeq++, content: '' }]
  }

  // 清掉上一次的校验红字：不清理的话，重新打开还显示"请填标题"
  formRef.value?.clearValidate()
})

async function onSubmit() {
  // 防重复提交：连点两下会发两个请求，建出两条一模一样的计划
  if (submitting.value) return

  // validate() 校验失败会 reject，catch 成 false
  const ok = await formRef.value?.validate().catch(() => false)
  if (!ok) return

  submitting.value = true
  try {
    if (props.plan) {
      // ── 编辑：只提交计划本身的字段，不传 steps
      // 为什么用 || null 而不是 ?? null：用户把描述清空后是 ''，
      // 用 || 才能把空字符串变成 null 存进库（?? 会保留 ''）
      await updatePlan(props.plan.id, {
        title: form.title,
        description: form.description || null,
        // ★ 日期直接传：null 表示"清空"，字符串表示"改成这天"
        //   后端 schema 是 z.union([dateString, z.null()])，两种都收
        startDate: form.startDate,
        dueDate: form.dueDate,
        status: form.status,
      })
      ElMessage.success('已保存')
    } else {
      // ── 新建：和第七天一样
      // 空行不是错误，是"我不想填这一行"，所以过滤掉而不是报错
      const steps = form.steps.map((s) => s.content.trim()).filter(Boolean)
      // ★ 这里必须再挡一次：校验规则挡的是"表单校验"，
      //   而类型上 dueDate 是 string | null，不收窄就传不进去
      const dueDate = form.dueDate
      if (!dueDate) {
        ElMessage.error('请选择截止日期')
        return
      }
      await createPlan({
        title: form.title,
        description: form.description || null,
        startDate: form.startDate,
        dueDate,
        status: form.status,
        steps,
      })
      ElMessage.success('已创建')
    }

    visible.value = false
    // 父组件靠这个事件知道"数据变了，该刷了"
    emit('saved')
  } catch {
    /* 拦截器已经弹过提示，弹窗保持打开让用户改 */
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.date-row {
  display: flex;
  gap: 12px;
}
/* flex: 1 让两个日期框平分一行 */
.date-item {
  flex: 1;
}
.steps {
  width: 100%;
}
.step-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
/* 序号固定宽，不参与压缩，避免数字和输入框贴在一起 */
.step-no {
  flex-shrink: 0;
  width: 18px;
  font-size: 12px;
  color: #999;
  text-align: right;
}
</style>