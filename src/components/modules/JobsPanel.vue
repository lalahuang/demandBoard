<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useWorkbenchStore } from '../../stores/workbench'
import { formatDate, jobStatusLabel, jobTone, statusClass } from '../workbenchHelpers'

const store = useWorkbenchStore()
const { jobs } = storeToRefs(store)
</script>

<template>
  <div class="section-title">
    <h2>本地采集队列</h2>
    <button class="text-button" type="button" @click="store.runCollection()">运行首个来源</button>
  </div>
  <div class="route-panel">
    <strong>采集调用链路</strong>
    <span>`agent-reach doctor --json` 用于发现平台可用性；所有平台状态以 Agent-Reach 返回为准，未就绪时返回修复项。</span>
  </div>
  <div class="data-table">
    <div class="table-row table-head">
      <span>任务</span>
      <span>状态</span>
      <span>进度</span>
      <span>重试</span>
      <span>操作</span>
    </div>
    <div v-for="job in jobs" :key="job.id" class="table-row">
      <strong>{{ job.sourceName }}</strong>
      <span :class="statusClass(jobTone(job.status))">{{ jobStatusLabel(job.status) }}</span>
      <span>{{ job.progress }}%</span>
      <span>{{ job.retryCount }}</span>
      <button class="mini-button" type="button" @click="store.runCollection(job.sourceId ?? undefined)">重跑</button>
    </div>
  </div>
  <div class="evidence-list">
    <article v-for="log in jobs.flatMap((job) => job.logs).slice(0, 8)" :key="log.id" class="evidence-item">
      <div>
        <strong>{{ log.message }}</strong>
        <span>{{ log.level }} / {{ formatDate(log.createdAt) }}</span>
      </div>
    </article>
  </div>
</template>
