import { EventEmitter } from 'node:events'
import { LogBuffer } from '@main/services/LogBuffer'
import type {
  Service,
  ServiceKind,
  ServiceLogChunk,
  ServiceRuntime,
  ServiceStatus,
} from '@shared/ipc'

export interface ServiceRunnerEvents {
  log: (chunk: ServiceLogChunk) => void
  status: (runtime: ServiceRuntime) => void
}

export abstract class ServiceRunner extends EventEmitter {
  abstract readonly kind: ServiceKind

  protected readonly runtimes = new Map<string, ServiceRuntime>()
  protected readonly logs = new LogBuffer()

  override on<E extends keyof ServiceRunnerEvents>(
    event: E,
    listener: ServiceRunnerEvents[E],
  ): this {
    return super.on(event, listener)
  }

  override emit<E extends keyof ServiceRunnerEvents>(
    event: E,
    ...args: Parameters<ServiceRunnerEvents[E]>
  ): boolean {
    return super.emit(event, ...args)
  }

  listRuntimes(): ServiceRuntime[] {
    return [...this.runtimes.values()]
  }

  getLogs(serviceId: string): ServiceLogChunk[] {
    return this.logs.snapshot(serviceId)
  }

  patchRuntime(serviceId: string, patch: Partial<ServiceRuntime>): ServiceRuntime {
    const current = this.getOrInit(serviceId)
    const next: ServiceRuntime = { ...current, ...patch }
    this.runtimes.set(serviceId, next)
    this.emit('status', next)
    return next
  }

  abstract start(service: Service, workspaceRoot: string): Promise<ServiceRuntime> | ServiceRuntime

  abstract stop(serviceId: string): Promise<ServiceRuntime>

  async restart(service: Service, workspaceRoot: string): Promise<ServiceRuntime> {
    await this.stop(service.id)
    return this.start(service, workspaceRoot)
  }

  abstract stopAll(): Promise<void>

  protected emitLog(chunk: ServiceLogChunk): void {
    this.logs.append(chunk)
    this.emit('log', chunk)
  }

  protected emitSystemLog(serviceId: string, message: string): void {
    this.emitLog({
      serviceId,
      stream: 'system',
      data: `[devdeck] ${message}\n`,
      timestamp: new Date().toISOString(),
    })
  }

  protected setStatus(
    serviceId: string,
    status: ServiceStatus,
    patch: Partial<ServiceRuntime> = {},
  ): ServiceRuntime {
    const current = this.getOrInit(serviceId)
    const next: ServiceRuntime = { ...current, ...patch, status }
    this.runtimes.set(serviceId, next)
    this.emit('status', next)
    return next
  }

  protected getOrInit(serviceId: string): ServiceRuntime {
    const existing = this.runtimes.get(serviceId)
    if (existing) return existing
    const initial: ServiceRuntime = {
      serviceId,
      status: 'stopped',
      pid: null,
      containerId: null,
      startedAt: null,
      exitCode: null,
      errorMessage: null,
      health: {
        status: 'unknown',
        checkedAt: null,
        port: null,
        message: null,
      },
      dockerStats: null,
    }
    this.runtimes.set(serviceId, initial)
    return initial
  }
}
