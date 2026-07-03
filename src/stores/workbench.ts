import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { modules as workbenchModules, type ModuleKey } from '../data'
import { demandBoardApi } from '../services/api'
import type { SearchResult } from '../shared/api'
import type {
  AgentReachConfigInput,
  AgentReachInstallResult,
  AgentReachPlatformInstallInput,
  AgentReachRunResult,
  CreateSourceInput,
  DashboardSummary,
  DemandItem,
  DemandStatus,
  ExportType,
  RawItem,
  SourceRule,
} from '../shared/types'

export const useWorkbenchStore = defineStore('workbench', () => {
  const activeKey = ref<ModuleKey>('diagnostics')
  const dashboard = ref<DashboardSummary | null>(null)
  const loading = ref(false)
  const busyAction = ref<string | null>(null)
  const error = ref<string | null>(null)
  const notice = ref<string | null>(null)
  const searchQuery = ref('')
  const searchResults = ref<SearchResult | null>(null)
  const agentReachInstall = ref<AgentReachInstallResult | null>(null)
  const agentReachDoctorRun = ref<AgentReachRunResult | null>(null)
  const navigationModules = computed(() => workbenchModules)

  const activeModule = computed(() => {
    return workbenchModules.find((module) => module.key === activeKey.value) ?? workbenchModules[0]
  })

  const summary = computed(() => dashboard.value)

  const accounts = computed(() => dashboard.value?.accounts ?? [])
  const sources = computed(() => dashboard.value?.sources ?? [])
  const jobs = computed(() => dashboard.value?.jobs ?? [])
  const rawItems = computed(() => dashboard.value?.rawItems ?? [])
  const demands = computed(() => dashboard.value?.demands ?? [])
  const clusters = computed(() => dashboard.value?.clusters ?? [])
  const reports = computed(() => dashboard.value?.reports ?? [])
  const constraints = computed(() => dashboard.value?.constraints)
  const llmSettings = computed(() => dashboard.value?.llmSettings)
  const auditLogs = computed(() => dashboard.value?.auditLogs ?? [])

  const activeDemand = computed(() => demands.value[0] ?? null)
  const activeReport = computed(() => (activeDemand.value ? reports.value.find((report) => report.demandId === activeDemand.value?.id) : null))

  const topStats = computed(() => {
    const okAccounts = accounts.value.filter((account) => account.diagnosticStatus === 'available').length
    const failedJobs = jobs.value.filter((job) => job.status === 'failed').length
    const runningJobs = jobs.value.filter((job) => job.status === 'running' || job.status === 'queued').length
    return [
      { label: '平台可用', value: `${okAccounts}/${Math.max(accounts.value.length, 1)}`, tone: failedJobs > 0 ? 'warn' : 'ok' },
      { label: '采集任务', value: String(runningJobs), tone: runningJobs > 0 ? 'warn' : 'muted' },
      { label: '原始证据', value: String(rawItems.value.length), tone: 'ok' },
      { label: '已入池需求', value: String(demands.value.length), tone: 'ok' },
    ] as const
  })

  const moduleMetrics = computed(() => {
    const pendingRaw = rawItems.value.filter((item) => !item.linkedDemandId).length
    const riskReports = reports.value.filter((report) => report.riskScore >= 60).length
    return {
      diagnostics: [
        { label: '可用平台', value: `${accounts.value.filter((item) => item.diagnosticStatus === 'available').length}`, hint: '来自 Agent-Reach doctor', tone: 'ok' },
        { label: '需登录', value: `${accounts.value.filter((item) => item.diagnosticStatus === 'needs_login').length}`, hint: '建议使用专用小号', tone: 'warn' },
        { label: '已认证', value: `${accounts.value.filter((item) => item.loginStatus === 'authenticated').length}`, hint: '不托管 Cookie', tone: 'ok' },
        { label: '异常平台', value: `${accounts.value.filter((item) => item.diagnosticStatus === 'failed').length}`, hint: '查看修复建议', tone: 'danger' },
      ],
      radar: [
        { label: '来源规则', value: `${sources.value.length}`, hint: '需求雷达', tone: 'ok' },
        { label: '启用中', value: `${sources.value.filter((item) => item.status === 'enabled').length}`, hint: '按频率采集', tone: 'ok' },
        { label: '暂停', value: `${sources.value.filter((item) => item.status === 'paused').length}`, hint: '不会自动运行', tone: 'warn' },
        { label: '平均频率', value: `${averageFrequency.value}m`, hint: '分钟', tone: 'muted' },
      ],
      jobs: [
        { label: '运行中', value: `${jobs.value.filter((item) => item.status === 'running').length}`, hint: '本地队列', tone: 'ok' },
        { label: '已完成', value: `${jobs.value.filter((item) => item.status === 'completed').length}`, hint: '保留日志', tone: 'ok' },
        { label: '失败', value: `${jobs.value.filter((item) => item.status === 'failed').length}`, hint: '可重试', tone: 'danger' },
        { label: '总任务', value: `${jobs.value.length}`, hint: '最近 20 条', tone: 'muted' },
      ],
      intake: [
        { label: '原始证据', value: `${rawItems.value.length}`, hint: 'SQLite 本地归档', tone: 'ok' },
        { label: '待入池', value: `${pendingRaw}`, hint: '可转需求', tone: pendingRaw > 0 ? 'warn' : 'ok' },
        { label: '聚类', value: `${clusters.value.length}`, hint: '可拆分', tone: 'ok' },
        { label: '冲突项', value: `${clusters.value.filter((item) => item.confidence < 70).length}`, hint: '低置信', tone: 'danger' },
      ],
      analysis: [
        { label: '报告数', value: `${reports.value.length}`, hint: 'Prompt 版本化', tone: 'ok' },
        { label: '高价值', value: `${reports.value.filter((item) => item.valueScore >= 75).length}`, hint: '建议评审', tone: 'ok' },
        { label: '高风险', value: `${riskReports}`, hint: '需人工确认', tone: riskReports > 0 ? 'warn' : 'ok' },
        { label: '模型', value: llmSettings.value?.model ?? '-', hint: llmSettings.value?.apiKeyConfigured ? '已配置 Key' : '本地兜底', tone: llmSettings.value?.apiKeyConfigured ? 'ok' : 'warn' },
      ],
      roadmap: [
        { label: '候选', value: `${demands.value.filter((item) => item.status === 'candidate').length}`, hint: '未评审', tone: 'muted' },
        { label: '评审/规划', value: `${demands.value.filter((item) => item.status === 'reviewing' || item.status === 'planned').length}`, hint: '待排期', tone: 'warn' },
        { label: '开发中', value: `${demands.value.filter((item) => item.status === 'in_progress').length}`, hint: '执行中', tone: 'ok' },
        { label: '已上线', value: `${demands.value.filter((item) => item.status === 'shipped').length}`, hint: '完成', tone: 'ok' },
      ],
      settings: [
        { label: '团队容量', value: `${constraints.value?.teamCapacity ?? 0}`, hint: '人天', tone: 'muted' },
        { label: '模型配置', value: llmSettings.value?.apiKeyConfigured ? '通过' : '未配置', hint: llmSettings.value?.baseUrl ?? '-', tone: llmSettings.value?.apiKeyConfigured ? 'ok' : 'warn' },
        { label: '审计日志', value: `${auditLogs.value.length}`, hint: '最近记录', tone: 'ok' },
        { label: '本地数据', value: 'SQLite', hint: '可导出', tone: 'ok' },
      ],
    }
  })

  const activeMetrics = computed(() => moduleMetrics.value[activeKey.value])

  const averageFrequency = computed(() => {
    if (sources.value.length === 0) return 0
    const total = sources.value.reduce((sum, source) => sum + source.frequencyMinutes, 0)
    return Math.round(total / sources.value.length)
  })

  const roadmapColumns = computed(() => {
    const definitions: Array<{ status: DemandStatus; title: string }> = [
      { status: 'candidate', title: '候选需求' },
      { status: 'reviewing', title: '评审中' },
      { status: 'planned', title: '已规划' },
      { status: 'in_progress', title: '开发中' },
      { status: 'shipped', title: '已上线' },
      { status: 'rejected', title: '已拒绝' },
    ]
    return definitions.map((definition) => ({
      ...definition,
      demands: demands.value.filter((demand) => demand.status === definition.status),
    }))
  })

  const sourceDraft = ref<CreateSourceInput>({
    name: '新需求雷达',
    platforms: ['github', 'rss', 'v2ex'],
    keywords: ['AI 编程工具', '需求管理'],
    excludeKeywords: ['招聘', '广告'],
    repositories: ['microsoft/vscode'],
    creators: [],
    topics: ['developer-tools'],
    rssUrls: ['https://news.ycombinator.com/rss'],
    webQueries: ['AI coding tools feedback'],
    language: 'zh-CN',
    frequencyMinutes: 30,
    status: 'draft',
  })

  function setActiveModule(key: ModuleKey) {
    activeKey.value = key
  }

  async function withAction<T>(label: string, action: () => Promise<T>) {
    busyAction.value = label
    error.value = null
    notice.value = null
    try {
      const result = await action()
      notice.value = `${label}完成`
      return result
    } catch (err) {
      error.value = err instanceof Error ? err.message : `${label}失败`
      throw err
    } finally {
      busyAction.value = null
    }
  }

  async function loadDashboard() {
    loading.value = true
    error.value = null
    try {
      dashboard.value = await demandBoardApi.getDashboard()
    } catch (err) {
      error.value = err instanceof Error ? err.message : '加载工作台失败'
    } finally {
      loading.value = false
    }
  }

  async function refreshDashboard() {
    dashboard.value = await demandBoardApi.getDashboard()
  }

  async function runDiagnostics() {
    dashboard.value = await withAction('平台诊断', () => demandBoardApi.runDiagnostics())
  }

  async function runAgentReachDoctor() {
    const result = await withAction('运行 Agent-Reach doctor', () => demandBoardApi.runAgentReachDoctor())
    agentReachDoctorRun.value = result
    agentReachInstall.value = result
    dashboard.value = result.dashboard
    return result
  }

  async function checkAgentReach() {
    agentReachInstall.value = await withAction('检测 Agent-Reach', () => demandBoardApi.checkAgentReach())
  }

  async function installAgentReach() {
    agentReachInstall.value = await withAction('安装 Agent-Reach', () => demandBoardApi.installAgentReach())
    dashboard.value = await demandBoardApi.runDiagnostics()
  }

  async function installAgentReachPlatform(input: AgentReachPlatformInstallInput) {
    const result = await withAction('安装平台后端', () => demandBoardApi.installAgentReachPlatform(input))
    agentReachDoctorRun.value = result
    agentReachInstall.value = result
    dashboard.value = result.dashboard
    return result
  }

  async function configureAgentReach(input: AgentReachConfigInput) {
    const result = await withAction('配置 Agent-Reach 登录态', () => demandBoardApi.configureAgentReach(input))
    agentReachInstall.value = result
    dashboard.value = await demandBoardApi.runDiagnostics()
    return result
  }

  async function createSource() {
    await withAction('创建来源', () => demandBoardApi.createSource(sourceDraft.value))
    await refreshDashboard()
  }

  async function updateSourceStatus(source: SourceRule) {
    const nextStatus: SourceRule['status'] = source.status === 'enabled' ? 'paused' : 'enabled'
    await withAction('更新来源状态', () => demandBoardApi.updateSourceStatus(source.id, nextStatus))
    await refreshDashboard()
  }

  async function runCollection(sourceId?: string) {
    const id = sourceId ?? sources.value[0]?.id
    if (!id) return
    await withAction('采集任务', () => demandBoardApi.runCollection(id))
    await refreshDashboard()
  }

  async function createDemandFromRaw(rawItem: RawItem) {
    await withAction('需求入池', () =>
      demandBoardApi.createDemand({
        rawItemIds: [rawItem.id],
        title: rawItem.title,
        problem: rawItem.body || rawItem.title,
        scenario: `${rawItem.platform} / ${rawItem.author}`,
        tags: [rawItem.platform, '用户证据'],
        priority: rawItem.heatScore >= 80 ? 'P1' : 'P2',
      }),
    )
    await refreshDashboard()
  }

  async function createClusterFromTopDemands() {
    const demandIds = demands.value.slice(0, 3).map((demand) => demand.id)
    if (demandIds.length === 0) return
    await withAction('需求聚类', () => demandBoardApi.createCluster('相似需求聚类', demandIds, 82, '由 DemandBoard 根据当前需求池创建'))
    await refreshDashboard()
  }

  async function splitFirstCluster() {
    const cluster = clusters.value[0]
    const demandId = cluster?.demandIds[0]
    if (!cluster || !demandId) return
    await withAction('拆分聚类', () => demandBoardApi.splitCluster(cluster.id, demandId))
    await refreshDashboard()
  }

  async function moveDemand(demand: DemandItem, status: DemandStatus) {
    await withAction('路线图流转', () =>
      demandBoardApi.updateRoadmap({
        demandId: demand.id,
        status,
        roadmapVersion: status === 'planned' || status === 'in_progress' ? (demand.roadmapVersion ?? 'vNext') : demand.roadmapVersion,
        owner: demand.owner ?? '未分配',
      }),
    )
    await refreshDashboard()
  }

  async function runAnalysis(demandId?: string) {
    const id = demandId ?? activeDemand.value?.id
    if (!id) return
    await withAction('AI 分析', () => demandBoardApi.runAnalysis({ demandId: id }))
    await refreshDashboard()
  }

  async function saveConstraints() {
    const current = constraints.value
    if (!current) return
    await withAction('保存项目约束', () => demandBoardApi.saveConstraints(current))
    await refreshDashboard()
  }

  async function saveLlmSettings(apiKey?: string) {
    const current = llmSettings.value
    if (!current) return
    await withAction('保存 LLM 配置', () =>
      demandBoardApi.saveLlmSettings({
        baseUrl: current.baseUrl,
        model: current.model,
        apiKey,
      }),
    )
    await refreshDashboard()
  }

  async function exportData(type: ExportType) {
    const result = await withAction('导出数据', () => demandBoardApi.exportData(type))
    if (result.filePath) notice.value = `已导出：${result.filePath}`
  }

  async function runSearch() {
    const query = searchQuery.value.trim()
    if (!query) {
      searchResults.value = null
      return
    }
    searchResults.value = await withAction('全文检索', () => demandBoardApi.search(query))
  }

  return {
    activeKey,
    activeModule,
    activeMetrics,
    agentReachDoctorRun,
    agentReachInstall,
    accounts,
    activeDemand,
    activeReport,
    auditLogs,
    busyAction,
    clusters,
    constraints,
    dashboard: summary,
    demands,
    error,
    exportData,
    createClusterFromTopDemands,
    createDemandFromRaw,
    createSource,
    configureAgentReach,
    checkAgentReach,
    jobs,
    llmSettings,
    loadDashboard,
    loading,
    modules: navigationModules,
    moveDemand,
    notice,
    rawItems,
    refreshDashboard,
    reports,
    roadmapColumns,
    runSearch,
    runAnalysis,
    runAgentReachDoctor,
    runCollection,
    runDiagnostics,
    installAgentReach,
    installAgentReachPlatform,
    saveConstraints,
    saveLlmSettings,
    searchQuery,
    searchResults,
    setActiveModule,
    sourceDraft,
    sources,
    splitFirstCluster,
    topStats,
    updateSourceStatus,
  }
})
