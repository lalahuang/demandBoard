import type { ModuleKey, StatusTone } from '../data'
import type { DemandItem, DemandStatus, JobStatus, Platform, SourceAccountStatus, SourceRule, SourceStatus } from '../shared/types'

export const platformOptions: Array<{ value: Platform; label: string }> = [
  { value: 'github', label: 'GitHub' },
  { value: 'reddit', label: 'Reddit' },
  { value: 'x', label: 'X' },
  { value: 'xiaohongshu', label: '小红书' },
  { value: 'bilibili', label: 'B站' },
  { value: 'v2ex', label: 'V2EX' },
  { value: 'rss', label: 'RSS' },
  { value: 'web', label: '网页/搜索' },
]

export const agentReachSetup: Record<Platform, { authOwner: string; setup: string; searchRoute: string }> = {
  github: {
    authOwner: 'GitHub CLI，本机 keychain',
    setup: 'GitHub 公开数据可匿名读取；如需更高速率，请在本机 GitHub CLI 完成登录后运行验证。',
    searchRoute: 'DemandBoard 直接调用 GitHub REST；登录后可切换 gh CLI 提高速率。',
  },
  reddit: {
    authOwner: '内置 Agent-Reach runtime / OpenCLI / 浏览器登录态',
    setup: '优先复用本机浏览器登录态；服务器场景可粘贴 Reddit Cookie，工具链由 Agent-Reach 自动选择。',
    searchRoute: 'DemandBoard 先读取 doctor 状态；可用后交给 Agent-Reach 工具链采集。',
  },
  x: {
    authOwner: '内置 Agent-Reach runtime / OpenCLI / 浏览器登录态',
    setup: '输入浏览器来源或 Twitter/X Cookie，必要时补充代理，工具链由 Agent-Reach 自动选择。',
    searchRoute: 'DemandBoard 先读取 doctor 状态；可用后交给 Agent-Reach 工具链采集。',
  },
  xiaohongshu: {
    authOwner: '内置 Agent-Reach runtime / OpenCLI / 浏览器登录态',
    setup: '优先复用浏览器登录态；也可粘贴小红书 Cookie，工具链由 Agent-Reach 自动选择。',
    searchRoute: 'DemandBoard 先读取 doctor 状态；可用后交给 Agent-Reach 工具链采集。',
  },
  bilibili: {
    authOwner: '内置 Agent-Reach runtime / bili-cli / OpenCLI',
    setup: '搜索通常匿名可用；如需字幕或会员态内容，可输入浏览器来源或 Cookie 后验证。',
    searchRoute: 'DemandBoard 先读取 doctor 状态；B站可用时交给 Agent-Reach 工具链采集。',
  },
  v2ex: {
    authOwner: '无需登录',
    setup: '无需登录；直接运行验证即可确认公开 API 可用。',
    searchRoute: 'DemandBoard 直接调用 V2EX 公开 API。',
  },
  rss: {
    authOwner: '无需登录',
    setup: '无需登录；在需求雷达填写 RSS URL 后运行采集。',
    searchRoute: 'DemandBoard 直接拉取 RSS/Atom 并解析。',
  },
  web: {
    authOwner: '内置 Agent-Reach runtime / Exa / Jina Reader',
    setup: '网页读取可直接验证；全网搜索可补充代理，搜索工具链由 Agent-Reach 自动选择。',
    searchRoute: 'DemandBoard 当前记录搜索条件；后续由 web adapter 调 Jina Reader/Exa。',
  },
}

export type PlatformInstallHint = {
  scope: 'bundled' | 'platform' | 'none'
  summary: string
  installable: boolean
  installLabel?: string
  confirmText?: string
  loginHint?: string
}

