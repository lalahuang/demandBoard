<script setup lang="ts">
import {
  IconActivity,
  IconAlertTriangle,
  IconBell,
  IconBrain,
  IconCheck,
  IconDatabaseImport,
  IconFileExport,
  IconInbox,
  IconLayoutKanban,
  IconLogin2,
  IconPlayerPlay,
  IconRadar,
  IconRefresh,
  IconSearch,
  IconSettings,
  IconShieldCheck,
} from '@tabler/icons-vue'
import { storeToRefs } from 'pinia'
import type { Component } from 'vue'
import { onMounted, ref } from 'vue'
import type { ModuleKey, StatusTone } from './data'
import type { DemandItem, DemandStatus, Platform, SourceRule } from './shared/types'
import { useWorkbenchStore } from './stores/workbench'

const store = useWorkbenchStore()
const {
  accounts,
  activeDemand,
  activeKey,
  activeMetrics,
  activeModule,
  activeReport,
  agentReachInstall,
  auditLogs,
  busyAction,
  constraints,
  demands,
  error,
  jobs,
  llmSettings,
  loading,
  modules,
  notice,
  rawItems,
  reports,
  roadmapColumns,
  searchQuery,
  searchResults,
  sourceDraft,
  sources,
  topStats,
} = storeToRefs(store)

const iconMap: Record<ModuleKey, Component> = {
  diagnostics: IconShieldCheck,
  login: IconLogin2,
  radar: IconRadar,
  jobs: IconDatabaseImport,
  intake: IconInbox,
  analysis: IconBrain,
  roadmap: IconLayoutKanban,
  settings: IconSettings,
}

const platformOptions: Array<{ value: Platform; label: string }> = [
  { value: 'github', label: 'GitHub' },
  { value: 'reddit', label: 'Reddit' },
  { value: 'x', label: 'X' },
  { value: 'xiaohongshu', label: '小红书' },
  { value: 'bilibili', label: 'B站' },
  { value: 'v2ex', label: 'V2EX' },
  { value: 'rss', label: 'RSS' },
  { value: 'web', label: '网页/搜索' },
]

const agentReachSetup: Record<Platform, { authOwner: string; setup: string; searchRoute: string }> = {
  github: {
    authOwner: 'GitHub CLI，本机 keychain',
    setup: 'gh auth login',
    searchRoute: 'DemandBoard 直接调用 GitHub REST；登录后可切换 gh CLI 提高速率。',
  },
  reddit: {
    authOwner: '内置 Agent-Reach runtime / OpenCLI / 浏览器登录态',
    setup: 'agent-reach doctor --json，然后按 Reddit 修复建议配置 OpenCLI 或 rdt-cli Cookie',
    searchRoute: 'DemandBoard 先读取 doctor 后端；可用后由 Reddit adapter 调 OpenCLI/rdt-cli。',
  },
  x: {
    authOwner: '内置 Agent-Reach runtime / OpenCLI / 浏览器登录态',
    setup: 'agent-reach doctor --json，然后按 X/Twitter 修复建议配置浏览器登录态',
    searchRoute: 'DemandBoard 先读取 doctor 后端；可用后由 X adapter 调 twitter-cli/OpenCLI。',
  },
  xiaohongshu: {
    authOwner: '内置 Agent-Reach runtime / OpenCLI / 浏览器登录态',
    setup: 'agent-reach doctor --json，然后按小红书修复建议配置 OpenCLI 浏览器登录态',
    searchRoute: 'DemandBoard 先读取 doctor 后端；可用后由小红书 adapter 调 OpenCLI/xhs 后端。',
  },
  bilibili: {
    authOwner: '内置 Agent-Reach runtime / bili-cli / OpenCLI',
    setup: 'agent-reach doctor --json；搜索通常匿名可用，字幕按 doctor 建议补配置',
    searchRoute: 'DemandBoard 先读取 doctor 后端；B站可用时由 B站 adapter 调 bili-cli/OpenCLI。',
  },
  v2ex: {
    authOwner: '无需登录',
    setup: '无需配置；可运行 agent-reach doctor --json 验证',
    searchRoute: 'DemandBoard 直接调用 V2EX 公开 API。',
  },
  rss: {
    authOwner: '无需登录',
    setup: '无需配置；在需求雷达填写 RSS URL',
    searchRoute: 'DemandBoard 直接拉取 RSS/Atom 并解析。',
  },
  web: {
    authOwner: '内置 Agent-Reach runtime / Exa / Jina Reader',
    setup: 'agent-reach doctor --json；全网搜索需要 Exa/mcporter 可用',
    searchRoute: 'DemandBoard 当前记录搜索条件；后续由 web adapter 调 Jina Reader/Exa。',
  },
}

