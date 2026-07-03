import fs from 'node:fs'
import path from 'node:path'
import { execFile, execFileSync } from 'node:child_process'
import { promisify } from 'node:util'
import { XMLParser } from 'fast-xml-parser'
import type { AgentReachConfigInput, AgentReachInstallResult, AgentReachPlatformInstallInput, Platform, RawItem, SourceAccount, SourceRule } from '../src/shared/types.js'

const execFileAsync = promisify(execFile)

type AgentReachDoctorChannel = {
  id?: string
  name?: string
  platform?: string
  status?: string
  message?: string
  backend?: string
  current_backend?: string
  active_backend?: string | null
  backends?: string[]
  login?: string
  fix?: string
  hint?: string
}

type AgentReachDoctor = {
  channels?: AgentReachDoctorChannel[] | Record<string, AgentReachDoctorChannel>
} & Record<string, AgentReachDoctorChannel | AgentReachDoctorChannel[] | Record<string, AgentReachDoctorChannel> | undefined>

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

const platformSetupGuides: Record<Platform, string> = {
  github: 'GitHub 公开数据可匿名读取；如需更高速率，请完成本机 GitHub CLI 登录。',
  reddit: '优先复用本机浏览器登录态；服务器场景可输入 Reddit Cookie，后端由 Agent-Reach 自动选择。',
  x: '输入浏览器来源或 Twitter/X Cookie，必要时补充代理；后端由 Agent-Reach 自动选择。',
  xiaohongshu: '优先复用浏览器登录态；也可输入小红书 Cookie，后端由 Agent-Reach 自动选择。',
  bilibili: '搜索通常匿名可用；如需字幕或会员态内容，可输入浏览器来源或 Cookie 后验证。',
  v2ex: '无需登录；直接运行验证即可确认公开 API 可用。',
  rss: '无需登录；在需求雷达填写 RSS URL 后运行采集。',
  web: '网页读取可直接验证；全网搜索可补充代理，工具链由 Agent-Reach 自动选择。',
}

const platformConfigKeys: Record<Platform, { cookie?: string }> = {
  github: {},
  reddit: { cookie: 'reddit-cookies' },
  x: { cookie: 'twitter-cookies' },
  xiaohongshu: { cookie: 'xiaohongshu-cookies' },
  bilibili: { cookie: 'bilibili-cookies' },
  v2ex: {},
  rss: {},
  web: {},
}

