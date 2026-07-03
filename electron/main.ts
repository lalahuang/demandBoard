import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import JSZip from 'jszip'
import { config as loadEnv } from 'dotenv'
import { AgentReachService } from './agentReach.js'
import { AnalysisService } from './analysis.js'
import { DemandBoardDatabase } from './db.js'
import type { DemandBoardApi } from '../src/shared/api.js'
import type { CollectionJob, DashboardSummary, DemandItem, ExportResult, ExportType } from '../src/shared/types.js'

loadEnv()

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const isDev = Boolean(process.env.VITE_DEV_SERVER_URL)

let mainWindow: BrowserWindow | null = null
let database: DemandBoardDatabase
const agentReach = new AgentReachService()
const analysisService = new AnalysisService()
const scheduledRuns = new Set<string>()
let scheduler: NodeJS.Timeout | null = null

const createWindow = async () => {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1180,
    minHeight: 760,
    title: 'DemandBoard',
    backgroundColor: '#111514',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  if (isDev) {
    await mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL!)
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  } else {
    await mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

const requireDb = () => {
  if (!database) throw new Error('DemandBoard database is not initialized')
  return database
}

const refresh = (): DashboardSummary => requireDb().getSummary()

const runCollectionForSource = async (sourceId: string): Promise<CollectionJob> => {
  const db = requireDb()
  const source = db.getSource(sourceId)
  const job = db.createJob(source.id, source.name)
  try {
    const items = await agentReach.collect(source)
    return db.completeJob(job.id, items)
  } catch (error) {
    const message = error instanceof Error ? error.message : '采集任务失败'
    return db.failJob(job.id, message)
  }
}

const startScheduler = () => {
  scheduler = setInterval(() => {
    const summary = refresh()
    const nowMs = Date.now()
    for (const source of summary.sources.filter((item) => item.status === 'enabled')) {
      if (scheduledRuns.has(source.id)) continue
      const lastJob = summary.jobs.find((job) => job.sourceId === source.id)
      const lastRunAt = lastJob?.endedAt ?? lastJob?.startedAt ?? lastJob?.createdAt
      const shouldRun = !lastRunAt || nowMs - new Date(lastRunAt).getTime() >= source.frequencyMinutes * 60_000
      if (!shouldRun) continue

      scheduledRuns.add(source.id)
      void runCollectionForSource(source.id).finally(() => {
        scheduledRuns.delete(source.id)
      })
    }
  }, 60_000)
}

const registerIpc = () => {
  ipcMain.handle('dashboard:get', () => refresh())
  ipcMain.handle('agentReach:check', () => agentReach.checkInstall())
  ipcMain.handle('agentReach:install', () => agentReach.install())
  ipcMain.handle('agentReach:installPlatform', async (_event, input: Parameters<DemandBoardApi['installAgentReachPlatform']>[0]) => {
    const result = await agentReach.installPlatform(input)
    requireDb().upsertAccounts(result.accounts)
    return {
      installed: result.installed,
      doctorOk: result.doctorOk,
      commandLog: result.commandLog,
      message: result.message,
      dashboard: refresh(),
    }
  })
  ipcMain.handle('agentReach:configure', (_event, input: Parameters<DemandBoardApi['configureAgentReach']>[0]) => agentReach.configure(input))
  ipcMain.handle('agentReach:doctor', async () => {
    const result = await agentReach.doctorWithLog()
    requireDb().upsertAccounts(result.accounts)
    return {
      installed: result.installed,
      doctorOk: result.doctorOk,
      commandLog: result.commandLog,
      message: result.message,
      dashboard: refresh(),
    }
  })

  ipcMain.handle('diagnostics:run', async () => {
    const accounts = await agentReach.doctor()
    requireDb().upsertAccounts(accounts)
    return refresh()
  })

  ipcMain.handle('sources:create', (_event, input: Parameters<DemandBoardApi['createSource']>[0]) => requireDb().saveSource(input))
  ipcMain.handle('sources:updateStatus', (_event, id: string, status: Parameters<DemandBoardApi['updateSourceStatus']>[1]) =>
    requireDb().updateSourceStatus(id, status),
  )

  ipcMain.handle('collection:run', async (_event, sourceId: string): Promise<CollectionJob> => runCollectionForSource(sourceId))

  ipcMain.handle('demands:create', (_event, input: Parameters<DemandBoardApi['createDemand']>[0]) => requireDb().createDemand(input))
  ipcMain.handle('clusters:create', (_event, title: string, demandIds: string[], confidence: number, notes: string) =>
    requireDb().createCluster(title, demandIds, confidence, notes),
  )
  ipcMain.handle('clusters:split', (_event, clusterId: string, demandId: string) => requireDb().splitCluster(clusterId, demandId))
  ipcMain.handle('roadmap:update', (_event, input: Parameters<DemandBoardApi['updateRoadmap']>[0]): DemandItem => requireDb().updateRoadmap(input))

  ipcMain.handle('analysis:run', async (_event, input: Parameters<DemandBoardApi['runAnalysis']>[0]) => {
    const db = requireDb()
    const demand = db.getDemand(input.demandId)
    const evidence = db.getRawItemsByDemand(demand.id)
    const settings = refresh().llmSettings
    const report = await analysisService.analyze(demand, evidence, settings, db.getLlmApiKey())
    return db.saveAnalysis(report)
  })

  ipcMain.handle('settings:constraints', (_event, input: Parameters<DemandBoardApi['saveConstraints']>[0]) => requireDb().saveConstraints(input))
  ipcMain.handle('settings:llm', (_event, input: Parameters<DemandBoardApi['saveLlmSettings']>[0]) => requireDb().saveLlmSettings(input))
  ipcMain.handle('search:run', (_event, query: string) => requireDb().search(query))
  ipcMain.handle('export:run', (_event, type: ExportType) => exportData(type))

  ipcMain.handle('shell:openExternal', (_event, url: string) => shell.openExternal(url))
}

const exportData = async (type: ExportType): Promise<ExportResult> => {
  const summary = requireDb().exportData()
  const defaultPath = path.join(app.getPath('documents'), `DemandBoard-${type}-${Date.now()}.${type === 'csv' ? 'csv' : type === 'prd' ? 'md' : 'zip'}`)
  const dialogOptions = {
    title: '导出 DemandBoard 数据',
    defaultPath,
  }
  const result = mainWindow ? await dialog.showSaveDialog(mainWindow, dialogOptions) : await dialog.showSaveDialog(dialogOptions)
  if (result.canceled || !result.filePath) {
    return { filePath: '', bytes: 0 }
  }

  let buffer: Buffer
  if (type === 'csv') {
    buffer = Buffer.from(toDemandCsv(summary), 'utf8')
  } else if (type === 'prd') {
    buffer = Buffer.from(toPrdMarkdown(summary), 'utf8')
  } else {
    const zip = new JSZip()
    zip.file(
      'manifest.json',
      JSON.stringify(
        {
          app: 'DemandBoard',
          exportType: type,
          exportedAt: new Date().toISOString(),
          schema: 'demandboard-local-v1',
        },
        null,
        2,
      ),
    )
    zip.file('summary.json', JSON.stringify(summary, null, 2))
    zip.file('raw-items.json', JSON.stringify(summary.rawItems, null, 2))
    zip.file('demands.json', JSON.stringify(summary.demands, null, 2))
    zip.file('analysis-reports.json', JSON.stringify(summary.reports, null, 2))
    zip.file('audit-logs.json', JSON.stringify(summary.auditLogs, null, 2))
    buffer = await zip.generateAsync({ type: 'nodebuffer' })
  }

  fs.writeFileSync(result.filePath, buffer)
  return {
    filePath: result.filePath,
    bytes: buffer.byteLength,
  }
}

const toDemandCsv = (summary: DashboardSummary) => {
  const escape = (value: string | number | null) => `"${String(value ?? '').replaceAll('"', '""')}"`
  const rows = summary.demands.map((demand) =>
    [demand.id, demand.title, demand.status, demand.priority, demand.evidenceCount, demand.roadmapVersion, demand.owner].map(escape).join(','),
  )
  return ['id,title,status,priority,evidenceCount,roadmapVersion,owner', ...rows].join('\n')
}

const toPrdMarkdown = (summary: DashboardSummary) => {
  const demandSections = summary.demands
    .map(
      (demand) => `### ${demand.title}
- 状态：${demand.status}
- 优先级：${demand.priority}
- 问题：${demand.problem}
- 场景：${demand.scenario}
- 标签：${demand.tags.join('、')}
`,
    )
    .join('\n')

  return `# DemandBoard 导出 PRD

## 项目约束
- 团队容量：${summary.constraints.teamCapacity} 人天
- 技术栈：${summary.constraints.techStack}
- 产品边界：${summary.constraints.productBoundary}
- 版本周期：${summary.constraints.releaseCycle}

## 需求列表
${demandSections}
`
}

app.whenReady().then(async () => {
  database = new DemandBoardDatabase(path.join(app.getPath('userData'), 'demandboard.sqlite'))
  await database.init()
  registerIpc()
  startScheduler()
  await createWindow()

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) await createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  if (scheduler) clearInterval(scheduler)
})

