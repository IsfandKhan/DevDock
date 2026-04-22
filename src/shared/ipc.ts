/**
 * IPC contract between the Electron main and renderer processes.
 *
 * This file is the single source of truth for:
 *   - request/response channels       (IpcChannel + IpcContract)
 *   - main→renderer push events       (IpcEvent  + IpcEventPayload)
 *   - all shared domain types
 *
 * Both main-side handlers and the renderer-side wrapper import from here,
 * so the TypeScript compiler enforces the contract on both ends.
 */

// ─── Workspace domain ────────────────────────────────────────────────────────

/** Hex color code used to tag a workspace in the sidebar. */
export type ColorTag = string

export interface Workspace {
  id: string
  name: string
  /** Absolute path to the project root on disk. */
  rootPath: string
  color: ColorTag
  /** ISO timestamp — set when the workspace is created. */
  createdAt: string
}

export type WorkspaceCreateInput = Pick<Workspace, 'name' | 'rootPath' | 'color'>
export type WorkspaceUpdateInput = Partial<WorkspaceCreateInput>

// ─── Env profile domain ─────────────────────────────────────────────────────

export interface EnvProfile {
  id: string
  workspaceId: string
  /** Human label ("Local", "Staging", "Preview"). */
  name: string
  /** Env file path relative to workspace root, e.g. ".env.local". */
  filePath: string
  /** True when this profile has been copied to workspace .env. */
  active: boolean
  createdAt: string
  activatedAt: string | null
}

export type EnvProfileCreateInput = Pick<
  EnvProfile,
  'workspaceId' | 'name' | 'filePath'
>
export type EnvProfileUpdateInput = Partial<Pick<EnvProfile, 'name' | 'filePath'>>

// ─── Settings domain ────────────────────────────────────────────────────────

export type EnvActivationMode = 'copy' | 'symlink'
export type LogVerbosity = 'normal' | 'verbose'

export interface AppSettings {
  dockerSocketPath: string
  healthIntervalSeconds: number
  logVerbosity: LogVerbosity
  minimizeToTray: boolean
  closeToTray: boolean
  envActivationMode: EnvActivationMode
}

export type AppSettingsUpdateInput = Partial<AppSettings>

// ─── Service domain ──────────────────────────────────────────────────────────

/** Service execution backends supported by the main-process supervisor. */
export type ServiceKind = 'npm' | 'docker' | 'database'

/** Runtime lifecycle states, modeled as a single linear state machine. */
export type ServiceStatus = 'stopped' | 'starting' | 'running' | 'error'

/** Configuration for an npm/Node service — what to run and where. */
export interface NpmServiceConfig {
  /**
   * Full shell command (e.g. "npm run dev", "pnpm exec vite").
   * Executed with `shell: true` — acceptable because the user authors
   * their own commands, but worth noting during security review.
   */
  command: string
  /**
   * Working directory relative to the workspace root. Defaults to the
   * workspace root itself when empty. We resolve to absolute in main.
   */
  cwd?: string
  /** Optional localhost port used by the Phase 5 health monitor. */
  healthPort?: number
}

export interface DockerPortMapping {
  /** Container port, e.g. 5432. */
  containerPort: number
  /** Host port exposed on localhost, e.g. 15432. */
  hostPort: number
  /** Docker protocol. Defaults to tcp. */
  protocol?: 'tcp' | 'udp'
}

/** Configuration for a Docker-backed service. */
export interface DockerServiceConfig {
  /** Stable container name to create or reuse. */
  containerName: string
  /** Image to create the container from if it does not exist. */
  image: string
  /** Optional host/container port bindings. */
  ports?: DockerPortMapping[]
}

export type DatabaseEngine = 'postgres' | 'mongo'

/** Database services are Docker-backed presets with database-specific labels. */
export interface DatabaseServiceConfig {
  engine: DatabaseEngine
  containerName: string
  image: string
  hostPort: number
  containerPort: number
}

export type ServiceHealthStatus = 'unknown' | 'healthy' | 'unhealthy'

export interface ServiceHealth {
  status: ServiceHealthStatus
  checkedAt: string | null
  port: number | null
  message: string | null
}

export interface DockerResourceStats {
  cpuPercent: number | null
  memoryUsageBytes: number | null
  memoryLimitBytes: number | null
}

export interface BaseService {
  id: string
  workspaceId: string
  /** Short human label ("web", "api", "worker"). */
  name: string
  kind: ServiceKind
  createdAt: string
}

export interface NpmService extends BaseService {
  kind: 'npm'
  config: NpmServiceConfig
}

export interface DockerService extends BaseService {
  kind: 'docker'
  config: DockerServiceConfig
}

export interface DatabaseService extends BaseService {
  kind: 'database'
  config: DatabaseServiceConfig
}

export type Service = NpmService | DockerService | DatabaseService

export type NpmServiceCreateInput = {
  workspaceId: string
  name: string
  kind: 'npm'
  config: NpmServiceConfig
}

export type DockerServiceCreateInput = {
  workspaceId: string
  name: string
  kind: 'docker'
  config: DockerServiceConfig
}

export type DatabaseServiceCreateInput = {
  workspaceId: string
  name: string
  kind: 'database'
  config: DatabaseServiceConfig
}

export type ServiceCreateInput =
  | NpmServiceCreateInput
  | DockerServiceCreateInput
  | DatabaseServiceCreateInput

