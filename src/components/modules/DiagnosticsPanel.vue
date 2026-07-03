<script setup lang="ts">
import { IconHelpCircle } from '@tabler/icons-vue'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import { useWorkbenchStore } from '../../stores/workbench'
import type { AgentReachInstallResult, Platform } from '../../shared/types'
import { platformInstallHints, platformOptions } from '../workbenchHelpers'
import { accountStatusLabel, accountTone, formatDate, loginStatusLabel, statusClass } from '../workbenchHelpers'

type RunStatus = 'idle' | 'running' | 'success' | 'failed'

const store = useWorkbenchStore()
const { accounts, busyAction } = storeToRefs(store)

const selectedPlatform = ref<Platform>('x')
const showConfigDialog = ref(false)
const configRunStatus = ref<RunStatus>('idle')
const configRunResult = ref<AgentReachInstallResult | null>(null)
const configDraft = ref({
  browser: 'chrome',
  cookie: '',
  proxy: '',
  groqKey: '',
})

const selectedAccount = computed(() => accounts.value.find((account) => account.platform === selectedPlatform.value) ?? accounts.value[0])
const selectedPlatformLabel = computed(() => platformOptions.find((option) => option.value === selectedPlatform.value)?.label ?? selectedPlatform.value)
const isDoctorRunning = computed(() => busyAction.value === '运行 Agent-Reach doctor' || busyAction.value === '平台诊断')
const installHintFor = (platform: Platform) => platformInstallHints[platform]
const fallbackConfigCommand = computed(() => {
  const commands = ['$ agent-reach configure ...']
  commands.push('$ agent-reach doctor --json')
  return commands
})

const openConfigDialog = (platform: Platform) => {
  selectedPlatform.value = platform
  configRunStatus.value = 'idle'
  configRunResult.value = null
  showConfigDialog.value = true
}

const closeConfigDialog = () => {
  showConfigDialog.value = false
}

const commandLines = (result: AgentReachInstallResult | null, fallback: string[]) => {
  const lines = result?.commandLog.filter((line) => line.startsWith('$')) ?? []
  return lines.length > 0 ? lines : fallback
}

const processLines = (result: AgentReachInstallResult | null, runningText: string) => {
  if (!result) return [runningText]
  const lines = result.commandLog.filter((line) => !line.startsWith('$'))
  return lines.length > 0 ? lines : ['暂无过程日志。']
}

const resultTone = (status: RunStatus) => (status === 'success' ? 'tone-ok' : status === 'failed' ? 'tone-danger' : status === 'running' ? 'tone-warn' : 'tone-muted')

const resultLog = (result: AgentReachInstallResult | null, status: RunStatus) => {
  if (result) return result.commandLog.join('\n\n')
  if (status === 'running') return '正在运行，请等待命令返回。'
  return '尚未运行。'
}

const runDoctorInTable = async () => {
  try {
    await store.runAgentReachDoctor()
  } catch {
    // Store already exposes the error banner; keep the table state unchanged.
  }
}

const installPlatformBackend = async (platform: Platform) => {
  const hint = installHintFor(platform)
  if (!hint.installable) return

  const label = platformOptions.find((option) => option.value === platform)?.label ?? platform
  const confirmed = window.confirm(
    [
      `准备安装 ${label} 的平台后端。`,
      hint.confirmText ?? hint.summary,
      hint.loginHint ?? '',
      '安装完成后会自动运行 Agent-Reach doctor 刷新状态。',
    ]
      .filter(Boolean)
      .join('\n\n'),
  )
  if (!confirmed) return

  try {
    await store.installAgentReachPlatform({ platform })
  } catch {
    // Store already exposes the error banner and install log panel.
  }
}

const configureSelectedPlatform = async () => {
  configRunStatus.value = 'running'
  configRunResult.value = null
  try {
    const result = await store.configureAgentReach({
      platform: selectedPlatform.value,
      browser: configDraft.value.browser.trim() || undefined,
      cookie: configDraft.value.cookie.trim() || undefined,
      proxy: configDraft.value.proxy.trim() || undefined,
      groqKey: configDraft.value.groqKey.trim() || undefined,
    })
    configRunResult.value = result
    configRunStatus.value = result.doctorOk ? 'success' : 'failed'
    configDraft.value.cookie = ''
    configDraft.value.groqKey = ''
  } catch {
    configRunStatus.value = 'failed'
  }
}
</script>

