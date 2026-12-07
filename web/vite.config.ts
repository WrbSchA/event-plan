import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
// 模板里的 el-* 组件按需导入，不再整包打进主 bundle
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
// Vue DevTools 的浮层：只在 dev 出现，但会常驻右下角挡截图。
// 依赖包还留着（package.json 未动），想恢复时把下面这行 import
// 和 plugins 里的 vueDevTools() 一起放开即可
// import vueDevTools from 'vite-plugin-vue-devtools'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    Components({
      // importStyle: false —— 样式继续用 main.ts 里的全量 CSS。
      // 好处是 theme.css 的覆盖顺序不会被打乱；CSS 经 gzip 后只有 30 多 KB，
      // 真正的大头是 JS，只做 JS 按需就能省下几百 KB。
      resolvers: [ElementPlusResolver({ importStyle: false })],
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: true },
    },
  },
})
