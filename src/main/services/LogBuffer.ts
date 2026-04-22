import type { ServiceLogChunk } from '@shared/ipc'

/**
 * Per-service bounded ring buffer for log chunks.
 *
 * Without a cap, a noisy service (think `watchify` or any dev server that
 * re-emits the world every save) could accumulate unbounded memory across
 * a long session. 5,000 chunks at ~256 bytes each puts the worst-case
 * footprint around 1.25 MB per service — comfortable for a desktop app.
 *
 * When the renderer attaches a terminal, it pulls `snapshot()` to backfill
 * history before subscribing to live events.
 */
export class LogBuffer {
  private readonly maxChunks: number
  private readonly buffers = new Map<string, ServiceLogChunk[]>()

  constructor(maxChunks = 5_000) {
    this.maxChunks = maxChunks
  }

  append(chunk: ServiceLogChunk): void {
    const existing = this.buffers.get(chunk.serviceId) ?? []
    existing.push(chunk)
    if (existing.length > this.maxChunks) {
      existing.splice(0, existing.length - this.maxChunks)
    }
    this.buffers.set(chunk.serviceId, existing)
  }

  snapshot(serviceId: string): ServiceLogChunk[] {
    // Return a shallow copy so callers can't mutate our internal state.
    return [...(this.buffers.get(serviceId) ?? [])]
  }

  clear(serviceId: string): void {
    this.buffers.delete(serviceId)
  }
}
