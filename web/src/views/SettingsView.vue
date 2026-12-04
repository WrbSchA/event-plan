<template>
  <!-- 和其他页面一样，最外层是 <section>，
       因为 AppLayout 的 .content 已经给了 24px padding，
       页面自己不再加 padding，否则会双重留白 -->
  <section>
    <header class="head">
      <h2 class="title">设置</h2>
      <span class="sub">账号资料与安全</span>
    </header>

    <!-- ══════════════① 个人资料 ══════════════ -->
    <div class="panel">
      <h3 class="block-title">个人资料</h3>

      <!--
        ref    → 拿到 FormInstance，才能调 validate()
        :model → 校验读的就是这个对象
        :rules → 规则表
        三样缺一样，validate() 会返回 undefined，表现是"点保存没反应"
      -->
      <el-form
        ref="profileRef"
        :model="profileForm"
        :rules="profileRules"
        label-width="92px"
        class="form"
      >
        <el-form-item label="邮箱">
          <!-- ★ 用 :model-value 而不是 v-model：
               单向绑定，明确表达"这个值只读不回写" -->
          <el-input :model-value="auth.user?.email" disabled />
          <p class="tip">邮箱是账号的唯一标识，暂不支持修改</p>
        </el-form-item>

        <!-- ★ prop="nickname" 是规则表里的键。
             写错成 prop="name"（少了 nick），rules.nickname 永远不触发，
             而且不会报任何错 -->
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
          <!-- :loading 会自动禁用按钮，防止用户连点三次发三个请求 -->
          <el-button type="primary" :loading="savingProfile" @click="saveProfile">
            保存资料
          </el-button>
        </el-form-item>
      </el-form>
    </div>

    <!-- ══════════════② 修改密码 ══════════════ -->
    <div class="panel">
      <h3 class="block-title">修改密码</h3>
      <p class="block-desc">下次登录请使用新密码。</p>

      <!-- 第二个表单要自己一个 ref，不能和上面共用一个 -->
      <el-form
        ref="passwordRef"
        :model="passwordForm"
        :rules="passwordRules"
        label-width="92px"
        class="form"
      >
        <el-form-item label="当前密码" prop="currentPassword">
          <!-- show-password：右侧出现小眼睛，方便用户确认自己打对了 -->
          <!-- autocomplete：告诉浏览器这是"当前密码"，
               不写的话 Chrome 会把三个框都当新密码存，下次自动填充填错格子 -->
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
          <!-- @keyup.enter：最后一个框回车直接提交，
               用户填完密码最自然的动作就是敲回车 -->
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

    <!-- ══════════════③ 登录状态 ══════════════ -->
    <div class="panel">
      <h3 class="block-title">登录状态</h3>
      <p class="block-desc">退出后需要重新登录才能查看自己的事件和计划。</p>
      <el-button @click="onLogout">退出登录</el-button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
// ElMessage 是运行时值（要真的弹窗），FormInstance / FormRules 只是"类型"。
// 类型必须带 type 前缀：它们编译后会被完全擦除，不会出现在产物里。
// （你现在 main.ts 是 app.use(ElementPlus) 全量引入，
//   所以加不加 type 打包体积都一样；但这也意味着"换按需引入"那天，
//   写对了 type 的代码一行都不用改，写错的地方才要改）
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()

// ★ 两个表单各自一个 ref。共用一个的话，validate() 只校验最后一个挂上去的表单
const profileRef = ref<FormInstance>()
const passwordRef = ref<FormInstance>()

const savingProfile = ref(false)
const savingPassword = ref(false)

// ─────────────────────────────────────────────────────────────
// 表单数据。用 reactive 而不是 ref：
// reactive 直接 .nickname 访问，模板里写 profileForm.nickname，
// 不用到处 .value，可读性更好（对象用 reactive，基本类型用 ref）
// ─────────────────────────────────────────────────────────────
const profileForm = reactive({
  // 用 ?? '' 兜底：setup 执行时 user 理论上已经有值（守卫里 await 过 bootstrap），
  // 但加上兜底，即使哪天守卫改了也不会因为 null 直接崩
  nickname: auth.user?.nickname ?? ''
})

