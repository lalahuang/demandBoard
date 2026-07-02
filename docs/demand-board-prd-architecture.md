# DemandBoard PRD 与技术架构

## 设计解读

这是一个面向产品和研发用户的桌面端产品工作台，不是营销落地页。视觉语言应偏工业化、工具化、信息密度高，重点是让用户快速看清来源状态、需求证据、采集任务和可开发性判断。

设计参数：

- DESIGN_VARIANCE: 5。生产力工具需要稳定结构，不能牺牲可读性去做过度视觉实验。
- MOTION_INTENSITY: 3。需要状态切换、任务进度和反馈动效，但不适合重型滚动叙事。
- VISUAL_DENSITY: 8。页面需要同时承载来源、证据、日志、评分和看板信息。

## 产品定位

DemandBoard 是一个基于 Agent-Reach 的本地桌面需求管理平台。它帮助用户配置各平台访问能力，从公开平台采集需求信号，把原始内容沉淀为结构化需求，并辅助判断需求是否值得开发、是否可以开发、应该排到哪个版本。

第一版部署形态：桌面应用。

MVP 首批来源：

- GitHub Issues 和 Discussions
- Reddit、X 或 Twitter
- 小红书、B站、V2EX
- RSS、网页和全网搜索

Agent-Reach 作为本地能力层，负责平台诊断、登录配置引导和可用采集路线选择。DemandBoard 负责产品数据、采集任务、内容规范化、需求分析和可视化管理。

## MVP 用户故事

- 作为产品用户，我可以看到哪些平台已可用、哪些需要登录、哪些诊断失败。
- 作为产品用户，我可以配置需求雷达，包括关键词、仓库、创作者、话题、RSS 源或平台搜索条件。
- 作为产品用户，我可以手动或定时执行采集任务。
- 作为产品用户，我可以查看原始证据、来源链接、作者信息、热度指标和采集日志。
- 作为产品用户，我可以把原始内容转成结构化需求。
- 作为产品用户，我可以合并相似需求，也可以拆分错误聚类。
- 作为产品用户，我可以运行 AI 分析，判断价值、可行性、复杂度、风险和推荐下一步。
- 作为产品用户，我可以把已确认需求推进到路线图看板中。

## 非目标

- MVP 不做 SaaS 多租户。
- 不托管用户的平台 Cookie，也不做中心化凭据库。
- 不自动发帖、评论、点赞、私信或执行外部平台写操作。
- 不绕过平台规则，不做激进爬取。
- 不提前实现团队权限系统，除非后续明确引入云同步。

## 推荐架构

- 桌面壳：Electron。
- 渲染端：Vite、Vue 3、TypeScript、Composition API、Pinia setup stores。
- 本地后端：Electron 主进程提供 IPC API。
- 本地存储：SQLite + FTS，用于需求全文检索和本地归档。
- 采集层：Agent-Reach + DemandBoard 平台适配器。
- 分析层：OpenAI 兼容 LLM Adapter，支持 Prompt 版本化和分析重跑。
- 打包策略：桌面优先。后续如果需要团队协作，再拆出本地 API 服务或云端同步层。

```mermaid
flowchart LR
  User["产品或研发用户"] --> DesktopApp["DemandBoard 桌面端"]
  DesktopApp --> Renderer["Vue 渲染端"]
  DesktopApp --> MainProcess["Electron 主进程"]
  MainProcess --> SQLite["SQLite + FTS"]
  MainProcess --> JobQueue["本地任务队列"]
  JobQueue --> AgentReachWorker["Agent-Reach 采集 Worker"]
  AgentReachWorker --> Platforms["GitHub, Reddit, X, 小红书, B站, V2EX, RSS"]
  MainProcess --> AnalysisWorker["AI 分析 Worker"]
  AnalysisWorker --> LLMProvider["LLM 服务"]
  Renderer --> SourceConfig["来源配置"]
  Renderer --> DemandPool["需求池"]
  Renderer --> AnalysisView["分析工作台"]
  Renderer --> Roadmap["路线图看板"]
```

## 核心数据模型

- `source_accounts`：平台、诊断状态、登录状态、当前后端、最后检查时间。
- `sources`：平台规则、关键词、仓库、话题、RSS URL、采集频率、语言、启停状态。
- `collection_jobs`：任务状态、来源引用、日志、重试次数、开始和结束时间。
- `raw_items`：平台内容 ID、URL、标题、正文、作者、热度指标、评论摘要、原始 JSON。
- `demand_items`：结构化需求标题、问题描述、用户场景、标签、状态、优先级、关联证据数。
- `demand_clusters`：相似需求聚类、合并和拆分记录。
- `analysis_reports`：可行性评分、价值评分、复杂度、风险、依赖、下一步建议、Prompt 版本。
- `project_constraints`：团队容量、现有技术栈、产品边界、版本周期。
- `audit_logs`：用户操作、采集事件、诊断结果、分析重跑记录。

## 页面模块视觉稿清单

所有视觉资源统一保存到 `assets/design`。

1. `01-diagnostics-command-center`：诊断指挥台，展示 Agent-Reach 健康状态、平台可用性和修复动作。
2. `02-platform-login-config`：平台登录配置，覆盖 GitHub、X、Reddit、小红书、B站、V2EX、RSS。
3. `03-source-radar-builder`：需求雷达创建器，配置关键词、仓库、话题、创作者和采集计划。
4. `04-collection-job-console`：采集任务控制台，展示队列、日志、重试和解析结果。
5. `05-demand-intake-pool`：需求入池工作台，把原始证据转成结构化需求，并展示过滤和聚类建议。
6. `06-ai-feasibility-lab`：AI 可开发性分析台，展示价值、可行性、复杂度、风险和建议动作。
7. `07-roadmap-kanban`：路线图看板，管理候选、评审中、已规划、开发中、已上线、已拒绝。
8. `08-settings-and-export`：设置与导出，管理项目约束、LLM 配置、本地存储、备份和安全控制。

## UI 方向

- 审美方向：工业化、工具化、驾驶舱式桌面工作台。
- 主题：深色优先，搭配暖纸色内容面板，不使用紫色渐变。
- 强调色：琥珀色用于主操作和警告，绿色只表示真实可用，红色只表示错误。
- 字体：界面文本使用 IBM Plex Sans 气质，日志、ID、指标使用 JetBrains Mono 气质。
- 形状系统：整体偏锐利紧凑，输入框和按钮 6 px 圆角，大面板 10 px 圆角。
- 布局：左侧导航栏、顶部诊断条、中部主工作区、右侧证据或详情抽屉。
- 状态：每个核心模块都需要加载、空状态、错误和成功状态。

## 实施阶段

1. 在当前项目中保存 PRD 与技术架构文档。
2. 在 `assets/design` 下为每个页面模块生成一张中文视觉稿。
3. 视觉方向确认后初始化桌面应用工程。
4. 优先实现 Agent-Reach 诊断页。
5. 实现来源配置和本地采集任务框架。
6. 实现需求入池、聚类、AI 分析和路线图工作流。

