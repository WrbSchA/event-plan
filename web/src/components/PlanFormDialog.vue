<template>
  <!-- 计划弹窗,: ->v-bind单向绑定 -->
  <el-dialog
    v-model="visible"
    title="新建计划"
    width="560px"
    :close-on-click-modal="false"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-position="top"> 
      <el-form-item label="标题" prop="title">
        <el-input v-model="form.title" placeholder="想做成什么事" maxlength="200" show-word-limit />
      </el-form-item>

      <el-form-item label="描述" prop="description">
        <el-input
         v-model="form.description"
         type="textarea"
         :rows="2"
         maxlength="5000"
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
            placeholder="可以不填" />
        </el-form-item>
        <el-form-item label="截止日期" class="date-item">
          <el-date-picker
            v-model="form.dueDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="可以不填" />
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
        
      <el-form-item label="步骤">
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
import { reactive,ref } from 'vue';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { createPlan, PLAN_STATUS, PLAN_STATUS_LIST, type PlanStatus } from '@/api/plans'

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
  title: [{ required: true, message: '请填标题', trigger: 'blur' }],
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

async function onSubmit() {
  if (submitting.value) return

  const ok = await formRef.value?.validate().catch(() => false)
  if (!ok) return

  // ★ 空行不是错误，是"我不想填这一行"，所以过滤掉而不是报错
  const steps = form.steps.map((s) => s.content.trim()).filter(Boolean)

  submitting.value = true
  try {
    await createPlan({
      title: form.title,
      description: form.description || null,
      // 已经是 'YYYY-MM-DD' 了，直接传，不需要任何转换
      startDate: form.startDate,
      dueDate: form.dueDate,
      status: form.status,
      steps,
    })
    ElMessage.success('已创建')
    visible.value = false
    emit('saved')
  } catch {
    /* 拦截器已经提示，保持弹窗打开让用户改 */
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