const passwordForm = reactive({
  currentPassword: '',
  newPassword: '',
  confirmPassword: ''
})

// ─────────────────────────────────────────────────────────────
// ★ 监听 store 里的昵称，同步到表单
// 为什么需要：如果页面挂着的时候昵称在别处变了（比如以后加了"改昵称"快捷入口），
// 表单里还是旧值，一保存就把新值盖回旧的
// immediate: true 让它立刻跑一次，等价于"初始化"
// ─────────────────────────────────────────────────────────────
watch(
  () => auth.user?.nickname,
  (v) => {
    // 只在拿到真实字符串时覆盖，避免把用户正在输入的内容清空
    if (typeof v === 'string') profileForm.nickname = v
  },
  { immediate: true }
)

// ─────────────────────────────────────────────────────────────
// 注册时间：createdAt 是 ISO 字符串（UTC），要转成本地年月日
// ★ 不能用 createdAt.slice(0,10)：那是把 UTC 的日期直接切下来，
//   东八区凌晨注册的用户会显示成前一天。
//   必须走 Date 的 getFullYear / getMonth / getDate（本地时区）
// ─────────────────────────────────────────────────────────────
const joinedAt = computed(() => {
  const raw = auth.user?.createdAt
  if (!raw) return '—'
  const d = new Date(raw)
  // padStart(2,'0')：1 月要显示成 01，不能是 1
  const pad = (n: number) => String(n).padStart(2, '0')
  // getMonth() 是 0~11，所以要 +1 —— 这是 JS 最经典的坑之一
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
})

// ─────────────────────────────────────────────────────────────
// 校验规则
// ─────────────────────────────────────────────────────────────
const profileRules: FormRules = {
  nickname: [
    // required 的 message 是用户看到的红字，写成人话，不要写"字段必填"
    { required: true, message: '昵称不能为空', trigger: 'blur' },
    { min: 1, max: 10, message: '昵称长度 1~10 个字', trigger: 'blur' }
  ]
}

// ★ 跨字段校验只能写成函数。
// 签名固定三个参数：规则本身、当前值、回调。
// 每个分支都必须调用 callback，漏一个分支这条规则会永远 pending，表单卡死不提交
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
  // 通过时也要调用，且不传参数
  callback()
}

