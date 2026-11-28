<!-- 布局组件，登录后所有页面共用的外壳 -->
<template>
  <div class="layout">
    <aside class="sidebar">
      <div class="logo">
        <h1>拾光</h1>
      </div>
      <div class="brand">event-planner<hr></div>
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
        <router-link class="nav-item" to="/settings" :class="{ 'is-on': activeMenu === 'settings' }">
          设置
        </router-link>
      </nav>
    </aside>
    <div class="main">
      <header class="topbar">
        <span class="hint">记录 · 计划 · 回顾</span>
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
/* 侧边栏 */
.sidebar{
  /* 232px：原来 200px 装不下"事件日历 + 计划"这种四字菜单加图标，
     文字会被挤到换行/省略；232px 刚好留出右侧呼吸空间。
     改这里只会影响左侧栏宽度，右侧内容区是 flex:1，会自动让出空间 */
  width: 232px;
  padding:20px 12px;
  /* background: linear-gradient(to top,rgb(246, 252, 254),rgb(252, 233, 235)); */
  background: linear-gradient(to top,rgb(217, 243, 252),rgb(253, 220, 223));
  border-right: 1px solid #e8e8ec;
  /* 防止侧边栏被压坏 */
  flex-shrink:0;
}
.logo h1{
  margin: 0;
  text-shadow: 0 3px 4px rgba(67, 2, 2, 0.35);

}
.brand{
  font-size: 15px;
  font-weight: 500;
  padding:0 0 20px;
}
.brand hr{
  /* ① 必写：清掉浏览器默认的立体边框。
        <hr> 默认不是一条纯色线，而是 border:1px inset 画出来的 3D 效果，
        不清掉的话你设的 background 只会填在边框内部，看起来又厚又脏 */
  border: none;

  /* ② 用 height + background 画线，粗细和颜色才能完全控制 */
  height: 2px;
  background: #dbc2c7;              /* 线的颜色：比侧边栏底色深一档的粉 */

  /* ③ 阴影：X偏移 Y偏移 模糊半径 颜色
        0 2px 4px = 不左右偏、往下 2px、边缘晕开 4px */
  box-shadow: 0 3px 5px rgba(141, 88, 97, 0.15);

  /* ④ hr 默认有 0.5em 的上下外边距，这里收一下 */
  margin: 10px 0 0;
  background: linear-gradient(
  to right,
  transparent 0%,
  #e6cdd2 15%,
  #e6cdd2 85%,
  transparent 100%
  );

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
  background: #dee9fb;
  color: #84a7f4;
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
  /* ★ 固定成视口高度：让"滚动"发生在 .content 内部，
     而不是整个页面滚。不写这行的话，首页一长，
     侧边栏会跟着页面一起滚出屏幕，菜单就没了 */
  height: 100vh;
}
.topbar {
  /* 固定高度 */
  height: 56px;
  padding: 0 24px;
  background: rgb(253, 220, 223);
  border-bottom: 1px solid #e8e8ec;
  display: flex;
  /* 内部元素垂直居中8776890 */
  align-items: center;
  /* 左右两端对齐 */
  justify-content: space-between;
}
.hint {
  font-size: 13px;
  color: #a2a1a1;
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
  /* ★ flex: 1 + min-height: 0 + overflow-y: auto 是"内容区自己滚动"的标准三件套：
     - flex: 1         占满 topbar 剩下的高度
     - min-height: 0   ★ 关键。flex 子项默认 min-height: auto，
                       意思是"不能小于内容高度"，于是内容一长就把父级撑开，
                       滚动又跑到整个页面上去了，侧边栏照样滚走
     - overflow-y: auto 溢出时才出滚动条
     只写前两行是没用的，这是 flex 布局最常见的一个坑 */
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  /* background: linear-gradient(to top,rgb(217, 243, 252),rgb(253, 220, 223)); */
  background: linear-gradient(to top,rgb(246, 252, 254),rgb(253, 240, 241));
}
</style>