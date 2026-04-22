/**
 * Renderer-side IPC facade.
 *
 * This indirection buys two things:
 *   1. Components import from `@/lib/ipc` instead of touching `window.devdeck`
 *      directly — easier to mock in tests, easier to swap later.
 *   2. If `window.devdeck` is ever missing (e.g. the preload script failed),
 *      we throw a loud, actionable error instead of a cryptic TypeError.
 */
export const ipc = (() => {
  if (typeof window === 'undefined' || !window.devdeck) {
    throw new Error(
      'DevDeck IPC bridge not found — did the preload script fail to load?',
    )
  }
  return window.devdeck
})()
