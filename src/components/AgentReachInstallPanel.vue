<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useWorkbenchStore } from '../stores/workbench'

const store = useWorkbenchStore()
const { agentReachInstall } = storeToRefs(store)
</script>

<template>
  <section v-if="agentReachInstall" class="install-panel compact-install-panel">
    <div class="install-summary">
      <strong>Agent-Reach 安装状态</strong>
      <span :class="agentReachInstall.installed ? 'tone-ok' : 'tone-warn'">installed={{ agentReachInstall.installed }}</span>
      <span :class="agentReachInstall.doctorOk ? 'tone-ok' : 'tone-warn'">doctor={{ agentReachInstall.doctorOk }}</span>
      <span>{{ agentReachInstall.message }}</span>
      <button class="text-button" type="button" @click="store.checkAgentReach()">重新检测</button>
    </div>
    <details v-if="agentReachInstall.commandLog.length > 0">
      <summary>查看检测日志</summary>
      <pre>{{ agentReachInstall.commandLog.join('\n\n') }}</pre>
    </details>
  </section>
</template>
