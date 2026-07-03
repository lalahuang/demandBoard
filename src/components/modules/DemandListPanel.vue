<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useWorkbenchStore } from '../../stores/workbench'
import { demandStatusLabel, demandTone, statusClass } from '../workbenchHelpers'

const store = useWorkbenchStore()
const { demands } = storeToRefs(store)
</script>

<template>
  <div class="section-title">
    <h2>需求列表</h2>
    <button class="text-button" type="button" @click="store.refreshDashboard()">查看全部</button>
  </div>
  <div class="data-table">
    <div class="table-row table-head">
      <span>名称</span>
      <span>场景</span>
      <span>状态</span>
      <span>优先级</span>
      <span>操作</span>
    </div>
    <div v-for="demand in demands" :key="demand.id" class="table-row">
      <strong>{{ demand.title }}</strong>
      <span>{{ demand.scenario }}</span>
      <span :class="statusClass(demandTone(demand.status))">{{ demandStatusLabel(demand.status) }}</span>
      <span>{{ demand.priority }}</span>
      <button class="mini-button" type="button" @click="store.runAnalysis(demand.id)">分析</button>
    </div>
  </div>
</template>