const passwordRules: FormRules = {
  currentPassword: [
    { required: true, message: '请输入当前密码', trigger: 'blur' }
  ],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    // 长度和后端 zod 的 min(8) 保持一致。
    // 前端松、后端严 → 用户填完才被后端拒；
    // 前端严、后端松 → 前端改了规则后端就没防护，所以两边都要有
    { min: 8, message: '新密码至少 8 位', trigger: 'blur' },
    {
      // 新旧相同：前端提示只是"提前告知"，
      // 真正的拦截在后端（前端校验永远可以被绕过）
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
  // 确认密码：规则挂到 checkConfirm 上
  confirmPassword: [{ validator: checkConfirm, trigger: 'blur' }]
}

// ─────────────────────────────────────────────────────────────
// 保存资料
// ─────────────────────────────────────────────────────────────
async function saveProfile() {
  // ★ validate() 的返回值有两种可能：
  //   通过 → resolve(true)
  //   不通过 → reject（不是 resolve(false)！）
  //   所以必须 .catch(() => false)，否则校验失败会变成一条
  //   "Uncaught (in promise)" 控制台红字，而且后面的代码被直接跳过
  // ?. 是因为 ref 在挂载前是 undefined
  const valid = await profileRef.value?.validate().catch(() => false)
  if (!valid) return // 校验没过：el-form 已经在输入框下面标红，不用再提示

  savingProfile.value = true
  try {
    // trim()：用户手滑在昵称后面敲了个空格，后端 trim 之后是合法的，
    // 但前端显示会带一段空白，这里先自己清掉
    await auth.updateProfile({ nickname: profileForm.nickname.trim() })
    // 成功提示放这里，不放 store：提示是视图层的事
    ElMessage.success('昵称已更新')
  } catch {
    // ★ 这里必须空着。
    //   请求失败时 api/client.ts 的拦截器已经弹过一条红框了，
    //   这里再弹一次就是"一次失败两条红框"（第八天专门修过这个问题）
  } finally {
    // finally 保证无论成功失败，按钮的 loading 都会解除，
    // 否则一次失败之后按钮永远转圈，用户以为卡死了
    savingProfile.value = false
  }
}

// ─────────────────────────────────────────────────────────────
// 更新密码
// ─────────────────────────────────────────────────────────────
async function savePassword() {
  const valid = await passwordRef.value?.validate().catch(() => false)
  if (!valid) return

  savingPassword.value = true
  try {
    await auth.changePassword({
      currentPassword: passwordForm.currentPassword,
      // 只传两个字段，confirmPassword 是纯前端概念，不发给后端
      // （后端就算收到了也没有对应字段，zod 的 object 默认会忽略多余字段——
      //   但"不传"比"传了被忽略"更清楚）
      newPassword: passwordForm.newPassword
    })
    ElMessage.success('密码已更新，下次登录请使用新密码')

    // resetFields()：清空所有绑定字段，同时把校验状态（红字）一起重置。
    // 如果只手动把三个字符串设为 ''，红字还会留在页面上
    passwordRef.value?.resetFields()
  } catch {
    // 同上：错误提示交给拦截器
  } finally {
    savingPassword.value = false
  }
}

// ─────────────────────────────────────────────────────────────
// 退出登录
// ─────────────────────────────────────────────────────────────
async function onLogout() {
  // logout() 内部是 try/finally，即使接口失败也会把 user 置空，
  // 所以这里放心往下走
  await auth.logout()
  // ★ replace 而不是 push：
  //   push 会在历史栈里留下 /settings，用户退出后按后退又能"回到设置页"，
  //   虽然守卫会再把他踢回登录页，但体验上像鬼打墙
  router.replace('/login')
}
</script>

<style scoped>
/* 表单标签禁止换行。
   Element 的 label 默认允许折行，一旦标签字数超过 label-width 就会断成两行，
   第二行还会因为右对齐跑到左边（就是"当前密 / 码"那种错位）。
   ★ 这只是兜底：真正的修法是把 label-width 给够（见模板里的 92px） */
:deep(.el-form-item__label) {
  white-space: nowrap;
}

/* 标题行：和日历页同款，保证全站观感一致 */
.head {
  display: flex;
  /* baseline：让 20px 的标题和 13px 的副标题按"文字底部"对齐，
     比 center 更自然 */
  align-items: baseline;
  gap: 10px;
  margin-bottom: 16px;
}
.title {
  /* 26px / 600：和事件页标题同一档。
     以前是 20px / 500，五个页面的标题大小各异，切页面会"跳一下" */
  font-size: 26px;
  font-weight: 600;
  margin: 0;
  color: var(--ink);
}
.sub {
  font-size: 13px;
  color: var(--ink-3);
}

/* 白卡。和日历页 .panel 保持一致：白底 + 12px 圆角 + 双层阴影 */
.panel {
  background: var(--surface);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  padding: 20px 24px;
  box-shadow: var(--shadow-card);
}
/* 相邻兄弟选择器：第二张卡开始自动加间距，
   不用给每个卡手写 margin-top，也不会在第一张卡上面多出空隙 */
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

/* ★ 限制表单宽度：不限的话输入框会被拉满整个卡片，
   屏幕越宽越难看。420px 大约是一屏 2/3 的舒适阅读宽度 */
.form {
  max-width: 460px;
}

/* 邮箱下面那行说明 */
.tip {
  font-size: 12px;
  color: var(--ink-3);
  margin: 4px 0 0;
  line-height: 1.4;
}

/* 只读输入框再压淡一点，让人一眼看出"这个改不了"。
   ★ 必须用 :deep()：.el-input__wrapper 是 Element Plus 组件内部的类，
     在 scoped 样式下直接写选不中 */
.panel :deep(.el-input.is-disabled .el-input__wrapper) {
  background-color: rgba(50, 50, 50, 0.04);
  box-shadow: none;
}
</style>