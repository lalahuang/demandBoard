import type { DemandBoardApi } from '../shared/api'
import type {
  AgentReachConfigInput,
  AgentReachPlatformInstallInput,
  AnalysisReport,
  CollectionJob,
  CreateDemandInput,
  CreateSourceInput,
  DemandCluster,
  DemandItem,
  ExportResult,
  ExportType,
  LlmSettings,
  ProjectConstraints,
  SourceRule,
  UpdateRoadmapInput,
} from '../shared/types'

const unavailable = () => new Error('DemandBoard desktop API is unavailable. Start the app with npm run electron:dev.')

const browserFallback: DemandBoardApi = {
  getDashboard: async () => {
    const { createBrowserSummary } = await import('../browserFallback')
    return createBrowserSummary()
  },
  checkAgentReach: async () => ({
    installed: false,
    doctorOk: false,
    commandLog: ['浏览器预览模式无法检测本机命令，请使用 npm run electron:dev 启动桌面端。'],
    message: '浏览器预览模式不可用。',
  }),
  installAgentReach: async () => ({
    installed: false,
    doctorOk: false,
    commandLog: ['浏览器预览模式不会执行 Agent-Reach install，请使用桌面端的一键安装。'],
    message: '浏览器预览模式不可安装。',
  }),
  installAgentReachPlatform: async (_input: AgentReachPlatformInstallInput) => {
    const { createBrowserSummary } = await import('../browserFallback')
    return {
      installed: false,
      doctorOk: false,
      commandLog: ['浏览器预览模式不会执行平台 backend 安装，请使用桌面端。'],
      message: '浏览器预览模式不可安装平台工具。',
      dashboard: createBrowserSummary(),
    }
  },
  configureAgentReach: async (_input: AgentReachConfigInput) => ({
    installed: false,
    doctorOk: false,
    commandLog: ['浏览器预览模式不会写入本机 Agent-Reach 配置，请使用桌面端自动配置。'],
    message: '浏览器预览模式不可配置。',
  }),
  runAgentReachDoctor: async () => {
    const { createBrowserSummary } = await import('../browserFallback')
    return {
      installed: false,
      doctorOk: false,
      commandLog: ['$ agent-reach doctor --json', '浏览器预览模式无法运行本机 doctor，请使用桌面端。'],
      message: '浏览器预览模式不可运行 doctor。',
      dashboard: createBrowserSummary(),
    }
  },
  runDiagnostics: async () => {
    const { createBrowserSummary } = await import('../browserFallback')
    return createBrowserSummary()
  },
  createSource: async (_input: CreateSourceInput): Promise<SourceRule> => {
    throw unavailable()
  },
  updateSourceStatus: async (_id: string, _status: SourceRule['status']): Promise<SourceRule> => {
    throw unavailable()
  },
  runCollection: async (_sourceId: string): Promise<CollectionJob> => {
    throw unavailable()
  },
  createDemand: async (_input: CreateDemandInput): Promise<DemandItem> => {
    throw unavailable()
  },
  createCluster: async (_title: string, _demandIds: string[], _confidence: number, _notes: string): Promise<DemandCluster> => {
    throw unavailable()
  },
  splitCluster: async (_clusterId: string, _demandId: string): Promise<DemandCluster> => {
    throw unavailable()
  },
  updateRoadmap: async (_input: UpdateRoadmapInput): Promise<DemandItem> => {
    throw unavailable()
  },
  runAnalysis: async (_input): Promise<AnalysisReport> => {
    throw unavailable()
  },
  saveConstraints: async (_input: ProjectConstraints): Promise<ProjectConstraints> => {
    throw unavailable()
  },
  saveLlmSettings: async (_input: { baseUrl: string; model: string; apiKey?: string }): Promise<LlmSettings> => {
    throw unavailable()
  },
  search: async (query: string) => {
    const summary = await browserFallback.getDashboard()
    const normalized = query.trim().toLowerCase()
    return {
      rawItems: summary.rawItems.filter((item) => `${item.title} ${item.body}`.toLowerCase().includes(normalized)),
      demands: summary.demands.filter((item) => `${item.title} ${item.problem}`.toLowerCase().includes(normalized)),
    }
  },
  exportData: async (_type: ExportType): Promise<ExportResult> => {
    throw unavailable()
  },
}

export const demandBoardApi: DemandBoardApi = window.demandBoard ?? browserFallback

