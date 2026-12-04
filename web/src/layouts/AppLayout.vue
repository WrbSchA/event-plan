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
      </nav>

      <!-- 本月拾光：填住侧边栏中段那片空白，同时是回顾页的第二个入口。
           margin-top: auto 把它和设置一起推到底部，
           上面留白就成了"主导航结束了"的信号，而不是"内容没了" -->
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
          <!-- 头像 + 昵称整块可点：顶栏最容易被当成"个人入口"的地方，
               以前只有侧边栏的「设置」能进去，这里点了没反应 -->
          <router-link class="user-link" to="/settings" title="去设置">
            <span class="avatar">{{ initial }}</span>
            <span class="name">{{ auth.user?.nickname }}</span>
          </router-link>
          <!-- 退出按钮已移到设置页：顶栏是"看内容"的地方，
               退出这种低频且有后果的操作不该常驻在最显眼的位置 -->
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
import { computed, onMounted, reactive } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { getSummary } from '@/api/summary'

const route = useRoute()
const auth = useAuthStore()

// 侧栏的「本月拾光」固定看当前这个月，不跟路由里的月份走 ——
// 你翻看过去的日历，侧栏还是"本月"
const monthKey = computed(() => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
})
const monthNum = computed(() => Number(monthKey.value.slice(5)))

// 用 reactive 而不是 ref：模板里写 summary.eventCount 更短，
// 两个字段也不会出现"一个更新了一个没更新"的中间态
const summary = reactive({ eventCount: 0, stepCount: 0 })

onMounted(async () => {
  try {
    const r = await getSummary(monthKey.value)
    summary.eventCount = r.eventCount
    summary.stepCount = r.stepCount
  } catch {
    // 侧栏只是入口，接口失败就保持 0，不弹提示打断当前页面
  }
})

// 高亮哪个菜单项，完全由路由的 meta.menu 决定
// route.meta 是各层 meta 合并后的结果：父路由的 requiresAuth 和子路由的 menu 都在里面
// String(...) 把「没写 menu 的页面」统一成空字符串，避免和 'home' 比较时类型不一致
const activeMenu = computed(() => String(route.meta.menu ?? ''))
// computed计算属性(且值变了自动重算，响应式)，返回用户昵称的首字母，如果没有昵称则返回问号(头像文字)
// .?可选链，如果左边是null或undefined则不继续往下取属性，返回undefined，不会报错
// 防止系统读不存在属性崩溃
const initial = computed(() => auth.user?.nickname?.slice(0,1) ?? '?')
// 名字那里到时候再限制表情包符号等
</script>

<style scoped>
/* 横向布局 */
.layout{
  /* 让侧边栏和主区横向排列 */
  /* 把元素变成弹性容器横向排列 */
  /* 一行用flex，表格用grid */
  display: flex;
  min-height: 100vh;
  /* 页面底色：米色提到极亮的"纸" */
  background: var(--bg-page);
}
/* 侧边栏 */
.sidebar{
  /* 232px：原来 200px 装不下"事件日历 + 计划"这种四字菜单加图标，
     文字会被挤到换行/省略；232px 刚好留出右侧呼吸空间。
     改这里只会影响左侧栏宽度，右侧内容区是 flex:1，会自动让出空间 */
  width: 232px;
  padding: 20px 12px;
  /* 米色实底：原来是粉蓝渐变，渐变会让"选中态"很难做——
     背景本身在变色，再叠一个色块就分不清哪个是选中的 */
  background: var(--beige);
  border-right: 1px solid rgba(50, 50, 50, 0.08);
  /* 防止侧边栏被压坏 */
  flex-shrink:0;
  display: flex;
  flex-direction: column;
  /* ★ 必须显式给高度：flex 拉伸出来的是 border-box，
     但底部的卡片靠 margin-top: auto 定位，只有侧栏自己有确定高度，
     那块"自动留白"才有地方可分 */
  height: 100vh;
  box-sizing: border-box;
  /* 侧栏自己滚：菜单 + 小结卡 + 设置在矮屏上也不会被裁掉 */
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
  /* ① 必写：清掉浏览器默认的立体边框。
        <hr> 默认不是一条纯色线，而是 border:1px inset 画出来的 3D 效果，
        不清掉的话你设的 background 只会填在边框内部，看起来又厚又脏 */
  border: none;

  /* ② 用 height + background 画线，粗细和颜色才能完全控制 */
  height: 1px;
  /* ③ 两端淡出：直接一条实线会把"标题区"和"菜单区"切得太硬 */
  background: linear-gradient(
    to right,
    transparent 0%,
    rgba(50, 50, 50, 0.22) 15%,
    rgba(50, 50, 50, 0.22) 85%,
    transparent 100%
  );
  margin: 10px 0 0;
}

/* ── 本月拾光：侧栏底部的小结卡 ── */
.month-card {
  /* 推到底部：上面的导航固定高度，多出来的空白都堆在它之前，
     于是"留白"变成了主导航结束的信号，而不是内容没加载出来 */
  margin-top: auto;
  margin-bottom: 10px;
  display: flex;
  flex-direction: column;
  padding: 14px 14px 12px;
  border-radius: 12px;
  /* 半透明底而不是实心白卡：侧栏本身就是米色实底，
     实心白卡会像"另一层面板浮在上面"，半透明更像写在纸上 */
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
/* 三行数字：上边一条极淡的分隔线，行高 5px 上下，
   让"事件记录 / 本月推进 / 查看回顾"读成一张小表 */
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
/* 入口行用陶土红：整张卡只有这一处颜色，
   视线落上去就知道哪一行可以点 */
.mc-go {
  padding-bottom: 0;
  color: var(--danger);
}
/* 设置沉到底部：和上面用小节线分开 */
.nav-settings {
  margin-top: 2px;
  padding-top: 14px;
  border-top: 1px solid rgba(50, 50, 50, 0.12);
  border-radius: 0;
}
/* 卡片和设置都不许被 flex 压扁：
   内容一多，浏览器会按比例压缩 flex 子项，卡片会被压成一条 */
.month-card,
.nav-settings {
  flex-shrink: 0;
}

.nav-item {
  /* 让 <a> 变成块级元素，占满整行（点击区域更大） */
  display: block;
  padding: 10px 12px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  color: var(--ink-2);
  /* 去掉a的默认下划线 */
  text-decoration: none;
  /* 鼠标变手型 */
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
/* 当前选中项样式：深灰实底 + 米白字。
   整套只有两个颜色，所以"选中"必须靠明度反转来强调，
   不能像以前那样靠换色相（粉蓝底 + 蓝字） */
.nav-item.is-on {
  background: var(--ink);
  color: #fcfaf8;
}
/* 灰色+禁止光标，视觉效果，真正禁止加事件 */
.nav-item.disabled {
  color: rgba(50, 50, 50, 0.35);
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
  /* 顶栏和页面同色：中间不再有一条彩色横条，
     "哪一块是顶栏"靠下面那条发丝线表达就够了 */
  background: var(--bg-page);
  border-bottom: 1px solid var(--hairline);
  display: flex;
  /* 内部元素垂直居中 */
  align-items: center;
  /* 左右两端对齐 */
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
  /* 子元素直接统一间距8px */
  gap: 8px;
}
/* 头像 + 昵称：整块是一个胶囊形链接。
   左边 3px、右边 8px 的内边距让圆形头像不贴边，
   悬停时底色铺开也才是完整的胶囊，不是半个圆 */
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
  /* 内容区就是"纸"本身，不再铺渐变 */
  background: var(--bg-page);
}

</style>