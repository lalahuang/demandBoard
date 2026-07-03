<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { ref } from 'vue'
import { useWorkbenchStore } from '../../stores/workbench'

const store = useWorkbenchStore()
const { constraints, llmSettings } = storeToRefs(store)
const apiKeyInput = ref('')
</script>

<template>
  <div class="settings-grid">
    <section v-if="constraints" class="settings-card">
      <h2>项目约束</h2>
      <label>
        <span>团队容量</span>
        <input v-model.number="constraints.teamCapacity" type="number" />
      </label>
      <label>
        <span>版本周期</span>
        <input v-model="constraints.releaseCycle" />
      </label>
      <button class="mini-button" type="button" @click="store.saveConstraints()">保存约束</button>
    </section>
    <section v-if="llmSettings" class="settings-card">
      <h2>模型与分析</h2>
      <label>
        <span>Base URL</span>
        <input v-model="llmSettings.baseUrl" />
      </label>
      <label>
        <span>模型</span>
        <input v-model="llmSettings.model" />
      </label>
      <label>
        <span>API Key</span>
        <input v-model="apiKeyInput" type="password" placeholder="仅保存到本机 SQLite" />
      </label>
      <button class="mini-button" type="button" @click="store.saveLlmSettings(apiKeyInput)">保存模型配置</button>
    </section>
    <section class="settings-card">
      <h2>导出中心</h2>
      <button class="ghost-button full-width" type="button" @click="store.exportData('prd')">导出 PRD</button>
      <button class="ghost-button full-width" type="button" @click="store.exportData('csv')">导出 CSV</button>
      <button class="ghost-button full-width" type="button" @click="store.exportData('evidence')">导出证据包</button>
      <button class="ghost-button full-width" type="button" @click="store.exportData('backup')">备份当前项目</button>
    </section>
    <section class="settings-card">
      <h2>本地安全</h2>
      <p>平台 Cookie 不进入业务库，DemandBoard 只保存规则、证据、分析和审计日志。</p>
      <p>Agent-Reach 负责平台路由与登录态诊断。</p>
    </section>
  </div>
</template>
