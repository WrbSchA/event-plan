import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
// ★ 必须放在 Element Plus 的 CSS 之后：
//   同一优先级下，后加载的样式覆盖先加载的。
//   放前面的话，我们对 .el-radio-button 的覆盖会被组件库自己的规则压掉
import './assets/theme.css'
import App from './App.vue'
import router from './router'

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.use(ElementPlus)
app.mount('#app')
