<!-- 设置页：个人资料、密码、登录状态 -->
<template>
  <!-- 外层容器 -->
  <section>
    <header class="head">
      <h2 class="title">设置</h2>
      <span class="sub">账号资料与安全</span>
    </header>

    <!-- 个人资料 -->
    <div class="panel">
      <h3 class="block-title">个人资料</h3>

      <!-- 资料表单 -->
      <el-form
        ref="profileRef"
        :model="profileForm"
        :rules="profileRules"
        label-width="92px"
        class="form"
      >
        <el-form-item label="邮箱">
          <!-- 邮箱只读 -->
          <el-input :model-value="auth.user?.email" disabled />
          <p class="tip">邮箱是账号的唯一标识，暂不支持修改</p>
        </el-form-item>

        <!-- 昵称，对应规则键 -->
        <el-form-item label="昵称" prop="nickname">
          <el-input
            v-model="profileForm.nickname"
            maxlength="10"
            show-word-limit
            placeholder="怎么称呼你"
          />
        </el-form-item>

        <el-form-item label="注册于">
          <el-input :model-value="joinedAt" disabled />
        </el-form-item>

        <el-form-item>
          <!-- 保存时防止连点 -->
          <el-button type="primary" :loading="savingProfile" @click="saveProfile">
            保存资料
          </el-button>
        </el-form-item>
      </el-form>
    </div>

    <!-- 修改密码 -->
    <div class="panel">
      <h3 class="block-title">修改密码</h3>
      <p class="block-desc">下次登录请使用新密码。</p>

      <!-- 独立表单 ref -->
      <el-form
        ref="passwordRef"
        :model="passwordForm"
        :rules="passwordRules"
        label-width="92px"
        class="form"
      >
        <el-form-item label="当前密码" prop="currentPassword">
          <!-- 密码小眼睛 -->
          <!-- 标为当前密码，避免填错格 -->
          <el-input
            v-model="passwordForm.currentPassword"
            type="password"
            show-password
            autocomplete="current-password"
          />
        </el-form-item>

        <el-form-item label="新密码" prop="newPassword">
          <el-input
            v-model="passwordForm.newPassword"
            type="password"
            show-password
            autocomplete="new-password"
          />
        </el-form-item>

        <el-form-item label="确认密码" prop="confirmPassword">
          <!-- 回车直接提交 -->
          <el-input
            v-model="passwordForm.confirmPassword"
            type="password"
            show-password
            autocomplete="new-password"
            @keyup.enter="savePassword"
          />
        </el-form-item>

        <el-form-item>
          <el-button type="primary" :loading="savingPassword" @click="savePassword">
            更新密码
          </el-button>
        </el-form-item>
      </el-form>
    </div>

    <!-- 登录状态 -->
    <div class="panel">
      <h3 class="block-title">登录状态</h3>
      <p class="block-desc">退出后需要重新登录才能查看自己的事件和计划。</p>
      <el-button @click="onLogout">退出登录</el-button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
// 类型导入加 type 前缀
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()

// 每个表单各一个 ref
const profileRef = ref<FormInstance>()
const passwordRef = ref<FormInstance>()

const savingProfile = ref(false)
const savingPassword = ref(false)

// 表单数据
const profileForm = reactive({
  // 昵称兜底为空串
  nickname: auth.user?.nickname ?? ''
})

const passwordForm = reactive({
  currentPassword: '',
  newPassword: '',
  confirmPassword: ''
})

// 昵称变化同步到表单
watch(
  () => auth.user?.nickname,
  (v) => {
    // 只覆盖真实字符串
    if (typeof v === 'string') profileForm.nickname = v
  },
  { immediate: true }
)

// 注册时间转本地日期
const joinedAt = computed(() => {
  const raw = auth.user?.createdAt
  if (!raw) return '—'
  const d = new Date(raw)
  // 补零
  const pad = (n: number) => String(n).padStart(2, '0')
  // 月份加一
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
})

