import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import * as ElementPlusIcons from '@element-plus/icons-vue'

import 'element-plus/dist/index.css'
// 深色变量必须在 element 主样式之后引入，否则会被覆盖
import 'element-plus/theme-chalk/dark/css-vars.css'
import '@/styles/index.css'

import App from './App.vue'
import router from './router'

const app = createApp(App)

app.use(createPinia())
app.use(router)
app.use(ElementPlus, { locale: zhCn })

// 图标全局注册：模板里直接写 <DataLine />，不用每页 import 一堆
for (const [name, comp] of Object.entries(ElementPlusIcons)) {
  app.component(name, comp as any)
}

app.mount('#app')
