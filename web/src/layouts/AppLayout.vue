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
          <svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path
              d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"
            />
          </svg>
          <span>今天</span>
        </router-link>
        <router-link class="nav-item" to="/events" :class="{ 'is-on': activeMenu === 'events' }">
          <svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5.5 4.5h13v9.5L14 18.5H5.5z" />
            <path d="M14 18.5V14h4.5" />
            <path d="M8.5 9h6M8.5 12h3.5" />
          </svg>
          <span>事件</span>
        </router-link>
        <router-link class="nav-item" to="/plans" :class="{ 'is-on': activeMenu === 'plans' }">
          <svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4.5 6.2l1.3 1.3 2.5-2.6" />
            <path d="M12 6.2h7" />
            <path d="M4.5 13.7l1.3 1.3 2.5-2.6" />
            <path d="M12 13.7h7" />
            <path d="M4.5 20h2.5" />
            <path d="M12 20h7" />
          </svg>
          <span>计划</span>
        </router-link>
        <router-link class="nav-item" to="/calendar" :class="{ 'is-on': activeMenu === 'calendar' }">
          <svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="4" y="5.5" width="16" height="14" rx="2" />
            <path d="M4 10.5h16M8.5 3.5v3.5M15.5 3.5v3.5" />
            <path d="M8.5 14h2M13.5 14h2" />
          </svg>
          <span>日历</span>
        </router-link>
      </nav>

      <!-- 本月拾光：回顾入口 -->
      <router-link class="month-card" :to="`/review/${monthKey}`">
        <span class="mc-head">
          <span class="mc-left">
            <svg class="mc-book" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M12 6.4C10 4.9 7.4 4.4 4.4 4.7v12.9c3-.3 5.6.2 7.6 1.7 2-1.5 4.6-2 7.6-1.7V4.7c-3-.3-5.6.2-7.6 1.7z"
              />
              <path d="M12 6.4v12.9" />
            </svg>
            <span class="mc-title">本月拾光</span>
          </span>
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
        <svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 8h9M17 8h3M4 16h3M11 16h9" />
          <circle cx="15" cy="8" r="1.8" />
          <circle cx="9" cy="16" r="1.8" />
        </svg>
        <span>设置</span>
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

    <!-- 手机底部标签栏 -->
    <nav class="tabbar">
      <router-link to="/" class="tab" :class="{ 'is-on': activeMenu === 'home' }">
        <svg class="tab-icon" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path
            d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"
          />
        </svg>
        <span>今天</span>
      </router-link>
      <router-link to="/events" class="tab" :class="{ 'is-on': activeMenu === 'events' }">
        <svg class="tab-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5.5 4.5h13v9.5L14 18.5H5.5z" />
          <path d="M14 18.5V14h4.5" />
          <path d="M8.5 9h6M8.5 12h3.5" />
        </svg>
        <span>事件</span>
      </router-link>
      <router-link to="/plans" class="tab" :class="{ 'is-on': activeMenu === 'plans' }">
        <svg class="tab-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4.5 6.2l1.3 1.3 2.5-2.6" />
          <path d="M12 6.2h7" />
          <path d="M4.5 13.7l1.3 1.3 2.5-2.6" />
          <path d="M12 13.7h7" />
          <path d="M4.5 20h2.5" />
          <path d="M12 20h7" />
        </svg>
        <span>计划</span>
      </router-link>
      <router-link to="/calendar" class="tab" :class="{ 'is-on': activeMenu === 'calendar' }">
        <svg class="tab-icon" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="4" y="5.5" width="16" height="14" rx="2" />
          <path d="M4 10.5h16M8.5 3.5v3.5M15.5 3.5v3.5" />
          <path d="M8.5 14h2M13.5 14h2" />
        </svg>
        <span>日历</span>
      </router-link>
    </nav>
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
  width: 248px;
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
/* 图标与标题一组靠左 */
.mc-left {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.mc-book {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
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
  /* 图标与文字并排 */
  display: flex;
  align-items: center;
  gap: 10px;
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
/* 菜单图标：颜色跟随文字 */
.nav-icon {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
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
  /* 内容整体缩到 96%，配合高度补偿 */
  zoom: 0.96;
  height: calc(100vh / 0.96);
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

/* 底部标签栏：桌面不出现 */
.tabbar {
  display: none;
}

/* ── 手机：侧栏换成底部标签栏 ── */
@media (max-width: 640px) {
  .sidebar {
    display: none;
  }
  .main {
    /* 手机上不做整体缩放 */
    zoom: 1;
    height: 100vh;
    height: 100dvh;
  }
  .topbar {
    height: 52px;
    padding: 0 16px;
  }
  .content {
    padding: 16px 16px 84px;
  }
  .tabbar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 60;
    display: flex;
    background: var(--beige);
    border-top: 1px solid rgba(50, 50, 50, 0.08);
    padding-bottom: env(safe-area-inset-bottom, 0px);
  }
  .tab {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    padding: 8px 0 7px;
    font-size: 11px;
    color: var(--ink-2);
    text-decoration: none;
  }
  .tab.is-on {
    color: var(--ink);
  }
  .tab-icon {
    width: 21px;
    height: 21px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
}

</style>