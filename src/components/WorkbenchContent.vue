<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useWorkbenchStore } from '../stores/workbench'
import DetailDrawer from './DetailDrawer.vue'
import LowerEvidencePanel from './LowerEvidencePanel.vue'
import AnalysisPanel from './modules/AnalysisPanel.vue'
import DemandListPanel from './modules/DemandListPanel.vue'
import DiagnosticsPanel from './modules/DiagnosticsPanel.vue'
import IntakePanel from './modules/IntakePanel.vue'
import JobsPanel from './modules/JobsPanel.vue'
import RadarPanel from './modules/RadarPanel.vue'
import RoadmapPanel from './modules/RoadmapPanel.vue'
import SettingsPanel from './modules/SettingsPanel.vue'

const store = useWorkbenchStore()
const { activeKey } = storeToRefs(store)
</script>

<template>
  <section class="content-grid" :class="{ 'single-column': activeKey === 'diagnostics' }">
    <div class="work-surface">
      <DiagnosticsPanel v-if="activeKey === 'diagnostics'" />
      <RadarPanel v-else-if="activeKey === 'radar'" />
      <JobsPanel v-else-if="activeKey === 'jobs'" />
      <IntakePanel v-else-if="activeKey === 'intake'" />
      <AnalysisPanel v-else-if="activeKey === 'analysis'" />
      <RoadmapPanel v-else-if="activeKey === 'roadmap'" />
      <SettingsPanel v-else-if="activeKey === 'settings'" />
      <DemandListPanel v-else />

      <LowerEvidencePanel v-if="activeKey !== 'diagnostics'" />
    </div>

    <DetailDrawer v-if="activeKey !== 'diagnostics'" />
  </section>
</template>
