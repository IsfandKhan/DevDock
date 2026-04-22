import { ipcMain, webContents } from 'electron'
import { randomUUID } from 'node:crypto'
import { store } from '@main/store'
import { ServiceSupervisor } from '@main/services/ServiceSupervisor'
import {
  IpcChannel,
  IpcEvent,
  type Service,
  type ServiceCreateInput,
  type ServiceRuntime,
} from '@shared/ipc'

/**
 * Service-domain IPC handlers.
 *
 * Persistence (list/create/delete) lives in electron-store.
 * Runtime control (start/stop/restart) lives in `ServiceSupervisor`.
 * Live events (logs + status changes) are broadcast to all renderer
 * webContents — there's only ever one window today, but keeping the
 * fan-out decoupled from BrowserWindow makes multi-window trivial later.
 */
export function registerServiceIpc(services: ServiceSupervisor): void {
  // Broadcast main→renderer events. Using getAllWebContents so we don't
  // couple this module to the specific BrowserWindow instance.
  services.on('log', (chunk) => {
    for (const wc of webContents.getAllWebContents()) {
      wc.send(IpcEvent.ServiceLog, chunk)
    }
  })
  services.on('status', (runtime) => {
    for (const wc of webContents.getAllWebContents()) {
      wc.send(IpcEvent.ServiceStatus, runtime)
    }
  })

  // ─── CRUD ───────────────────────────────────────────────────────────────

  ipcMain.handle(IpcChannel.ServiceList, (): Service[] => {
    return store.get('services')
  })

  ipcMain.handle(
    IpcChannel.ServiceCreate,
    (_event, input: ServiceCreateInput): Service => {
      const workspaces = store.get('workspaces')
      const owningWorkspace = workspaces.find((w) => w.id === input.workspaceId)
      if (!owningWorkspace) {
        throw new Error(`Workspace not found: ${input.workspaceId}`)
      }
      const service: Service = {
        id: randomUUID(),
        workspaceId: input.workspaceId,
        name: input.name.trim(),
        kind: input.kind,
        config:
          input.kind === 'npm'
            ? {
                command: input.config.command.trim(),
                cwd: input.config.cwd?.trim() || undefined,
                healthPort: input.config.healthPort,
              }
            : {
                ...(input.kind === 'docker'
                  ? {
                      containerName: input.config.containerName.trim(),
                      image: input.config.image.trim(),
                      ports: input.config.ports?.map((port) => ({
                        containerPort: port.containerPort,
                        hostPort: port.hostPort,
                        protocol: port.protocol ?? 'tcp',
                      })),
                    }
                  : {
                      engine: input.config.engine,
                      containerName: input.config.containerName.trim(),
                      image: input.config.image.trim(),
                      hostPort: input.config.hostPort,
                      containerPort: input.config.containerPort,
                    }),
              },
        createdAt: new Date().toISOString(),
      } as Service
      store.set('services', [...store.get('services'), service])
      return service
    },
  )

  ipcMain.handle(
    IpcChannel.ServiceDelete,
    async (_event, { id }: { id: string }): Promise<{ id: string }> => {
      // Kill the child process first so we never leak an orphan that points
      // at a deleted service record.
      await services.stop(id)
      store.set(
        'services',
        store.get('services').filter((s) => s.id !== id),
      )
      return { id }
    },
  )

  // ─── Lifecycle ──────────────────────────────────────────────────────────

  ipcMain.handle(
    IpcChannel.ServiceStart,
    (_event, { id }: { id: string }): Promise<ServiceRuntime> | ServiceRuntime => {
      const service = requireService(id)
      const workspace = requireWorkspaceRoot(service.workspaceId)
      return services.start(service, workspace)
    },
  )

  ipcMain.handle(
    IpcChannel.ServiceStop,
    (_event, { id }: { id: string }): Promise<ServiceRuntime> => {
      return services.stop(id)
    },
  )

  ipcMain.handle(
    IpcChannel.ServiceRestart,
    (_event, { id }: { id: string }): Promise<ServiceRuntime> => {
      const service = requireService(id)
      const workspace = requireWorkspaceRoot(service.workspaceId)
      return services.restart(service, workspace)
    },
  )

  ipcMain.handle(IpcChannel.ServiceRuntimes, (): ServiceRuntime[] => {
    return services.listRuntimes()
  })
}

/**
 * Called by the workspace handler when a workspace is deleted — kills all
 * owned services and removes their records. Keeps the cascade logic in
 * the service domain where it belongs.
 */
export async function deleteServicesForWorkspace(
  supervisor: ServiceSupervisor,
  workspaceId: string,
): Promise<void> {
  const storedServices = store.get('services')
  const owned = storedServices.filter((s) => s.workspaceId === workspaceId)
  await Promise.all(owned.map((s) => supervisor.stop(s.id)))
  store.set(
    'services',
    storedServices.filter((s) => s.workspaceId !== workspaceId),
  )
}

// ─── Helpers ──────────────────────────────────────────────────────────────

function requireService(id: string): Service {
  const service = store.get('services').find((s) => s.id === id)
  if (!service) throw new Error(`Service not found: ${id}`)
  return service
}

function requireWorkspaceRoot(workspaceId: string): string {
  const workspace = store.get('workspaces').find((w) => w.id === workspaceId)
  if (!workspace) throw new Error(`Workspace not found: ${workspaceId}`)
  return workspace.rootPath
}
