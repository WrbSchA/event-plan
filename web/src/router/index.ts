import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
// import LoginView from '@/views/LoginView.vue'
// import RegisterView from '@/views/RegisterView.vue'
// import AppLayout from '@/layouts/Applayout.vue'
// import HomeView from '@/views/HomeView.vue'
// 懒加载
const LoginView = () => import('@/views/LoginView.vue')
const RegisterView = () => import('@/views/RegisterView.vue')
const AppLayout = () => import('@/layouts/AppLayout.vue')
const HomeView = () => import('@/views/HomeView.vue')

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: LoginView, meta: { guestOnly: true } },
    { path: '/register', name: 'register', component: RegisterView, meta: { guestOnly: true } },
    {
      path: '/',
      component: AppLayout,
      meta: { requiresAuth: true },
      children: [{ path: '', name: 'home', component: HomeView }]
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
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  // 已登录用户访问登录页或注册页
  if (to.meta.guestOnly && auth.user) {
    return { name: 'home' }
  }
})
// 导出给 main.ts 用
export default router