<template>
  <div class="section-title">
    <h2>平台登录与 Agent-Reach 诊断</h2>
    <div>
      <button class="text-button" type="button" :disabled="Boolean(busyAction)" @click="store.checkAgentReach()">检测安装</button>
      <button class="text-button" type="button" :disabled="Boolean(busyAction)" @click="store.installAgentReach()">安装/修复工具</button>
      <button class="text-button" type="button" :disabled="Boolean(busyAction)" @click="runDoctorInTable">运行 doctor</button>
    </div>
  </div>

  <div class="route-panel">
    <strong>DemandBoard 不保存平台 Cookie。</strong>
    <span>在这里输入浏览器来源、Cookie、代理或转录密钥后，桌面端会自动写入 Agent-Reach 本机配置并立即运行 doctor 验证；敏感值不会进入业务库或审计数据。</span>
  </div>

  <div class="data-table diagnostics-table" :class="{ 'is-loading': isDoctorRunning }" :aria-busy="isDoctorRunning">
    <div class="table-row table-head">
      <span>平台</span>
      <span>状态</span>
      <span>当前后端</span>
      <span>检测日志</span>
      <span>最后检查</span>
      <span>操作</span>
    </div>
    <div v-for="account in accounts" :key="account.id" class="table-row">
      <strong>{{ account.displayName }}</strong>
      <span class="status-stack">
        <strong :class="statusClass(accountTone(account.diagnosticStatus))">{{ accountStatusLabel(account.diagnosticStatus) }}</strong>
        <span
          v-if="account.diagnosticStatus !== 'available'"
          class="status-help"
          :title="account.fixHint"
          :aria-label="account.fixHint"
          role="img"
        >
          <IconHelpCircle :size="15" stroke-width="1.8" />
        </span>
      </span>
      <span class="backend-stack" :title="account.currentBackend">
        <strong>{{ account.currentBackend }}</strong>
        <small>{{ installHintFor(account.platform).summary }}</small>
      </span>
      <span class="diagnostic-log" :title="account.fixHint">{{ account.fixHint }}</span>
      <span>{{ formatDate(account.lastCheckedAt) }}</span>
      <div class="platform-actions">
        <button class="mini-button" type="button" :title="account.fixHint" :disabled="Boolean(busyAction)" @click="openConfigDialog(account.platform)">配置</button>
        <button
          v-if="installHintFor(account.platform).installable"
          class="mini-button"
          type="button"
          :disabled="Boolean(busyAction)"
          @click="installPlatformBackend(account.platform)"
        >
          {{ installHintFor(account.platform).installLabel ?? '安装工具' }}
        </button>
        <span v-else class="zero-install">{{ installHintFor(account.platform).scope === 'bundled' ? '随包内置' : '无需安装' }}</span>
      </div>
    </div>
    <div v-if="isDoctorRunning" class="table-loading-mask">
      <span class="loading-spinner" />
      <strong>正在运行 Agent-Reach doctor...</strong>
    </div>
  </div>

  <Teleport to="body">
    <div v-if="showConfigDialog" class="modal-backdrop" @click.self="closeConfigDialog">
      <section class="config-modal" role="dialog" aria-modal="true" aria-labelledby="agent-reach-config-title">
        <div class="section-title">
          <div>
            <h2 id="agent-reach-config-title">{{ selectedAccount?.displayName ?? selectedPlatformLabel }} 自动配置</h2>
            <p :class="selectedAccount ? statusClass(accountTone(selectedAccount.diagnosticStatus)) : 'tone-muted'">
              {{ selectedAccount ? loginStatusLabel(selectedAccount.loginStatus) : '未知' }} / {{ selectedAccount ? accountStatusLabel(selectedAccount.diagnosticStatus) : '未知' }}
            </p>
          </div>
          <button class="text-button" type="button" @click="closeConfigDialog">关闭</button>
        </div>

        <div class="config-modal-grid">
          <form class="config-form" @submit.prevent="configureSelectedPlatform">
            <label>
              <span>浏览器来源</span>
              <select v-model="configDraft.browser">
                <option value="">不从浏览器读取</option>
                <option value="chrome">Chrome</option>
                <option value="edge">Edge</option>
                <option value="firefox">Firefox</option>
                <option value="brave">Brave</option>
              </select>
            </label>
            <label>
              <span>{{ selectedPlatformLabel }} Cookie / Token（可选）</span>
              <textarea v-model="configDraft.cookie" rows="4" placeholder="从 Cookie-Editor 或上游平台复制出的 Cookie 字符串；浏览器读取可用时可留空。" />
            </label>
            <div class="config-form-row">
              <label>
                <span>代理 URL（可选）</span>
                <input v-model="configDraft.proxy" placeholder="不自动配置代理；需要时填写你的代理 URL" />
              </label>
            </div>
            <label>
              <span>Groq Key（可选，用于转录类能力）</span>
              <input v-model="configDraft.groqKey" type="password" placeholder="gsk_..." />
            </label>
            <button class="primary-button full-width" type="submit" :disabled="Boolean(busyAction)">
              自动配置并验证
            </button>
          </form>

          <article class="run-output-panel">
            <h2>运行反馈</h2>
            <div class="run-output-block">
              <strong>运行命令</strong>
              <pre>{{ commandLines(configRunResult, fallbackConfigCommand).join('\n') }}</pre>
            </div>
            <div class="run-output-block">
              <strong>运行过程</strong>
              <pre>{{ processLines(configRunResult, configRunStatus === 'running' ? '正在写入配置并运行 doctor...' : '点击左侧“自动配置并验证”后展示过程。').join('\n\n') }}</pre>
            </div>
            <div class="run-output-block">
              <strong>运行结果</strong>
              <pre :class="resultTone(configRunStatus)">{{ resultLog(configRunResult, configRunStatus) }}</pre>
            </div>
          </article>
        </div>
      </section>
    </div>
  </Teleport>

</template>
