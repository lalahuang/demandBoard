<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useWorkbenchStore } from '../stores/workbench'

const store = useWorkbenchStore()
const { rawItems } = storeToRefs(store)
</script>

<template>
  <section class="lower-panel">
    <div class="section-title">
      <h2>证据、分析与日志</h2>
      <button class="text-button" type="button" @click="store.exportData('evidence')">导出证据</button>
    </div>
    <div class="evidence-list">
      <article v-for="item in rawItems.slice(0, 5)" :key="item.id" class="evidence-item">
        <div>
          <strong>{{ item.title }}</strong>
          <span>{{ item.platform }} / {{ item.commentSummary }}</span>
        </div>
        <small class="tone-ok">{{ item.heatScore }}</small>
      </article>
    </div>
  </section>
</template>
