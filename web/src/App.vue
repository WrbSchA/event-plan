<template>
  <main style="padding: 40px; font-family: sans-serif">
    <h1>链路自检</h1>
    <button @click="ping" style="padding: 8px 16px; cursor: pointer">请求 /api/health</button>
    <pre style="margin-top: 16px; background: #f5f5f5; padding: 16px">{{ result }}</pre>
  </main>
</template>
<script setup lang="ts">
import { ref } from 'vue'
import { client } from '@/api/client'

const result = ref<string>('')

async function ping() {
  try {
    const data = await client.get('/health')
    result.value = JSON.stringify(data, null, 2)
    console.log('[health]', data)
  } catch (e) {
    result.value = '请求失败，请看控制台'
  }
}
</script>




<style scoped></style>
