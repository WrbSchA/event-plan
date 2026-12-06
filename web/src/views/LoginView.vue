<!-- 登录页：邮箱密码登录 -->
<template>
  <div class="auth-wrap">
    <div class="stars" aria-hidden="true">
      <span
        v-for="(s, i) in stars"
        :key="i"
        class="star"
        :style="{
          left: s.x + '%',
          top: s.y + '%',
          width: s.size + 'px',
          height: s.size + 'px',
          animationDelay: s.delay + 's',
          animationDuration: s.duration + 's',
        }"
      ></span>
      <!-- 大空心星 -->
      <svg
        v-for="(s, i) in bigStars"
        :key="'big' + i"
        class="star-outline"
        viewBox="-6 -6 112 112"
        aria-hidden="true"
        :style="{
          left: s.left,
          top: s.top,
          width: s.size + 'px',
          height: s.size + 'px',
          animationDelay: s.delay,
          animationDuration: s.duration,
        }"
      >
        <polygon
          points="50,0 61,35 98,35 68,57 79,91 50,70 21,91 32,57 2,35 39,35"
          fill="none"
          stroke="currentColor"
          stroke-width="6"
          stroke-linejoin="round"
        />
      </svg>
    </div>
    <div class="table">
      <div class="auth-wel">
        <h1>Welcome to 拾光!</h1>
        <p>This is a event-plan website.</p>
        <div class="pattern">
          <h1>^-^</h1>
        </div>
      </div>
      <div class="auth-card">
      <h1>登录</h1>
      <el-form label-position="top" @submit.prevent="onSubmit">
        <el-form-item label="邮箱">
          <el-input
            v-model="form.email"
            type="email"
            inputmode="email"
            autocomplete="username"
            placeholder="请输入邮箱"
          >
            <!-- 自定义清空按钮 -->
            <template #suffix>
              <span
                v-if="form.email"
                class="clear-x"
                @mousedown.prevent
                @click="form.email = ''"
              >×</span>
            </template>
          </el-input>
        </el-form-item>
        <el-form-item label="密码">
          <el-input
            v-model="form.password"
            type="password"
            show-password
            autocomplete="current-password"
            placeholder="请输入密码"
            @keyup.enter="onSubmit"
          >
            <!-- 清空按钮与眼睛并排 -->
            <template #suffix>
              <span
                v-if="form.password"
                class="clear-x"
                @mousedown.prevent
                @click="form.password = ''"
              >×</span>
            </template>
          </el-input>
        </el-form-item>
        <el-button type="primary" :loading="submitting" style="width: 100%" @click="onSubmit">
          登录
        </el-button>
      </el-form>
      <p class="switch">
        还没有账号？<router-link to="/register">去注册</router-link>
      </p>
    </div>
    </div>
  </div>

</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useAuthStore } from '@/stores/auth'

// 星星位置只算一次
const stars = Array.from({ length: 24 }, () => ({
  x: Math.random() * 100,               // 横向位置 %
  y: Math.random() * 100,               // 纵向位置 %
  size: 5 + Math.random() * 7,          // 5~12px
  delay: Math.random() * 4,             // 0~4s
  duration: 2.5 + Math.random() * 2.5,  // 2.5~5s
}))
const bigStars = [
  { left: '5%',  top: '8%',  size: 132, delay: '-1.2s', duration: '7s'   },
  { left: '79%', top: '5%',  size: 96,  delay: '-4.5s', duration: '6s'   },
  { left: '87%', top: '60%', size: 124, delay: '-2.8s', duration: '8s'   },
  { left: '9%',  top: '68%', size: 74,  delay: '-0.6s', duration: '6.5s' },
  { left: '69%', top: '85%', size: 60,  delay: '-3.3s', duration: '5.5s' },
  { left: '37%', top: '3%',  size: 66,  delay: '-5.1s', duration: '7.5s' },
  { left: '2%',  top: '40%', size: 54,  delay: '-2.0s', duration: '6.2s' },
]


const router = useRouter()
const route = useRoute()
const auth = useAuthStore()

const form = reactive({ email: '', password: '' })
const submitting = ref(false)

