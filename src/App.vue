<script setup lang="ts">
import { onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import AgentReachInstallPanel from './components/AgentReachInstallPanel.vue'
import AppSidebar from './components/AppSidebar.vue'
import AppTopbar from './components/AppTopbar.vue'
import MetricGrid from './components/MetricGrid.vue'
import ModuleHeader from './components/ModuleHeader.vue'
import SearchResultsPanel from './components/SearchResultsPanel.vue'
import StatusBanner from './components/StatusBanner.vue'
import WorkbenchContent from './components/WorkbenchContent.vue'
import { useWorkbenchStore } from './stores/workbench'

const store = useWorkbenchStore()
const { activeKey } = storeToRefs(store)

onMounted(() => {
  void store.loadDashboard()
})
</script>

<template>
  <div class="app-shell">
    <AppSidebar />

    <main class="main-panel">
      <AppTopbar />
      <StatusBanner />
      <ModuleHeader />
      <MetricGrid />
      <AgentReachInstallPanel v-if="activeKey === 'diagnostics'" />
      <SearchResultsPanel />
      <WorkbenchContent />
    </main>
  </div>
</template>
