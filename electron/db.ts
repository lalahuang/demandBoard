import fs from 'node:fs'
import path from 'node:path'
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js'
import type {
  AnalysisReport,
  AuditLog,
  CollectionJob,
  CreateDemandInput,
  CreateSourceInput,
  DashboardSummary,
  DemandCluster,
  DemandItem,
  JobLog,
  LlmSettings,
  Platform,
  ProjectConstraints,
  RawItem,
  SourceAccount,
  SourceRule,
  UpdateRoadmapInput,
} from '../src/shared/types.js'

const now = () => new Date().toISOString()

const json = <T>(value: string | null | undefined, fallback: T): T => {
  if (!value) return fallback
  try {
    return JSON.parse(value) as T
  } catch {
    return fallback
  }
}

type SqlParams = Array<string | number | null>

type RawSourceAccountRow = Omit<SourceAccount, 'platform'> & { platform: Platform }
type RawSourceRuleRow = Omit<SourceRule, 'platforms' | 'keywords' | 'excludeKeywords' | 'repositories' | 'creators' | 'topics' | 'rssUrls' | 'webQueries'> & {
  platforms: string
  keywords: string
  excludeKeywords: string
  repositories: string
  creators: string
  topics: string
  rssUrls: string
  webQueries: string
}
type RawItemRow = Omit<RawItem, 'rawJson'> & { rawJson: string }
type RawDemandRow = Omit<DemandItem, 'tags'> & { tags: string }
type RawClusterRow = Omit<DemandCluster, 'demandIds'> & { demandIds: string }
type RawReportRow = Omit<AnalysisReport, 'dependencies'> & { dependencies: string }
type RawJobRow = Omit<CollectionJob, 'logs'> & { logs?: never }

export class DemandBoardDatabase {
  private sql: SqlJsStatic | null = null
  private db: Database | null = null

  constructor(private readonly dbPath: string) {}

