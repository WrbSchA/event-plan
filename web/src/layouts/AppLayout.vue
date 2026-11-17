<!-- 布局组件，登录后所有页面共用的外壳 -->
<template>
  <div class="layout">
    <aside class="sidebar">
      <div class="brand">event-planner</div>
      <!-- 到时改名字 -->
      <nav>
        <!-- ★ 为什么不用 active-class / exact-active-class？
             它们比的是"路由记录是否相同"，不是"URL 前缀是否相同"。
             /events 和 /events/:id 在路由表里是两条**平级**记录，
             所以停在 /events/101 时，to="/events" 这个链接的 isActive 是 false，
             结果就是详情页上侧边栏一个都不亮。
             改用 meta.menu 判断：详情页和列表页的 menu 都是 'events'，自然一起亮。 -->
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
        <a class="nav-item disabled">设置</a>
      </nav>
    </aside>
    <div class="main">
      <header class="topbar">
        <span class="hint">事件 / 计划 / 日历 将在接下来的切片里逐个填上</span>
        <div class="user">
          <span class="avatar">{{ initial }}</span>
          <span class="name">{{ auth.user?.nickname }}</span>
          <!-- 退出按钮 -->
          <el-button link type="primary" @click="onLogout">退出</el-button> 
        </div>
      </header>
      <main class="content">
        <!-- 布局复用的实现方式 -->
        <router-view />
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

// 高亮哪个菜单项，完全由路由的 meta.menu 决定
// route.meta 是各层 meta 合并后的结果：父路由的 requiresAuth 和子路由的 menu 都在里面
// String(...) 把「没写 menu 的页面」统一成空字符串，避免和 'home' 比较时类型不一致
const activeMenu = computed(() => String(route.meta.menu ?? ''))
// computed计算属性(且值变了自动重算，响应式)，返回用户昵称的首字母，如果没有昵称则返回问号(头像文字)
// .?可选链，如果左边是null或undefined则不继续往下取属性，返回undefined，不会报错
// 防止系统读不存在属性崩溃
const initial = computed(() => auth.user?.nickname?.slice(0,1) ?? '?')
// 名字那里到时候再限制表情包符号等

async function onLogout() {
  // 先logout再跳转
  await auth.logout()
  router.replace('/login')
  // 加二次退出确认到时候
}
</script>

<style scoped>
/* 横向布局 */
.layout{
  /* 让侧边栏和主区横向排列 */
  /* 把元素变成弹性容器横向排列 */
  /* 一行用flex，表格用grid */
  display: flex;
  min-height: 100vh;
  background:#f5f6f8;
}
/* 固定高度 */
.sidebar{
  width: 200px;
  padding:20px 12px;
  background: #fff;
  border-right: 1px solid #e8e8ec;
  /* 防止侧边栏被压坏 */
  flex-shrink:0;
}
.brand{
  font-size: 15px;
  font-weight: 500;
  padding:0 12px 20px;
}
.nav-item {
  /* 让 <a> 变成块级元素，占满整行（点击区域更大） */
  display: block;
  padding: 9px 12px;
  /* 圆角？？？ */
  border-radius: 8px;
  font-size: 13px;
  color: #444;
  /* 去掉a的默认下划线 */
  text-decoration: none;
  /* 鼠标变手型 */
  cursor: pointer;
}
/* 当前选中项样式 */
/* 两个 router-link 都挂这个类，只是触发条件不同（精确 / 前缀） */
.nav-item.is-on {
  background: #eef2ff;
  color: #2563eb;
  font-weight: 500;
}
/* 灰色+禁止光标，视觉效果，真正禁止加事件 */
.nav-item.disabled {
  color: #bbb;
  cursor: not-allowed;
}
/* 右侧自适应 */
.main {
  /* 占满剩余宽度 */
  flex: 1;
  /* 允许被压榨 */
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.topbar {
  /* 固定高度 */
  height: 56px;
  padding: 0 24px;
  background: #fff;
  border-bottom: 1px solid #e8e8ec;
  display: flex;
  /* 内部元素垂直居中8776890 */
  align-items: center;
  /* 左右两端对齐 */
  justify-content: space-between;
}
.hint {
  font-size: 13px;
  color: #999;
}
.user {
  display: flex;
  align-items: center;
  /* 子元素直接统一间距8px */
  gap: 8px;
}
/* 圆形头像 */
.avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;/* 圆形 */
  background: #2563eb;
  color: #fff;
  font-size: 13px;
  /* 文字居中 */
  display: grid;
  place-items: center;
}
.name {
  font-size: 13px;
  color: #333;
}
.content {
  padding: 24px;
}
</style>