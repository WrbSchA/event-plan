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
      <!-- 大空心星：数量少、位置手选，才像设计过的 -->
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
          <el-input v-model="form.email" placeholder="请输入邮箱">
            <!-- 自定义后缀：只放一个 ×，不用 clearable 那个带圆圈的内置图标 -->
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
            placeholder="请输入密码"
            @keyup.enter="onSubmit"
          >
            <!-- × 和眼睛会并排显示：插槽内容在前，眼睛图标在后 -->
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

// 只在组件创建时算一次随机值。
// 如果写在模板里（比如 :style="{ left: Math.random()*100 + '%' }"），
// 每次重新渲染位置都会变，星星会乱跳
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
  background: linear-gradient(to right,rgb(247,209,215),rgb(191,227,241));
  position: relative;   /* ★ 让星星以它为定位基准 */
  overflow: hidden;     /* ★ 星星不会溢出到页面外 */
}

.stars {
  position: absolute;
  inset: 0;             /* top/right/bottom/left 全 0，铺满 */
  pointer-events: none; /* ★ 不挡住输入框和按钮的点击 */
  z-index: 0;
}
.star {
  position: absolute;
  background: rgba(244, 249, 216, 0.5);
  /* 五角星的十个顶点：5 个外点 + 5 个内点 */
  clip-path: polygon(
    50% 0%,   61% 35%,  98% 35%,  68% 57%,  79% 91%,
    50% 70%,  21% 91%,  32% 57%,  2% 35%,   39% 35%
  );
  animation: twinkle 3s ease-in-out infinite;
  will-change: opacity, transform;
}
.star:nth-child(3n) {
  background: #fcf8e1;
  filter: drop-shadow(0 0 4px rgba(255, 255, 255, 0.9));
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
  color: #f8ebc1;          /* 淡黄，保留你要的色调 */
  opacity: 0.75;
  pointer-events: none;
  transform-origin: 50% 50%;
  /* 两层光辉：近处亮、远处淡，叠出柔光而不是硬边 */
  filter:
    drop-shadow(0 0 4px rgba(255, 246, 210, 0.9))
    drop-shadow(0 0 16px rgba(243, 233, 198, 0.5));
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
  background: linear-gradient(to right,rgb(253, 228, 231),rgb(209, 237, 248));
  border: 1px solid #e5e5e5;
  border-radius: 10px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);   /* 平时就有很淡的阴影 */
  transition: box-shadow 0.25s ease, transform 0.25s ease;
  position: relative;   /* ★ */
  z-index: 1;           /* ★ 盖住星星层 */
}
/* .cell:hover {
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.16);  
  transform: translateY(-3px);                
} */
.auth-wel{
  width: 360px;
  padding: 45px;
  /* background: rgb(253, 228, 231); */
  position: relative;
}
.auth-wel::after {
  content: '';             /* 伪元素必须有 content 才会渲染，哪怕空字符串 */
  position: absolute;
  top: 10px;                 
  bottom: 10px;
  right: -1px;             /* 压在两个小盒子的交界线上 */
  width: 1.5px;
  background: #d4d4d4e5;     /* 和大盒子边框同色 */
  box-shadow: 4px 0 10px rgba(0, 0, 0, 0.12);   /* 向右的阴影 */
  pointer-events: none;    /* 不挡住鼠标点击 */
}

.auth-wel h1{
  
  font-weight: 500;
  margin: 0 0 24px;
  /* color:#dbf1f9; */
  text-shadow: 0 2px 4px rgba(67, 2, 2, 0.35);
  text-align: center;
}
.auth-wel p{
  margin: 0;   
}
.pattern{
  width: 150px;
  height: 150px;
  background: #fefdfd;
  border: 2px solid #f2d2cd;   /* 边框颜色 */
  border-radius: 50%;          /* 变成圆 */
  box-sizing: border-box;      /* 让边框算在 80px 之内 */
  /* margin-top: 16px;  */
  margin: 70px auto 0;
  display: flex;
  align-items: center;      
  justify-content: center;
}
.pattern h1{
  margin: 0;
  font-size: 45px;
  font-weight: 700;
}
.auth-card {
  width: 360px;
  padding: 32px;
  /* background:rgb(209, 237, 248); */
  /* border-radius: 12px; */
  /* border: 1px solid var(--card-border); */
  
}
.auth-card h1 {
  font-size: 23px;
  font-weight: 500;
  margin: 0 0 24px;
  color:#fefefe;
  text-shadow: 0 2px 4px rgba(1, 70, 87, 0.35);
  text-align: center;

}
/* ── 输入框：淡蓝边框 + 柔和外阴影 ──
   Element Plus 的"边框"不是 border，而是 .el-input__wrapper 上的一层
   inset box-shadow，所以写 border-color 完全无效。
   三个状态各由一个 CSS 变量控制：默认 / 悬停 / 聚焦。
   ★ 这些变量必须写在 .el-input 自己身上：它在内部重新声明了同名变量，
     写在 .auth-card 上会被 .el-input 自己的声明覆盖，改了不生效。 */
.auth-card :deep(.el-input) {
  --el-input-border-color: #b9d4f2;        /* 默认：淡蓝 */
  --el-input-hover-border-color: #8ec2f2;  /* 悬停：稍深一档 */
  --el-input-focus-border-color: #5aa9ef;  /* 聚焦：再深，保留"我正在输入"的反馈 */
  --el-input-border-radius: 8px;           /* 圆角稍大，和阴影更搭 */

  /* 外阴影挂在 .el-input 上，而不是 __wrapper 上：
     Element Plus 在 hover / is-focus 时会**整条重写** __wrapper 的 box-shadow，
     写在那里的话一悬停阴影就没了。.el-input 这层它不碰。 */
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(90, 169, 239, 0.22);
  transition: box-shadow 0.2s ease;
}

/* 聚焦时阴影加深：边框变蓝的同时"浮起来"一点，层次更明显 */
.auth-card :deep(.el-input:focus-within) {
  box-shadow: 0 4px 14px rgba(90, 169, 239, 0.32);
}

/* ── 自己写的清空按钮 ──
   纯 × 字符，有内容就一直显示（不受 hover 影响），
   也没有 Element Plus 内置那个圆圈外框。
   不用加 pointer-events：外层 .el-input__suffix-inner 已经是 all。 */
.clear-x {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  font-size: 17px;
  line-height: 1;
  color: #a8b4c4;
  cursor: pointer;
  user-select: none;      /* 连点不会选中文字 */
  transition: color 0.15s;
}

.clear-x:hover {
  color: #5aa9ef;         /* 悬停变成你的主题蓝 */
}

.auth-card :deep(.el-button--primary) {
  --el-button-bg-color: #5e8ebd;              /* 默认背景 */
  --el-button-border-color: #7fb2e5;          /* 默认边框 */
  --el-button-hover-bg-color: #93c1ec;        /* 悬停背景 */
  --el-button-hover-border-color: #93c1ec;
  --el-button-active-bg-color: #6a9fd4;       /* 按下背景 */
  --el-button-active-border-color: #6a9fd4;
}


.el-button{
  margin-top: 15px;
}
.switch {
  margin: 16px 0 0;
  font-size: 13px;
  color: #888;
  text-align: center;
}
</style>
