import { Agent } from '@mastra/core/agent'
import { Mastra } from '@mastra/core/mastra'
import { createTool } from '@mastra/core/tools'
import { createStep, createWorkflow } from '@mastra/core/workflows'
import { z } from 'zod'
import type { AnalysisReport, DemandItem, LlmSettings, RawItem } from '../src/shared/types.js'

const promptVersion = 'demand-analysis-v1'

const reportSchema = z.object({
  valueScore: z.number().min(0).max(100),
  feasibilityScore: z.number().min(0).max(100),
  complexityScore: z.number().min(0).max(100),
  riskScore: z.number().min(0).max(100),
  dependencies: z.array(z.string()).min(1),
  nextStep: z.string().min(1),
  recommendation: z.string().min(1),
})

type ReportPayload = z.infer<typeof reportSchema>

const workflowInputSchema = z.object({
  title: z.string(),
  problem: z.string(),
  tags: z.array(z.string()),
  evidenceCount: z.number(),
  platformCount: z.number(),
  heatScore: z.number(),
})

const buildHeuristicPayload = (input: z.infer<typeof workflowInputSchema>): ReportPayload => {
  const valueScore = Math.min(95, 48 + input.evidenceCount * 8 + input.platformCount * 6 + Math.round(input.heatScore / 25))
  const complexityScore = input.tags.includes('安全') || input.tags.includes('权限') ? 72 : 54
  const feasibilityScore = Math.max(35, 92 - complexityScore + input.platformCount * 5)
  const riskScore = input.problem.includes('Cookie') || input.problem.includes('账号') ? 64 : 22

  return {
    valueScore,
    feasibilityScore,
    complexityScore,
    riskScore,
    dependencies: ['数据模型变更', '前端工作流交互', '验收口径确认'],
    nextStep: valueScore >= 75 ? '进入需求评审并补充验收标准' : '继续采集证据，等待更多用户信号',
    recommendation:
      valueScore >= 75
        ? `建议围绕「${input.title}」做小步 MVP，先验证核心用户路径，再扩展自动化能力。`
        : `「${input.title}」建议暂不进入开发排期，优先补充来源和可量化影响。`,
  }
}

const localAnalysisStep = createStep({
  id: 'local-demand-analysis',
  inputSchema: workflowInputSchema,
  outputSchema: reportSchema,
  execute: async ({ inputData }) => buildHeuristicPayload(inputData),
})

const demandAnalysisWorkflow = createWorkflow({
  id: 'demand-analysis-workflow',
  inputSchema: workflowInputSchema,
  outputSchema: reportSchema,
})
  .then(localAnalysisStep)
  .commit()

type OpenAiResponse = {
  choices?: Array<{
    message?: {
      content?: string
    }
  }>
}

export class AnalysisService {
  private readonly mastra: Mastra

  constructor() {
    const evidenceTool = createTool({
      id: 'summarize-evidence',
      description: 'Summarize evidence count, source diversity, and heat for a demand analysis request.',
      inputSchema: z.object({
        evidenceCount: z.number(),
        platforms: z.array(z.string()),
        heatScore: z.number(),
      }),
      outputSchema: z.object({
        summary: z.string(),
      }),
      execute: async ({ evidenceCount, platforms, heatScore }) => ({
        summary: `${evidenceCount} 条证据，覆盖 ${platforms.join('、')}，总热度 ${heatScore}`,
      }),
    })

    const demandAnalyst = new Agent({
      id: 'demand-analyst',
      name: 'Demand Analyst',
      instructions: [
        '你是 DemandBoard 的产品研发可行性分析 Agent。',
        '你需要基于证据、项目约束和本地只读采集边界，输出价值、可行性、复杂度、风险、依赖和下一步建议。',
        '只输出 JSON，不要输出 Markdown。',
      ].join('\n'),
      model: 'openai/gpt-4o-mini',
      tools: { evidenceTool },
    })

    this.mastra = new Mastra({
      agents: { demandAnalyst },
      workflows: { demandAnalysisWorkflow },
    })
  }

