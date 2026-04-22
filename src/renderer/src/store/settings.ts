import { create } from 'zustand'
import { ipc } from '@/lib/ipc'
import type { AppSettings, AppSettingsUpdateInput } from '@shared/ipc'

interface SettingsState {
  settings: AppSettings | null
  loading: boolean
  error: string | null
  load: () => Promise<void>
  update: (patch: AppSettingsUpdateInput) => Promise<AppSettings>
  apply: (settings: AppSettings) => void
}

export const useSettings = create<SettingsState>((set) => ({
  settings: null,
  loading: false,
  error: null,

  async load() {
    set({ loading: true, error: null })
    try {
      const settings = await ipc.settings.get()
      set({ settings, loading: false })
    } catch (err) {
      set({ loading: false, error: (err as Error).message })
    }
  },

  async update(patch) {
    const settings = await ipc.settings.update(patch)
    set({ settings })
    return settings
  },

  apply(settings) {
    set({ settings })
  },
}))