const statusFlow: DemandStatus[] = ['candidate', 'reviewing', 'planned', 'in_progress', 'shipped', 'rejected']
const apiKeyInput = ref('')
const isDesktop = typeof window !== 'undefined' && Boolean(window.demandBoard)

onMounted(() => {
  void store.loadDashboard()
})

const statusClass = (tone: StatusTone | string) => `tone-${tone}`
const accountTone = (status: string): StatusTone => (status === 'available' ? 'ok' : status === 'failed' ? 'danger' : 'warn')
const jobTone = (status: string): StatusTone => (status === 'completed' ? 'ok' : status === 'failed' ? 'danger' : status === 'running' ? 'warn' : 'muted')
const demandTone = (status: DemandStatus): StatusTone => (status === 'rejected' ? 'danger' : status === 'candidate' ? 'muted' : status === 'reviewing' ? 'warn' : 'ok')

const formatDate = (value: string | null) => {
  if (!value) return '未运行'
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

const listValue = (items: string[]) => items.join('、')
const parseList = (value: string) =>
  value
    .split(/[,\n，、]/)
    .map((item) => item.trim())
    .filter(Boolean)

const updateDraftList = (field: 'keywords' | 'excludeKeywords' | 'repositories' | 'creators' | 'topics' | 'rssUrls' | 'webQueries', event: Event) => {
  sourceDraft.value[field] = parseList((event.target as HTMLInputElement).value)
}

const togglePlatform = (platform: Platform) => {
  const current = new Set(sourceDraft.value.platforms)
  if (current.has(platform)) current.delete(platform)
  else current.add(platform)
  sourceDraft.value.platforms = [...current]
}

const nextStatus = (demand: DemandItem) => {
  const index = statusFlow.indexOf(demand.status)
  return statusFlow[Math.min(index + 1, statusFlow.length - 1)]
}

const runPrimaryAction = () => {
  if (activeKey.value === 'diagnostics' || activeKey.value === 'login') return store.runDiagnostics()
  if (activeKey.value === 'radar') return store.createSource()
  if (activeKey.value === 'jobs') return store.runCollection()
  if (activeKey.value === 'intake') return rawItems.value[0] ? store.createDemandFromRaw(rawItems.value[0]) : undefined
  if (activeKey.value === 'analysis') return store.runAnalysis()
  if (activeKey.value === 'roadmap' && activeDemand.value) return store.moveDemand(activeDemand.value, nextStatus(activeDemand.value))
  if (activeKey.value === 'settings') return store.exportData('prd')
  return undefined
}

const sourceStatusLabel = (source: SourceRule) => (source.status === 'enabled' ? '暂停' : '启用')
const copyText = async (value: string) => {
  await navigator.clipboard?.writeText(value)
}
</script>

<template>
  <div class="app-shell">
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

    <main class="main-panel">
      <header class="topbar">
        <div class="topbar-title">
          <button class="icon-button" type="button" aria-label="搜索">
            <IconSearch :size="18" stroke-width="1.7" />
          </button>
          <div>
            <span>全文检索</span>
            <input
              v-model="searchQuery"
              class="search-input"
              placeholder="搜索证据、需求、日志"
              @keyup.enter="store.runSearch()"
            />
          </div>
        </div>

        <div class="top-stats">
          <div v-for="stat in topStats" :key="stat.label" class="top-stat">
            <span>{{ stat.label }}</span>
            <strong :class="statusClass(stat.tone)">{{ stat.value }}</strong>
          </div>
        </div>

        <button class="icon-button" type="button" aria-label="通知">
          <IconBell :size="18" stroke-width="1.7" />
        </button>
      </header>

      <section v-if="error || notice || loading || busyAction" class="status-banner" :class="{ danger: error }">
        <IconAlertTriangle v-if="error" :size="17" stroke-width="1.7" />
        <IconCheck v-else :size="17" stroke-width="1.7" />
        <span>{{ error || (busyAction ? `${busyAction}中...` : notice) || '正在加载工作台...' }}</span>
      </section>

      <section class="module-header">
        <div>
          <p class="module-index">{{ activeModule.index }}</p>
          <h1>{{ activeModule.title }}</h1>
          <p>{{ activeModule.subtitle }}</p>
        </div>
        <div class="header-actions">
          <button class="ghost-button" type="button" @click="store.refreshDashboard()">
            <IconRefresh :size="17" stroke-width="1.7" />
            刷新状态
          </button>
          <button class="primary-button" type="button" :disabled="Boolean(busyAction)" @click="runPrimaryAction">
            <IconPlayerPlay :size="17" stroke-width="1.7" />
            运行
          </button>
        </div>
      </section>

      <section class="metric-grid" aria-label="核心指标">
        <article v-for="metric in activeMetrics" :key="metric.label" class="metric-card">
          <span>{{ metric.label }}</span>
          <strong :class="statusClass(metric.tone)">{{ metric.value }}</strong>
          <small>{{ metric.hint }}</small>
        </article>
      </section>

      <section class="quick-access" aria-label="Agent-Reach 快速入口">
        <div>
          <strong>Agent-Reach 快速入口</strong>
          <span>正式安装包会内置 Agent-Reach runtime；这里可检测 runtime、查看登录态配置和采集任务。</span>
        </div>
        <button class="ghost-button" type="button" @click="store.setActiveModule('login')">
          <IconLogin2 :size="17" stroke-width="1.7" />
          平台登录配置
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
          检测/修复 runtime
        </button>
      </section>

      <section v-if="agentReachInstall" class="install-panel">
        <div class="section-title">
          <h2>Agent-Reach 安装状态</h2>
          <button class="text-button" type="button" @click="store.checkAgentReach()">重新检测</button>
        </div>
        <div class="install-summary">
          <span :class="agentReachInstall.installed ? 'tone-ok' : 'tone-warn'">installed={{ agentReachInstall.installed }}</span>
          <span :class="agentReachInstall.doctorOk ? 'tone-ok' : 'tone-warn'">doctor={{ agentReachInstall.doctorOk }}</span>
          <strong>{{ agentReachInstall.message }}</strong>
        </div>
        <pre>{{ agentReachInstall.commandLog.join('\n\n') }}</pre>
      </section>

      <section v-if="searchResults" class="search-results">
        <div class="section-title">
          <h2>全文检索结果</h2>
          <button class="text-button" type="button" @click="searchResults = null">关闭</button>
        </div>
        <div class="result-grid">
          <article v-for="demand in searchResults.demands" :key="demand.id" class="analysis-card">
            <strong>{{ demand.title }}</strong>
            <span>{{ demand.status }} / {{ demand.priority }}</span>
            <p>{{ demand.problem }}</p>
          </article>
          <article v-for="item in searchResults.rawItems" :key="item.id" class="analysis-card">
            <strong>{{ item.title }}</strong>
            <span>{{ item.platform }} / {{ item.author }}</span>
            <p>{{ item.body }}</p>
          </article>
        </div>
      </section>

      <section class="content-grid">
        <div class="work-surface">
          <template v-if="activeKey === 'diagnostics'">
            <div class="section-title">
              <h2>Agent-Reach 平台诊断</h2>
              <button class="text-button" type="button" @click="store.runDiagnostics()">运行 doctor</button>
            </div>
            <div class="data-table">
              <div class="table-row table-head">
                <span>平台</span>
                <span>当前后端</span>
                <span>状态</span>
                <span>最后检查</span>
                <span>操作</span>
              </div>
              <div v-for="account in accounts" :key="account.id" class="table-row">
                <strong>{{ account.displayName }}</strong>
                <span>{{ account.currentBackend }}</span>
                <span :class="statusClass(accountTone(account.diagnosticStatus))">{{ account.diagnosticStatus }}</span>
                <span>{{ formatDate(account.lastCheckedAt) }}</span>
                <button class="mini-button" type="button" :title="account.fixHint">修复建议</button>
              </div>
            </div>
          </template>

          <template v-else-if="activeKey === 'login'">
            <div class="section-title">
              <h2>Agent-Reach 登录态配置台</h2>
              <div>
                <button class="text-button" type="button" @click="store.checkAgentReach()">检测安装</button>
                <button class="text-button" type="button" @click="store.installAgentReach()">检测/修复 runtime</button>
                <button class="text-button" type="button" @click="store.runDiagnostics()">批量验证</button>
              </div>
            </div>
            <div class="route-panel">
              <strong>DemandBoard 不保存平台 Cookie。</strong>
              <span>正式安装包内置 Agent-Reach runtime；登录态保存在 Agent-Reach、OpenCLI、浏览器或上游 CLI 自己的位置。本软件运行内置 `agent-reach doctor --json` 读取可用性、当前后端和修复建议。</span>
            </div>
            <div class="card-grid">
              <article v-for="account in accounts" :key="account.id" class="drawer-card compact-card setup-card">
                <h2>{{ account.displayName }}</h2>
                <p :class="statusClass(accountTone(account.diagnosticStatus))">{{ account.loginStatus }} / {{ account.diagnosticStatus }}</p>
                <dl>
                  <div>
                    <dt>登录态位置</dt>
                    <dd>{{ agentReachSetup[account.platform].authOwner }}</dd>
                  </div>
                  <div>
                    <dt>当前后端</dt>
                    <dd>{{ account.currentBackend }}</dd>
                  </div>
                  <div>
                    <dt>配置命令</dt>
                    <dd><code>{{ agentReachSetup[account.platform].setup }}</code></dd>
                  </div>
                  <div>
                    <dt>采集路线</dt>
                    <dd>{{ agentReachSetup[account.platform].searchRoute }}</dd>
                  </div>
                </dl>
                <small>{{ account.fixHint }}</small>
                <button class="mini-button" type="button" @click="copyText(agentReachSetup[account.platform].setup)">复制配置命令</button>
              </article>
            </div>
          </template>

          <template v-else-if="activeKey === 'radar'">
            <div class="section-title">
              <h2>规则编辑器</h2>
              <button class="text-button" type="button" @click="store.createSource()">保存规则</button>
            </div>
            <div class="field-grid">
              <label class="field-block">
                <span>名称</span>
                <input v-model="sourceDraft.name" />
              </label>
              <label class="field-block">
                <span>关键词</span>
                <input :value="listValue(sourceDraft.keywords)" @change="updateDraftList('keywords', $event)" />
              </label>
              <label class="field-block">
                <span>排除词</span>
                <input :value="listValue(sourceDraft.excludeKeywords)" @change="updateDraftList('excludeKeywords', $event)" />
              </label>
              <label class="field-block">
                <span>仓库地址</span>
                <input :value="listValue(sourceDraft.repositories)" @change="updateDraftList('repositories', $event)" />
              </label>
              <label class="field-block">
                <span>话题</span>
                <input :value="listValue(sourceDraft.topics)" @change="updateDraftList('topics', $event)" />
              </label>
              <label class="field-block">
                <span>RSS 源</span>
                <input :value="listValue(sourceDraft.rssUrls)" @change="updateDraftList('rssUrls', $event)" />
              </label>
              <label class="field-block">
                <span>网页搜索</span>
                <input :value="listValue(sourceDraft.webQueries)" @change="updateDraftList('webQueries', $event)" />
              </label>
              <label class="field-block">
                <span>频率(分钟)</span>
                <input v-model.number="sourceDraft.frequencyMinutes" type="number" min="5" />
              </label>
            </div>
            <div class="platform-picker">
              <button
                v-for="platform in platformOptions"
                :key="platform.value"
                class="mini-button"
                :class="{ active: sourceDraft.platforms.includes(platform.value) }"
                type="button"
                @click="togglePlatform(platform.value)"
              >
                {{ platform.label }}
              </button>
            </div>
            <div class="data-table stacked-table">
              <div v-for="source in sources" :key="source.id" class="table-row source-row">
                <strong>{{ source.name }}</strong>
                <span>{{ source.platforms.join('、') }}</span>
                <span :class="source.status === 'enabled' ? 'tone-ok' : 'tone-warn'">{{ source.status }}</span>
                <span>{{ source.frequencyMinutes }}m</span>
                <button class="mini-button" type="button" @click="store.updateSourceStatus(source)">{{ sourceStatusLabel(source) }}</button>
              </div>
            </div>
          </template>

          <template v-else-if="activeKey === 'jobs'">
            <div class="section-title">
              <h2>本地采集队列</h2>
              <button class="text-button" type="button" @click="store.runCollection()">运行首个来源</button>
            </div>
            <div class="route-panel">
              <strong>采集调用链路</strong>
              <span>`agent-reach doctor --json` 用于发现平台后端；GitHub/RSS/V2EX 直接由 DemandBoard adapter 读取；X/Reddit/小红书/B站会先检查 Agent-Reach 后端和登录态，未就绪时返回修复项。</span>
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
                <span :class="statusClass(jobTone(job.status))">{{ job.status }}</span>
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

          <template v-else-if="activeKey === 'intake'">
            <div class="section-title">
              <h2>原始证据入池</h2>
              <div>
                <button class="text-button" type="button" @click="store.createClusterFromTopDemands()">合并相似</button>
                <button class="text-button" type="button" @click="store.splitFirstCluster()">拆分聚类</button>
              </div>
            </div>
            <div class="evidence-list">
              <article v-for="item in rawItems" :key="item.id" class="evidence-item">
                <div>
                  <strong>{{ item.title }}</strong>
                  <span>{{ item.platform }} / {{ item.author }} / 热度 {{ item.heatScore }}</span>
                </div>
                <button v-if="!item.linkedDemandId" class="mini-button" type="button" @click="store.createDemandFromRaw(item)">转需求</button>
                <small v-else class="tone-ok">已入池</small>
              </article>
            </div>
          </template>

          <template v-else-if="activeKey === 'analysis'">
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

          <template v-else-if="activeKey === 'roadmap'">
            <div class="kanban-board">
              <section v-for="column in roadmapColumns" :key="column.status" class="kanban-column">
                <header>
                  <strong>{{ column.title }}</strong>
                  <span>{{ column.demands.length }}</span>
                </header>
                <article v-for="demand in column.demands" :key="demand.id" class="kanban-card">
                  <strong>{{ demand.title }}</strong>
                  <span>{{ demand.priority }} / {{ demand.roadmapVersion ?? '未排期' }}</span>
                  <div>
                    <small :class="statusClass(demandTone(demand.status))">{{ demand.status }}</small>
                    <button class="mini-button" type="button" @click="store.moveDemand(demand, nextStatus(demand))">推进</button>
                  </div>
                </article>
              </section>
            </div>
          </template>

          <template v-else-if="activeKey === 'settings'">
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

          <template v-else>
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
                <span :class="statusClass(demandTone(demand.status))">{{ demand.status }}</span>
                <span>{{ demand.priority }}</span>
                <button class="mini-button" type="button" @click="store.runAnalysis(demand.id)">分析</button>
              </div>
            </div>
          </template>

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
        </div>

        <aside class="detail-drawer">
          <div class="section-title">
            <h2>详情抽屉</h2>
            <span>{{ activeModule.navLabel }}</span>
          </div>

          <div class="drawer-card">
            <h2>{{ activeDemand?.title ?? '暂无需求' }}</h2>
            <ul>
              <li>状态：{{ activeDemand?.status ?? '-' }}</li>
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
      </section>
    </main>
  </div>
</template>
