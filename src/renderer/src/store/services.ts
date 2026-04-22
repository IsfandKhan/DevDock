import { create } from 'zustand'
import { ipc } from '@/lib/ipc'
import type { Service, ServiceCreateInput, ServiceRuntime } from '@shared/ipc'

/**
 * Services slice.
 *
 * Mirrors what main has told us. Two independent dictionaries:
 *   - `services`   — persistent records (identity, config)
 *   - `runtimes`   — ephemeral lifecycle state, keyed by serviceId
 *
 * Runtime updates flow through the `applyRuntime` action, which is called
 * both from imperative responses (start/stop/restart) AND from the
 * service:status-changed event subscription in App.tsx. Having one code
 * path for "a new runtime arrived" keeps optimistic UI honest.
 */

interface ServicesState {
  services: Service[]
  runtimes: Record<string, ServiceRuntime>

  load: () => Promise<void>
  create: (input: ServiceCreateInput) => Promise<Service>
  remove: (id: string) => Promise<void>
  start: (id: string) => Promise<void>
  stop: (id: string) => Promise<void>
  restart: (id: string) => Promise<void>

  /** Called by the event subscription when main pushes a status update. */
  applyRuntime: (runtime: ServiceRuntime) => void

  /** Called when a workspace is deleted — drops its services locally. */
  pruneForWorkspace: (workspaceId: string) => void
}

export const useServices = create<ServicesState>((set, get) => ({
  services: [],
  runtimes: {},

  async load() {
    const [services, runtimes] = await Promise.all([
      ipc.services.list(),
      ipc.services.runtimes(),
    ])
    set({
      services,
      runtimes: Object.fromEntries(runtimes.map((r) => [r.serviceId, r])),
    })
  },

  async create(input) {
    const service = await ipc.services.create(input)
    set((s) => ({ services: [...s.services, service] }))
    return service
  },

  async remove(id) {
    await ipc.services.delete({ id })
    set((s) => {
      const services = s.services.filter((x) => x.id !== id)
      const { [id]: _, ...runtimes } = s.runtimes
      return { services, runtimes }
    })
  },

  async start(id) {
    const runtime = await ipc.services.start({ id })
    get().applyRuntime(runtime)
  },

  async stop(id) {
    const runtime = await ipc.services.stop({ id })
    get().applyRuntime(runtime)
  },

  async restart(id) {
    const runtime = await ipc.services.restart({ id })
    get().applyRuntime(runtime)
  },

  applyRuntime(runtime) {
    set((s) => ({ runtimes: { ...s.runtimes, [runtime.serviceId]: runtime } }))
  },

  pruneForWorkspace(workspaceId) {
    set((s) => {
      const services = s.services.filter((x) => x.workspaceId !== workspaceId)
      const keepIds = new Set(services.map((x) => x.id))
      const runtimes: Record<string, ServiceRuntime> = {}
      for (const [id, rt] of Object.entries(s.runtimes)) {
        if (keepIds.has(id)) runtimes[id] = rt
      }
      return { services, runtimes }
    })
  },
}))

/** Selector: services belonging to a specific workspace. */
export const selectServicesForWorkspace = (workspaceId: string | null) =>
  (state: ServicesState): Service[] =>
    workspaceId
      ? state.services.filter((s) => s.workspaceId === workspaceId)
      : []
