import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { XMLParser } from 'fast-xml-parser'
import type { AgentReachInstallResult, Platform, RawItem, SourceAccount, SourceRule } from '../src/shared/types.js'

const execFileAsync = promisify(execFile)

type AgentReachDoctorChannel = {
  name?: string
  platform?: string
  status?: string
  backend?: string
  current_backend?: string
  login?: string
  fix?: string
  hint?: string
}

type AgentReachDoctor = {
  channels?: AgentReachDoctorChannel[] | Record<string, AgentReachDoctorChannel>
}

const platformLabels: Record<Platform, string> = {
  github: 'GitHub',
  reddit: 'Reddit',
  x: 'X / Twitter',
  xiaohongshu: '小红书',
  bilibili: 'B站',
  v2ex: 'V2EX',
  rss: 'RSS',
  web: '网页/全网搜索',
}

const platformHints: Record<Platform, string> = {
  github: '安装 gh CLI 并登录可提升速率；公开仓库可匿名采集。',
  reddit: 'Reddit 需要浏览器登录态或 rdt-cli Cookie；建议使用专用小号。',
  x: 'X 搜索通常需要浏览器登录态；建议使用专用小号并降低频率。',
  xiaohongshu: '小红书需要 OpenCLI 复用浏览器登录态；请勿使用主账号。',
  bilibili: 'B站搜索可匿名使用 bili-cli，字幕可能需要额外登录或转录配置。',
  v2ex: 'V2EX 热门与节点内容可匿名读取。',
  rss: 'RSS 无需登录，检查源 URL 是否可访问。',
  web: '网页读取可使用 Jina Reader；全网搜索建议配置 Exa。',
}

const platformSetupCommands: Record<Platform, string> = {
  github: 'gh auth login',
  reddit: 'agent-reach doctor --json  # 按 Reddit 修复建议配置 OpenCLI 或 rdt-cli Cookie',
  x: 'agent-reach doctor --json  # 按 X/Twitter 修复建议配置浏览器登录态',
  xiaohongshu: 'agent-reach doctor --json  # 按小红书修复建议配置 OpenCLI 浏览器登录态',
  bilibili: 'agent-reach doctor --json  # B站搜索通常可匿名，字幕按 doctor 建议补配置',
  v2ex: 'agent-reach doctor --json  # V2EX 无需登录',
  rss: 'agent-reach doctor --json  # RSS 无需登录',
  web: 'agent-reach doctor --json  # 全网搜索需要 Exa/mcporter 可用',
}

const normalizeStatus = (status = ''): SourceAccount['diagnosticStatus'] => {
  const lower = status.toLowerCase()
  if (lower.includes('ok') || lower.includes('available') || lower.includes('pass') || lower.includes('success')) return 'available'
  if (lower.includes('login') || lower.includes('auth') || lower.includes('cookie')) return 'needs_login'
  if (lower.includes('install') || lower.includes('missing')) return 'needs_install'
  if (lower.includes('rate') || lower.includes('limit') || lower.includes('429')) return 'rate_limited'
  return 'failed'
}

const toArray = <T>(value: T | T[] | undefined): T[] => {
  if (!value) return []
  return Array.isArray(value) ? value : [value]
}

type AgentReachCommand = {
  command: string
  argsPrefix: string[]
  label: string
}

export class AgentReachService {
  async checkInstall(): Promise<AgentReachInstallResult> {
    const commandLog: string[] = []
    const command = this.resolveAgentReachCommand(commandLog)
    const installed = Boolean(command) && (await this.commandSucceeds(command.command, [...command.argsPrefix, '--version'], commandLog, 15_000))
    const doctorOk = installed && command ? await this.commandSucceeds(command.command, [...command.argsPrefix, 'doctor', '--json'], commandLog, 25_000) : false

    return {
      installed,
      doctorOk,
      commandLog,
      message: installed
        ? doctorOk
          ? `Agent-Reach 可用，当前来源：${command?.label ?? 'unknown'}。`
          : `Agent-Reach 可执行但 doctor 检查未通过，当前来源：${command?.label ?? 'unknown'}。`
        : '未检测到内置或系统 Agent-Reach。正式安装包应包含内置 runtime；开发打包前请运行 npm run agent-reach:prepare。',
    }
  }

