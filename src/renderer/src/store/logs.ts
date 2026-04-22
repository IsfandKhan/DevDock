import { create } from 'zustand'
import type { ServiceLogChunk } from '@shared/ipc'

/**
 * In-renderer log buffer, bounded per-service.
 *
 * Why keep a second buffer here when main already has one?
 * Because the xterm terminal isn't always mounted. We need a local cache
 * so when the user opens the logs panel, we can replay recent history
 * without a round-trip. For longer history we could fetch main's buffer,
 * but for now a rolling window of 2,000 chunks is plenty.
 *
 * Zustand is overkill for a pure cache, but using it means the rest of
 * the app can subscribe to changes if we ever want a "log count" badge.
 */

const MAX_CHUNKS_PER_SERVICE = 2_000

interface LogsState {
  buffers: Record<string, ServiceLogChunk[]>
  append: (chunk: ServiceLogChunk) => void
  clear: (serviceId: string) => void
}

export const useLogs = create<LogsState>((set) => ({
  buffers: {},
  append(chunk) {
    set((s) => {
      const existing = s.buffers[chunk.serviceId] ?? []
      const next = existing.length >= MAX_CHUNKS_PER_SERVICE
        ? [...existing.slice(-MAX_CHUNKS_PER_SERVICE + 1), chunk]
        : [...existing, chunk]
      return { buffers: { ...s.buffers, [chunk.serviceId]: next } }
    })
  },
  clear(serviceId) {
    set((s) => {
      const { [serviceId]: _, ...rest } = s.buffers
      return { buffers: rest }
    })
  },
}))
