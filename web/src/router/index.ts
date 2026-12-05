// 路由配置
import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
// 懒加载
const LoginView = () => import('@/views/LoginView.vue')
const RegisterView = () => import('@/views/RegisterView.vue')
const AppLayout = () => import('@/layouts/AppLayout.vue')
const HomeView = () => import('@/views/HomeView.vue')
// 懒加载事件页
const EventsView = () => import('@/views/EventsView.vue')
const PlansView = () => import('@/views/PlansView.vue')
const CalendarView = () => import('@/views/CalendarView.vue')
const ReviewView = () => import('@/views/ReviewView.vue')
const SettingsView = () => import('@/views/SettingsView.vue')
// 全部日程页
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
        // 菜单归属，供侧边栏高亮
        { path: '', name: 'home', component: HomeView, meta: { menu: 'home' } },
        // 事件页主从布局，:id 可选
        { path: 'events/:id?', name: 'events', component: EventsView, meta: { menu: 'events' } },
        // 计划页主从布局，:id 可选
        { path: 'plans/:id?', name: 'plans', component: PlansView, meta: { menu: 'plans' } },
        // 日历
        { path: 'calendar', name: 'calendar', component: CalendarView, meta: { menu: 'calendar' } },
        // 月度回顾，归日历菜单
        {
          path: 'review/:month?',
          name: 'review',
          component: ReviewView,
          meta: { menu: 'calendar' }
        },
        { path: 'settings', name: 'settings', component: SettingsView, meta: { menu: 'settings' } },
        // 全部日程，归今天菜单
        { path: 'day-plans', name: 'day-plans', component: DayPlansView, meta: { menu: 'home' } }
      ]
    },
    { path: '/:pathMatch(.*)*', redirect: '/' }
  ]
})
// 全局路由守卫
router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.bootstrap() // 先确认登录态
  // 未登录访问受保护页
  if (to.meta.requiresAuth && !auth.user) {
    // 后端连不上则放行
    if (auth.unreachable) return true
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  // 已登录访问登录页
  if (to.meta.guestOnly && auth.user) {
    return { name: 'home' }
  }
})
// 导出路由
export default router
