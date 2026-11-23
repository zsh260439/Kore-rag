import { createApp } from 'vue'
import App from './App.vue'
import { readDemoSeed } from './dev/seed'
import './styles/theme.css'

createApp(App).provide('demoSeed', readDemoSeed(window.location.search)).mount('#root')
