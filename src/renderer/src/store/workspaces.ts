import { create } from 'zustand'
import { ipc } from '@/lib/ipc'
import { useEnvProfiles } from '@/store/envProfiles'
import { useServices } from '@/store/services'
import type { Workspace, WorkspaceCreateInput, WorkspaceUpdateInput } from '@shared/ipc'

/**
 * Workspaces slice.
 *
 * State is thin (list + active id) and the actions are the interesting part:
 * every mutation round-trips through the main process via `ipc` so the
 * Zustand store and the on-disk store can never disagree.
 *
 * Pattern: optimistic actions would be nice later, but for Phase 1 we keep
 * it honest — call IPC, apply the authoritative response.
 */

interface WorkspacesState {
  workspaces: Workspace[]
  activeId: string | null
  loading: boolean
  error: string | null

  load: () => Promise<void>
  create: (input: WorkspaceCreateInput) => Promise<Workspace>
  update: (id: string, patch: WorkspaceUpdateInput) => Promise<Workspace>
  remove: (id: string) => Promise<void>
  setActive: (id: string | null) => void
  applyActive: (id: string | null) => void
}

export const useWorkspaces = create<WorkspacesState>((set, get) => ({
  workspaces: [],
  activeId: null,
  loading: false,
  error: null,

  async load() {
    set({ loading: true, error: null })
    try {
      const workspaces = await ipc.workspaces.list()
      const active = await ipc.workspaces.active()
      // Preserve active selection if it still exists; otherwise fall back
      // to the first workspace so the UI is never empty when one exists.
      const currentActive = active.id ?? get().activeId
      const activeStillExists = workspaces.some((w) => w.id === currentActive)
      const activeId = activeStillExists ? currentActive : workspaces[0]?.id ?? null
      set({
        workspaces,
        activeId,
        loading: false,
      })
      if (activeId !== active.id) void ipc.workspaces.setActive({ id: activeId })
    } catch (err) {
      set({ loading: false, error: (err as Error).message })
    }
  },

  async create(input) {
    const workspace = await ipc.workspaces.create(input)
    set((s) => ({
      workspaces: [...s.workspaces, workspace],
      // Auto-activate newly created workspaces — matches user intent.
      activeId: workspace.id,
    }))
    return workspace
  },

  async update(id, patch) {
    const updated = await ipc.workspaces.update({ id, patch })
    set((s) => ({
      workspaces: s.workspaces.map((w) => (w.id === id ? updated : w)),
    }))
    return updated
  },

  async remove(id) {
    await ipc.workspaces.delete({ id })
    // Main cascaded the delete + killed any running services on its side;
    // mirror that in local stores so the UI stays in sync.
    useServices.getState().pruneForWorkspace(id)
    useEnvProfiles.getState().pruneForWorkspace(id)
    set((s) => {
      const workspaces = s.workspaces.filter((w) => w.id !== id)
      const activeId =
        s.activeId === id ? workspaces[0]?.id ?? null : s.activeId
      return { workspaces, activeId }
    })
  },

  setActive(id) {
    set({ activeId: id })
    void ipc.workspaces.setActive({ id }).catch((err) => {
      set({ error: (err as Error).message })
    })
  },

  applyActive(id) {
    set((s) => ({
      activeId: id && s.workspaces.some((workspace) => workspace.id === id) ? id : null,
    }))
  },
}))
