<script setup lang="ts">
import { IconActivity, IconFileExport } from '@tabler/icons-vue'
import { storeToRefs } from 'pinia'
import { useWorkbenchStore } from '../stores/workbench'
import { demandStatusLabel } from './workbenchHelpers'

const store = useWorkbenchStore()
const { activeDemand, activeModule, activeReport, auditLogs } = storeToRefs(store)
</script>

<template>
  <aside class="detail-drawer">
    <div class="section-title">
      <h2>详情抽屉</h2>
      <span>{{ activeModule.navLabel }}</span>
    </div>

    <div class="drawer-card">
      <h2>{{ activeDemand?.title ?? '暂无需求' }}</h2>
      <ul>
        <li>状态：{{ activeDemand ? demandStatusLabel(activeDemand.status) : '-' }}</li>
        <li>优先级：{{ activeDemand?.priority ?? '-' }}</li>
        <li>证据数：{{ activeDemand?.evidenceCount ?? 0 }}</li>
        <li>负责人：{{ activeDemand?.owner ?? '未分配' }}</li>
      </ul>
    </div>

    <div class="drawer-card">
      <h2>最近分析</h2>
      <p>{{ activeReport?.recommendation ?? '还没有分析报告，点击运行 AI 分析。' }}</p>
      <ul v-if="activeReport">
        <li>价值：{{ activeReport.valueScore }}</li>
        <li>可行性：{{ activeReport.feasibilityScore }}</li>
        <li>下一步：{{ activeReport.nextStep }}</li>
      </ul>
    </div>

    <div class="drawer-card">
      <h2>审计日志</h2>
      <ul>
        <li v-for="log in auditLogs.slice(0, 6)" :key="log.id">{{ log.action }}：{{ log.detail }}</li>
      </ul>
    </div>

    <div class="drawer-card export-card">
      <h2>后续动作</h2>
      <button class="primary-button full-width" type="button" @click="store.runAnalysis()">
        <IconFileExport :size="17" stroke-width="1.7" />
        运行 AI 分析
      </button>
      <button class="ghost-button full-width" type="button" @click="store.exportData('prd')">
        <IconActivity :size="17" stroke-width="1.7" />
        导出 PRD
      </button>
    </div>
  </aside>
</template>
