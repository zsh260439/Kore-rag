<template>
  <div class="grid h-full grid-cols-[236px_minmax(0,1fr)] overflow-hidden bg-bg">
    <AppSidebar />
    <ChatPage />
  </div>
</template>

<script setup lang="ts">
import ChatPage from './components/chat/ChatPage.vue'
import AppSidebar from './components/layout/AppSidebar.vue'
</script>