/**
 * Live runtime state for a service. Only meaningful in the main process
 * — the renderer receives snapshots via the status event and on-demand
 * list calls.
 */
export interface ServiceRuntime {
  serviceId: string
  status: ServiceStatus
  pid: number | null
  /** Docker container id when the service is Docker-backed. */
  containerId?: string | null
  /** ISO timestamp when the current run started, null if not running. */
  startedAt: string | null
  /** Present after a run ends. */
  exitCode: number | null
  /** Populated when status === 'error'. */
  errorMessage: string | null
  /** Port-level health check result, separate from lifecycle status. */
  health: ServiceHealth
  /** Docker CPU/memory stats when available. */
  dockerStats?: DockerResourceStats | null
}

/** Which of the child process's streams a log chunk came from. */
export type ServiceLogStream = 'stdout' | 'stderr' | 'system'

export interface ServiceLogChunk {
  serviceId: string
  stream: ServiceLogStream
  /** Raw text — may contain ANSI escape codes from the underlying tool. */
  data: string
  /** ISO timestamp when main received the chunk. */
  timestamp: string
}

// ─── Channel names (request/response) ────────────────────────────────────────

export const IpcChannel = {
  // Workspaces
  WorkspaceList: 'workspace:list',
  WorkspaceCreate: 'workspace:create',
  WorkspaceUpdate: 'workspace:update',
  WorkspaceDelete: 'workspace:delete',
  WorkspaceActive: 'workspace:active',
  WorkspaceSetActive: 'workspace:set-active',

  // Env profiles
  EnvProfileList: 'env-profile:list',
  EnvProfileCreate: 'env-profile:create',
  EnvProfileUpdate: 'env-profile:update',
  EnvProfileDelete: 'env-profile:delete',
  EnvProfileActivate: 'env-profile:activate',

  // Settings
  SettingsGet: 'settings:get',
  SettingsUpdate: 'settings:update',

  // Services
  ServiceList: 'service:list',
  ServiceCreate: 'service:create',
  ServiceDelete: 'service:delete',
  ServiceStart: 'service:start',
  ServiceStop: 'service:stop',
  ServiceRestart: 'service:restart',
  ServiceRuntimes: 'service:runtimes',
} as const

export type IpcChannel = (typeof IpcChannel)[keyof typeof IpcChannel]

// ─── Event names (main → renderer push) ──────────────────────────────────────

export const IpcEvent = {
  ServiceLog: 'service:log',
  ServiceStatus: 'service:status-changed',
  WorkspaceActive: 'workspace:active-changed',
  SettingsChanged: 'settings:changed',
} as const

export type IpcEvent = (typeof IpcEvent)[keyof typeof IpcEvent]

// ─── Request / response shapes ───────────────────────────────────────────────

export interface IpcContract {
  // Workspaces
  [IpcChannel.WorkspaceList]: { request: void; response: Workspace[] }
  [IpcChannel.WorkspaceCreate]: {
    request: WorkspaceCreateInput
    response: Workspace
  }
  [IpcChannel.WorkspaceUpdate]: {
    request: { id: string; patch: WorkspaceUpdateInput }
    response: Workspace
  }
  [IpcChannel.WorkspaceDelete]: {
    request: { id: string }
    response: { id: string }
  }
  [IpcChannel.WorkspaceActive]: {
    request: void
    response: { id: string | null }
  }
  [IpcChannel.WorkspaceSetActive]: {
    request: { id: string | null }
    response: { id: string | null }
  }

  // Env profiles
  [IpcChannel.EnvProfileList]: { request: void; response: EnvProfile[] }
  [IpcChannel.EnvProfileCreate]: {
    request: EnvProfileCreateInput
    response: EnvProfile
  }
  [IpcChannel.EnvProfileUpdate]: {
    request: { id: string; patch: EnvProfileUpdateInput }
    response: EnvProfile
  }
  [IpcChannel.EnvProfileDelete]: {
    request: { id: string }
    response: { id: string }
  }
  [IpcChannel.EnvProfileActivate]: {
    request: { id: string }
    response: EnvProfile
  }

  // Settings
  [IpcChannel.SettingsGet]: {
    request: void
    response: AppSettings
  }
  [IpcChannel.SettingsUpdate]: {
    request: AppSettingsUpdateInput
    response: AppSettings
  }

  // Services
  [IpcChannel.ServiceList]: { request: void; response: Service[] }
  [IpcChannel.ServiceCreate]: {
    request: ServiceCreateInput
    response: Service
  }
  [IpcChannel.ServiceDelete]: {
    request: { id: string }
    response: { id: string }
  }
  [IpcChannel.ServiceStart]: {
    request: { id: string }
    response: ServiceRuntime
  }
  [IpcChannel.ServiceStop]: {
    request: { id: string }
    response: ServiceRuntime
  }
  [IpcChannel.ServiceRestart]: {
    request: { id: string }
    response: ServiceRuntime
  }
  [IpcChannel.ServiceRuntimes]: {
    request: void
    response: ServiceRuntime[]
  }
}

// ─── Event payload shapes ────────────────────────────────────────────────────

export interface IpcEventPayload {
  [IpcEvent.ServiceLog]: ServiceLogChunk
  [IpcEvent.ServiceStatus]: ServiceRuntime
  [IpcEvent.WorkspaceActive]: { id: string | null }
  [IpcEvent.SettingsChanged]: AppSettings
}