  async analyze(demand: DemandItem, evidence: RawItem[], settings: LlmSettings, apiKey: string): Promise<Omit<AnalysisReport, 'id' | 'createdAt'>> {
    const payload = this.buildPrompt(demand, evidence)

    if (apiKey) {
      const generated = await this.tryOpenAiCompatible(payload, settings, apiKey)
      if (generated) {
        return this.toReport(demand, generated, settings.model)
      }

      const mastraGenerated = await this.tryMastra(payload, settings, apiKey)
      if (mastraGenerated) {
        return this.toReport(demand, mastraGenerated, settings.model)
      }
    }

    return this.toReport(demand, await this.runLocalWorkflow(demand, evidence), `${settings.model} (mastra local workflow)`)
  }

  private buildPrompt(demand: DemandItem, evidence: RawItem[]) {
    return [
      '请分析以下需求是否值得开发，并只返回 JSON：',
      JSON.stringify({
        demand: {
          title: demand.title,
          problem: demand.problem,
          scenario: demand.scenario,
          tags: demand.tags,
          priority: demand.priority,
          evidenceCount: demand.evidenceCount,
        },
        evidence: evidence.map((item) => ({
          platform: item.platform,
          title: item.title,
          body: item.body.slice(0, 600),
          heatScore: item.heatScore,
          commentSummary: item.commentSummary,
        })),
        outputSchema: {
          valueScore: '0-100 number',
          feasibilityScore: '0-100 number',
          complexityScore: '0-100 number',
          riskScore: '0-100 number',
          dependencies: ['string'],
          nextStep: 'string',
          recommendation: 'string',
        },
      }),
    ].join('\n')
  }

  private async tryMastra(prompt: string, settings: LlmSettings, apiKey: string): Promise<ReportPayload | null> {
    try {
      process.env.OPENAI_API_KEY = apiKey
      process.env.OPENAI_BASE_URL = settings.baseUrl
      const agent = this.mastra.getAgent('demandAnalyst')
      const response = await agent.generate(prompt)
      return this.parseReport(response.text)
    } catch {
      return null
    }
  }

  private async tryOpenAiCompatible(prompt: string, settings: LlmSettings, apiKey: string): Promise<ReportPayload | null> {
    try {
      const response = await fetch(`${settings.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: settings.model,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content: '你是严谨的产品研发分析 Agent。只输出符合 schema 的 JSON。',
            },
            {
              role: 'user',
              content: prompt,
            },
          ],
        }),
      })
      if (!response.ok) return null
      const data = (await response.json()) as OpenAiResponse
      return this.parseReport(data.choices?.[0]?.message?.content ?? '')
    } catch {
      return null
    }
  }

  private parseReport(content: string): ReportPayload | null {
    try {
      const start = content.indexOf('{')
      const end = content.lastIndexOf('}')
      const jsonText = start >= 0 && end >= start ? content.slice(start, end + 1) : content
      return reportSchema.parse(JSON.parse(jsonText))
    } catch {
      return null
    }
  }

  private async runLocalWorkflow(demand: DemandItem, evidence: RawItem[]): Promise<ReportPayload> {
    const heat = evidence.reduce((sum, item) => sum + item.heatScore, 0)
    const platformCount = new Set(evidence.map((item) => item.platform)).size
    const inputData = {
      title: demand.title,
      problem: demand.problem,
      tags: demand.tags,
      evidenceCount: evidence.length || demand.evidenceCount,
      platformCount,
      heatScore: heat,
    }

    try {
      const workflow = this.mastra.getWorkflow('demandAnalysisWorkflow')
      const run = await workflow.createRun()
      const result = await run.start({ inputData })
      if (result.status === 'success') return result.result
    } catch {
      return buildHeuristicPayload(inputData)
    }

    return buildHeuristicPayload(inputData)
  }

  private toReport(demand: DemandItem, payload: ReportPayload, model: string): Omit<AnalysisReport, 'id' | 'createdAt'> {
    return {
      demandId: demand.id,
      demandTitle: demand.title,
      valueScore: Math.round(payload.valueScore),
      feasibilityScore: Math.round(payload.feasibilityScore),
      complexityScore: Math.round(payload.complexityScore),
      riskScore: Math.round(payload.riskScore),
      dependencies: payload.dependencies,
      nextStep: payload.nextStep,
      recommendation: payload.recommendation,
      promptVersion,
      model,
    }
  }
}

