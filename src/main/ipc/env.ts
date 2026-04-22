import { ipcMain } from 'electron'
import { randomUUID } from 'node:crypto'
import { store } from '@main/store'
import { EnvService } from '@main/services/EnvService'
import {
  IpcChannel,
  type EnvProfile,
  type EnvProfileCreateInput,
  type EnvProfileUpdateInput,
} from '@shared/ipc'

export function registerEnvIpc(envService: EnvService): void {
  ipcMain.handle(IpcChannel.EnvProfileList, (): EnvProfile[] => {
    return store.get('envProfiles')
  })

  ipcMain.handle(
    IpcChannel.EnvProfileCreate,
    (_event, input: EnvProfileCreateInput): EnvProfile => {
      requireWorkspace(input.workspaceId)

      const profile: EnvProfile = {
        id: randomUUID(),
        workspaceId: input.workspaceId,
        name: input.name.trim(),
        filePath: normalizeEnvPath(input.filePath),
        active: false,
        createdAt: new Date().toISOString(),
        activatedAt: null,
      }

      store.set('envProfiles', [...store.get('envProfiles'), profile])
      return profile
    },
  )

  ipcMain.handle(
    IpcChannel.EnvProfileUpdate,
    (
      _event,
      { id, patch }: { id: string; patch: EnvProfileUpdateInput },
    ): EnvProfile => {
      const profiles = store.get('envProfiles')
      const index = profiles.findIndex((profile) => profile.id === id)
      if (index === -1) throw new Error(`Env profile not found: ${id}`)

      const updated: EnvProfile = {
        ...profiles[index],
        name: patch.name?.trim() ?? profiles[index].name,
        filePath: patch.filePath
          ? normalizeEnvPath(patch.filePath)
          : profiles[index].filePath,
      }
      const next = [...profiles]
      next[index] = updated
      store.set('envProfiles', next)
      return updated
    },
  )

  ipcMain.handle(
    IpcChannel.EnvProfileDelete,
    (_event, { id }: { id: string }): { id: string } => {
      store.set(
        'envProfiles',
        store.get('envProfiles').filter((profile) => profile.id !== id),
      )
      return { id }
    },
  )

  ipcMain.handle(
    IpcChannel.EnvProfileActivate,
    async (_event, { id }: { id: string }): Promise<EnvProfile> => {
      const profile = requireProfile(id)
      const workspace = requireWorkspace(profile.workspaceId)

      await envService.activate(workspace.rootPath, profile.filePath)

      const now = new Date().toISOString()
      const profiles = store.get('envProfiles')
      const next = profiles.map((candidate) => {
        if (candidate.workspaceId !== profile.workspaceId) return candidate
        return {
          ...candidate,
          active: candidate.id === profile.id,
          activatedAt: candidate.id === profile.id ? now : candidate.activatedAt,
        }
      })
      store.set('envProfiles', next)

      const activated = next.find((candidate) => candidate.id === profile.id)
      if (!activated) throw new Error(`Env profile not found after activation: ${id}`)
      return activated
    },
  )
}

export function deleteEnvProfilesForWorkspace(workspaceId: string): void {
  store.set(
    'envProfiles',
    store.get('envProfiles').filter((profile) => profile.workspaceId !== workspaceId),
  )
}

function requireProfile(id: string): EnvProfile {
  const profile = store.get('envProfiles').find((candidate) => candidate.id === id)
  if (!profile) throw new Error(`Env profile not found: ${id}`)
  return profile
}

function requireWorkspace(workspaceId: string) {
  const workspace = store.get('workspaces').find((candidate) => candidate.id === workspaceId)
  if (!workspace) throw new Error(`Workspace not found: ${workspaceId}`)
  return workspace
}

function normalizeEnvPath(filePath: string): string {
  const value = filePath.trim()
  if (!value) throw new Error('Env profile path is required')
  if (value.includes('\0')) throw new Error('Env profile path is invalid')
  return value
}
