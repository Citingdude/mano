import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { trackKeyboardInset } from './lib/keyboard'

const app = createApp(App)

app.use(createPinia())
app.use(router)

app.mount('#app')

trackKeyboardInset()
