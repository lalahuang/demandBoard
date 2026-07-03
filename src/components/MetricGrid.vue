<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useWorkbenchStore } from '../stores/workbench'
import { statusClass } from './workbenchHelpers'

const store = useWorkbenchStore()
const { activeMetrics } = storeToRefs(store)
</script>

<template>
  <section class="metric-grid" aria-label="核心指标">
    <article v-for="metric in activeMetrics" :key="metric.label" class="metric-card">
      <span>{{ metric.label }}</span>
      <strong :class="statusClass(metric.tone)">{{ metric.value }}</strong>
      <small>{{ metric.hint }}</small>
    </article>
  </section>
</template>
