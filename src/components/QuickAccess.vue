<script setup lang="ts">
import { IconDatabaseImport, IconShieldCheck } from '@tabler/icons-vue'
import { storeToRefs } from 'pinia'
import { useWorkbenchStore } from '../stores/workbench'

const store = useWorkbenchStore()
const { busyAction } = storeToRefs(store)
</script>

<template>
  <section class="quick-access" aria-label="Agent-Reach 快速入口">
    <div>
      <strong>Agent-Reach 快速入口</strong>
      <span>正式安装包会内置 Agent-Reach runtime；这里可检测 Agent-Reach、安装工具链、自动配置登录态和查看采集任务。</span>
    </div>
    <button class="ghost-button" type="button" @click="store.setActiveModule('diagnostics')">
      <IconShieldCheck :size="17" stroke-width="1.7" />
      登录与诊断
    </button>
    <button class="ghost-button" type="button" @click="store.setActiveModule('jobs')">
      <IconDatabaseImport :size="17" stroke-width="1.7" />
      采集任务控制台
    </button>
    <button class="primary-button" type="button" @click="store.runDiagnostics()">
      <IconShieldCheck :size="17" stroke-width="1.7" />
      运行 Agent-Reach doctor
    </button>
    <button class="primary-button" type="button" :disabled="Boolean(busyAction)" @click="store.installAgentReach()">
      <IconDatabaseImport :size="17" stroke-width="1.7" />
      安装/修复工具
    </button>
  </section>
</template>