// 校验规则
const profileRules: FormRules = {
  nickname: [
    // 提示写成人话
    { required: true, message: '昵称不能为空', trigger: 'blur' },
    { min: 1, max: 10, message: '昵称长度 1~10 个字', trigger: 'blur' }
  ]
}

// 确认密码校验
function checkConfirm(
  _rule: unknown,
  value: string,
  callback: (error?: Error) => void
) {
  if (!value) {
    callback(new Error('请再输入一次新密码'))
    return
  }
  if (value !== passwordForm.newPassword) {
    callback(new Error('两次输入的密码不一致'))
    return
  }
  // 通过时不传参
  callback()
}

const passwordRules: FormRules = {
  currentPassword: [
    { required: true, message: '请输入当前密码', trigger: 'blur' }
  ],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    // 长度与后端一致
    { min: 8, message: '新密码至少 8 位', trigger: 'blur' },
    {
      // 新旧密码不能相同
      validator: (_rule: unknown, value: string, cb: (e?: Error) => void) => {
        if (value && value === passwordForm.currentPassword) {
          cb(new Error('新密码不能和当前密码相同'))
          return
        }
        cb()
      },
      trigger: 'blur'
    }
  ],
  // 挂到 checkConfirm
  confirmPassword: [{ validator: checkConfirm, trigger: 'blur' }]
}

// 保存资料
async function saveProfile() {
  // 校验失败返回 false
  const valid = await profileRef.value?.validate().catch(() => false)
  if (!valid) return // 校验没过

  savingProfile.value = true
  try {
    // 去掉首尾空格
    await auth.updateProfile({ nickname: profileForm.nickname.trim() })
    // 成功提示
    ElMessage.success('昵称已更新')
  } catch {
    // 错误已由拦截器提示
  } finally {
    // 无论成败都解除 loading
    savingProfile.value = false
  }
}

// 更新密码
async function savePassword() {
  const valid = await passwordRef.value?.validate().catch(() => false)
  if (!valid) return

  savingPassword.value = true
  try {
    await auth.changePassword({
      currentPassword: passwordForm.currentPassword,
      // 确认密码不发给后端
      newPassword: passwordForm.newPassword
    })
    ElMessage.success('密码已更新，下次登录请使用新密码')

    // 清空表单与校验
    passwordRef.value?.resetFields()
  } catch {
    // 错误交给拦截器
  } finally {
    savingPassword.value = false
  }
}

// 退出登录
async function onLogout() {
  // 二次确认，防止误点
  try {
    await ElMessageBox.confirm('', '确定退出登录', {
      confirmButtonText: '退出',
      cancelButtonText: '取消',
      customClass: 'logout-confirm'
    })
  } catch {
    // 点了取消或关闭
    return
  }
  // logout 内部已兜底
  await auth.logout()
  // 用 replace 清掉历史
  router.replace('/login')
}
</script>

<style scoped>
/* 标签不换行 */
:deep(.el-form-item__label) {
  white-space: nowrap;
}

/* 页头 */
.head {
  display: flex;
  /* 标题与副标题基线对齐 */
  align-items: baseline;
  gap: 10px;
  margin-bottom: 16px;
}
.title {
  /* 标题字号 */
  font-size: 26px;
  font-weight: 600;
  margin: 0;
  color: var(--ink);
}
.sub {
  font-size: 13px;
  color: var(--ink-3);
}

/* 白卡 */
.panel {
  background: var(--surface);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  padding: 20px 24px;
  box-shadow: var(--shadow-card);
}
/* 卡片间距 */
.panel + .panel {
  margin-top: 16px;
}

.block-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
  margin: 0 0 4px;
}
.block-desc {
  font-size: 12px;
  color: var(--ink-3);
  margin: 0 0 16px;
}

/* 限制表单宽度 */
.form {
  max-width: 460px;
}

/* 提示文字 */
.tip {
  font-size: 12px;
  color: var(--ink-3);
  margin: 4px 0 0;
  line-height: 1.4;
}

/* 只读输入框 */
.panel :deep(.el-input.is-disabled .el-input__wrapper) {
  background-color: rgba(50, 50, 50, 0.04);
  box-shadow: none;
}
</style>