export type StatusTone = 'ok' | 'warn' | 'danger' | 'muted'

export type Metric = {
  label: string
  value: string
  hint: string
  tone: StatusTone
}

export type TableRow = {
  name: string
  source: string
  status: string
  score: string
  action: string
  tone: StatusTone
}

export type Evidence = {
  title: string
  source: string
  meta: string
  tone: StatusTone
}

export type ModuleKey =
  | 'diagnostics'
  | 'login'
  | 'radar'
  | 'jobs'
  | 'intake'
  | 'analysis'
  | 'roadmap'
  | 'settings'

export type WorkbenchModule = {
  key: ModuleKey
  index: string
  title: string
  navLabel: string
  subtitle: string
  prototype: string
  metrics: Metric[]
  rows: TableRow[]
  evidence: Evidence[]
  detailTitle: string
  detailItems: string[]
}

const asset = (name: string) => new URL(`../assets/design/${name}`, import.meta.url).href

export const modules: WorkbenchModule[] = [
  {
    key: 'diagnostics',
    index: '01',
    title: '诊断指挥台',
    navLabel: '诊断指挥台',
    subtitle: '检查 Agent-Reach、平台后端、登录态、限流和采集链路。',
    prototype: asset('01-diagnostics-command-center.png'),
    metrics: [
      { label: '总健康度', value: '98.6%', hint: '较昨日 +1.2%', tone: 'ok' },
      { label: '可用平台', value: '7/8', hint: '全网搜索待修复', tone: 'warn' },
      { label: '采集延迟', value: '2.34s', hint: '平均响应', tone: 'ok' },
      { label: '失败任务', value: '3', hint: '需人工确认', tone: 'danger' },
    ],
    rows: [
      { name: 'GitHub', source: 'gh-02 华东', status: '已登录', score: '99.1%', action: '详情', tone: 'ok' },
      { name: 'X', source: 'x-03 华东', status: '限流预警', score: '98.2%', action: '修复', tone: 'warn' },
      { name: '小红书', source: 'xhs-02 华东', status: '已登录', score: '93.8%', action: '验证', tone: 'ok' },
      { name: '全网搜索', source: 'search-exa', status: '异常', score: '0%', action: '重连', tone: 'danger' },
    ],
    evidence: [
      { title: 'Token 有效，剩余 3 小时 42 分', source: 'X 平台', meta: '认证检查', tone: 'ok' },
      { title: '最近 15 分钟错误率 1.27%', source: '采集后端', meta: '限流检查', tone: 'warn' },
      { title: 'Agent-Reach doctor 完成', source: '本机', meta: '15:42:31', tone: 'ok' },
    ],
    detailTitle: 'X 平台详情',
    detailItems: ['登录态正常', '采集端点可用', '最近错误集中在搜索接口', '建议降低采集频率到每分钟 12 次'],
  },
  {
    key: 'login',
    index: '02',
    title: '平台登录配置',
    navLabel: '平台登录',
    subtitle: '引导用户完成本机浏览器登录态复用和安全验证。',
    prototype: asset('02-platform-login-config.png'),
    metrics: [
      { label: '已配置平台', value: '6', hint: '2 个无需登录', tone: 'ok' },
      { label: '高风险凭据', value: '1', hint: '建议换小号', tone: 'warn' },
      { label: '本地凭据库', value: '12.4MB', hint: '未入业务库', tone: 'ok' },
      { label: '待验证', value: '2', hint: 'Reddit、X', tone: 'warn' },
    ],
    rows: [
      { name: 'GitHub', source: '浏览器登录', status: '成功', score: '低风险', action: '验证', tone: 'ok' },
      { name: 'Reddit', source: 'Chrome 本机', status: '未登录', score: '中风险', action: '去登录', tone: 'warn' },
      { name: '小红书', source: 'Chrome 本机', status: '成功', score: '高风险', action: '检查', tone: 'warn' },
      { name: 'RSS', source: '无需登录', status: '可用', score: '无风险', action: '测试', tone: 'ok' },
    ],
    evidence: [
      { title: '凭据只保存在本机目录', source: '安全策略', meta: '默认开启', tone: 'ok' },
      { title: '建议使用专用小号进行采集', source: '风险提示', meta: '强提醒', tone: 'warn' },
      { title: '支持一键清除所有平台状态', source: '本地控制', meta: '可恢复', tone: 'ok' },
    ],
    detailTitle: '小红书登录引导',
    detailItems: ['打开本机浏览器', '确认使用专用小号', '复用浏览器登录态', '运行验证并保存状态'],
  },
  {
    key: 'radar',
    index: '03',
    title: '需求雷达创建器',
    navLabel: '需求雷达',
    subtitle: '把平台、关键词、仓库、话题、创作者和频率组合成采集规则。',
    prototype: asset('03-source-radar-builder.png'),
    metrics: [
      { label: '已选来源', value: '7/8', hint: 'RSS 未启用', tone: 'ok' },
      { label: '预计命中', value: '28,640', hint: '近 30 天', tone: 'warn' },
      { label: '置信度', value: '78%', hint: '关键词覆盖', tone: 'ok' },
      { label: '下次运行', value: '15:00', hint: '每 15 分钟', tone: 'muted' },
    ],
    rows: [
      { name: 'AI 编程工具需求雷达', source: 'GitHub + 小红书 + V2EX', status: '草稿', score: '中等风险', action: '试运行', tone: 'warn' },
      { name: '看板协作反馈', source: 'X + Reddit', status: '启用', score: '高命中', action: '编辑', tone: 'ok' },
      { name: 'B站教程评论', source: 'B站', status: '启用', score: '低风险', action: '查看', tone: 'ok' },
      { name: '竞品吐槽集合', source: '全网搜索', status: '暂停', score: '待修复', action: '修复', tone: 'danger' },
    ],
    evidence: [
      { title: '用户频繁提到看板分组、自定义排序', source: '小红书', meta: '热度 86', tone: 'ok' },
      { title: 'Cursor 用起来很爽，但隐私和数据安全怎么保障', source: 'Reddit', meta: '热度 72', tone: 'warn' },
      { title: '单元测试生成和代码审查是高频需求', source: 'V2EX', meta: '热度 58', tone: 'ok' },
    ],
    detailTitle: '规则编辑器',
    detailItems: ['关键词支持任一匹配和全部匹配', '排除词过滤招聘和广告内容', '平台限流默认每分钟 60 请求', '试运行只采集前 5 条样本'],
  },
  {
    key: 'jobs',
    index: '04',
    title: '采集任务控制台',
    navLabel: '采集任务',
    subtitle: '监控本地采集队列、实时日志、失败原因和解析结果。',
    prototype: asset('04-collection-job-console.png'),
    metrics: [
      { label: '运行中', value: '12', hint: '较昨日 +2', tone: 'ok' },
      { label: '排队中', value: '18', hint: '较昨日 +5', tone: 'warn' },
      { label: '今日完成', value: '1,245', hint: '较昨日 +312', tone: 'ok' },
      { label: '失败', value: '23', hint: '较昨日 +6', tone: 'danger' },
    ],
    rows: [
      { name: 'GitHub 热门仓库', source: 'GitHub', status: '运行中', score: '68%', action: '查看', tone: 'ok' },
      { name: '小红书笔记检索', source: '小红书', status: '运行中', score: '42%', action: '暂停', tone: 'ok' },
      { name: 'V2EX 节点监控', source: 'V2EX', status: '完成', score: '100%', action: '复跑', tone: 'ok' },
      { name: 'B站教程评论', source: 'B站', status: '失败', score: '3/3', action: '重试', tone: 'danger' },
    ],
    evidence: [
      { title: '解析 GitHub Issue 4312 条', source: '队列日志', meta: 'INFO', tone: 'ok' },
      { title: 'X 平台触发 429 限流', source: '任务日志', meta: 'WARN', tone: 'warn' },
      { title: 'B站接口返回登录过期', source: '失败原因', meta: 'ERROR', tone: 'danger' },
    ],
    detailTitle: '失败原因与重试策略',
    detailItems: ['平台限流时采用 30s、60s、120s 退避', '登录失效任务进入人工处理', '解析失败保留原始 JSON', '每次重跑保留任务版本'],
  },
  {
    key: 'intake',
    index: '05',
    title: '需求入池工作台',
    navLabel: '需求入池',
    subtitle: '把外部证据转化为结构化需求，并提供聚类、合并和标记无效。',
    prototype: asset('05-demand-intake-pool.png'),
    metrics: [
      { label: '原始证据', value: '1,287', hint: '近 30 天', tone: 'ok' },
      { label: '待转需求', value: '214', hint: '需要人工确认', tone: 'warn' },
      { label: '聚类候选', value: '42', hint: '平均置信 82%', tone: 'ok' },
      { label: '冲突项', value: '9', hint: '需拆分', tone: 'danger' },
    ],
    rows: [
      { name: '支持看板分组与自定义排序', source: '小红书', status: '可转需求', score: '92%', action: '转为需求', tone: 'ok' },
      { name: '能不能给看板增加文件夹功能', source: '知乎', status: '相似需求', score: '88%', action: '合并', tone: 'ok' },
      { name: '建议添加看板分组与排序功能', source: 'GitHub', status: '可转需求', score: '84%', action: '查看', tone: 'ok' },
      { name: '看板太多不好找', source: '产品反馈', status: '待确认', score: '72%', action: '标记', tone: 'warn' },
    ],
    evidence: [
      { title: '看板多起来后，希望能按团队分组', source: '小红书', meta: '热度 86', tone: 'ok' },
      { title: '建议增加排序和文件夹', source: 'GitHub Issue', meta: '#4321', tone: 'ok' },
      { title: '相关旧需求已规划但范围不同', source: '系统检查', meta: '冲突提示', tone: 'warn' },
    ],
    detailTitle: '结构化需求草稿',
    detailItems: ['标题：支持看板分组与自定义排序', '受影响用户：产品经理、项目负责人', '建议优先级：中', '状态：草稿'],
  },
  {
    key: 'analysis',
    index: '06',
    title: 'AI 可开发性分析台',
    navLabel: 'AI 分析',
    subtitle: '基于证据、项目约束和已有能力，判断需求价值与开发可行性。',
    prototype: asset('06-ai-feasibility-lab.png'),
    metrics: [
      { label: '用户价值', value: '82', hint: '高', tone: 'ok' },
      { label: '实现复杂度', value: '58', hint: '中等', tone: 'warn' },
      { label: '现有能力匹配', value: '76', hint: '高', tone: 'ok' },
      { label: '合规风险', value: '18', hint: '低', tone: 'ok' },
    ],
    rows: [
      { name: '支持看板分组与自定义排序', source: '36 条证据', status: '建议进入评审', score: '86/100', action: '加入评审', tone: 'ok' },
      { name: '自动生成周报', source: '19 条证据', status: '需要调研', score: '71/100', action: '补证据', tone: 'warn' },
      { name: '跨平台账号托管', source: '12 条证据', status: '暂缓', score: '49/100', action: '拒绝', tone: 'danger' },
      { name: 'B站评论摘要', source: '24 条证据', status: '可做小版本', score: '78/100', action: '规划', tone: 'ok' },
    ],
    evidence: [
      { title: '产品负责人希望按团队管理看板', source: 'GitHub', meta: '相关度 92%', tone: 'ok' },
      { title: '看板太多找不到，试试分组和排序', source: '小红书', meta: '相关度 88%', tone: 'ok' },
      { title: '需要保留历史排序记录', source: 'V2EX', meta: '相关度 76%', tone: 'warn' },
    ],
    detailTitle: '风险与依赖',
    detailItems: ['依赖前端拖拽组件', '需要后端保存排序规则', '移动端交互需单独确认', '建议先做团队级分组'],
  },
  {
    key: 'roadmap',
    index: '07',
    title: '路线图看板',
    navLabel: '路线图',
    subtitle: '把确认后的需求推进到评审、规划、开发、上线或拒绝。',
    prototype: asset('07-roadmap-kanban.png'),
    metrics: [
      { label: '本月容量', value: '120', hint: '人天', tone: 'muted' },
      { label: '已占用', value: '78', hint: '65%', tone: 'warn' },
      { label: '剩余容量', value: '42', hint: '35%', tone: 'ok' },
      { label: '风险需求', value: '6', hint: '高风险', tone: 'danger' },
    ],
    rows: [
      { name: '支持看板分组与自定义排序', source: '评审中', status: 'P1 高', score: '86/100', action: '去处理', tone: 'warn' },
      { name: '需求导出 PRD 文档', source: '已规划', status: 'P2 中', score: '81/100', action: '查看', tone: 'ok' },
      { name: '需求评论与提醒', source: '开发中', status: 'P2 中', score: '85/100', action: '跟进', tone: 'ok' },
      { name: '支持离线模式', source: '已拒绝', status: '风险高', score: '40/100', action: '归档', tone: 'danger' },
    ],
    evidence: [
      { title: '状态流转：候选需求、评审中、已规划、开发中、已上线、已拒绝', source: '流程', meta: '6 列', tone: 'ok' },
      { title: '本月剩余容量 42 人天', source: '版本容量', meta: '35%', tone: 'warn' },
      { title: 'AI 结论建议进入评审', source: '分析报告', meta: 'P1', tone: 'ok' },
    ],
    detailTitle: '需求详情',
    detailItems: ['目标版本：v2.5', '负责人：赵麟', '验收要点 5 项', '下一步：安排需求评审'],
  },
  {
    key: 'settings',
    index: '08',
    title: '设置与导出',
    navLabel: '设置导出',
    subtitle: '管理项目约束、模型配置、本地存储、安全备份和导出中心。',
    prototype: asset('08-settings-and-export.png'),
    metrics: [
      { label: '团队规模', value: '11-20', hint: '人', tone: 'muted' },
      { label: 'Prompt 版本', value: 'v3.2.1', hint: '可回滚', tone: 'ok' },
      { label: '索引大小', value: '1.42GB', hint: 'SQLite FTS', tone: 'warn' },
      { label: '备份状态', value: '通过', hint: '最近 14:35', tone: 'ok' },
    ],
    rows: [
      { name: '导出 PRD', source: 'Markdown', status: '可用', score: '1.28MB', action: '导出', tone: 'ok' },
      { name: '导出需求 CSV', source: 'CSV', status: '可用', score: '312KB', action: '导出', tone: 'ok' },
      { name: '导出证据包', source: 'ZIP', status: '可用', score: '86.7MB', action: '导出', tone: 'ok' },
      { name: '恢复项目', source: '本地备份', status: '需确认', score: '覆盖数据', action: '恢复', tone: 'warn' },
    ],
    evidence: [
      { title: 'API Key 已配置，但不会写入业务库', source: '模型与分析', meta: '有效', tone: 'ok' },
      { title: '30 天前临时文件将自动清理', source: '本地存储', meta: '计划任务', tone: 'warn' },
      { title: '最近导出记录校验通过', source: '导出中心', meta: '6 条', tone: 'ok' },
    ],
    detailTitle: '安全与备份',
    detailItems: ['凭据不入库', '可清除平台状态', '可备份当前项目', '恢复前要求二次确认'],
  },
]
