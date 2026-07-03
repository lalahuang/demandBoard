export type StatusTone = 'ok' | 'warn' | 'danger' | 'muted'

export type Platform =
  | 'github'
  | 'reddit'
  | 'x'
  | 'xiaohongshu'
  | 'bilibili'
  | 'v2ex'
  | 'rss'
  | 'web'

export type SourceAccountStatus = 'unknown' | 'available' | 'needs_login' | 'needs_install' | 'rate_limited' | 'failed'
export type SourceStatus = 'enabled' | 'paused' | 'draft'
export type JobStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled'
export type DemandStatus = 'candidate' | 'reviewing' | 'planned' | 'in_progress' | 'shipped' | 'rejected'
export type DemandPriority = 'P0' | 'P1' | 'P2' | 'P3'

export type SourceAccount = {
  id: string
  platform: Platform
  displayName: string
  diagnosticStatus: SourceAccountStatus
  loginStatus: 'authenticated' | 'anonymous' | 'missing' | 'expired'
  currentBackend: string
  lastCheckedAt: string | null
  fixHint: string
}

export type SourceRule = {
  id: string
  name: string
  platforms: Platform[]
  keywords: string[]
  excludeKeywords: string[]
  repositories: string[]
  creators: string[]
  topics: string[]
  rssUrls: string[]
  webQueries: string[]
  language: string
  frequencyMinutes: number
  status: SourceStatus
  createdAt: string
  updatedAt: string
}

export type CollectionJob = {
  id: string
  sourceId: string | null
  sourceName: string
  status: JobStatus
  progress: number
  retryCount: number
  startedAt: string | null
  endedAt: string | null
  logs: JobLog[]
  createdAt: string
}

export type JobLog = {
  id: string
  jobId: string
  level: 'info' | 'warn' | 'error'
  message: string
  createdAt: string
}

export type RawItem = {
  id: string
  sourceId: string | null
  jobId: string | null
  platform: Platform
  platformItemId: string
  url: string
  title: string
  body: string
  author: string
  heatScore: number
  commentSummary: string
  rawJson: Record<string, unknown>
  collectedAt: string
  linkedDemandId: string | null
}

export type DemandItem = {
  id: string
  title: string
  problem: string
  scenario: string
  tags: string[]
  status: DemandStatus
  priority: DemandPriority
  evidenceCount: number
  clusterId: string | null
  roadmapVersion: string | null
  owner: string | null
  createdAt: string
  updatedAt: string
}

export type DemandCluster = {
  id: string
  title: string
  demandIds: string[]
  confidence: number
  notes: string
  createdAt: string
}

export type AnalysisReport = {
  id: string
  demandId: string
  demandTitle: string
  valueScore: number
  feasibilityScore: number
  complexityScore: number
  riskScore: number
  dependencies: string[]
  nextStep: string
  recommendation: string
  promptVersion: string
  model: string
  createdAt: string
}

export type ProjectConstraints = {
  teamCapacity: number
  techStack: string
  productBoundary: string
  releaseCycle: string
}

export type LlmSettings = {
  baseUrl: string
  model: string
  apiKeyConfigured: boolean
}

export type AuditLog = {
  id: string
  action: string
  entityType: string
  entityId: string | null
  detail: string
  createdAt: string
}

export type DashboardMetric = {
  label: string
  value: string
  hint: string
  tone: StatusTone
}

export type DashboardSummary = {
  accounts: SourceAccount[]
  sources: SourceRule[]
  jobs: CollectionJob[]
  rawItems: RawItem[]
  demands: DemandItem[]
  clusters: DemandCluster[]
  reports: AnalysisReport[]
  constraints: ProjectConstraints
  llmSettings: LlmSettings
  auditLogs: AuditLog[]
}

export type CreateSourceInput = Omit<SourceRule, 'id' | 'createdAt' | 'updatedAt'>

export type CreateDemandInput = {
  rawItemIds: string[]
  title: string
  problem: string
  scenario: string
  tags: string[]
  priority: DemandPriority
}

export type AnalysisInput = {
  demandId: string
}

export type RunCollectionInput = {
  sourceId: string
}

export type UpdateRoadmapInput = {
  demandId: string
  status: DemandStatus
  roadmapVersion?: string | null
  owner?: string | null
}

export type ExportType = 'prd' | 'csv' | 'evidence' | 'backup'

export type ExportResult = {
  filePath: string
  bytes: number
}

export type AgentReachInstallResult = {
  installed: boolean
  doctorOk: boolean
  commandLog: string[]
  message: string
}

export type AgentReachRunResult = AgentReachInstallResult & {
  dashboard: DashboardSummary
}

export type AgentReachConfigInput = {
  platform: Platform
  browser?: string
  cookie?: string
  proxy?: string
  groqKey?: string
}

export type AgentReachPlatformInstallInput = {
  platform: Platform
}

