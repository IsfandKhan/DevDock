import type { DevDeckApi } from './index'

/**
 * Teaches TypeScript that `window.devdeck` is real and fully typed.
 * This file is included by tsconfig.web.json so the renderer sees it.
 */
declare global {
  interface Window {
    devdeck: DevDeckApi
  }
}

export {}
