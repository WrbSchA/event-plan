<!-- 全站布局：侧边栏 + 顶栏外壳 -->
<template>
  <div class="layout">
    <aside class="sidebar">
      <div class="logo">
        <h1>拾光</h1>
      </div>
      <div class="brand">event-planner<hr></div>
      <nav>
        <!-- 主菜单，按 meta.menu 高亮 -->
        <router-link class="nav-item" to="/" :class="{ 'is-on': activeMenu === 'home' }">
          今天
        </router-link>
        <router-link class="nav-item" to="/events" :class="{ 'is-on': activeMenu === 'events' }">
          事件
        </router-link>
                <router-link class="nav-item" to="/plans" :class="{ 'is-on': activeMenu === 'plans' }">
          计划
        </router-link>
        <router-link class="nav-item" to="/calendar" :class="{ 'is-on': activeMenu === 'calendar' }">
          日历
        </router-link>
      </nav>

      <!-- 本月拾光：回顾入口 -->
      <router-link class="month-card" :to="`/review/${monthKey}`">
        <span class="mc-head">
          <span class="mc-title">本月拾光</span>
          <svg class="mc-star" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
            <path
              d="M 9 1 C 9.7 4 10.6 4.9 13.6 5.6 C 10.6 6.3 9.7 7.2 9 10.2 C 8.3 7.2 7.4 6.3 4.4 5.6 C 7.4 4.9 8.3 4 9 1 Z"
              fill="currentColor"
            />
            <path
              d="M 13 9 C 13.3 10.4 13.7 10.8 15 11.1 C 13.7 11.4 13.3 11.8 13 13.2 C 12.7 11.8 12.3 11.4 11 11.1 C 12.3 10.8 12.7 10.4 13 9 Z"
              fill="currentColor"
              opacity="0.65"
            />
          </svg>
        </span>
        <span class="mc-month">{{ monthNum }}<i>月</i></span>
        <span class="mc-sub">记录生活中的每一个瞬间。</span>
        <span class="mc-row">
          <span>事件记录</span>
          <b>{{ summary.eventCount }} 条</b>
        </span>
        <span class="mc-row">
          <span>本月推进</span>
          <b>{{ summary.stepCount }} 步</b>
        </span>
        <span class="mc-row mc-go">
          <span>查看回顾</span>
          <span>→</span>
        </span>
      </router-link>

      <router-link
        class="nav-item nav-settings"
        to="/settings"
        :class="{ 'is-on': activeMenu === 'settings' }"
      >
        设置
      </router-link>
    </aside>
    <div class="main">
      <header class="topbar">
        <span class="hint">记录 · 计划 · 回顾</span>
        <div class="user">
          <!-- 头像和昵称，进设置 -->
          <router-link class="user-link" to="/settings" title="去设置">
            <span class="avatar">{{ initial }}</span>
            <span class="name">{{ auth.user?.nickname }}</span>
          </router-link>
          <!-- 退出已移到设置页 -->
        </div>
      </header>
      <main class="content">
        <!-- 页面内容 -->
        <router-view />
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { getSummary } from '@/api/summary'

const route = useRoute()
const auth = useAuthStore()

// 本月，不跟路由月份
const monthKey = computed(() => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
})
const monthNum = computed(() => Number(monthKey.value.slice(5)))

// 本月小结数据
const summary = reactive({ eventCount: 0, stepCount: 0 })

onMounted(async () => {
  try {
    const r = await getSummary(monthKey.value)
    summary.eventCount = r.eventCount
    summary.stepCount = r.stepCount
  } catch {
    // 失败保持 0，不打扰
  }
})

// 当前菜单项，取自 meta.menu
const activeMenu = computed(() => String(route.meta.menu ?? ''))
// 头像文字：昵称首字母
const initial = computed(() => auth.user?.nickname?.slice(0,1) ?? '?')
// 昵称后续限制表情符号
</script>

<style scoped>
/* 整体布局 */
.layout{
  /* 侧边栏与主区横向排列 */
  display: flex;
  min-height: 100vh;
  /* 页面底色 */
  background: var(--bg-page);
}
/* 侧边栏 */
.sidebar{
  /* 侧边栏宽度 */
  width: 232px;
  padding: 20px 12px;
  /* 米色底 */
  background: var(--beige);
  border-right: 1px solid rgba(50, 50, 50, 0.08);
  /* 不被压缩 */
  flex-shrink:0;
  display: flex;
  flex-direction: column;
  /* 撑满视口高度 */
  height: 100vh;
  box-sizing: border-box;
  /* 侧栏内部滚动 */
  overflow-y: auto;
}
.logo h1{
  margin: 0;
  font-size: 22px;
  font-weight: 600;
  letter-spacing: 1px;
  color: var(--ink);
}
.brand{
  font-size: 12px;
  font-weight: 400;
  letter-spacing: 0.5px;
  color: var(--ink-2);
  padding: 4px 0 20px;
}
.brand hr{
  /* 清掉 hr 默认边框 */
  border: none;

  /* 用高度画线 */
  height: 1px;
  /* 两端淡出 */
  background: linear-gradient(
    to right,
    transparent 0%,
    rgba(50, 50, 50, 0.22) 15%,
    rgba(50, 50, 50, 0.22) 85%,
    transparent 100%
  );
  margin: 10px 0 0;
}

