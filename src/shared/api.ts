import type {
  AgentReachConfigInput,
  AgentReachInstallResult,
  AgentReachPlatformInstallInput,
  AgentReachRunResult,
  AnalysisInput,
  AnalysisReport,
  CollectionJob,
  CreateDemandInput,
  CreateSourceInput,
  DashboardSummary,
  DemandCluster,
  DemandItem,
  ExportResult,
  ExportType,
  LlmSettings,
  ProjectConstraints,
  RawItem,
  SourceRule,
  UpdateRoadmapInput,
} from './types.js'

export type SearchResult = {
  rawItems: RawItem[]
  demands: DemandItem[]
}

export type DemandBoardApi = {
  getDashboard(): Promise<DashboardSummary>
  checkAgentReach(): Promise<AgentReachInstallResult>
  installAgentReach(): Promise<AgentReachInstallResult>
  installAgentReachPlatform(input: AgentReachPlatformInstallInput): Promise<AgentReachRunResult>
  configureAgentReach(input: AgentReachConfigInput): Promise<AgentReachInstallResult>
  runAgentReachDoctor(): Promise<AgentReachRunResult>
  runDiagnostics(): Promise<DashboardSummary>
  createSource(input: CreateSourceInput): Promise<SourceRule>
  updateSourceStatus(id: string, status: SourceRule['status']): Promise<SourceRule>
  runCollection(sourceId: string): Promise<CollectionJob>
  createDemand(input: CreateDemandInput): Promise<DemandItem>
  createCluster(title: string, demandIds: string[], confidence: number, notes: string): Promise<DemandCluster>
  splitCluster(clusterId: string, demandId: string): Promise<DemandCluster>
  updateRoadmap(input: UpdateRoadmapInput): Promise<DemandItem>
  runAnalysis(input: AnalysisInput): Promise<AnalysisReport>
  saveConstraints(input: ProjectConstraints): Promise<ProjectConstraints>
  saveLlmSettings(input: { baseUrl: string; model: string; apiKey?: string }): Promise<LlmSettings>
  search(query: string): Promise<SearchResult>
  exportData(type: ExportType): Promise<ExportResult>
}

