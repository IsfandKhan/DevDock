import { ipcMain, webContents } from 'electron'
import { randomUUID } from 'node:crypto'
import { store } from '@main/store'
import { ServiceSupervisor } from '@main/services/ServiceSupervisor'
import { deleteEnvProfilesForWorkspace } from '@main/ipc/env'
import { deleteServicesForWorkspace } from '@main/ipc/service'
import {
  IpcChannel,
  IpcEvent,
  type Workspace,
  type WorkspaceCreateInput,
  type WorkspaceUpdateInput,
} from '@shared/ipc'

/**
 * Registers all workspace-domain IPC handlers on the main process.
 *
 * Takes a `ServiceSupervisor` reference so workspace deletion can cascade
 * into service cleanup (kill children + remove records). Without the
 * cascade, deleting a workspace would leak its services and potentially
 * leave orphaned child processes alive.
 */
export function registerWorkspaceIpc(services: ServiceSupervisor): void {
  ipcMain.handle(IpcChannel.WorkspaceList, (): Workspace[] => {
    return store.get('workspaces')
  })

  ipcMain.handle(
    IpcChannel.WorkspaceCreate,
    (_event, input: WorkspaceCreateInput): Workspace => {
      const workspace: Workspace = {
        id: randomUUID(),
        name: input.name.trim(),
        rootPath: input.rootPath.trim(),
        color: input.color,
        createdAt: new Date().toISOString(),
      }
      const next = [...store.get('workspaces'), workspace]
      store.set('workspaces', next)
      return workspace
    },
  )

  ipcMain.handle(
    IpcChannel.WorkspaceUpdate,
    (
      _event,
      { id, patch }: { id: string; patch: WorkspaceUpdateInput },
    ): Workspace => {
      const workspaces = store.get('workspaces')
      const index = workspaces.findIndex((w) => w.id === id)
      if (index === -1) {
        throw new Error(`Workspace not found: ${id}`)
      }
      const updated: Workspace = { ...workspaces[index], ...patch }
      const next = [...workspaces]
      next[index] = updated
      store.set('workspaces', next)
      return updated
    },
  )

  ipcMain.handle(
    IpcChannel.WorkspaceDelete,
    async (_event, { id }: { id: string }): Promise<{ id: string }> => {
      // Cascade: kill all services owned by this workspace before removing
      // the workspace record itself.
      await deleteServicesForWorkspace(services, id)
      deleteEnvProfilesForWorkspace(id)

      store.set(
        'workspaces',
        store.get('workspaces').filter((w) => w.id !== id),
      )
      if (store.get('activeWorkspaceId') === id) {
        setActiveWorkspace(null)
      }
      return { id }
    },
  )

  ipcMain.handle(IpcChannel.WorkspaceActive, (): { id: string | null } => {
    return { id: store.get('activeWorkspaceId') }
  })

  ipcMain.handle(
    IpcChannel.WorkspaceSetActive,
    (_event, { id }: { id: string | null }): { id: string | null } => {
      if (id !== null) {
        const exists = store.get('workspaces').some((workspace) => workspace.id === id)
        if (!exists) throw new Error(`Workspace not found: ${id}`)
      }

      store.set('activeWorkspaceId', id)
      broadcastActiveWorkspace(id)
      return { id }
    },
  )
}

export function setActiveWorkspace(id: string | null): void {
  store.set('activeWorkspaceId', id)
  broadcastActiveWorkspace(id)
}

function broadcastActiveWorkspace(id: string | null): void {
  for (const wc of webContents.getAllWebContents()) {
    wc.send(IpcEvent.WorkspaceActive, { id })
  }
}
