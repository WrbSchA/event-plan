import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
// 懒加载
const LoginView = () => import('@/views/LoginView.vue')
const RegisterView = () => import('@/views/RegisterView.vue')
const AppLayout = () => import('@/layouts/AppLayout.vue')
const HomeView = () => import('@/views/HomeView.vue')
// 懒加载：只有访问 /events 时才去下载这个页面的代码
const EventsView = () => import('@/views/EventsView.vue')
const PlansView = () => import('@/views/PlansView.vue')
const CalendarView = () => import('@/views/CalendarView.vue')
const ReviewView = () => import('@/views/ReviewView.vue')
const SettingsView = () => import('@/views/SettingsView.vue')
// 全部日程。列表页，不是一级入口，所以侧边栏里没有它
const DayPlansView = () => import('@/views/DayPlansView.vue')

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: LoginView, meta: { guestOnly: true } },
    { path: '/register', name: 'register', component: RegisterView, meta: { guestOnly: true } },
    {
      path: '/',
      component: AppLayout,
      meta: { requiresAuth: true },
      children: [
        // ★ meta.menu：告诉侧边栏"这个页面属于哪个菜单项"
        //   详情页和列表页属于同一个菜单，所以两者的 menu 都写 'events'
        //   侧边栏只看这个字段，不再依赖 URL 前缀去猜
        { path: '', name: 'home', component: HomeView, meta: { menu: 'home' } },
        // ★ 事件页改成"主从布局"后，详情不再是独立页面，
        //   而是同一个页面右侧的面板。
        //   但地址形态保留 /events/:id —— 这样首页「今日事件」「最近记录」
        //   那两处 router.push('/events/' + id) 一行都不用改，
        //   刷新和分享链接也还能定位到具体那一条。
        //   :id? 问号表示可选：/events 和 /events/101 都能匹配这条路由
        { path: 'events/:id?', name: 'events', component: EventsView, meta: { menu: 'events' } },
        // 计划。和事件页一样改成「主从布局」：右边是同一页里的详情面板。
        // 地址形态保留 /plans/:id —— 首页那两处 router.push('/plans/' + id)
        // 一行都不用改，刷新和分享链接也还能定位到具体那一条。
        // :id? 问号表示可选：/plans 和 /plans/3 都能匹配这条路由
        { path: 'plans/:id?', name: 'plans', component: PlansView, meta: { menu: 'plans' } },
        // 日历。meta.menu 用自己的值 'calendar'，
        // 侧边栏靠它判断高亮，不用管 URL 长什么样
        { path: 'calendar', name: 'calendar', component: CalendarView, meta: { menu: 'calendar' } },
        // 月度回顾。meta.menu 用 'calendar'：它属于日历这条线
        //（同一个"月"的另一个视角），停在这里时侧边栏「日历」仍然亮
        {
          path: 'review/:month?',
          name: 'review',
          component: ReviewView,
          meta: { menu: 'calendar' }
        },
        { path: 'settings', name: 'settings', component: SettingsView, meta: { menu: 'settings' } },
        // 全部日程。meta.menu 用 'home'：
        // 它属于"今天"这条线，停在 /day-plans 时侧边栏「今天」依然亮
        { path: 'day-plans', name: 'day-plans', component: DayPlansView, meta: { menu: 'home' } }
      ]
    },
    { path: '/:pathMatch(.*)*', redirect: '/' }
  ]
})
// 全局路由守卫
// beforeEach每次路由跳转之前执行
router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.bootstrap() // 想问清楚我是谁，再判断
  // 未登录用户访问首页
  if (to.meta.requiresAuth && !auth.user) {
    // 后端连不上时，别把人踢去登录页——他自己也登不进来
    // 放行，让页面显示自己的错误态（"加载失败了 + 重试"），信息更准确
    if (auth.unreachable) return true
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  // 已登录用户访问登录页或注册页
  if (to.meta.guestOnly && auth.user) {
    return { name: 'home' }
  }
})
// 导出给 main.ts 用
export default router
