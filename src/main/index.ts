import { app, BrowserWindow, shell } from 'electron'
import type { Event } from 'electron'
import { join } from 'node:path'
import { ServiceSupervisor } from '@main/services/ServiceSupervisor'
import { EnvService } from '@main/services/EnvService'
import { HealthMonitor } from '@main/services/HealthMonitor'
import { TrayController } from '@main/services/TrayController'
import { registerEnvIpc } from '@main/ipc/env'
import { registerSettingsIpc } from '@main/ipc/settings'
import { registerWorkspaceIpc } from '@main/ipc/workspace'
import { registerServiceIpc } from '@main/ipc/service'
import { getSettings } from '@main/services/settings'

/**
 * Entry point for the Electron main process.
 *
 * Responsibilities kept intentionally small:
 *   1. Construct a single ServiceSupervisor and wire IPC handlers.
 *   2. Create the main window with a hardened webPreferences config.
 *   3. Manage the standard app lifecycle (mac reopen, quit-on-close).
 *   4. Ensure no child processes outlive the app.
 *
 * Everything else (spawning processes, filesystem, Docker) lives in
 * dedicated modules under src/main/.
 */

// Singleton — only one runtime supervisor per app instance.
const services = new ServiceSupervisor()
const envService = new EnvService()
const healthMonitor = new HealthMonitor(services)
let mainWindow: BrowserWindow | null = null
const trayController = new TrayController(services, () => mainWindow)

function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0a0a0b',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      // Security posture: renderer is sandboxed, no Node, talks to us only
      // through the preload script's contextBridge.
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  window.once('ready-to-show', () => window.show())

  window.on('minimize', (event: Event) => {
    if (!getSettings().minimizeToTray) return
    event.preventDefault()
    window.hide()
  })

  window.on('close', (event: Event) => {
    if (shuttingDown) return
    if (!getSettings().closeToTray) return
    event.preventDefault()
    window.hide()
  })

  window.on('closed', () => {
    if (mainWindow === window) mainWindow = null
  })

  window.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    window.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    window.loadFile(join(__dirname, '../renderer/index.html'))
  }

  mainWindow = window
  return window
}

app.whenReady().then(() => {
  // Service IPC must register first because workspace delete cascades into it.
  registerServiceIpc(services)
  registerEnvIpc(envService)
  registerSettingsIpc()
  registerWorkspaceIpc(services)
  healthMonitor.start()
  trayController.start()
  createMainWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
  })
})

app.on('window-all-closed', () => {
  // Keep DevDeck alive in the tray until the user explicitly quits.
})

/**
 * Graceful shutdown: give running services a chance to exit cleanly before
 * the app dies. We use `before-quit` with event.preventDefault() so Electron
 * doesn't tear us down while child processes are still alive.
 */
let shuttingDown = false
app.on('before-quit', async (event) => {
  if (shuttingDown) return
  shuttingDown = true
  event.preventDefault()
  healthMonitor.stop()
  trayController.destroy()
  await services.stopAll()
  app.quit()
})
