import { ipcMain, webContents } from 'electron'
import { getSettings, updateSettings } from '@main/services/settings'
import { IpcChannel, IpcEvent, type AppSettings, type AppSettingsUpdateInput } from '@shared/ipc'

export function registerSettingsIpc(): void {
  ipcMain.handle(IpcChannel.SettingsGet, (): AppSettings => getSettings())

  ipcMain.handle(
    IpcChannel.SettingsUpdate,
    (_event, patch: AppSettingsUpdateInput): AppSettings => {
      const settings = updateSettings(patch)
      for (const wc of webContents.getAllWebContents()) {
        wc.send(IpcEvent.SettingsChanged, settings)
      }
      return settings
    },
  )
}
