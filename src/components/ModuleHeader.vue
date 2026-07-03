<script setup lang="ts">
import { IconPlayerPlay, IconRefresh } from '@tabler/icons-vue'
import { storeToRefs } from 'pinia'
import { useWorkbenchStore } from '../stores/workbench'
import { nextStatus } from './workbenchHelpers'

const store = useWorkbenchStore()
const { activeDemand, activeKey, activeModule, busyAction, rawItems } = storeToRefs(store)

const runPrimaryAction = () => {
  if (activeKey.value === 'diagnostics') return store.runDiagnostics()
  if (activeKey.value === 'radar') return store.createSource()
  if (activeKey.value === 'jobs') return store.runCollection()
  if (activeKey.value === 'intake') return rawItems.value[0] ? store.createDemandFromRaw(rawItems.value[0]) : undefined
  if (activeKey.value === 'analysis') return store.runAnalysis()
  if (activeKey.value === 'roadmap' && activeDemand.value) return store.moveDemand(activeDemand.value, nextStatus(activeDemand.value))
  if (activeKey.value === 'settings') return store.exportData('prd')
  return undefined
}
</script>

<template>
  <section class="module-header">
    <div>
      <p class="module-index">{{ activeModule.index }}</p>
      <h1>{{ activeModule.title }}</h1>
      <p>{{ activeModule.subtitle }}</p>
    </div>
    <div class="header-actions">
      <button class="ghost-button" type="button" @click="store.refreshDashboard()">
        <IconRefresh :size="17" stroke-width="1.7" />
        刷新状态
      </button>
      <button class="primary-button" type="button" :disabled="Boolean(busyAction)" @click="runPrimaryAction">
        <IconPlayerPlay :size="17" stroke-width="1.7" />
        运行
      </button>
    </div>
  </section>
</template>