const normalizeStatus = (status = '', message = ''): SourceAccount['diagnosticStatus'] => {
  const lower = status.toLowerCase()
  const detail = `${status} ${message}`.toLowerCase()
  if (lower === 'ok' || lower === 'available' || lower === 'pass' || lower === 'success') return 'available'
  if (detail.includes('rate') || detail.includes('limit') || detail.includes('429') || detail.includes('限流')) return 'rate_limited'
  if (
    detail.includes('install') ||
    detail.includes('missing') ||
    detail.includes('not found') ||
    message.includes('未安装') ||
    message.includes('需要 mcporter') ||
    message.includes('需要：') ||
    lower === 'off'
  ) {
    return 'needs_install'
  }
  if (detail.includes('login') || detail.includes('auth') || detail.includes('cookie') || message.includes('登录') || message.includes('未配置')) return 'needs_login'
  if (lower === 'unknown') return 'unknown'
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

type InstallStep = {
  command: string
  args: string[]
  label: string
  timeout: number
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
      if (installed) await this.installBundledBackends(bundledCommand, commandLog)
      const doctorOk = installed ? await this.commandSucceeds(bundledCommand.command, [...bundledCommand.argsPrefix, 'doctor', '--json'], commandLog, 30_000) : false
      return {
        installed,
        doctorOk,
        commandLog,
        message: doctorOk ? '内置 Agent-Reach runtime 可用，已准备 OpenCLI 通用底层并完成 doctor。' : '内置 Agent-Reach runtime 存在，已尝试准备 OpenCLI；平台专属工具请按操作栏提示处理。',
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

    await this.installBundledBackends({ command: 'agent-reach', argsPrefix: [], label: 'system PATH' }, commandLog)
    const doctorOk = await this.commandSucceeds('agent-reach', ['doctor', '--json'], commandLog, 30_000)

    return {
      installed,
      doctorOk,
      commandLog,
      message: doctorOk ? 'Agent-Reach 安装完成，已准备 OpenCLI 通用底层并完成 doctor。' : 'Agent-Reach 已安装，已尝试准备 OpenCLI；平台专属工具请按操作栏提示继续处理。',
    }
  }

  async configure(input: AgentReachConfigInput): Promise<AgentReachInstallResult> {
    const commandLog: string[] = []
    commandLog.push(`开始自动配置 ${platformLabels[input.platform]}。`)

    const command = this.resolveAgentReachCommand(commandLog)
    const installed = Boolean(command) && (await this.commandSucceeds(command.command, [...command.argsPrefix, '--version'], commandLog, 15_000))
    if (!command || !installed) {
      return {
        installed: false,
        doctorOk: false,
        commandLog,
        message: '未检测到可用 Agent-Reach runtime，请先检测/修复 runtime。',
      }
    }

    const operations: Array<{ args: string[]; displayArgs: string[]; redactedValues?: string[] }> = []
    const keys = platformConfigKeys[input.platform]
    const browser = input.browser?.trim()
    const cookie = input.cookie?.trim()
    const proxy = input.proxy?.trim()
    const groqKey = input.groqKey?.trim()

    if (browser) {
      operations.push({
        args: ['configure', '--from-browser', browser],
        displayArgs: ['configure', '--from-browser', browser],
      })
    }

    if (cookie && keys.cookie) {
      operations.push({
        args: ['configure', keys.cookie, cookie],
        displayArgs: ['configure', keys.cookie, cookie],
      })
    }

    if (proxy) {
      operations.push({
        args: ['configure', 'proxy', proxy],
        displayArgs: ['configure', 'proxy', proxy],
      })
    }

    if (groqKey) {
      operations.push({
        args: ['configure', 'groq-key', groqKey],
        displayArgs: ['configure', 'groq-key', groqKey],
      })
    }

    if (operations.length === 0) {
      commandLog.push('未收到可写入的配置项，仅运行 doctor 验证当前状态。')
    }

    let configured = true
    for (const operation of operations) {
      configured =
        (await this.commandSucceeds(
          command.command,
          [...command.argsPrefix, ...operation.args],
          commandLog,
          60_000,
          [...command.argsPrefix, ...operation.displayArgs],
          operation.redactedValues,
        )) && configured
    }

    const doctorOk = await this.commandSucceeds(command.command, [...command.argsPrefix, 'doctor', '--json'], commandLog, 30_000)

    return {
      installed,
      doctorOk,
      commandLog,
      message: configured
        ? doctorOk
          ? `${platformLabels[input.platform]} 配置已写入 Agent-Reach，本次 doctor 检查通过。`
          : `${platformLabels[input.platform]} 配置已写入 Agent-Reach，但 doctor 仍有修复建议。`
        : `${platformLabels[input.platform]} 部分配置未写入，请查看日志并按修复建议调整输入。`,
    }
  }

  async installPlatform(input: AgentReachPlatformInstallInput): Promise<AgentReachInstallResult & { accounts: SourceAccount[] }> {
    const commandLog: string[] = []
    const fallback = this.defaultAccounts('agent-reach doctor 未执行，使用本地能力预检')
    commandLog.push(`开始安装 ${platformLabels[input.platform]} 平台后端。`)

    const command = this.resolveAgentReachCommand(commandLog)
    const installed = Boolean(command) && (await this.commandSucceeds(command.command, [...command.argsPrefix, '--version'], commandLog, 15_000))
    if (!command || !installed) {
      const accounts = this.accountsWithDoctorError(fallback, '未找到可用 Agent-Reach runtime')
      return {
        installed: false,
        doctorOk: false,
        commandLog,
        accounts,
        message: '未检测到可用 Agent-Reach runtime，请先检测/修复 runtime。',
      }
    }

    const installOk = await this.installPlatformBackend(input.platform, commandLog)
    const doctorResult = await this.runDoctorForInstall(command, commandLog, fallback)
    return {
      installed,
      doctorOk: doctorResult.accounts.some((account) => account.diagnosticStatus === 'available'),
      commandLog,
      accounts: doctorResult.accounts,
      message: installOk
        ? `${platformLabels[input.platform]} 平台工具安装流程已执行，并已重新运行 doctor。`
        : `${platformLabels[input.platform]} 平台工具未能自动安装，请查看日志或改用登录态配置。`,
    }
  }

  async doctor(): Promise<SourceAccount[]> {
    const fallback = this.defaultAccounts('agent-reach doctor 未执行，使用本地能力预检')

    try {
      const { stdout } = await this.runAgentReach(['doctor', '--json'], 20_000)
      return this.accountsFromDoctorOutput(stdout, fallback)
    } catch (error) {
      const message = error instanceof Error ? error.message : '未知错误'
      return this.accountsWithDoctorError(fallback, message)
    }
  }

  async doctorWithLog(): Promise<AgentReachInstallResult & { accounts: SourceAccount[] }> {
    const commandLog: string[] = []
    const fallback = this.defaultAccounts('agent-reach doctor 未执行，使用本地能力预检')
    const command = this.resolveAgentReachCommand(commandLog)
    const installed = Boolean(command) && (await this.commandSucceeds(command.command, [...command.argsPrefix, '--version'], commandLog, 15_000))

    if (!command || !installed) {
      const accounts = this.accountsWithDoctorError(fallback, '未找到可用 Agent-Reach runtime')
      return {
        installed: false,
        doctorOk: false,
        commandLog,
        accounts,
        message: '未检测到可用 Agent-Reach runtime，请先检测/修复 runtime。',
      }
    }

    const args = [...command.argsPrefix, 'doctor', '--json']
    const printable = `${command.command} ${args.join(' ')}`
    commandLog.push('开始运行 Agent-Reach doctor。')
    commandLog.push(`$ ${printable}`)

    try {
      const { stdout, stderr } = await execFileAsync(command.command, args, {
        timeout: 30_000,
        shell: process.platform === 'win32',
        windowsHide: true,
        env: this.buildRuntimeEnv(command),
      })
      if (stdout.trim()) commandLog.push(stdout.trim())
      if (stderr.trim()) commandLog.push(stderr.trim())
      const accounts = this.accountsFromDoctorOutput(stdout, fallback)
      const availableCount = accounts.filter((account) => account.diagnosticStatus === 'available').length
      return {
        installed,
        doctorOk: accounts.some((account) => account.diagnosticStatus === 'available'),
        commandLog,
        accounts,
        message: `doctor 完成：${availableCount}/${accounts.length} 个平台可用。`,
      }
    } catch (error) {
      const detail =
        error && typeof error === 'object'
          ? [String((error as { message?: unknown }).message ?? ''), String((error as { stdout?: unknown }).stdout ?? ''), String((error as { stderr?: unknown }).stderr ?? '')]
              .filter((item) => item.trim().length > 0)
              .join('\n')
          : String(error)
      commandLog.push(`命令失败：${printable}`)
      if (detail.trim()) commandLog.push(detail.trim())
      const accounts = this.accountsWithDoctorError(fallback, detail || 'doctor 运行失败')
      return {
        installed,
        doctorOk: false,
        commandLog,
        accounts,
        message: 'doctor 运行失败，请查看过程日志。',
      }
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
    return (Object.keys(platformLabels) as Platform[]).map((platform) => ({
      id: platform,
      platform,
      displayName: platformLabels[platform],
      diagnosticStatus: 'unknown',
      loginStatus: 'missing',
      currentBackend: 'Agent-Reach doctor',
      lastCheckedAt: null,
      fixHint: detail,
    }))
  }

  private matchesPlatform(platform: Platform, value: string) {
    const lower = value.toLowerCase()
    if (platform === 'x') return lower.includes('twitter') || lower === 'x'
    if (platform === 'xiaohongshu') return lower.includes('xiao') || lower.includes('redbook') || lower.includes('小红书')
    if (platform === 'bilibili') return lower.includes('bili') || lower.includes('b站')
    if (platform === 'web') return lower === 'web' || lower.includes('jina') || lower.includes('网页')
    return lower.includes(platform)
  }

  private doctorChannels(parsed: AgentReachDoctor): AgentReachDoctorChannel[] {
    if (Array.isArray(parsed.channels)) return parsed.channels
    if (parsed.channels && typeof parsed.channels === 'object') {
      return Object.entries(parsed.channels).map(([id, value]) => ({ id, ...value }))
    }

    return Object.entries(parsed)
      .filter(([id, value]) => id !== 'channels' && value && typeof value === 'object' && !Array.isArray(value) && 'status' in value)
      .map(([id, value]) => ({ id, ...(value as AgentReachDoctorChannel) }))
  }

  private accountsFromDoctorOutput(stdout: string, fallback: SourceAccount[]): SourceAccount[] {
    const parsed = JSON.parse(stdout) as AgentReachDoctor
    const channels = this.doctorChannels(parsed)
    if (channels.length === 0) return fallback

    return fallback.map((account) => {
      const channel = channels.find((item) => this.matchesPlatform(account.platform, item.id ?? '') || this.matchesPlatform(account.platform, item.name ?? item.platform ?? ''))
      if (!channel) {
        return {
          ...account,
          diagnosticStatus: 'failed' as const,
          lastCheckedAt: new Date().toISOString(),
          fixHint: `agent-reach doctor 未返回 ${platformLabels[account.platform]} 状态。`,
        }
      }
      const diagnosticStatus = normalizeStatus(channel.status, channel.message ?? channel.fix ?? channel.hint ?? '')
      return {
        ...account,
        diagnosticStatus,
        loginStatus: diagnosticStatus === 'available' ? 'anonymous' : 'missing',
        currentBackend: channel.active_backend ?? channel.backend ?? channel.current_backend ?? channel.backends?.join(' / ') ?? 'Agent-Reach doctor',
        lastCheckedAt: new Date().toISOString(),
        fixHint: channel.message ?? channel.fix ?? channel.hint ?? platformHints[account.platform],
      }
    })
  }

  private accountsWithDoctorError(fallback: SourceAccount[], message: string): SourceAccount[] {
    return fallback.map((account) => ({
      ...account,
      diagnosticStatus: 'needs_install' as const,
      loginStatus: 'missing' as const,
      lastCheckedAt: new Date().toISOString(),
      fixHint: `未检测到 Agent-Reach doctor 结果：${message}`,
    }))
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
    const runtimePaths = runtimeRoot ? [runtimeRoot, path.join(runtimeRoot, 'python'), path.join(runtimeRoot, 'python', 'Scripts')] : []
    const extraPaths = [...runtimePaths, ...this.windowsToolPaths(), ...this.installedEnvironmentPaths()].filter(Boolean)

    return {
      ...process.env,
      PATH: [...new Set([...extraPaths, process.env.PATH ?? ''])].join(path.delimiter),
    }
  }

  private windowsToolPaths() {
    if (process.platform !== 'win32') return []

    const localAppData = process.env.LOCALAPPDATA ?? ''
    const appData = process.env.APPDATA ?? ''
    const programFiles = process.env.ProgramFiles ?? 'C:\\Program Files'
    const programFilesX86 = process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)'
    const userProfile = process.env.USERPROFILE ?? ''

    return [
      path.join(programFiles, 'GitHub CLI'),
      path.join(programFilesX86, 'GitHub CLI'),
      localAppData ? path.join(localAppData, 'Programs', 'GitHub CLI') : '',
      appData ? path.join(appData, 'npm') : '',
      localAppData ? path.join(localAppData, 'Programs', 'Python', 'Python312', 'Scripts') : '',
      localAppData ? path.join(localAppData, 'Programs', 'Python', 'Python311', 'Scripts') : '',
      localAppData ? path.join(localAppData, 'Microsoft', 'WindowsApps') : '',
      userProfile ? path.join(userProfile, '.local', 'bin') : '',
      userProfile ? path.join(userProfile, '.cargo', 'bin') : '',
    ].filter((item) => item && fs.existsSync(item))
  }

  private installedEnvironmentPaths() {
    if (process.platform !== 'win32') return []

    const paths = new Set<string>()
    for (const scope of ['User', 'Machine'] as const) {
      const value = this.readWindowsPath(scope)
      for (const item of value
        .split(';')
        .map((entry: string) => entry.trim())
        .filter(Boolean)) {
        const expanded = this.expandWindowsEnvVars(item)
        if (expanded && fs.existsSync(expanded)) paths.add(expanded)
      }
    }
    return [...paths]
  }

  private readWindowsPath(scope: 'User' | 'Machine') {
    const key =
      scope === 'User'
        ? 'HKCU\\Environment'
        : 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment'

    try {
      const stdout = execFileSync('reg', ['query', key, '/v', 'Path'], { windowsHide: true, encoding: 'utf8' })
      const line = stdout
        .split(/\r?\n/)
        .map((item: string) => item.trim())
        .find((item: string) => item.toLowerCase().startsWith('path '))
      return line?.replace(/^Path\s+REG_\w+\s+/i, '') ?? ''
    } catch {
      return ''
    }
  }

  private expandWindowsEnvVars(value: string) {
    return value.replace(/%([^%]+)%/g, (_match, name: string) => process.env[name] ?? process.env[name.toUpperCase()] ?? '')
  }

  private async installBundledBackends(command: AgentReachCommand, commandLog: string[]) {
    await this.installOpenCliPackage(commandLog)
    commandLog.push('开始执行 agent-reach install --env=auto --channels opencli，仅准备通用底层后端。')
    return this.commandSucceeds(command.command, [...command.argsPrefix, 'install', '--env=auto', '--channels', 'opencli'], commandLog, 600_000)
  }

  private async installOpenCliPackage(commandLog: string[]) {
    const candidates = process.platform === 'win32' ? ['npm.cmd', 'npm'] : ['npm']
    for (const candidate of candidates) {
      commandLog.push(`尝试安装 OpenCLI npm 包：${candidate} install -g @jackwener/opencli`)
      if (await this.commandSucceeds(candidate, ['install', '-g', '@jackwener/opencli'], commandLog, 300_000)) return true
    }
    commandLog.push('未能通过 npm 安装 OpenCLI；请确认已安装 Node.js LTS 和 npm。')
    return false
  }

  private async installPlatformBackend(platform: Platform, commandLog: string[]) {
    if (platform === 'github') {
      return this.runInstallSteps([{ command: 'winget', args: ['install', '--id', 'GitHub.cli', '-e'], label: '安装 GitHub CLI', timeout: 300_000 }], commandLog)
    }

    if (platform === 'x') {
      return this.runAnyInstallStep(
        [
          { command: 'pipx', args: ['install', 'twitter-cli'], label: '通过 pipx 安装 twitter-cli', timeout: 300_000 },
          { command: 'uv', args: ['tool', 'install', 'twitter-cli'], label: '通过 uv 安装 twitter-cli', timeout: 300_000 },
        ],
        commandLog,
      )
    }

    if (platform === 'reddit') {
      return this.runInstallSteps(
        [
          {
            command: 'pipx',
            args: ['install', 'git+https://github.com/public-clis/rdt-cli.git@5e4fb3720d5c174e976cd425ccc3b879d52cac66'],
            label: '安装 Reddit rdt-cli 备用后端',
            timeout: 300_000,
          },
        ],
        commandLog,
      )
    }

    if (platform === 'bilibili') {
      return this.runInstallSteps([{ command: 'pipx', args: ['install', 'bilibili-cli'], label: '安装 B站 bilibili-cli 后端', timeout: 300_000 }], commandLog)
    }

    if (platform === 'web') {
      return this.runInstallSteps(
        [
          { command: 'npm', args: ['install', '-g', 'mcporter'], label: '安装 mcporter', timeout: 300_000 },
          { command: 'mcporter', args: ['config', 'add', 'exa', 'https://mcp.exa.ai/mcp'], label: '配置 Exa MCP', timeout: 60_000 },
        ],
        commandLog,
      )
    }

    if (platform === 'xiaohongshu') {
      commandLog.push('小红书桌面后端使用安装包内置 OpenCLI；请完成浏览器登录态配置后运行 doctor。')
      return true
    }

    commandLog.push(`${platformLabels[platform]} 无需安装平台专属工具。`)
    return true
  }

  private async runInstallSteps(steps: InstallStep[], commandLog: string[]) {
    let ok = true
    for (const step of steps) {
      commandLog.push(step.label)
      ok = (await this.commandSucceeds(step.command, step.args, commandLog, step.timeout)) && ok
    }
    return ok
  }

  private async runAnyInstallStep(steps: InstallStep[], commandLog: string[]) {
    for (const step of steps) {
      commandLog.push(step.label)
      if (await this.commandSucceeds(step.command, step.args, commandLog, step.timeout)) return true
    }
    return false
  }

  private async runDoctorForInstall(command: AgentReachCommand, commandLog: string[], fallback: SourceAccount[]) {
    const args = [...command.argsPrefix, 'doctor', '--json']
    const printable = `${command.command} ${args.join(' ')}`
    commandLog.push('平台工具安装后运行 Agent-Reach doctor。')
    commandLog.push(`$ ${printable}`)
    try {
      const { stdout, stderr } = await execFileAsync(command.command, args, {
        timeout: 30_000,
        shell: process.platform === 'win32',
        windowsHide: true,
        env: this.buildRuntimeEnv(command),
      })
      if (stdout.trim()) commandLog.push(stdout.trim())
      if (stderr.trim()) commandLog.push(stderr.trim())
      return { accounts: this.accountsFromDoctorOutput(stdout, fallback) }
    } catch (error) {
      const detail =
        error && typeof error === 'object'
          ? [String((error as { message?: unknown }).message ?? ''), String((error as { stdout?: unknown }).stdout ?? ''), String((error as { stderr?: unknown }).stderr ?? '')]
              .filter((item) => item.trim().length > 0)
              .join('\n')
          : String(error)
      commandLog.push(`命令失败：${printable}`)
      if (detail.trim()) commandLog.push(detail.trim())
      return { accounts: this.accountsWithDoctorError(fallback, detail || 'doctor 运行失败') }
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

  private async commandSucceeds(command: string, args: string[], commandLog: string[], timeout: number, displayArgs = args, redactedValues: string[] = []) {
    const printable = `${command} ${displayArgs.join(' ')}`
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
      const redactedDetail = redactedValues.reduce((text, value) => text.replaceAll(value, '<已隐藏>'), detail)
      if (redactedDetail.trim()) commandLog.push(redactedDetail.trim())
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
        '1. 执行 agent-reach doctor --json 获取平台可用性。',
        `2. 当前 ${platformLabels[platform]} 状态：${account?.diagnosticStatus ?? 'unknown'}。`,
        '3. 若 doctor 返回 available，后续 adapter 会交由 Agent-Reach 已安装的工具读取搜索结果。',
        '4. 若返回 needs_login/needs_install/failed，本条结果作为可操作修复项进入证据池，不读取平台内容。',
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
        body: `${routeSummary}\n\n配置说明：${platformSetupGuides[platform]}\n修复建议：${account?.fixHint ?? platformHints[platform]}`,
        author: 'Agent-Reach',
        heatScore: account?.diagnosticStatus === 'available' ? 20 : 0,
        commentSummary: `doctor=${account?.diagnosticStatus ?? 'unknown'}`,
        rawJson: {
          platform,
          source: 'agent-reach-route',
          command: 'agent-reach doctor --json',
          setupGuide: platformSetupGuides[platform],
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

