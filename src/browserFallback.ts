import { modules } from './data'
import type { ModuleKey } from './data'
import type { DashboardSummary, DemandItem, RawItem, SourceAccount, SourceRule } from './shared/types'

const timestamp = new Date().toISOString()
const moduleByKey = (key: ModuleKey) => modules.find((module) => module.key === key) ?? modules[0]

export const createBrowserSummary = (): DashboardSummary => {
  const diagnosticsModule = moduleByKey('diagnostics')
  const intakeModule = moduleByKey('intake')
  const roadmapModule = moduleByKey('roadmap')

  const accounts: SourceAccount[] = diagnosticsModule.rows.map((row) => ({
    id: row.name.toLowerCase(),
    platform: row.name === 'GitHub' ? 'github' : row.name === '全网搜索' ? 'web' : row.name === '小红书' ? 'xiaohongshu' : 'x',
    displayName: row.name,
    diagnosticStatus: 'unknown',
    loginStatus: 'missing',
    currentBackend: 'Agent-Reach doctor',
    lastCheckedAt: null,
    fixHint: '浏览器预览模式无法运行 Agent-Reach doctor，请使用桌面端。',
  }))

  const sources: SourceRule[] = [
    {
      id: 'browser-source',
      name: 'AI 编程工具需求雷达',
      platforms: ['github', 'rss', 'v2ex', 'web'],
      keywords: ['AI 编程工具', '需求管理', '看板协作'],
      excludeKeywords: ['招聘', '广告'],
      repositories: ['microsoft/vscode'],
      creators: [],
      topics: ['productivity'],
      rssUrls: ['https://news.ycombinator.com/rss'],
      webQueries: ['AI coding tools feedback'],
      language: 'zh-CN',
      frequencyMinutes: 30,
      status: 'enabled',
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  ]

  const rawItems: RawItem[] = intakeModule.evidence.map((item, index) => ({
    id: `browser-raw-${index}`,
    sourceId: sources[0].id,
    jobId: null,
    platform: index === 1 ? 'github' : 'xiaohongshu',
    platformItemId: `browser-${index}`,
    url: 'https://example.com',
    title: item.title,
    body: item.title,
    author: item.source,
    heatScore: 70 + index * 8,
    commentSummary: item.meta,
    rawJson: item,
    collectedAt: timestamp,
    linkedDemandId: index < 2 ? 'browser-demand-1' : null,
  }))

  const demands: DemandItem[] = roadmapModule.rows.map((row, index) => ({
    id: index === 0 ? 'browser-demand-1' : `browser-demand-${index + 1}`,
    title: row.name,
    problem: `${row.name} 的用户证据已进入需求池。`,
    scenario: row.source,
    tags: ['需求', '路线图'],
    status: index === 0 ? 'reviewing' : index === 1 ? 'planned' : index === 2 ? 'in_progress' : 'rejected',
    priority: row.status.includes('P1') ? 'P1' : 'P2',
    evidenceCount: index === 0 ? 2 : 1,
    clusterId: index === 0 ? 'browser-cluster-1' : null,
    roadmapVersion: index === 1 ? 'v2.5' : null,
    owner: index === 2 ? '赵麟' : null,
    createdAt: timestamp,
    updatedAt: timestamp,
  }))

  return {
    accounts,
    sources,
    jobs: [],
    rawItems,
    demands,
    clusters: [
      {
        id: 'browser-cluster-1',
        title: '看板组织能力',
        demandIds: ['browser-demand-1'],
        confidence: 88,
        notes: '浏览器预览兜底聚类',
        createdAt: timestamp,
      },
    ],
    reports: [],
    constraints: {
      teamCapacity: 120,
      techStack: 'Vue 3, TypeScript, Electron, SQLite, Mastra',
      productBoundary: '浏览器预览模式只展示数据，完整能力请启动桌面端。',
      releaseCycle: '双周版本',
    },
    llmSettings: {
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      apiKeyConfigured: false,
    },
    auditLogs: [],
  }
}

