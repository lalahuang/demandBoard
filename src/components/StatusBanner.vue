<script setup lang="ts">
import { IconAlertTriangle, IconCheck } from '@tabler/icons-vue'
import { storeToRefs } from 'pinia'
import { useWorkbenchStore } from '../stores/workbench'

const store = useWorkbenchStore()
const { busyAction, error, loading, notice } = storeToRefs(store)
</script>

<template>
  <section v-if="error || notice || loading || busyAction" class="status-banner" :class="{ danger: error }">
    <IconAlertTriangle v-if="error" :size="17" stroke-width="1.7" />
    <IconCheck v-else :size="17" stroke-width="1.7" />
    <span>{{ error || (busyAction ? `${busyAction}中...` : notice) || '正在加载工作台...' }}</span>
  </section>
</template>