  async init() {
    const wasmPath = path.join(process.cwd(), 'node_modules', 'sql.js', 'dist')
    this.sql = await initSqlJs({
      locateFile: (file) => path.join(wasmPath, file),
    })

    if (fs.existsSync(this.dbPath)) {
      this.db = new this.sql.Database(fs.readFileSync(this.dbPath))
    } else {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true })
      this.db = new this.sql.Database()
    }

    this.migrate()
    this.resetLegacySeededAccountStatuses()
    this.seed()
    this.persist()
  }

  getSummary(): DashboardSummary {
    const accounts = this.query<RawSourceAccountRow>('SELECT * FROM source_accounts ORDER BY displayName').map((row) => row)
    const sources = this.query<RawSourceRuleRow>('SELECT * FROM sources ORDER BY updatedAt DESC').map(this.mapSource)
    const jobs = this.query<RawJobRow>('SELECT * FROM collection_jobs ORDER BY createdAt DESC LIMIT 20').map((job) => ({
      ...job,
      logs: this.getJobLogs(job.id),
    }))
    const rawItems = this.query<RawItemRow>('SELECT * FROM raw_items ORDER BY collectedAt DESC LIMIT 100').map(this.mapRawItem)
    const demands = this.query<RawDemandRow>('SELECT * FROM demand_items ORDER BY updatedAt DESC').map(this.mapDemand)
    const clusters = this.query<RawClusterRow>('SELECT * FROM demand_clusters ORDER BY createdAt DESC').map(this.mapCluster)
    const reports = this.query<RawReportRow>('SELECT * FROM analysis_reports ORDER BY createdAt DESC').map(this.mapReport)
    const constraints = this.getConstraints()
    const llmSettings = this.getLlmSettings()
    const auditLogs = this.query<AuditLog>('SELECT * FROM audit_logs ORDER BY createdAt DESC LIMIT 40')

    return {
      accounts,
      sources,
      jobs,
      rawItems,
      demands,
      clusters,
      reports,
      constraints,
      llmSettings,
      auditLogs,
    }
  }

  upsertAccounts(accounts: SourceAccount[]) {
    for (const account of accounts) {
      this.run(
        `INSERT INTO source_accounts (id, platform, displayName, diagnosticStatus, loginStatus, currentBackend, lastCheckedAt, fixHint)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           diagnosticStatus = excluded.diagnosticStatus,
           loginStatus = excluded.loginStatus,
           currentBackend = excluded.currentBackend,
           lastCheckedAt = excluded.lastCheckedAt,
           fixHint = excluded.fixHint`,
        [
          account.id,
          account.platform,
          account.displayName,
          account.diagnosticStatus,
          account.loginStatus,
          account.currentBackend,
          account.lastCheckedAt,
          account.fixHint,
        ],
      )
    }
    this.addAudit('diagnostics.run', 'source_accounts', null, `更新 ${accounts.length} 个平台诊断状态`)
    this.persist()
  }

  saveSource(input: CreateSourceInput): SourceRule {
    const id = crypto.randomUUID()
    const timestamp = now()
    this.run(
      `INSERT INTO sources (
        id, name, platforms, keywords, excludeKeywords, repositories, creators, topics,
        rssUrls, webQueries, language, frequencyMinutes, status, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.name,
        JSON.stringify(input.platforms),
        JSON.stringify(input.keywords),
        JSON.stringify(input.excludeKeywords),
        JSON.stringify(input.repositories),
        JSON.stringify(input.creators),
        JSON.stringify(input.topics),
        JSON.stringify(input.rssUrls),
        JSON.stringify(input.webQueries),
        input.language,
        input.frequencyMinutes,
        input.status,
        timestamp,
        timestamp,
      ],
    )
    this.addAudit('sources.create', 'sources', id, `创建需求雷达：${input.name}`)
    this.persist()
    return this.getSource(id)
  }

  updateSourceStatus(id: string, status: SourceRule['status']) {
    this.run('UPDATE sources SET status = ?, updatedAt = ? WHERE id = ?', [status, now(), id])
    this.addAudit('sources.status', 'sources', id, `更新来源状态为 ${status}`)
    this.persist()
    return this.getSource(id)
  }

  createJob(sourceId: string, sourceName: string): CollectionJob {
    const id = crypto.randomUUID()
    const timestamp = now()
    this.run(
      `INSERT INTO collection_jobs (id, sourceId, sourceName, status, progress, retryCount, startedAt, endedAt, createdAt)
       VALUES (?, ?, ?, 'running', 5, 0, ?, NULL, ?)`,
      [id, sourceId, sourceName, timestamp, timestamp],
    )
    this.addJobLog(id, 'info', `采集任务启动：${sourceName}`, false)
    this.persist()
    return this.getJob(id)
  }

  completeJob(jobId: string, items: Omit<RawItem, 'id' | 'collectedAt' | 'linkedDemandId'>[]) {
    const timestamp = now()
    for (const item of items) {
      const id = crypto.randomUUID()
      this.run(
        `INSERT INTO raw_items (
          id, sourceId, jobId, platform, platformItemId, url, title, body, author,
          heatScore, commentSummary, rawJson, collectedAt, linkedDemandId
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        [
          id,
          item.sourceId,
          jobId,
          item.platform,
          item.platformItemId,
          item.url,
          item.title,
          item.body,
          item.author,
          item.heatScore,
          item.commentSummary,
          JSON.stringify(item.rawJson),
          timestamp,
        ],
      )
    }
    this.run('UPDATE collection_jobs SET status = ?, progress = ?, endedAt = ? WHERE id = ?', ['completed', 100, timestamp, jobId])
    this.addJobLog(jobId, 'info', `采集完成，新增 ${items.length} 条原始证据`, false)
    this.addAudit('jobs.complete', 'collection_jobs', jobId, `采集完成，新增 ${items.length} 条原始证据`)
    this.persist()
    return this.getJob(jobId)
  }

  failJob(jobId: string, message: string) {
    const timestamp = now()
    this.run('UPDATE collection_jobs SET status = ?, endedAt = ?, retryCount = retryCount + 1 WHERE id = ?', ['failed', timestamp, jobId])
    this.addJobLog(jobId, 'error', message, false)
    this.addAudit('jobs.failed', 'collection_jobs', jobId, message)
    this.persist()
    return this.getJob(jobId)
  }

  addJobLog(jobId: string, level: JobLog['level'], message: string, shouldPersist = true) {
    this.run('INSERT INTO job_logs (id, jobId, level, message, createdAt) VALUES (?, ?, ?, ?, ?)', [
      crypto.randomUUID(),
      jobId,
      level,
      message,
      now(),
    ])
    if (shouldPersist) this.persist()
  }

  createDemand(input: CreateDemandInput): DemandItem {
    const id = crypto.randomUUID()
    const timestamp = now()
    this.run(
      `INSERT INTO demand_items (
        id, title, problem, scenario, tags, status, priority, evidenceCount,
        clusterId, roadmapVersion, owner, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, 'candidate', ?, ?, NULL, NULL, NULL, ?, ?)`,
      [id, input.title, input.problem, input.scenario, JSON.stringify(input.tags), input.priority, input.rawItemIds.length, timestamp, timestamp],
    )
    for (const rawItemId of input.rawItemIds) {
      this.run('UPDATE raw_items SET linkedDemandId = ? WHERE id = ?', [id, rawItemId])
    }
    this.addAudit('demands.create', 'demand_items', id, `原始证据转需求：${input.title}`)
    this.persist()
    return this.getDemand(id)
  }

  createCluster(title: string, demandIds: string[], confidence: number, notes: string): DemandCluster {
    const id = crypto.randomUUID()
    this.run('INSERT INTO demand_clusters (id, title, demandIds, confidence, notes, createdAt) VALUES (?, ?, ?, ?, ?, ?)', [
      id,
      title,
      JSON.stringify(demandIds),
      confidence,
      notes,
      now(),
    ])
    for (const demandId of demandIds) {
      this.run('UPDATE demand_items SET clusterId = ?, updatedAt = ? WHERE id = ?', [id, now(), demandId])
    }
    this.addAudit('clusters.create', 'demand_clusters', id, `聚类需求：${title}`)
    this.persist()
    return this.getCluster(id)
  }

  splitCluster(clusterId: string, demandId: string) {
    const cluster = this.getCluster(clusterId)
    const nextDemandIds = cluster.demandIds.filter((id) => id !== demandId)
    this.run('UPDATE demand_clusters SET demandIds = ?, notes = ? WHERE id = ?', [
      JSON.stringify(nextDemandIds),
      `${cluster.notes}；已拆出 ${demandId}`,
      clusterId,
    ])
    this.run('UPDATE demand_items SET clusterId = NULL, updatedAt = ? WHERE id = ?', [now(), demandId])
    this.addAudit('clusters.split', 'demand_clusters', clusterId, `拆分需求 ${demandId}`)
    this.persist()
    return this.getCluster(clusterId)
  }

  updateRoadmap(input: UpdateRoadmapInput): DemandItem {
    this.run('UPDATE demand_items SET status = ?, roadmapVersion = ?, owner = ?, updatedAt = ? WHERE id = ?', [
      input.status,
      input.roadmapVersion ?? null,
      input.owner ?? null,
      now(),
      input.demandId,
    ])
    this.addAudit('roadmap.move', 'demand_items', input.demandId, `流转路线图状态为 ${input.status}`)
    this.persist()
    return this.getDemand(input.demandId)
  }

  saveAnalysis(report: Omit<AnalysisReport, 'id' | 'createdAt'>): AnalysisReport {
    const id = crypto.randomUUID()
    this.run(
      `INSERT INTO analysis_reports (
        id, demandId, demandTitle, valueScore, feasibilityScore, complexityScore, riskScore,
        dependencies, nextStep, recommendation, promptVersion, model, createdAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        report.demandId,
        report.demandTitle,
        report.valueScore,
        report.feasibilityScore,
        report.complexityScore,
        report.riskScore,
        JSON.stringify(report.dependencies),
        report.nextStep,
        report.recommendation,
        report.promptVersion,
        report.model,
        now(),
      ],
    )
    this.addAudit('analysis.run', 'analysis_reports', id, `生成分析报告：${report.demandTitle}`)
    this.persist()
    return this.getReport(id)
  }

  saveConstraints(input: ProjectConstraints) {
    for (const [key, value] of Object.entries(input)) {
      this.run(
        `INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        [`constraints.${key}`, String(value)],
      )
    }
    this.addAudit('settings.constraints', 'settings', null, '更新项目约束')
    this.persist()
    return this.getConstraints()
  }

  saveLlmSettings(input: { baseUrl: string; model: string; apiKey?: string }) {
    this.run(`INSERT INTO settings (key, value) VALUES ('llm.baseUrl', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, [input.baseUrl])
    this.run(`INSERT INTO settings (key, value) VALUES ('llm.model', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, [input.model])
    if (input.apiKey) {
      this.run(`INSERT INTO settings (key, value) VALUES ('llm.apiKey', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, [input.apiKey])
    }
    this.addAudit('settings.llm', 'settings', null, '更新 LLM 配置')
    this.persist()
    return this.getLlmSettings()
  }

  getSource(id: string): SourceRule {
    return this.mapSource(this.queryOne<RawSourceRuleRow>('SELECT * FROM sources WHERE id = ?', [id]))
  }

  getDemand(id: string): DemandItem {
    return this.mapDemand(this.queryOne<RawDemandRow>('SELECT * FROM demand_items WHERE id = ?', [id]))
  }

  getRawItemsByDemand(demandId: string): RawItem[] {
    return this.query<RawItemRow>('SELECT * FROM raw_items WHERE linkedDemandId = ? ORDER BY collectedAt DESC', [demandId]).map(this.mapRawItem)
  }

  search(query: string) {
    const trimmed = query.trim()
    if (!trimmed) {
      return {
        rawItems: [],
        demands: [],
      }
    }

    const ftsQuery = trimmed
      .split(/\s+/)
      .map((term) => `${term.replaceAll('"', '""')}*`)
      .join(' OR ')

    try {
      return {
        rawItems: this.query<RawItemRow>(
          `SELECT r.* FROM raw_items_fts f
           JOIN raw_items r ON r.rowid = f.rowid
           WHERE raw_items_fts MATCH ?
           ORDER BY rank
           LIMIT 50`,
          [ftsQuery],
        ).map(this.mapRawItem),
        demands: this.query<RawDemandRow>(
          `SELECT d.* FROM demand_items_fts f
           JOIN demand_items d ON d.rowid = f.rowid
           WHERE demand_items_fts MATCH ?
           ORDER BY rank
           LIMIT 50`,
          [ftsQuery],
        ).map(this.mapDemand),
      }
    } catch {
      return this.searchWithLike(trimmed)
    }
  }

  private searchWithLike(query: string) {
    const like = `%${query}%`
    return {
      rawItems: this.query<RawItemRow>('SELECT * FROM raw_items WHERE title LIKE ? OR body LIKE ? ORDER BY collectedAt DESC LIMIT 50', [like, like]).map(
        this.mapRawItem,
      ),
      demands: this.query<RawDemandRow>('SELECT * FROM demand_items WHERE title LIKE ? OR problem LIKE ? ORDER BY updatedAt DESC LIMIT 50', [like, like]).map(
        this.mapDemand,
      ),
    }
  }

  exportData() {
    return this.getSummary()
  }

  getLlmApiKey() {
    return this.getSetting('llm.apiKey', process.env.OPENAI_API_KEY ?? '')
  }

  private migrate() {
    this.connection.run(`
      PRAGMA journal_mode = WAL;

      CREATE TABLE IF NOT EXISTS source_accounts (
        id TEXT PRIMARY KEY,
        platform TEXT NOT NULL,
        displayName TEXT NOT NULL,
        diagnosticStatus TEXT NOT NULL,
        loginStatus TEXT NOT NULL,
        currentBackend TEXT NOT NULL,
        lastCheckedAt TEXT,
        fixHint TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sources (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        platforms TEXT NOT NULL,
        keywords TEXT NOT NULL,
        excludeKeywords TEXT NOT NULL,
        repositories TEXT NOT NULL,
        creators TEXT NOT NULL,
        topics TEXT NOT NULL,
        rssUrls TEXT NOT NULL,
        webQueries TEXT NOT NULL,
        language TEXT NOT NULL,
        frequencyMinutes INTEGER NOT NULL,
        status TEXT NOT NULL,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS collection_jobs (
        id TEXT PRIMARY KEY,
        sourceId TEXT,
        sourceName TEXT NOT NULL,
        status TEXT NOT NULL,
        progress INTEGER NOT NULL,
        retryCount INTEGER NOT NULL,
        startedAt TEXT,
        endedAt TEXT,
        createdAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS job_logs (
        id TEXT PRIMARY KEY,
        jobId TEXT NOT NULL,
        level TEXT NOT NULL,
        message TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS raw_items (
        id TEXT PRIMARY KEY,
        sourceId TEXT,
        jobId TEXT,
        platform TEXT NOT NULL,
        platformItemId TEXT NOT NULL,
        url TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        author TEXT NOT NULL,
        heatScore INTEGER NOT NULL,
        commentSummary TEXT NOT NULL,
        rawJson TEXT NOT NULL,
        collectedAt TEXT NOT NULL,
        linkedDemandId TEXT
      );

      CREATE TABLE IF NOT EXISTS demand_items (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        problem TEXT NOT NULL,
        scenario TEXT NOT NULL,
        tags TEXT NOT NULL,
        status TEXT NOT NULL,
        priority TEXT NOT NULL,
        evidenceCount INTEGER NOT NULL,
        clusterId TEXT,
        roadmapVersion TEXT,
        owner TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS demand_clusters (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        demandIds TEXT NOT NULL,
        confidence INTEGER NOT NULL,
        notes TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS analysis_reports (
        id TEXT PRIMARY KEY,
        demandId TEXT NOT NULL,
        demandTitle TEXT NOT NULL,
        valueScore INTEGER NOT NULL,
        feasibilityScore INTEGER NOT NULL,
        complexityScore INTEGER NOT NULL,
        riskScore INTEGER NOT NULL,
        dependencies TEXT NOT NULL,
        nextStep TEXT NOT NULL,
        recommendation TEXT NOT NULL,
        promptVersion TEXT NOT NULL,
        model TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        action TEXT NOT NULL,
        entityType TEXT NOT NULL,
        entityId TEXT,
        detail TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );
    `)

    this.setupFullTextSearch()
  }

  private setupFullTextSearch() {
    try {
      this.connection.run(`
        CREATE VIRTUAL TABLE IF NOT EXISTS raw_items_fts USING fts5(
          title,
          body,
          author,
          commentSummary,
          content='raw_items',
          content_rowid='rowid'
        );

        CREATE TRIGGER IF NOT EXISTS raw_items_ai AFTER INSERT ON raw_items BEGIN
          INSERT INTO raw_items_fts(rowid, title, body, author, commentSummary)
          VALUES (new.rowid, new.title, new.body, new.author, new.commentSummary);
        END;

        CREATE TRIGGER IF NOT EXISTS raw_items_ad AFTER DELETE ON raw_items BEGIN
          INSERT INTO raw_items_fts(raw_items_fts, rowid, title, body, author, commentSummary)
          VALUES ('delete', old.rowid, old.title, old.body, old.author, old.commentSummary);
        END;

        CREATE TRIGGER IF NOT EXISTS raw_items_au AFTER UPDATE ON raw_items BEGIN
          INSERT INTO raw_items_fts(raw_items_fts, rowid, title, body, author, commentSummary)
          VALUES ('delete', old.rowid, old.title, old.body, old.author, old.commentSummary);
          INSERT INTO raw_items_fts(rowid, title, body, author, commentSummary)
          VALUES (new.rowid, new.title, new.body, new.author, new.commentSummary);
        END;

        CREATE VIRTUAL TABLE IF NOT EXISTS demand_items_fts USING fts5(
          title,
          problem,
          scenario,
          tags,
          content='demand_items',
          content_rowid='rowid'
        );

        CREATE TRIGGER IF NOT EXISTS demand_items_ai AFTER INSERT ON demand_items BEGIN
          INSERT INTO demand_items_fts(rowid, title, problem, scenario, tags)
          VALUES (new.rowid, new.title, new.problem, new.scenario, new.tags);
        END;

        CREATE TRIGGER IF NOT EXISTS demand_items_ad AFTER DELETE ON demand_items BEGIN
          INSERT INTO demand_items_fts(demand_items_fts, rowid, title, problem, scenario, tags)
          VALUES ('delete', old.rowid, old.title, old.problem, old.scenario, old.tags);
        END;

        CREATE TRIGGER IF NOT EXISTS demand_items_au AFTER UPDATE ON demand_items BEGIN
          INSERT INTO demand_items_fts(demand_items_fts, rowid, title, problem, scenario, tags)
          VALUES ('delete', old.rowid, old.title, old.problem, old.scenario, old.tags);
          INSERT INTO demand_items_fts(rowid, title, problem, scenario, tags)
          VALUES (new.rowid, new.title, new.problem, new.scenario, new.tags);
        END;
      `)
      this.connection.run("INSERT INTO raw_items_fts(raw_items_fts) VALUES ('rebuild')")
      this.connection.run("INSERT INTO demand_items_fts(demand_items_fts) VALUES ('rebuild')")
    } catch {
      // Some sql.js builds may omit FTS5; search falls back to LIKE in that case.
    }
  }

  private seed() {
    const seeded = this.queryOne<{ count: number }>('SELECT COUNT(*) AS count FROM source_accounts').count > 0
    if (seeded) return

    const accounts: SourceAccount[] = [
      { id: 'github', platform: 'github', displayName: 'GitHub', diagnosticStatus: 'unknown', loginStatus: 'missing', currentBackend: 'Agent-Reach doctor', lastCheckedAt: null, fixHint: '运行 Agent-Reach doctor 获取真实状态' },
      { id: 'rss', platform: 'rss', displayName: 'RSS', diagnosticStatus: 'unknown', loginStatus: 'missing', currentBackend: 'Agent-Reach doctor', lastCheckedAt: null, fixHint: '运行 Agent-Reach doctor 获取真实状态' },
      { id: 'web', platform: 'web', displayName: '网页/全网搜索', diagnosticStatus: 'unknown', loginStatus: 'missing', currentBackend: 'Agent-Reach doctor', lastCheckedAt: null, fixHint: '运行 Agent-Reach doctor 获取真实状态' },
      { id: 'v2ex', platform: 'v2ex', displayName: 'V2EX', diagnosticStatus: 'unknown', loginStatus: 'missing', currentBackend: 'Agent-Reach doctor', lastCheckedAt: null, fixHint: '运行 Agent-Reach doctor 获取真实状态' },
      { id: 'x', platform: 'x', displayName: 'X / Twitter', diagnosticStatus: 'unknown', loginStatus: 'missing', currentBackend: 'Agent-Reach doctor', lastCheckedAt: null, fixHint: '运行 Agent-Reach doctor 获取真实状态' },
      { id: 'reddit', platform: 'reddit', displayName: 'Reddit', diagnosticStatus: 'unknown', loginStatus: 'missing', currentBackend: 'Agent-Reach doctor', lastCheckedAt: null, fixHint: '运行 Agent-Reach doctor 获取真实状态' },
      { id: 'xiaohongshu', platform: 'xiaohongshu', displayName: '小红书', diagnosticStatus: 'unknown', loginStatus: 'missing', currentBackend: 'Agent-Reach doctor', lastCheckedAt: null, fixHint: '运行 Agent-Reach doctor 获取真实状态' },
      { id: 'bilibili', platform: 'bilibili', displayName: 'B站', diagnosticStatus: 'unknown', loginStatus: 'missing', currentBackend: 'Agent-Reach doctor', lastCheckedAt: null, fixHint: '运行 Agent-Reach doctor 获取真实状态' },
    ]
    this.upsertAccounts(accounts)

    const source = this.saveSource({
      name: 'AI 编程工具需求雷达',
      platforms: ['github', 'rss', 'v2ex', 'web'],
      keywords: ['AI 编程工具', '需求管理', '看板协作'],
      excludeKeywords: ['招聘', '广告'],
      repositories: ['microsoft/vscode', 'getcursor/cursor'],
      creators: [],
      topics: ['productivity', 'developer-tools'],
      rssUrls: ['https://news.ycombinator.com/rss'],
      webQueries: ['AI coding tools roadmap feedback'],
      language: 'zh-CN',
      frequencyMinutes: 30,
      status: 'enabled',
    })

    const job = this.createJob(source.id, source.name)
    this.completeJob(job.id, [
      {
        sourceId: source.id,
        jobId: job.id,
        platform: 'github',
        platformItemId: 'gh-4321',
        url: 'https://github.com/example/product/issues/4321',
        title: '支持看板分组与自定义排序',
        body: '当团队看板数量增多时，用户希望按团队、版本或主题分组，并保留自己的排序方式。',
        author: 'pm-user',
        heatScore: 92,
        commentSummary: '36 条评论集中在分组、排序和权限边界',
        rawJson: { source: 'seed', reactions: 48 },
      },
      {
        sourceId: source.id,
        jobId: job.id,
        platform: 'v2ex',
        platformItemId: 'v2ex-7788',
        url: 'https://www.v2ex.com/t/7788',
        title: '看板太多不好找，希望能有文件夹或分组',
        body: '需求池和路线图卡片积累后，团队需要更明确的分组、过滤和排序能力。',
        author: 'v2exer',
        heatScore: 76,
        commentSummary: '用户更关心快速定位和跨版本管理',
        rawJson: { source: 'seed', replies: 21 },
      },
    ])

    const demand = this.createDemand({
      rawItemIds: this.query<RawItemRow>('SELECT id FROM raw_items LIMIT 2').map((item) => item.id),
      title: '支持看板分组与自定义排序',
      problem: '当需求和路线图卡片变多后，用户难以按团队、版本或主题快速定位。',
      scenario: '产品负责人每周梳理路线图时，需要按版本和团队筛选候选需求，并保留评审排序。',
      tags: ['看板', '协作', '排序'],
      priority: 'P1',
    })
    this.createCluster('看板组织能力', [demand.id], 88, '初始 seed 聚类，等待更多证据合并')
    this.saveAnalysis({
      demandId: demand.id,
      demandTitle: demand.title,
      valueScore: 82,
      feasibilityScore: 76,
      complexityScore: 58,
      riskScore: 18,
      dependencies: ['前端拖拽交互', '排序持久化', '路线图过滤器'],
      nextStep: '进入需求评审，确认分组维度和排序规则',
      recommendation: '建议先实现团队级分组与手动排序，后续再扩展智能分组。',
      promptVersion: 'seed-v1',
      model: this.getLlmSettings().model,
    })
  }

  private resetLegacySeededAccountStatuses() {
    const legacyHints = [
      '登录 GitHub 可提高速率并读取私有仓库',
      '无需登录',
      '配置 Exa 可解锁全网语义搜索',
      '使用专用小号完成浏览器登录态配置',
      '桌面端建议通过 OpenCLI 复用 Chrome 登录态',
      '使用专用小号登录并限制采集频率',
      '字幕能力可能需要 OpenCLI 或转录配置',
      '安装 gh CLI 并登录可提升速率；公开仓库可匿名采集。',
      'V2EX 热门与节点内容可匿名读取。',
      'RSS 无需登录，检查源 URL 是否可访问。',
      '网页读取可使用 Jina Reader；全网搜索建议配置 Exa。',
      'B站搜索可匿名使用 bili-cli，字幕可能需要额外登录或转录配置。',
    ]
    const placeholders = legacyHints.map(() => '?').join(', ')
    this.run(
      `UPDATE source_accounts
       SET diagnosticStatus = 'unknown',
           loginStatus = 'missing',
           currentBackend = 'Agent-Reach doctor',
           lastCheckedAt = NULL,
           fixHint = '运行 Agent-Reach doctor 获取真实状态'
       WHERE fixHint IN (${placeholders})`,
      legacyHints,
    )
  }

  private get connection() {
    if (!this.db) throw new Error('Database is not initialized')
    return this.db
  }

  private run(sql: string, params: SqlParams = []) {
    this.connection.run(sql, params)
  }

  private query<T>(sql: string, params: SqlParams = []): T[] {
    const statement = this.connection.prepare(sql)
    const rows: T[] = []
    try {
      statement.bind(params)
      while (statement.step()) {
        rows.push(statement.getAsObject() as T)
      }
    } finally {
      statement.free()
    }
    return rows
  }

  private queryOne<T>(sql: string, params: SqlParams = []): T {
    const [row] = this.query<T>(sql, params)
    if (!row) throw new Error(`No row returned for query: ${sql}`)
    return row
  }

  private getJob(id: string): CollectionJob {
    const job = this.queryOne<RawJobRow>('SELECT * FROM collection_jobs WHERE id = ?', [id])
    return {
      ...job,
      logs: this.getJobLogs(id),
    }
  }

  private getJobLogs(jobId: string): JobLog[] {
    return this.query<JobLog>('SELECT * FROM job_logs WHERE jobId = ? ORDER BY createdAt ASC', [jobId])
  }

  private getCluster(id: string): DemandCluster {
    return this.mapCluster(this.queryOne<RawClusterRow>('SELECT * FROM demand_clusters WHERE id = ?', [id]))
  }

  private getReport(id: string): AnalysisReport {
    return this.mapReport(this.queryOne<RawReportRow>('SELECT * FROM analysis_reports WHERE id = ?', [id]))
  }

  private getConstraints(): ProjectConstraints {
    return {
      teamCapacity: Number(this.getSetting('constraints.teamCapacity', '120')),
      techStack: this.getSetting('constraints.techStack', 'Vue 3, TypeScript, Electron, SQLite, Mastra'),
      productBoundary: this.getSetting('constraints.productBoundary', '只读采集，不执行外部平台写操作，不托管平台 Cookie'),
      releaseCycle: this.getSetting('constraints.releaseCycle', '双周版本'),
    }
  }

  private getLlmSettings(): LlmSettings {
    const baseUrl = this.getSetting('llm.baseUrl', process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1')
    const model = this.getSetting('llm.model', process.env.OPENAI_MODEL ?? 'gpt-4o-mini')
    const apiKey = this.getSetting('llm.apiKey', process.env.OPENAI_API_KEY ?? '')
    return {
      baseUrl,
      model,
      apiKeyConfigured: apiKey.length > 0,
    }
  }

  private getSetting(key: string, fallback: string) {
    const [row] = this.query<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key])
    return row?.value ?? fallback
  }

  private addAudit(action: string, entityType: string, entityId: string | null, detail: string) {
    this.run('INSERT INTO audit_logs (id, action, entityType, entityId, detail, createdAt) VALUES (?, ?, ?, ?, ?, ?)', [
      crypto.randomUUID(),
      action,
      entityType,
      entityId,
      detail,
      now(),
    ])
  }

  private persist() {
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true })
    fs.writeFileSync(this.dbPath, Buffer.from(this.connection.export()))
  }

  private readonly mapSource = (row: RawSourceRuleRow): SourceRule => ({
    ...row,
    platforms: json<Platform[]>(row.platforms, []),
    keywords: json<string[]>(row.keywords, []),
    excludeKeywords: json<string[]>(row.excludeKeywords, []),
    repositories: json<string[]>(row.repositories, []),
    creators: json<string[]>(row.creators, []),
    topics: json<string[]>(row.topics, []),
    rssUrls: json<string[]>(row.rssUrls, []),
    webQueries: json<string[]>(row.webQueries, []),
  })

  private readonly mapRawItem = (row: RawItemRow): RawItem => ({
    ...row,
    rawJson: json<Record<string, unknown>>(row.rawJson, {}),
  })

  private readonly mapDemand = (row: RawDemandRow): DemandItem => ({
    ...row,
    tags: json<string[]>(row.tags, []),
  })

  private readonly mapCluster = (row: RawClusterRow): DemandCluster => ({
    ...row,
    demandIds: json<string[]>(row.demandIds, []),
  })

  private readonly mapReport = (row: RawReportRow): AnalysisReport => ({
    ...row,
    dependencies: json<string[]>(row.dependencies, []),
  })
}

