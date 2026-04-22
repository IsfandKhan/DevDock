import { create } from 'zustand'
import { ipc } from '@/lib/ipc'
import type {
  EnvProfile,
  EnvProfileCreateInput,
  EnvProfileUpdateInput,
} from '@shared/ipc'

interface EnvProfilesState {
  profiles: EnvProfile[]
  loading: boolean
  error: string | null

  load: () => Promise<void>
  create: (input: EnvProfileCreateInput) => Promise<EnvProfile>
  update: (id: string, patch: EnvProfileUpdateInput) => Promise<EnvProfile>
  remove: (id: string) => Promise<void>
  activate: (id: string) => Promise<EnvProfile>
  pruneForWorkspace: (workspaceId: string) => void
}

export const useEnvProfiles = create<EnvProfilesState>((set) => ({
  profiles: [],
  loading: false,
  error: null,

  async load() {
    set({ loading: true, error: null })
    try {
      const profiles = await ipc.envProfiles.list()
      set({ profiles, loading: false })
    } catch (err) {
      set({ loading: false, error: (err as Error).message })
    }
  },

  async create(input) {
    const profile = await ipc.envProfiles.create(input)
    set((s) => ({ profiles: [...s.profiles, profile] }))
    return profile
  },

  async update(id, patch) {
    const updated = await ipc.envProfiles.update({ id, patch })
    set((s) => ({
      profiles: s.profiles.map((profile) =>
        profile.id === id ? updated : profile,
      ),
    }))
    return updated
  },

  async remove(id) {
    await ipc.envProfiles.delete({ id })
    set((s) => ({
      profiles: s.profiles.filter((profile) => profile.id !== id),
    }))
  },

  async activate(id) {
    const activated = await ipc.envProfiles.activate({ id })
    set((s) => ({
      profiles: s.profiles.map((profile) =>
        profile.workspaceId === activated.workspaceId
          ? {
              ...profile,
              active: profile.id === activated.id,
              activatedAt:
                profile.id === activated.id ? activated.activatedAt : profile.activatedAt,
            }
          : profile,
      ),
    }))
    return activated
  },

  pruneForWorkspace(workspaceId) {
    set((s) => ({
      profiles: s.profiles.filter((profile) => profile.workspaceId !== workspaceId),
    }))
  },
}))

export const selectEnvProfilesForWorkspace = (workspaceId: string | null) =>
  (state: EnvProfilesState): EnvProfile[] =>
    workspaceId
      ? state.profiles.filter((profile) => profile.workspaceId === workspaceId)
      : []

export const selectActiveEnvProfileForWorkspace = (workspaceId: string | null) =>
  (state: EnvProfilesState): EnvProfile | null =>
    workspaceId
      ? state.profiles.find(
          (profile) => profile.workspaceId === workspaceId && profile.active,
        ) ?? null
      : null
