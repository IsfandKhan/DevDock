import {
  BrowserWindow,
  Menu,
  Tray,
  app,
  nativeImage,
  type MenuItemConstructorOptions,
  type NativeImage,
} from 'electron'
import { store } from '@main/store'
import { setActiveWorkspace } from '@main/ipc/workspace'
import { ServiceSupervisor } from '@main/services/ServiceSupervisor'
import type { Service, ServiceRuntime, Workspace } from '@shared/ipc'

type TrayState = 'ok' | 'warn'

export class TrayController {
  private tray: Tray | null = null
  private state: TrayState = 'ok'
  private unsubscribeStore: (() => void) | null = null

  constructor(
    private readonly services: ServiceSupervisor,
    private readonly getWindow: () => BrowserWindow | null,
  ) {
    this.services.on('status', () => this.refresh())
  }

  start(): void {
    if (this.tray) return
    this.tray = new Tray(createTrayIcon(this.state))
    this.tray.setToolTip('DevDeck')
    this.tray.on('click', () => this.toggleWindow())
    this.tray.on('right-click', () => this.refresh())
    this.unsubscribeStore = store.onDidAnyChange(() => this.refresh())
    this.refresh()
  }

  destroy(): void {
    this.unsubscribeStore?.()
    this.unsubscribeStore = null
    this.tray?.destroy()
    this.tray = null
  }

  refresh(): void {
    if (!this.tray) return

    const nextState = hasServiceIssue(
      store.get('services'),
      this.services.listRuntimes(),
      store.get('activeWorkspaceId'),
    )
      ? 'warn'
      : 'ok'

    if (nextState !== this.state) {
      this.state = nextState
      this.tray.setImage(createTrayIcon(this.state))
    }

    this.tray.setContextMenu(this.createMenu())
    this.tray.setToolTip(
      this.state === 'warn' ? 'DevDeck: service attention needed' : 'DevDeck: services healthy',
    )
  }

  private createMenu(): Menu {
    const workspaces = store.get('workspaces')
    const activeId = store.get('activeWorkspaceId')
    const activeWorkspace = workspaces.find((workspace) => workspace.id === activeId) ?? null
    const activeServices = activeWorkspace
      ? store.get('services').filter((service) => service.workspaceId === activeWorkspace.id)
      : []

    const template: MenuItemConstructorOptions[] = [
      {
        label: activeWorkspace ? `Workspace: ${activeWorkspace.name}` : 'No active workspace',
        enabled: false,
      },
      {
        label: 'Show DevDeck',
        click: () => this.showWindow(),
      },
      { type: 'separator' },
      {
        label: 'Start all',
        enabled: activeServices.length > 0,
        click: () => void this.startAll(activeServices),
      },
      {
        label: 'Stop all',
        enabled: activeServices.length > 0,
        click: () => void this.stopAll(activeServices),
      },
      { type: 'separator' },
      {
        label: 'Switch workspace',
        enabled: workspaces.length > 0,
        submenu: workspaces.map((workspace) => ({
          label: workspace.name,
          type: 'radio',
          checked: workspace.id === activeId,
          click: () => {
            setActiveWorkspace(workspace.id)
            this.refresh()
          },
        })),
      },
      { type: 'separator' },
      {
        label: 'Quit',
        click: () => app.quit(),
      },
    ]

    return Menu.buildFromTemplate(template)
  }

  private async startAll(services: Service[]): Promise<void> {
    const workspaces = store.get('workspaces')
    await Promise.all(
      services.map((service) => {
        const workspace = workspaces.find((candidate) => candidate.id === service.workspaceId)
        if (!workspace) return Promise.resolve()
        return this.services.start(service, workspace.rootPath)
      }),
    )
    this.refresh()
  }

  private async stopAll(services: Service[]): Promise<void> {
    await Promise.all(services.map((service) => this.services.stop(service.id)))
    this.refresh()
  }

  private showWindow(): void {
    const window = this.getWindow()
    if (!window) return
    window.show()
    if (window.isMinimized()) window.restore()
    window.focus()
  }

  private toggleWindow(): void {
    const window = this.getWindow()
    if (!window) return
    if (window.isVisible()) {
      window.hide()
    } else {
      this.showWindow()
    }
  }
}

function hasServiceIssue(
  services: Service[],
  runtimes: ServiceRuntime[],
  activeWorkspaceId: string | null,
): boolean {
  const runtimeById = new Map(runtimes.map((runtime) => [runtime.serviceId, runtime]))
  const scoped = activeWorkspaceId
    ? services.filter((service) => service.workspaceId === activeWorkspaceId)
    : services

  return scoped.some((service) => {
    const runtime = runtimeById.get(service.id)
    if (!runtime) return true
    if (runtime.status !== 'running') return true
    return runtime.health.status === 'unhealthy'
  })
}

function createTrayIcon(state: TrayState): NativeImage {
  const color = state === 'warn' ? '#ef4444' : '#22c55e'
  const svg = encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 22 22">
      <rect width="22" height="22" rx="5" fill="#0a0a0b"/>
      <path d="M5 6.5h6.6c3.1 0 5.4 1.9 5.4 4.5s-2.3 4.5-5.4 4.5H5V6.5Z" fill="${color}"/>
      <path d="M8 9h3.4c1.3 0 2.2.8 2.2 2s-.9 2-2.2 2H8V9Z" fill="#0a0a0b"/>
    </svg>
  `)
  const image = nativeImage.createFromDataURL(`data:image/svg+xml;charset=utf-8,${svg}`)
  image.setTemplateImage(false)
  return image
}
