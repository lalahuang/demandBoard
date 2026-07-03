import { contextBridge, ipcRenderer } from 'electron'
import type { DemandBoardApi } from '../src/shared/api.js'

const api: DemandBoardApi = {
  getDashboard: () => ipcRenderer.invoke('dashboard:get'),
  checkAgentReach: () => ipcRenderer.invoke('agentReach:check'),
  installAgentReach: () => ipcRenderer.invoke('agentReach:install'),
  installAgentReachPlatform: (input) => ipcRenderer.invoke('agentReach:installPlatform', input),
  configureAgentReach: (input) => ipcRenderer.invoke('agentReach:configure', input),
  runAgentReachDoctor: () => ipcRenderer.invoke('agentReach:doctor'),
  runDiagnostics: () => ipcRenderer.invoke('diagnostics:run'),
  createSource: (input) => ipcRenderer.invoke('sources:create', input),
  updateSourceStatus: (id, status) => ipcRenderer.invoke('sources:updateStatus', id, status),
  runCollection: (sourceId) => ipcRenderer.invoke('collection:run', sourceId),
  createDemand: (input) => ipcRenderer.invoke('demands:create', input),
  createCluster: (title, demandIds, confidence, notes) => ipcRenderer.invoke('clusters:create', title, demandIds, confidence, notes),
  splitCluster: (clusterId, demandId) => ipcRenderer.invoke('clusters:split', clusterId, demandId),
  updateRoadmap: (input) => ipcRenderer.invoke('roadmap:update', input),
  runAnalysis: (input) => ipcRenderer.invoke('analysis:run', input),
  saveConstraints: (input) => ipcRenderer.invoke('settings:constraints', input),
  saveLlmSettings: (input) => ipcRenderer.invoke('settings:llm', input),
  search: (query) => ipcRenderer.invoke('search:run', query),
  exportData: (type) => ipcRenderer.invoke('export:run', type),
}

contextBridge.exposeInMainWorld('demandBoard', api)

