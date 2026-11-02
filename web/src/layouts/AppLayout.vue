<template>
  <div class="layout">
    <aside class="sidebar">
      <div class="brand">event-planner</div>
      <nav>
        <a class="nav-item active">今天</a>
        <a class="nav-item disabled">日历</a>
        <a class="nav-item disabled">事件</a>
        <a class="nav-item disabled">计划</a>
        <a class="nav-item disabled">设置</a>
      </nav>
    </aside>
    <div class="main">
      <header class="topbar">
        <span class="hint">事件 / 计划 / 日历 将在接下来的切片里逐个填上</span>
        <div class="user">
          <span class="avatar">{{ initial }}</span>
          <span class="name">{{ auth.user?.nickname }}</span>
          <el-button link type="primary" @click="onLogout">退出</el-button> 
        </div>
      </header>
      <main class="content">
        <router-view />
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const auth = useAuthStore()
const initial = computed(() => auth.user?.nickname?.slice(0,1) ?? '?')

async function onLogout() {
  await auth.logout()
  router.replace('/login')
}
</script>

<style scoped>
.layout{
  display: flex;
  min-height: 100vh;
  background:#f5f6f8;
}
.sidebar{
  width: 200px;
  padding:20px 12px;
  background: #fff;
  border-right: 1px solid #e8e8ec;
  flex-shrink:0;
}
.brand{
  font-size: 15px;
  font-weight: 500;
  padding:0 12px 20px;
}
.nav-item {
  display: block;
  padding: 9px 12px;
  border-radius: 8px;
  font-size: 13px;
  color: #444;
  text-decoration: none;
  cursor: pointer;
}
.nav-item.active {
  background: #eef2ff;
  color: #2563eb;
  font-weight: 500;
}
.nav-item.disabled {
  color: #bbb;
  cursor: not-allowed;
}
.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.topbar {
  height: 56px;
  padding: 0 24px;
  background: #fff;
  border-bottom: 1px solid #e8e8ec;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.hint {
  font-size: 13px;
  color: #999;
}
.user {
  display: flex;
  align-items: center;
  gap: 8px;
}
.avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #2563eb;
  color: #fff;
  font-size: 13px;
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