/* 本月拾光卡片 */
.month-card {
  /* 推到底部 */
  margin-top: auto;
  margin-bottom: 10px;
  display: flex;
  flex-direction: column;
  padding: 14px 14px 12px;
  border-radius: 12px;
  /* 半透明底 */
  background: rgba(252, 250, 248, 0.55);
  text-decoration: none;
  color: var(--ink);
  transition: background 0.15s;
}
.month-card:hover {
  background: rgba(252, 250, 248, 0.92);
}
.mc-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}
.mc-title {
  font-size: 13px;
  font-weight: 600;
}
.mc-star {
  flex-shrink: 0;
  margin-top: 1px;
  color: #b99a86;
}
.mc-month {
  font-size: 22px;
  font-weight: 600;
  line-height: 1.2;
  margin-top: 4px;
}
.mc-month i {
  font-style: normal;
  font-size: 13px;
  font-weight: 400;
  color: var(--ink-2);
  margin-left: 2px;
}
.mc-sub {
  font-size: 11px;
  line-height: 1.5;
  color: var(--ink-3);
  margin-bottom: 10px;
}
/* 数字行 */
.mc-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 0;
  font-size: 12px;
  color: var(--ink-2);
  border-top: 1px solid rgba(50, 50, 50, 0.06);
}
.mc-row b {
  font-weight: 500;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
/* 入口行用陶土红 */
.mc-go {
  padding-bottom: 0;
  color: var(--danger);
}
/* 设置沉到底部 */
.nav-settings {
  margin-top: 2px;
  padding-top: 14px;
  border-top: 1px solid rgba(50, 50, 50, 0.12);
  border-radius: 0;
}
/* 卡片和设置不被压缩 */
.month-card,
.nav-settings {
  flex-shrink: 0;
}

.nav-item {
  /* 块级，占满整行 */
  display: block;
  padding: 10px 12px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  color: var(--ink-2);
  /* 去掉下划线 */
  text-decoration: none;
  /* 手型光标 */
  cursor: pointer;
  transition:
    background 0.15s,
    color 0.15s;
}
.nav-item + .nav-item {
  margin-top: 4px;
}
.nav-item:hover {
  color: var(--ink);
  background: rgba(255, 255, 255, 0.45);
}
/* 选中项：深灰底米白字 */
.nav-item.is-on {
  background: var(--ink);
  color: #fcfaf8;
}
/* 禁用态 */
.nav-item.disabled {
  color: rgba(50, 50, 50, 0.35);
  cursor: not-allowed;
}
/* 主区 */
.main {
  /* 占满剩余宽度 */
  flex: 1;
  /* 允许收缩 */
  min-width: 0;
  display: flex;
  flex-direction: column;
  /* 固定视口高度 */
  height: 100vh;
}
.topbar {
  /* 固定高度 */
  height: 56px;
  padding: 0 24px;
  /* 顶栏与页面同色 */
  background: var(--bg-page);
  border-bottom: 1px solid var(--hairline);
  display: flex;
  /* 垂直居中 */
  align-items: center;
  /* 两端对齐 */
  justify-content: space-between;
}
.hint {
  font-size: 12px;
  letter-spacing: 1px;
  color: var(--ink-3);
}
.user {
  display: flex;
  align-items: center;
  /* 统一间距 */
  gap: 8px;
}
/* 头像和昵称胶囊 */
.user-link {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 3px 10px 3px 3px;
  border-radius: 999px;
  text-decoration: none;
  transition: background 0.15s;
}
.user-link:hover {
  background: var(--beige-soft);
}
/* 圆形头像 */
.avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;/* 圆形 */
  background: var(--ink);
  color: #fcfaf8;
  font-size: 13px;
  /* 文字居中 */
  display: grid;
  place-items: center;
}
.name {
  font-size: 13px;
  color: var(--ink);
}
.content {
  padding: 24px;
  /* 内容区自己滚动 */
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  /* 内容区底色 */
  background: var(--bg-page);
}

</style>