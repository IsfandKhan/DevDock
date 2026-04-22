import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import {
  IpcChannel,
  IpcEvent,
  type IpcContract,
  type IpcEventPayload,
} from '@shared/ipc'

/**
 * Preload script — runs in an isolated world between main and renderer.
 *
 * This is the only place where the renderer can "see" ipcRenderer. We expose
 * a narrow, typed surface on `window.devdeck`:
 *
 *   devdeck.workspaces.{list,create,update,delete}
 *   devdeck.envProfiles.{list,create,update,delete,activate}
 *   devdeck.settings.{get,update}
 *   devdeck.services  .{list,create,delete,start,stop,restart,runtimes}
 *   devdeck.events    .{onServiceLog,onServiceStatus}  ← returns unsubscribe
 *
 * The events API deliberately returns a cleanup function (not an emitter
 * handle) so callers can do `useEffect(() => devdeck.events.onX(...), [])`
 * without a second thought.
 */

type Invoker = <C extends IpcChannel>(
  channel: C,
  payload: IpcContract[C]['request'],
) => Promise<IpcContract[C]['response']>

const invoke: Invoker = (channel, payload) =>
  ipcRenderer.invoke(channel, payload)

/** Subscribe to a main→renderer push event. Returns an unsubscribe fn. */
function subscribe<E extends IpcEvent>(
  event: E,
  callback: (payload: IpcEventPayload[E]) => void,
): () => void {
  const listener = (_: IpcRendererEvent, payload: IpcEventPayload[E]) =>
    callback(payload)
  ipcRenderer.on(event, listener)
  return () => {
    ipcRenderer.off(event, listener)
  }
}

const devdeck = {
  workspaces: {
    list: () => invoke(IpcChannel.WorkspaceList, undefined as never),
    create: (input: IpcContract[typeof IpcChannel.WorkspaceCreate]['request']) =>
      invoke(IpcChannel.WorkspaceCreate, input),
    update: (input: IpcContract[typeof IpcChannel.WorkspaceUpdate]['request']) =>
      invoke(IpcChannel.WorkspaceUpdate, input),
    delete: (input: IpcContract[typeof IpcChannel.WorkspaceDelete]['request']) =>
      invoke(IpcChannel.WorkspaceDelete, input),
    active: () => invoke(IpcChannel.WorkspaceActive, undefined as never),
    setActive: (input: IpcContract[typeof IpcChannel.WorkspaceSetActive]['request']) =>
      invoke(IpcChannel.WorkspaceSetActive, input),
  },
  envProfiles: {
    list: () => invoke(IpcChannel.EnvProfileList, undefined as never),
    create: (input: IpcContract[typeof IpcChannel.EnvProfileCreate]['request']) =>
      invoke(IpcChannel.EnvProfileCreate, input),
    update: (input: IpcContract[typeof IpcChannel.EnvProfileUpdate]['request']) =>
      invoke(IpcChannel.EnvProfileUpdate, input),
    delete: (input: IpcContract[typeof IpcChannel.EnvProfileDelete]['request']) =>
      invoke(IpcChannel.EnvProfileDelete, input),
    activate: (input: IpcContract[typeof IpcChannel.EnvProfileActivate]['request']) =>
      invoke(IpcChannel.EnvProfileActivate, input),
  },
  settings: {
    get: () => invoke(IpcChannel.SettingsGet, undefined as never),
    update: (input: IpcContract[typeof IpcChannel.SettingsUpdate]['request']) =>
      invoke(IpcChannel.SettingsUpdate, input),
  },
  services: {
    list: () => invoke(IpcChannel.ServiceList, undefined as never),
    create: (input: IpcContract[typeof IpcChannel.ServiceCreate]['request']) =>
      invoke(IpcChannel.ServiceCreate, input),
    delete: (input: IpcContract[typeof IpcChannel.ServiceDelete]['request']) =>
      invoke(IpcChannel.ServiceDelete, input),
    start: (input: IpcContract[typeof IpcChannel.ServiceStart]['request']) =>
      invoke(IpcChannel.ServiceStart, input),
    stop: (input: IpcContract[typeof IpcChannel.ServiceStop]['request']) =>
      invoke(IpcChannel.ServiceStop, input),
    restart: (input: IpcContract[typeof IpcChannel.ServiceRestart]['request']) =>
      invoke(IpcChannel.ServiceRestart, input),
    runtimes: () => invoke(IpcChannel.ServiceRuntimes, undefined as never),
  },
  events: {
    onServiceLog: (cb: (payload: IpcEventPayload[typeof IpcEvent.ServiceLog]) => void) =>
      subscribe(IpcEvent.ServiceLog, cb),
    onServiceStatus: (cb: (payload: IpcEventPayload[typeof IpcEvent.ServiceStatus]) => void) =>
      subscribe(IpcEvent.ServiceStatus, cb),
    onWorkspaceActive: (cb: (payload: IpcEventPayload[typeof IpcEvent.WorkspaceActive]) => void) =>
      subscribe(IpcEvent.WorkspaceActive, cb),
    onSettingsChanged: (cb: (payload: IpcEventPayload[typeof IpcEvent.SettingsChanged]) => void) =>
      subscribe(IpcEvent.SettingsChanged, cb),
  },
}

export type DevDeckApi = typeof devdeck

contextBridge.exposeInMainWorld('devdeck', devdeck)
