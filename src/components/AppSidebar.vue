<script setup lang="ts">
import {
  IconBrain,
  IconDatabaseImport,
  IconInbox,
  IconLayoutKanban,
  IconRadar,
  IconSettings,
  IconShieldCheck,
} from '@tabler/icons-vue'
import { storeToRefs } from 'pinia'
import type { Component } from 'vue'
import type { ModuleKey } from '../data'
import { useWorkbenchStore } from '../stores/workbench'

const store = useWorkbenchStore()
const { activeKey, llmSettings, modules } = storeToRefs(store)

const isDesktop = typeof window !== 'undefined' && Boolean(window.demandBoard)

const iconMap: Record<ModuleKey, Component> = {
  diagnostics: IconShieldCheck,
  radar: IconRadar,
  jobs: IconDatabaseImport,
  intake: IconInbox,
  analysis: IconBrain,
  roadmap: IconLayoutKanban,
  settings: IconSettings,
}
</script>

<template>
  <aside class="sidebar">
    <div class="brand">
      <div class="brand-mark">DB</div>
      <div>
        <strong>DemandBoard</strong>
        <span>需求管理工作台</span>
      </div>
    </div>

    <div class="workspace-select">
      <span>当前项目</span>
      <strong>全球市场洞察</strong>
    </div>

    <div class="nav-caption">
      <span>模块导航</span>
      <strong>{{ modules.length }} 个模块</strong>
    </div>

    <nav class="nav-list" aria-label="页面模块">
      <button
        v-for="module in modules"
        :key="module.key"
        class="nav-item"
        :class="{ active: activeKey === module.key }"
        type="button"
        @click="store.setActiveModule(module.key)"
      >
        <component :is="iconMap[module.key]" :size="18" stroke-width="1.7" />
        <span>{{ module.index }} {{ module.navLabel }}</span>
      </button>
    </nav>

    <div class="sidebar-footer">
      <span>本地运行</span>
      <strong>{{ isDesktop ? '桌面端' : '浏览器预览' }} / {{ llmSettings?.apiKeyConfigured ? 'LLM 已配置' : '本地兜底分析' }}</strong>
    </div>
  </aside>
</template>
