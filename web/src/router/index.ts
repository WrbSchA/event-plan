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
// 部署后，旧页面里引用的 chunk 文件名会被新构建替换掉。
// 这时点「计划」「事件」「日历」这类懒加载页面，请求的是旧文件名，
// 服务器返回 404，路由切换失败——表现就是「点了没反应」。
// 这里捕获它并重新加载，拿最新的 index.html 和新的 chunk。
const RELOAD_KEY = 'chunk-reload-at'

function reloadForNewBuild(target?: string) {
  const now = Date.now()
  let last = 0
  try {
    last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0)
  } catch {
    last = 0
  }
  // 60 秒内只重载一次，避免服务端真的挂了的时候无限刷新
  if (last && now - last < 60_000) return
  try {
    sessionStorage.setItem(RELOAD_KEY, String(now))
  } catch {
    // 隐私模式下写不进去，最多多刷一次，不影响结果
  }
  if (target) window.location.assign(target)
  else window.location.reload()
}

// Vite 在预加载资源失败时会派发这个事件
window.addEventListener('vite:preloadError', () => {
  reloadForNewBuild()
})

// 路由懒加载失败走这里
router.onError((error, to) => {
  const msg = error instanceof Error ? error.message : String(error)
  const isChunkFailure =
    /dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg)
  if (isChunkFailure) reloadForNewBuild(to?.fullPath)
})

// 导出路由
export default router
