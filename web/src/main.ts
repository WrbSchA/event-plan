// 应用入口
import { createApp } from 'vue'
import { createPinia } from 'pinia'
// 组件库样式保留全量：theme.css 依赖它在前面，顺序不能变
import 'element-plus/dist/index.css'
// 主题样式需在组件库样式之后
import './assets/theme.css'
import App from './App.vue'
import router from './router'

const app = createApp(App)
app.use(createPinia())
app.use(router)
// 组件不再全局注册：模板里的 el-* 由 unplugin-vue-components 按需导入
app.mount('#app')
