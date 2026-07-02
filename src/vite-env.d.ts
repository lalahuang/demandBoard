/// <reference types="vite/client" />

import type { DemandBoardApi } from './shared/api'

declare global {
  interface Window {
    demandBoard?: DemandBoardApi
  }
}
