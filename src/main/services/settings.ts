import type Docker from 'dockerode'
import { DEFAULT_SETTINGS, store } from '@main/store'
import type { AppSettings, AppSettingsUpdateInput } from '@shared/ipc'

export function getSettings(): AppSettings {
  return { ...DEFAULT_SETTINGS, ...store.get('settings') }
}

export function updateSettings(patch: AppSettingsUpdateInput): AppSettings {
  const current = getSettings()
  const next: AppSettings = {
    ...current,
    ...patch,
    dockerSocketPath: patch.dockerSocketPath?.trim() ?? current.dockerSocketPath,
    healthIntervalSeconds: clampHealthInterval(
      patch.healthIntervalSeconds ?? current.healthIntervalSeconds,
    ),
  }
  store.set('settings', next)
  return next
}

export function dockerOptionsFromSettings(): Docker.DockerOptions | undefined {
  const socketPath = getSettings().dockerSocketPath.trim()
  return socketPath ? { socketPath } : undefined
}

function clampHealthInterval(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SETTINGS.healthIntervalSeconds
  return Math.min(120, Math.max(2, Math.round(value)))
}
