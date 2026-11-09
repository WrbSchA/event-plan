<template>
  <!-- :close-on-click-modal="false" 防止手滑点外面把填了一半的表单关掉 -->
    <el-dialog
    v-model="visible"
    :title="isEdit ? '编辑事件' : '新建事件'"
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
        <!-- 下拉 + 就地新建按钮并排。flex 让按钮宽度固定、下拉吃掉剩余空间 -->
        <div class="tag-field">
          <!-- multiple 让 v-model 变成数组；:value 绑 id 而不是整个对象 -->
          <el-select
            v-model="form.tagIds"
            multiple
            placeholder="可以不选"
            style="flex: 1"
          >
            <el-option v-for="t in tags" :key="t.id" :label="t.name" :value="t.id" />
          </el-select>
          <!-- 标签不属于任何事件，必须单独建：这里是先调 POST /api/tags，
               成功了再把它塞进下拉并选中，不是"等保存事件时一起提交" -->
          <el-button :loading="creatingTag" @click="onCreateTag">+ 新建</el-button>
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
import { computed, reactive, ref, watch } from 'vue'
// FormInstance 是 el-form 的实例类型，FormRules 是校验规则的类型
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { createEvent,updateEvent,type EventItem } from '@/api/events'
import { createTag, listTags, type TagItem } from '@/api/tags'

// defineModel 是 Vue 3.4+ 的语法糖：
// 父组件写 <EventFormDialog v-model="visible" />，这里就能直接读写 visible
// 它等价于 props.modelValue + emit('update:modelValue')，但不用手写
const visible = defineModel<boolean>({ required: true })
// 父组件什么都不传 / 传 null → 新建模式
// 父组件传了一条事件 → 编辑模式
// 用一个 prop 表达两种模式，比再加一个 mode: 'create' | 'edit' 更不容易出现
// "mode 说 edit 但 event 是 null"这种矛盾状态
const props = defineProps<{ event?: EventItem | null }>()
// isEdit 从 prop 算出来，不额外维护一份布尔值——避免两份状态打架
const isEdit = computed(() => Boolean(props.event))
const emit = defineEmits<{ saved: [] }>()   // 新建和编辑都算"保存"
// 四个状态
const formRef = ref<FormInstance>()
const submitting = ref(false)  //控制按钮 loading + 防重复提交
const creatingTag = ref(false)  // 单独一个 loading：建标签和存事件是两件事
const tags = ref<TagItem[]>([])  //下拉框选项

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
  // trigger: 'blur'失焦时校验
  title: [{ required: true, message: '请填标题', trigger: 'blur' }],
  // 变化时校验
  happenedAt: [{ required: true, message: '请选择时间', trigger: 'change' }],
}
// 每次打开弹窗时，决定表单里填什么
function fillForm() {
  const e = props.event

  if (e) {
    // 编辑模式：把已有数据回填进去
    form.title = e.title
    form.content = e.content ?? ''          // null → ''，不然输入框会显示 "null"
    // ★ 关键：后端给的是 ISO 字符串，日期组件要 Date 对象
    //   直接塞字符串进去，日期框会是空白的（而且你还以为数据丢了）
    form.happenedAt = new Date(e.happenedAt)
    form.importance = e.importance
    // 标签在 event 里是对象数组，表单里只要 id 数组
    form.tagIds = e.tags.map((t) => t.id)
  } else {
    // 新建模式：清空
    form.title = ''
    form.content = ''
    form.happenedAt = new Date()
    form.importance = 3
    form.tagIds = []
  }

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
  fillForm()                                  
  if (tags.value.length > 0) return
  try {
    tags.value = (await listTags()).list
  } catch {
    /* 拦截器已经提示过了，这里不重复弹 */
  }
})

// 就地新建标签
// ★ 这是"立即落库"，不是"随事件一起提交"：点确定的那一刻标签就已经进库了，
//   之后你点「取消」关掉弹窗，这个标签也会留在库里（可能变成没人用的孤儿标签）。
//   这是常见取舍——标签是可复用资源，下次还能选。
async function onCreateTag() {
  let name = ''
  try {
    // ElMessageBox.prompt 返回的是 Promise；用户点「取消」会 reject，
    // 所以必须 try/catch，否则控制台会冒一个 Uncaught (in promise)
    const res = await ElMessageBox.prompt('给标签起个名字', '新建标签', {
      inputPattern: /^\S.{0,19}$/,        // 1~20 个字，且不能以空格开头
      inputErrorMessage: '1~20 个字，不能以空格开头',
      confirmButtonText: '创建',
      cancelButtonText: '取消',
    })
    name = res.value.trim()
  } catch {
    return   // 用户取消，什么都不做
  }

  creatingTag.value = true
  try {
    const { tag } = await createTag({ name })
    // 塞进下拉选项，并直接选中——用户点「新建」显然就是想用它
    tags.value.push(tag)
    form.tagIds.push(tag.id)
  } catch {
    /* 重名会返回 409，拦截器已经弹过提示，这里不重复弹 */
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

    // 两种模式只在这里分叉，其余（校验、转换、错误处理）完全共用
  const payload = {
    title: form.title,
    content: form.content || null,
    happenedAt: new Date(form.happenedAt).toISOString(),
    importance: form.importance,
    tagIds: form.tagIds,
  }

  submitting.value = true
  try {
    const current = props.event
    if (current) {
      await updateEvent(current.id, payload)   // 编辑：带上 id
    } else {
      await createEvent(payload)               // 新建
    }
    ElMessage.success(isEdit.value ? '已保存' : '已添加')
    visible.value = false
    emit('saved')                              // ← 原来是 emit('created')
  } catch {
    /* 拦截器已经弹了错误提示，这里保持弹窗打开，让用户改 */
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
/* 下拉框吃掉剩余宽度，「+ 新建」按钮保持自己的宽度 */
.tag-field {
  display: flex;
  gap: 8px;
  width: 100%;
}
</style>

