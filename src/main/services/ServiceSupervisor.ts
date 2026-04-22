import { EventEmitter } from 'node:events'
import { DockerRunner } from '@main/services/DockerRunner'
import { NpmRunner } from '@main/services/NpmRunner'
import type {
  Service,
  ServiceKind,
  ServiceLogChunk,
  ServiceRuntime,
} from '@shared/ipc'

interface ServiceSupervisorEvents {
  log: (chunk: ServiceLogChunk) => void
  status: (runtime: ServiceRuntime) => void
}

export class ServiceSupervisor extends EventEmitter {
  private readonly runners = {
    npm: new NpmRunner(),
    docker: new DockerRunner(),
    database: new DockerRunner(),
  } satisfies Record<ServiceKind, NpmRunner | DockerRunner>

  private readonly serviceKinds = new Map<string, ServiceKind>()

  constructor() {
    super()

    for (const runner of new Set(Object.values(this.runners))) {
      runner.on('log', (chunk) => this.emit('log', chunk))
      runner.on('status', (runtime) => this.emit('status', runtime))
    }
  }

  override on<E extends keyof ServiceSupervisorEvents>(
    event: E,
    listener: ServiceSupervisorEvents[E],
  ): this {
    return super.on(event, listener)
  }

  override emit<E extends keyof ServiceSupervisorEvents>(
    event: E,
    ...args: Parameters<ServiceSupervisorEvents[E]>
  ): boolean {
    return super.emit(event, ...args)
  }

  listRuntimes(): ServiceRuntime[] {
    return Object.values(this.runners).flatMap((runner) => runner.listRuntimes())
  }

  patchRuntime(service: Service, patch: Partial<ServiceRuntime>): ServiceRuntime {
    this.serviceKinds.set(service.id, service.kind)
    return this.runners[service.kind].patchRuntime(service.id, patch)
  }

  start(service: Service, workspaceRoot: string): Promise<ServiceRuntime> | ServiceRuntime {
    this.serviceKinds.set(service.id, service.kind)
    return this.runners[service.kind].start(service, workspaceRoot)
  }

  async stop(serviceId: string): Promise<ServiceRuntime> {
    const kind = this.serviceKinds.get(serviceId)
    if (kind) return this.runners[kind].stop(serviceId)

    const runtimes = await Promise.all(
      Object.values(this.runners).map((runner) => runner.stop(serviceId)),
    )
    return (
      runtimes.find((runtime) => runtime.status !== 'stopped') ??
      runtimes[0] ?? {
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
    )
  }

  restart(service: Service, workspaceRoot: string): Promise<ServiceRuntime> {
    this.serviceKinds.set(service.id, service.kind)
    if (service.kind === 'npm') {
      return this.runners.npm.restart(service, workspaceRoot)
    }
    return this.runners[service.kind].restart(service)
  }

  async stopAll(): Promise<void> {
    await Promise.all([...new Set(Object.values(this.runners))].map((runner) => runner.stopAll()))
  }
}