  async install(): Promise<AgentReachInstallResult> {
    const commandLog: string[] = []
    commandLog.push('开始检测 Agent-Reach...')

    const bundledCommand = this.resolveBundledAgentReachCommand()
    if (bundledCommand) {
      commandLog.push(`检测到内置 Agent-Reach runtime：${bundledCommand.label}`)
      const installed = await this.commandSucceeds(bundledCommand.command, [...bundledCommand.argsPrefix, '--version'], commandLog, 15_000)
      const doctorOk = installed ? await this.commandSucceeds(bundledCommand.command, [...bundledCommand.argsPrefix, 'doctor', '--json'], commandLog, 30_000) : false
      return {
        installed,
        doctorOk,
        commandLog,
        message: doctorOk ? '内置 Agent-Reach runtime 可用，doctor 检查通过。' : '内置 Agent-Reach runtime 存在，但 doctor 未完全通过，请按平台修复建议配置登录态。',
      }
    }

    commandLog.push('未检测到内置 runtime。开发环境回退到系统安装方式；正式安装包请先执行 npm run agent-reach:prepare。')
    const alreadyInstalled = await this.commandSucceeds('agent-reach', ['--version'], commandLog, 15_000)
    if (!alreadyInstalled) {
      commandLog.push('未检测到 agent-reach，开始按官方 install.md 从 GitHub archive 安装。')
      const pipInstalled = await this.installWithPip(commandLog)
      if (!pipInstalled) {
        return {
          installed: false,
          doctorOk: false,
          commandLog,
          message: '自动安装失败：未找到可用 Python/pip，或无法从官方 GitHub archive 安装 Agent-Reach。',
        }
      }
    } else {
      commandLog.push('已检测到 agent-reach，跳过 pip 安装。')
    }

    const installed = await this.commandSucceeds('agent-reach', ['--version'], commandLog, 15_000)
    if (!installed) {
      return {
        installed: false,
        doctorOk: false,
        commandLog,
        message: '已尝试安装，但当前进程 PATH 仍找不到 agent-reach。请重启 DemandBoard 或检查 Python Scripts 是否在 PATH 中。',
      }
    }

    commandLog.push('开始执行 agent-reach install --env=auto。')
    await this.commandSucceeds('agent-reach', ['install', '--env=auto'], commandLog, 180_000)
    const doctorOk = await this.commandSucceeds('agent-reach', ['doctor', '--json'], commandLog, 30_000)

    return {
      installed,
      doctorOk,
      commandLog,
      message: doctorOk ? 'Agent-Reach 安装完成，doctor 检查通过。' : 'Agent-Reach 已安装，但 doctor 未完全通过，请按平台修复建议继续配置登录态。',
    }
  }

