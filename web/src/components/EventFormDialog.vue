<template>
  <!-- :close-on-click-modal="false" 防止手滑点外面把填了一半的表单关掉 -->
  <el-dialog
    v-model="visible"
    title="新建事件"
    width="520px"
    :close-on-click-modal="false"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-position="top">
      <el-form-item label="标题" prop="title">
        <!-- prop 必须和 rules 里的键名一致，否则校验不生效 -->
        <el-input
          v-model="form.title"
          placeholder="一句话说清发生了什么"
          maxlength="200"
          show-word-limit
        />
      </el-form-item>

      <el-form-item label="发生时间" prop="happenedAt">
        <!-- type="datetime" 才能同时选日期和时分；不给 value-format 就返回 Date -->
        <el-date-picker
          v-model="form.happenedAt"
          type="datetime"
          placeholder="选择日期和时间"
          style="width: 100%"
        />
      </el-form-item>

      <el-form-item label="标签">
        <!-- multiple 让 v-model 变成数组；:value 绑 id 而不是整个对象 -->
        <div class="tag-row">
          <el-select
            v-model="form.tagIds"
            multiple
            placeholder="可以不选"
            class="tag-select"
          >
            <el-option v-for="t in tags" :key="t.id" :label="t.name" :value="t.id" />
          </el-select>
          <!-- 没有这个入口，空标签的新用户永远只能看到 No data -->
          <el-button :loading="creatingTag" @click="onCreateTag">新建</el-button>
        </div>
      </el-form-item>

      <el-form-item label="重要度">
        <!-- el-rate 的 v-model 是 number，正好对上 importance -->
        <el-rate v-model="form.importance" :max="5" />
      </el-form-item>

      <el-form-item label="正文">
        <el-input
          v-model="form.content"
          type="textarea"
          :rows="3"
          maxlength="5000"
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
import { reactive, ref, watch } from 'vue'
// FormInstance 是 el-form 的实例类型，FormRules 是校验规则的类型
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { createEvent } from '@/api/events'
import { createTag, listTags, type TagItem } from '@/api/tags'

// defineModel 是 Vue 3.4+ 的语法糖：
// 父组件写 <EventFormDialog v-model="visible" />，这里就能直接读写 visible
// 它等价于 props.modelValue + emit('update:modelValue')，但不用手写
const visible = defineModel<boolean>({ required: true })

// 只上报"发生了一件事"，不告诉父组件"你该怎么刷新"
const emit = defineEmits<{ created: [] }>()

const formRef = ref<FormInstance>()
const submitting = ref(false)
const tags = ref<TagItem[]>([])
const creatingTag = ref(false)

// reactive 让整个对象变成响应式，v-model 才能双向绑定到每个字段
const form = reactive({
  title: '',
  content: '',
  happenedAt: new Date(),
  importance: 3,
  // 断言成 number[]，否则 TS 会推成 never[]，:value 绑不上去
  tagIds: [] as number[],
})

// 前端校验规则：只为体验，不是安全边界
const rules: FormRules = {
  title: [{ required: true, message: '请填标题', trigger: 'blur' }],
  happenedAt: [{ required: true, message: '请选择时间', trigger: 'change' }],
}

function reset() {
  form.title = ''
  form.content = ''
  form.happenedAt = new Date()
  form.importance = 3
  form.tagIds = []
  // 清掉上一次校验留下的红字，否则"改完了红字还在"
  formRef.value?.clearValidate()
}

// 监听"弹窗打开"这件事。
// 三个设计点：
//   1. 每次打开都重置表单，不然上次的内容还留着
//   2. 只在第一次打开时拉标签（tags.length 判断），避免每次开都请求
//   3. 拉取失败不阻塞弹窗，用户仍然可以只填标题就保存
watch(visible, async (open) => {
  if (!open) return
  reset()
  if (tags.value.length > 0) return
  try {
    tags.value = (await listTags()).list
  } catch {
    /* 拦截器已经提示过了，这里不重复弹 */
  }
})

// 新建标签：用 ElMessageBox.prompt 而不是再套一层 el-dialog
// 只填一个名字，弹个输入框最省事，也不会和外面的 el-dialog 抢焦点
async function onCreateTag() {
  let name: string
  try {
    const result = await ElMessageBox.prompt('给标签起个名字（最多 30 字）', '新建标签', {
      confirmButtonText: '创建',
      cancelButtonText: '取消',
      // 前端只管"能不能交"，真正的边界在后端 zod
      inputValidator: (v: string) => {
        const s = (v ?? '').trim()
        if (!s) return '标签名不能为空'
        if (s.length > 30) return '标签名最长 30 个字'
        return true
      },
    })
    name = result.value.trim()
  } catch {
    // 点"取消"或按 ESC 时 prompt 会 reject，这不是错误，直接返回
    return
  }

  creatingTag.value = true
  try {
    const { tag } = await createTag({ name })
    // 直接塞进本地数组，不用重新拉一遍列表——省一次请求
    tags.value = [...tags.value, tag]
    // 顺手选中，省用户再点一次
    form.tagIds = [...form.tagIds, tag.id]
    ElMessage.success('标签已创建')
  } catch {
    // 重名会返回 409，拦截器已经弹过提示，这里不再重复弹
  } finally {
    creatingTag.value = false
  }
}

async function onSubmit() {
  // 双保险：按钮虽然有 loading，但回车键也可能触发
  if (submitting.value) return

  // validate() 校验不通过会 reject，用 catch 转成 false
  const ok = await formRef.value?.validate().catch(() => false)
  if (!ok) return

  submitting.value = true
  try {
    await createEvent({
      title: form.title,
      // 空字符串转成 null：后端约定"空"就是 null，不要传 '' 让库里出现两种空值
      content: form.content || null,
      // ★ 今天的经典坑：el-date-picker 的 v-model 给的是 Date 对象
      //   JSON 没有 Date 类型，axios 序列化时会调 toJSON()，
      //   但为了显式可控（也为了前端类型是 string），这里手动转 ISO
      happenedAt: new Date(form.happenedAt).toISOString(),
      importance: form.importance,
      tagIds: form.tagIds,
    })
    ElMessage.success('已添加')
    visible.value = false        // 关闭弹窗（写回父组件的 v-model）
    emit('created')              // 通知父组件：可以刷新了
  } catch {
    /* 拦截器已经弹了错误提示，这里保持弹窗打开，让用户改 */
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
/* 下拉和「新建」按钮并排：给 el-form-item 的内容撑满一行，
   再用 flex 让 select 吃掉剩余宽度，按钮保持自身宽度不被压缩 */
.tag-row {
  display: flex;
  gap: 8px;
  width: 100%;
}
.tag-select {
  flex: 1;
  min-width: 0; /* 少了这行，长标签名会把 select 撑破，按钮被挤出容器 */
}
</style>

