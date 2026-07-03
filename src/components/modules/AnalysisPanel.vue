<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useWorkbenchStore } from '../../stores/workbench'

const store = useWorkbenchStore()
const { reports } = storeToRefs(store)
</script>

<template>
  <div class="section-title">
    <h2>Mastra AI 可开发性分析</h2>
    <button class="text-button" type="button" @click="store.runAnalysis()">分析首个需求</button>
  </div>
  <div class="card-grid">
    <article v-for="report in reports" :key="report.id" class="analysis-card">
      <strong>{{ report.demandTitle }}</strong>
      <div class="score-row">
        <span>价值 {{ report.valueScore }}</span>
        <span>可行 {{ report.feasibilityScore }}</span>
        <span>复杂 {{ report.complexityScore }}</span>
        <span>风险 {{ report.riskScore }}</span>
      </div>
      <p>{{ report.recommendation }}</p>
      <small>{{ report.promptVersion }} / {{ report.model }}</small>
    </article>
  </div>
</template>
