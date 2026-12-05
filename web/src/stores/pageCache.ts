// 页面数据缓存：切走再回来先用旧数据渲染，避免每次闪骨架屏
import { defineStore } from 'pinia'
import { ref } from 'vue'

type Entry = { data: unknown; at: number }

export const usePageCache = defineStore('pageCache', () => {
  // 按页面名存一份数据
  const map = ref<Record<string, Entry>>({})

  // 读缓存，没有就返回 null
  function get<T>(key: string): T | null {
    return (map.value[key]?.data as T) ?? null
  }

  // 写缓存
  function set(key: string, data: unknown) {
    map.value[key] = { data, at: Date.now() }
  }

  return { get, set }
})
