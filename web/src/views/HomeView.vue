<template>
  <section>
    <h2 class="title">你好，{{ auth.user?.nickname }}</h2>
    <p class="sub">今天要做的、最近发生的事，会在这里显示。现在它们还是空的。</p>

    <div class="grid">
      <div class="placeholder">
        <div class="label">今日计划</div>
        <div class="tip">等「计划」切片完成后填</div>
      </div>
      <div class="placeholder">
        <div class="label">最近事件</div>
        <div class="tip">等「事件列表」切片完成后填</div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
</script>

<style scoped>
.title {
  font-size: 20px;
  font-weight: 500;
  margin: 0 0 6px;
}
.sub {
  font-size: 13px;
  color: #888;
  margin: 0 0 24px;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 16px;
}
.placeholder {
  background: #fff;
  border: 1px dashed #d9d9e0;
  border-radius: 12px;
  padding: 24px;
  min-height: 140px;
}
.label {
  font-size: 13px;
  font-weight: 500;
  margin-bottom: 8px;
}
.tip {
  font-size: 12px;
  color: #aaa;
}
</style>