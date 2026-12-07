<!-- 计划弹窗：新建或编辑一条计划 -->
<template>
  <!-- 点击遮罩不关闭 -->
  <el-dialog
    v-model="visible"
    :title="props.plan ? '编辑计划' : '新建计划'"
    width="560px"
    class="plan-dialog"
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
          <!-- 日期取字符串 -->
          <el-date-picker
            v-model="form.startDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="默认今天" />
        </el-form-item>
        <!-- 截止日期必填 -->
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
        <!-- 状态单选 -->
        <el-radio-group v-model="form.status">
          <el-radio-button v-for="s in PLAN_STATUS_LIST" :key="s" :value="s">
            {{ PLAN_STATUS[s].label }}
          </el-radio-button>
        </el-radio-group>
      </el-form-item>
        
      <!-- 仅新建时显示步骤 -->
      <el-form-item v-if="!props.plan" label="步骤">
        <div class="steps">
          <!-- 用 id 作 key -->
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

// 传 plan 即编辑，否则新建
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
  // 日期用字符串或 null
  startDate: null as string | null,
  dueDate: null as string | null,
  status: 'DOING' as PlanStatus,
  // 步骤行，靠 id 绑 v-model
  steps: [{ id: stepSeq++, content: '' }] as { id: number; content: string }[],
})

const rules: FormRules = {
  title: [{ required: true, message: '请填写目标', trigger: 'blur' }],
  // 截止日期必填
  dueDate: [{ required: true, message: '请选择截止日期', trigger: 'change' }],
}

// 本地日期字符串 YYYY-MM-DD
function todayStr() {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// 禁用早于开始日期的日子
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
  // 至少留一行
  if (form.steps.length === 1) {
    form.steps[0]!.content = ''
    return
  }
  form.steps.splice(i, 1)
}
// 打开时重新填充表单
watch(visible, (open) => {
  if (!open) return

  const p = props.plan
  if (p) {
    // 编辑：回填数据
    form.title = p.title
    // 空值转成空字符串
    form.description = p.description ?? ''
    // 日期直接赋值
    form.startDate = p.startDate
    form.dueDate = p.dueDate
    form.status = p.status
    // 步骤区不显示，不动 steps
  } else {
    // 新建：清空表单
    form.title = ''
    form.description = ''
    // 开始日期默认今天
    form.startDate = todayStr()
    form.dueDate = null
    form.status = 'DOING'
    stepSeq = 1
    form.steps = [{ id: stepSeq++, content: '' }]
  }

  // 清掉上次校验提示
  formRef.value?.clearValidate()
})

async function onSubmit() {
  // 防重复提交
  if (submitting.value) return

  // 校验失败则中断
  const ok = await formRef.value?.validate().catch(() => false)
  if (!ok) return

  submitting.value = true
  try {
    if (props.plan) {
      // 编辑：不提交 steps
      await updatePlan(props.plan.id, {
        title: form.title,
        description: form.description || null,
        // 日期可为 null
        startDate: form.startDate,
        dueDate: form.dueDate,
        status: form.status,
      })
      ElMessage.success('已保存')
    } else {
      // 新建：过滤空步骤
      const steps = form.steps.map((s) => s.content.trim()).filter(Boolean)
      // 收窄 dueDate 类型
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
    // 通知父组件刷新
    emit('saved')
  } catch {
    /* 拦截器已提示，保持打开 */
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
/* 两个日期平分一行 */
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
/* 序号固定宽 */
.step-no {
  flex-shrink: 0;
  width: 18px;
  font-size: 12px;
  color: #999;
  text-align: right;
}
</style>

<!-- 弹窗挂在 body 上，scoped 选不到，只能用全局样式做手机适配 -->
<style>
@media (max-width: 640px) {
  .el-dialog.plan-dialog {
    /* 固定 560px 在手机上会横向溢出，这正是截图里右侧被裁掉的原因 */
    width: calc(100vw - 24px);
    margin: 6vh auto 16px;
    border-radius: 16px;
  }
  .el-dialog.plan-dialog .el-dialog__header {
    padding: 16px 18px 8px;
  }
  .el-dialog.plan-dialog .el-dialog__body {
    padding: 4px 18px 12px;
    /* 步骤多的时候在弹窗内滚动，不把整页撑长 */
    max-height: 66vh;
    overflow-y: auto;
  }
  /* 底部两个按钮各占一半，手指更好点 */
  .el-dialog.plan-dialog .el-dialog__footer {
    display: flex;
    gap: 10px;
    padding: 10px 18px 16px;
  }
  .el-dialog.plan-dialog .el-dialog__footer .el-button {
    flex: 1;
    margin-left: 0;
  }
  /* 日期两列：必须允许压缩，否则选择器的最小宽度会撑破容器 */
  .el-dialog.plan-dialog .date-row {
    gap: 10px;
  }
  .el-dialog.plan-dialog .date-item {
    flex: 1 1 0;
    min-width: 0;
  }
  .el-dialog.plan-dialog .date-item .el-date-editor {
    width: 100%;
  }
  /* 步骤行：序号 + 输入 + 删除，压紧间距 */
  .el-dialog.plan-dialog .step-row {
    gap: 6px;
  }
  .el-dialog.plan-dialog .step-row .el-input {
    min-width: 0;
  }
}
</style>