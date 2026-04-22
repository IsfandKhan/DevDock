import Store from 'electron-store'
import type { AppSettings, EnvProfile, Service, Workspace } from '@shared/ipc'

export const DEFAULT_SETTINGS: AppSettings = {
  dockerSocketPath: '',
  healthIntervalSeconds: 10,
  logVerbosity: 'normal',
  minimizeToTray: true,
  closeToTray: true,
  envActivationMode: 'copy',
}

/**
 * Shape of the persisted state on disk (JSON under the app's userData dir).
 *
 * Keep this interface small and explicit — everything here is versioned
 * state that needs a migration plan if it changes.
 *
 * Note: runtime state (ServiceRuntime, live child processes, log buffers)
 * is deliberately *not* persisted. It lives only in-memory in ServiceSupervisor.
 */
export interface PersistedState {
  workspaces: Workspace[]
  services: Service[]
  envProfiles: EnvProfile[]
  activeWorkspaceId: string | null
  settings: AppSettings
}

export const store = new Store<PersistedState>({
  name: 'devdeck',
  defaults: {
    workspaces: [],
    services: [],
    envProfiles: [],
    activeWorkspaceId: null,
    settings: DEFAULT_SETTINGS,
  },
})