export const platformInstallHints: Record<Platform, PlatformInstallHint> = {
  github: {
    scope: 'platform',
    summary: '专属工具：gh CLI；公开仓库可匿名，登录后提升速率。',
    installable: true,
    installLabel: '安装 gh CLI',
    confirmText: '将安装 GitHub CLI。安装完成后如需更高速率，请再登录 GitHub CLI。',
  },
  reddit: {
    scope: 'bundled',
    summary: '通用底层：OpenCLI 随安装包准备；服务器场景才安装 rdt-cli。',
    installable: true,
    installLabel: '安装 rdt-cli',
    confirmText: '将安装 Reddit 备用后端 rdt-cli。安装后仍需要登录态或 Cookie。',
    loginHint: '在 Chrome/Edge 登录 reddit.com；大陆网络请自行填写代理 URL。',
  },
  x: {
    scope: 'platform',
    summary: '专属工具：twitter-cli；也可复用内置 OpenCLI 浏览器登录态。',
    installable: true,
    installLabel: '安装 twitter-cli',
    confirmText: '将安装 Twitter/X CLI 后端。安装后通常仍需要登录态。',
    loginHint: 'X/Twitter 通常需要登录态，建议使用专用小号并降低采集频率。',
  },
  xiaohongshu: {
    scope: 'bundled',
    summary: '通用底层：OpenCLI 随安装包准备；服务器模式再部署 xiaohongshu-mcp。',
    installable: false,
    loginHint: '在 Chrome/Edge 登录或刷过小红书后再运行 doctor。',
  },
  bilibili: {
    scope: 'platform',
    summary: '专属工具：bilibili-cli 用于搜索/热门/视频详情；字幕可走内置 OpenCLI。',
    installable: true,
    installLabel: '安装 bilibili-cli',
    confirmText: '将安装 B站 bilibili-cli 后端，用于搜索、热门和视频详情。',
    loginHint: '搜索通常可匿名；字幕或会员态内容需要浏览器登录态。',
  },
  v2ex: {
    scope: 'none',
    summary: '零安装：直接使用 V2EX public API。',
    installable: false,
  },
  rss: {
    scope: 'none',
    summary: '零安装：直接使用 feedparser/RSS parser。',
    installable: false,
  },
  web: {
    scope: 'platform',
    summary: '网页读取零安装走 Jina Reader；语义搜索需单独配置 Exa via mcporter。',
    installable: true,
    installLabel: '安装 Exa 搜索',
    confirmText: '将安装 mcporter 并配置 Exa MCP，用于全网语义搜索。',
  },
}

const statusFlow: DemandStatus[] = ['candidate', 'reviewing', 'planned', 'in_progress', 'shipped', 'rejected']

export const iconKeys: ModuleKey[] = ['diagnostics', 'radar', 'jobs', 'intake', 'analysis', 'roadmap', 'settings']

export const statusClass = (tone: StatusTone | string) => `tone-${tone}`

export const accountTone = (status: string): StatusTone =>
  status === 'available' ? 'ok' : status === 'failed' || status === 'needs_install' ? 'danger' : status === 'unknown' ? 'muted' : 'warn'

export const jobTone = (status: string): StatusTone =>
  status === 'completed' ? 'ok' : status === 'failed' ? 'danger' : status === 'running' ? 'warn' : 'muted'

export const demandTone = (status: DemandStatus): StatusTone =>
  status === 'rejected' ? 'danger' : status === 'candidate' ? 'muted' : status === 'reviewing' ? 'warn' : 'ok'

const accountStatusLabels: Record<SourceAccountStatus, string> = {
  unknown: '未检查',
  available: '可用',
  needs_login: '需登录',
  needs_install: '需安装',
  rate_limited: '已限流',
  failed: '异常',
}

const loginStatusLabels: Record<string, string> = {
  authenticated: '已认证',
  anonymous: '匿名',
  missing: '未登录',
  expired: '已过期',
}

const jobStatusLabels: Record<JobStatus, string> = {
  queued: '排队中',
  running: '运行中',
  completed: '已完成',
  failed: '失败',
  cancelled: '已取消',
}

const demandStatusLabels: Record<DemandStatus, string> = {
  candidate: '候选',
  reviewing: '评审中',
  planned: '已规划',
  in_progress: '开发中',
  shipped: '已上线',
  rejected: '已拒绝',
}

const sourceStatusLabels: Record<SourceStatus, string> = {
  enabled: '启用中',
  paused: '已暂停',
  draft: '草稿',
}

export const accountStatusLabel = (status: SourceAccountStatus) => accountStatusLabels[status]

export const loginStatusLabel = (status: string) => loginStatusLabels[status] ?? status

export const jobStatusLabel = (status: JobStatus) => jobStatusLabels[status]

export const demandStatusLabel = (status: DemandStatus) => demandStatusLabels[status]

export const sourceStatusText = (status: SourceStatus) => sourceStatusLabels[status]

export const formatDate = (value: string | null) => {
  if (!value) return '未运行'
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

export const listValue = (items: string[]) => items.join('、')

export const parseList = (value: string) =>
  value
    .split(/[,\n，、]/)
    .map((item) => item.trim())
    .filter(Boolean)

export const nextStatus = (demand: DemandItem) => {
  const index = statusFlow.indexOf(demand.status)
  return statusFlow[Math.min(index + 1, statusFlow.length - 1)]
}

export const sourceStatusLabel = (source: SourceRule) => (source.status === 'enabled' ? '暂停' : '启用')

export const copyText = async (value: string) => {
  await navigator.clipboard?.writeText(value)
}