  async doctor(): Promise<SourceAccount[]> {
    const fallback = this.defaultAccounts('agent-reach doctor 未执行，使用本地能力预检')

    try {
      const { stdout } = await this.runAgentReach(['doctor', '--json'], 20_000)
      const parsed = JSON.parse(stdout) as AgentReachDoctor
      const channels = Array.isArray(parsed.channels) ? parsed.channels : Object.entries(parsed.channels ?? {}).map(([name, value]) => ({ name, ...value }))
      if (channels.length === 0) return fallback

      return fallback.map((account) => {
        const channel = channels.find((item) => this.matchesPlatform(account.platform, item.name ?? item.platform ?? ''))
        if (!channel) return account
        const diagnosticStatus = normalizeStatus(channel.status)
        return {
          ...account,
          diagnosticStatus,
          loginStatus: diagnosticStatus === 'needs_login' ? 'missing' : diagnosticStatus === 'available' ? account.loginStatus : 'anonymous',
          currentBackend: channel.backend ?? channel.current_backend ?? account.currentBackend,
          lastCheckedAt: new Date().toISOString(),
          fixHint: channel.fix ?? channel.hint ?? platformHints[account.platform],
        }
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : '未知错误'
      return fallback.map((account) =>
        account.platform === 'github' || account.platform === 'rss' || account.platform === 'v2ex' || account.platform === 'web'
          ? account
          : {
              ...account,
              diagnosticStatus: 'needs_install',
              lastCheckedAt: new Date().toISOString(),
              fixHint: `未检测到 Agent-Reach：${message}`,
            },
      )
    }
  }

  async collect(source: SourceRule): Promise<Omit<RawItem, 'id' | 'collectedAt' | 'linkedDemandId'>[]> {
    const collectors = await Promise.allSettled([
      source.platforms.includes('github') ? this.collectGitHub(source) : Promise.resolve([]),
      source.platforms.includes('v2ex') ? this.collectV2ex(source) : Promise.resolve([]),
      source.platforms.includes('rss') ? this.collectRss(source) : Promise.resolve([]),
      source.platforms.includes('web') ? this.collectWebSignals(source) : Promise.resolve([]),
      source.platforms.some((platform) => ['x', 'reddit', 'xiaohongshu', 'bilibili'].includes(platform))
        ? this.collectAgentReachRouted(source)
        : Promise.resolve([]),
    ])

    const items = collectors.flatMap((result) => (result.status === 'fulfilled' ? result.value : []))
    if (items.length > 0) return items.slice(0, 50)

    return this.syntheticItems(source)
  }

  private defaultAccounts(detail: string): SourceAccount[] {
    const checkedAt = new Date().toISOString()
    return (Object.keys(platformLabels) as Platform[]).map((platform) => {
      const publicPlatform = platform === 'github' || platform === 'rss' || platform === 'v2ex' || platform === 'web' || platform === 'bilibili'
      return {
        id: platform,
        platform,
        displayName: platformLabels[platform],
        diagnosticStatus: publicPlatform ? 'available' : 'needs_login',
        loginStatus: publicPlatform ? 'anonymous' : 'missing',
        currentBackend: platform === 'github' ? 'gh CLI / GitHub REST' : platform === 'rss' ? 'RSS parser' : 'Agent-Reach route',
        lastCheckedAt: checkedAt,
        fixHint: publicPlatform ? platformHints[platform] : `${platformHints[platform]} ${detail}`,
      }
    })
  }

  private matchesPlatform(platform: Platform, value: string) {
    const lower = value.toLowerCase()
    if (platform === 'x') return lower.includes('twitter') || lower === 'x'
    if (platform === 'xiaohongshu') return lower.includes('xiao') || lower.includes('redbook') || lower.includes('小红书')
    if (platform === 'bilibili') return lower.includes('bili') || lower.includes('b站')
    return lower.includes(platform)
  }

  private async runAgentReach(args: string[], timeout: number) {
    const command = this.resolveAgentReachCommand()
    if (!command) throw new Error('未找到内置或系统 Agent-Reach runtime')
    return execFileAsync(command.command, [...command.argsPrefix, ...args], {
      timeout,
      shell: process.platform === 'win32',
      windowsHide: true,
      env: this.buildRuntimeEnv(command),
    })
  }

  private resolveAgentReachCommand(commandLog?: string[]) {
    const bundled = this.resolveBundledAgentReachCommand()
    if (bundled) {
      commandLog?.push(`使用内置 Agent-Reach runtime：${bundled.label}`)
      return bundled
    }

    commandLog?.push('未找到内置 Agent-Reach runtime，尝试系统 PATH 中的 agent-reach。')
    return {
      command: 'agent-reach',
      argsPrefix: [],
      label: 'system PATH',
    }
  }

  private resolveBundledAgentReachCommand(): AgentReachCommand | null {
    for (const root of this.runtimeRoots()) {
      const cmdShim = path.join(root, 'agent-reach.cmd')
      if (fs.existsSync(cmdShim)) return { command: cmdShim, argsPrefix: [], label: cmdShim }

      const windowsScript = path.join(root, 'python', 'Scripts', 'agent-reach.exe')
      if (fs.existsSync(windowsScript)) return { command: windowsScript, argsPrefix: [], label: windowsScript }

      const flatWindowsScript = path.join(root, 'Scripts', 'agent-reach.exe')
      if (fs.existsSync(flatWindowsScript)) return { command: flatWindowsScript, argsPrefix: [], label: flatWindowsScript }
    }

    return null
  }

  private runtimeRoots() {
    const roots = [
      process.resourcesPath ? path.join(process.resourcesPath, 'agent-reach-runtime') : '',
      path.join(process.cwd(), 'resources', 'agent-reach-runtime'),
      path.join(process.cwd(), 'agent-reach-runtime'),
    ].filter(Boolean)

    return [...new Set(roots)]
  }

  private buildRuntimeEnv(command: AgentReachCommand) {
    const runtimeRoot = this.runtimeRoots().find((root) => command.label.startsWith(root))
    if (!runtimeRoot) return process.env

    const pythonRoot = path.join(runtimeRoot, 'python')
    const scriptsRoot = path.join(pythonRoot, 'Scripts')
    return {
      ...process.env,
      PATH: [runtimeRoot, pythonRoot, scriptsRoot, process.env.PATH ?? ''].join(path.delimiter),
    }
  }

  private async installWithPip(commandLog: string[]) {
    const candidates: Array<{ command: string; args: string[] }> =
      process.platform === 'win32'
        ? [
            { command: 'py', args: ['-3', '-m', 'pip', 'install', '--upgrade', 'https://github.com/Panniantong/agent-reach/archive/main.zip'] },
            { command: 'python', args: ['-m', 'pip', 'install', '--upgrade', 'https://github.com/Panniantong/agent-reach/archive/main.zip'] },
            { command: 'python3', args: ['-m', 'pip', 'install', '--upgrade', 'https://github.com/Panniantong/agent-reach/archive/main.zip'] },
          ]
        : [
            { command: 'python3', args: ['-m', 'pip', 'install', '--upgrade', 'https://github.com/Panniantong/agent-reach/archive/main.zip'] },
            { command: 'python', args: ['-m', 'pip', 'install', '--upgrade', 'https://github.com/Panniantong/agent-reach/archive/main.zip'] },
          ]

    for (const candidate of candidates) {
      if (await this.commandSucceeds(candidate.command, candidate.args, commandLog, 180_000)) return true
    }
    return false
  }

  private async commandSucceeds(command: string, args: string[], commandLog: string[], timeout: number) {
    const printable = `${command} ${args.join(' ')}`
    commandLog.push(`$ ${printable}`)
    try {
      const { stdout, stderr } = await execFileAsync(command, args, {
        timeout,
        shell: process.platform === 'win32',
        windowsHide: true,
        env: this.buildRuntimeEnv({ command, argsPrefix: [], label: command }),
      })
      if (stdout.trim()) commandLog.push(stdout.trim())
      if (stderr.trim()) commandLog.push(stderr.trim())
      return true
    } catch (error) {
      const detail =
        error && typeof error === 'object'
          ? [String((error as { message?: unknown }).message ?? ''), String((error as { stdout?: unknown }).stdout ?? ''), String((error as { stderr?: unknown }).stderr ?? '')]
              .filter((item) => item.trim().length > 0)
              .join('\n')
          : String(error)
      commandLog.push(`命令失败：${printable}`)
      if (detail.trim()) commandLog.push(detail.trim())
      return false
    }
  }

  private async collectGitHub(source: SourceRule): Promise<Omit<RawItem, 'id' | 'collectedAt' | 'linkedDemandId'>[]> {
    const repositories = source.repositories.slice(0, 3)
    const items: Omit<RawItem, 'id' | 'collectedAt' | 'linkedDemandId'>[] = []
    for (const repository of repositories) {
      const response = await fetch(`https://api.github.com/repos/${repository}/issues?state=open&per_page=5`, {
        headers: {
          'User-Agent': 'DemandBoard',
          Accept: 'application/vnd.github+json',
        },
      })
      if (!response.ok) continue
      const issues = (await response.json()) as Array<{
        id: number
        html_url: string
        title: string
        body?: string
        user?: { login?: string }
        comments?: number
        reactions?: { total_count?: number }
      }>
      for (const issue of issues.filter((item) => !('pull_request' in item))) {
        items.push({
          sourceId: source.id,
          jobId: null,
          platform: 'github',
          platformItemId: String(issue.id),
          url: issue.html_url,
          title: issue.title,
          body: issue.body ?? '',
          author: issue.user?.login ?? 'unknown',
          heatScore: (issue.comments ?? 0) * 4 + (issue.reactions?.total_count ?? 0),
          commentSummary: `${issue.comments ?? 0} 条评论，${issue.reactions?.total_count ?? 0} 个 reaction`,
          rawJson: issue as unknown as Record<string, unknown>,
        })
      }
    }
    return this.filterByKeywords(items, source)
  }

  private async collectV2ex(source: SourceRule): Promise<Omit<RawItem, 'id' | 'collectedAt' | 'linkedDemandId'>[]> {
    const response = await fetch('https://www.v2ex.com/api/topics/hot.json', {
      headers: { 'User-Agent': 'DemandBoard' },
    })
    if (!response.ok) return []
    const topics = (await response.json()) as Array<{
      id: number
      title: string
      content?: string
      url: string
      member?: { username?: string }
      replies?: number
      node?: { title?: string }
    }>
    return this.filterByKeywords(
      topics.slice(0, 20).map((topic) => ({
        sourceId: source.id,
        jobId: null,
        platform: 'v2ex',
        platformItemId: String(topic.id),
        url: topic.url,
        title: topic.title,
        body: topic.content ?? '',
        author: topic.member?.username ?? 'unknown',
        heatScore: topic.replies ?? 0,
        commentSummary: `${topic.replies ?? 0} 条回复 / ${topic.node?.title ?? '热门节点'}`,
        rawJson: topic as unknown as Record<string, unknown>,
      })),
      source,
    )
  }

  private async collectRss(source: SourceRule): Promise<Omit<RawItem, 'id' | 'collectedAt' | 'linkedDemandId'>[]> {
    const parser = new XMLParser({ ignoreAttributes: false })
    const feeds = source.rssUrls.slice(0, 5)
    const items: Omit<RawItem, 'id' | 'collectedAt' | 'linkedDemandId'>[] = []
    for (const feed of feeds) {
      const response = await fetch(feed)
      if (!response.ok) continue
      const parsed = parser.parse(await response.text()) as {
        rss?: { channel?: { item?: unknown[] | unknown } }
        feed?: { entry?: unknown[] | unknown }
      }
      const entries = toArray((parsed.rss?.channel?.item ?? parsed.feed?.entry) as Record<string, unknown> | Record<string, unknown>[] | undefined)
      for (const entry of entries.slice(0, 10)) {
        const title = String(entry.title ?? '未命名 RSS 条目')
        const link = typeof entry.link === 'string' ? entry.link : String((entry.link as Record<string, unknown> | undefined)?.['@_href'] ?? feed)
        const description = String(entry.description ?? entry.summary ?? entry.content ?? '')
        items.push({
          sourceId: source.id,
          jobId: null,
          platform: 'rss',
          platformItemId: link,
          url: link,
          title,
          body: description,
          author: String(entry.author ?? entry.creator ?? 'rss'),
          heatScore: 10,
          commentSummary: `RSS 源：${feed}`,
          rawJson: entry,
        })
      }
    }
    return this.filterByKeywords(items, source)
  }

  private async collectWebSignals(source: SourceRule): Promise<Omit<RawItem, 'id' | 'collectedAt' | 'linkedDemandId'>[]> {
    return source.webQueries.slice(0, 3).map((query, index) => ({
      sourceId: source.id,
      jobId: null,
      platform: 'web',
      platformItemId: `web-${Date.now()}-${index}`,
      url: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
      title: `全网搜索线索：${query}`,
      body: `DemandBoard 已记录该搜索条件。若本机 Agent-Reach 配置了 Exa/mcporter，可在 adapter 中替换为真实语义搜索结果。`,
      author: 'DemandBoard',
      heatScore: 40,
      commentSummary: '待 Exa 语义搜索补充证据摘要',
      rawJson: { query, adapter: 'web-placeholder' },
    }))
  }

  private async collectAgentReachRouted(source: SourceRule): Promise<Omit<RawItem, 'id' | 'collectedAt' | 'linkedDemandId'>[]> {
    const routed = source.platforms.filter((platform) => ['x', 'reddit', 'xiaohongshu', 'bilibili'].includes(platform))
    const accounts = await this.doctor()

    return routed.flatMap((platform, index) => {
      const account = accounts.find((item) => item.platform === platform)
      const routeSummary = [
        'DemandBoard 调用链路：',
        '1. 执行 agent-reach doctor --json 获取平台可用性和当前后端。',
        `2. 当前 ${platformLabels[platform]} 后端：${account?.currentBackend ?? '未识别'}。`,
        '3. 若 doctor 返回 available，后续 adapter 会调用该后端对应的上游 CLI/工具读取搜索结果。',
        '4. 若返回 needs_login/needs_install，本条结果作为可操作修复项进入证据池，不读取平台内容。',
      ].join('\n')

      return {
        sourceId: source.id,
        jobId: null,
        platform,
        platformItemId: `${platform}-route-${Date.now()}-${index}`,
        url: 'agent-reach://route-required',
        title:
          account?.diagnosticStatus === 'available'
            ? `${platformLabels[platform]} 已通过 Agent-Reach 路由`
            : `${platformLabels[platform]} 需要先配置登录态或后端`,
        body: `${routeSummary}\n\n配置命令：${platformSetupCommands[platform]}\n修复建议：${account?.fixHint ?? platformHints[platform]}`,
        author: 'Agent-Reach',
        heatScore: account?.diagnosticStatus === 'available' ? 20 : 0,
        commentSummary: `doctor=${account?.diagnosticStatus ?? 'unknown'} / backend=${account?.currentBackend ?? 'unknown'}`,
        rawJson: {
          platform,
          source: 'agent-reach-route',
          command: 'agent-reach doctor --json',
          setupCommand: platformSetupCommands[platform],
          account,
          note: 'Agent-Reach 是能力层，DemandBoard 先用 doctor 选择后端，再由平台 adapter 调上游工具。',
        },
      }
    })
  }

  private syntheticItems(source: SourceRule): Omit<RawItem, 'id' | 'collectedAt' | 'linkedDemandId'>[] {
    return source.keywords.slice(0, 3).map((keyword, index) => ({
      sourceId: source.id,
      jobId: null,
      platform: source.platforms[index % source.platforms.length] ?? 'web',
      platformItemId: `local-${Date.now()}-${index}`,
      url: 'local://synthetic-signal',
      title: `本地采集样本：${keyword}`,
      body: `当前规则尚未从外部平台取得结果，系统保留 ${keyword} 作为可验证样本，便于后续入池和 AI 分析流程测试。`,
      author: 'DemandBoard',
      heatScore: 12,
      commentSummary: '本地样本，等待真实采集结果替换',
      rawJson: { keyword, source: 'synthetic' },
    }))
  }

  private filterByKeywords(items: Omit<RawItem, 'id' | 'collectedAt' | 'linkedDemandId'>[], source: SourceRule) {
    const include = source.keywords.map((keyword) => keyword.toLowerCase()).filter(Boolean)
    const exclude = source.excludeKeywords.map((keyword) => keyword.toLowerCase()).filter(Boolean)
    if (include.length === 0 && exclude.length === 0) return items

    return items.filter((item) => {
      const haystack = `${item.title}\n${item.body}`.toLowerCase()
      const matchesInclude = include.length === 0 || include.some((keyword) => haystack.includes(keyword))
      const matchesExclude = exclude.some((keyword) => haystack.includes(keyword))
      return matchesInclude && !matchesExclude
    })
  }
}