async function onSubmit() {
  if (submitting.value) return
  submitting.value = true
  try {
    await auth.login(form)
    ElMessage.success('欢迎回来')
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    router.replace(redirect)
  } catch {
    /* 拦截器已提示 */
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.auth-wrap {
  min-height: 100vh;
  display: grid;
  place-items: center;
/* 米色纸底 */
  background: var(--bg-page);
  position: relative;   /* 星星定位基准 */
  overflow: hidden;     /* 星星不溢出 */
}

.stars {
  position: absolute;
  inset: 0;             /* 铺满 */
  pointer-events: none; /* 不挡点击 */
  z-index: 0;
}
.star {
  position: absolute;
  /* 深灰半透明 */
  background: rgba(50, 50, 50, 0.22);
  /* 五角星顶点 */
  clip-path: polygon(
    50% 0%,   61% 35%,  98% 35%,  68% 57%,  79% 91%,
    50% 70%,  21% 91%,  32% 57%,  2% 35%,   39% 35%
  );
  animation: twinkle 3s ease-in-out infinite;
  will-change: opacity, transform;
}
.star:nth-child(3n) {
  /* 每三颗稍深 */
  background: rgba(50, 50, 50, 0.34);
}
@keyframes twinkle {
  0%, 100% {
    opacity: 0.12;
    transform: scale(0.75);
  }
  50% {
    opacity: 1;
    transform: scale(1.2);
  }
}
.star-outline {
  position: absolute;
  /* 空心大星 */
  color: rgba(50, 50, 50, 0.55);
  opacity: 0.5;
  pointer-events: none;
  transform-origin: 50% 50%;
  /* 淡光晕 */
  filter: drop-shadow(0 0 6px rgba(50, 50, 50, 0.12));
  animation: star-glow 7s ease-in-out infinite;
}

@keyframes star-glow {
  0%, 100% {
    opacity: 0.3;
    transform: rotate(0deg) scale(0.94);
  }
  50% {
    opacity: 0.95;
    transform: rotate(9deg) scale(1.06);
  }
}



.table{
  display: flex;
  height: 470px;
  /* 米色卡片 */
  background: var(--beige);
  border-radius: 14px;
  /* 深灰阴影 */
  box-shadow: 0 2px 6px rgba(50, 50, 50, 0.06), 0 24px 48px rgba(50, 50, 50, 0.12);
  position: relative;   /* 定位基准 */
  z-index: 1;           /* 盖住星星 */
}
.auth-wel{
  width: 360px;
  padding: 45px;
  position: relative;
}
.auth-wel::after {
  content: '';             /* 伪元素必须有 content */
  position: absolute;
  top: 10px;
  bottom: 10px;
  right: -1px;             /* 压在交界线上 */
  width: 1px;
  /* 分隔线 */
  background: rgba(50, 50, 50, 0.16);
  box-shadow: 4px 0 10px rgba(50, 50, 50, 0.06);   /* 向右阴影 */
  pointer-events: none;    /* 不挡点击 */
}

.auth-wel h1{
  font-size: 24px;
  font-weight: 600;
  margin: 0 0 24px;
  color: var(--ink);
  text-align: center;
}
.auth-wel p{
  margin: 0;
  font-size: 13px;
  color: var(--ink-2);
  text-align: center;
}
.pattern{
  width: 150px;
  height: 150px;
  /* 圆形笑脸 */
  background: var(--surface);
  border: 2px solid rgba(50, 50, 50, 0.18);
  border-radius: 50%;          /* 圆形 */
  box-sizing: border-box;      /* 边框含在宽度内 */
  margin: 70px auto 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.pattern h1{
  margin: 0;
  font-size: 45px;
  font-weight: 700;
  color: var(--ink);
}
.auth-card {
  width: 360px;
  padding: 32px;
}
.auth-card h1 {
  font-size: 23px;
  font-weight: 600;
  margin: 0 0 24px;
  color: var(--ink);
  text-align: center;
}
/* 输入框边框与阴影 */
.auth-card :deep(.el-input) {
  --el-input-border-color: #cbbdb4;        /* 默认 */
  --el-input-hover-border-color: #a99f97;  /* 悬停 */
  --el-input-focus-border-color: var(--ink); /* 聚焦 */
  --el-input-border-radius: 8px;
  /* 输入框底色 */
  --el-input-bg-color: var(--surface);

  /* 外阴影挂在外层 */
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(50, 50, 50, 0.06);
  transition: box-shadow 0.2s ease;
}

/* 聚焦阴影加深 */
.auth-card :deep(.el-input:focus-within) {
  box-shadow: 0 4px 14px rgba(50, 50, 50, 0.12);
}

/* 清空按钮 */
.clear-x {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  font-size: 17px;
  line-height: 1;
  color: var(--ink-3);
  cursor: pointer;
  user-select: none;      /* 不选中文字 */
  transition: color 0.15s;
}

.clear-x:hover {
  color: var(--ink);
}

/* 主按钮配色 */
.auth-card :deep(.el-button--primary) {
  --el-button-bg-color: var(--ink);
  --el-button-border-color: var(--ink);
  --el-button-text-color: #fcfaf8;
  --el-button-hover-bg-color: #4a4a4a;
  --el-button-hover-border-color: #4a4a4a;
  --el-button-hover-text-color: #fcfaf8;
  --el-button-active-bg-color: #1f1f1f;
  --el-button-active-border-color: #1f1f1f;
}


.el-button{
  margin-top: 15px;
}
.switch {
  margin: 16px 0 0;
  font-size: 13px;
  color: var(--ink-2);
  text-align: center;
}
/* 链接 */
.switch a {
  color: var(--ink);
  text-decoration: underline;
  text-underline-offset: 3px;
}

/* ── 手机：隐藏欢迎区，表单铺满 ── */
@media (max-width: 640px) {
  .auth-wrap {
    /* dvh 跟可视区走，地址栏伸缩不跳 */
    min-height: 100dvh;
    padding: 16px;
  }
  .table {
    width: 100%;
    height: auto;
  }
  .auth-wel {
    display: none;
  }
  .auth-card {
    width: 100%;
    padding: 28px 20px 24px;
  }
  .auth-card h1 {
    font-size: 20px;
    margin-bottom: 18px;
  }
  /* 16px 防 iOS 聚焦放大，44px 好点 */
  .auth-card :deep(.el-input__wrapper) {
    min-height: 44px;
    padding: 0 12px;
  }
  .auth-card :deep(.el-input__inner) {
    font-size: 16px;
  }
  .auth-card :deep(.el-button) {
    height: 48px;
    font-size: 15px;
  }
  /* 装饰星少画几个 */
  .stars .star-outline:nth-of-type(n + 4) {
    display: none;
  }
}
</style>
