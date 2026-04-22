import { PassThrough } from 'node:stream'
import Docker from 'dockerode'
import { ServiceRunner } from '@main/services/ServiceRunner'
import { dockerOptionsFromSettings } from '@main/services/settings'
import type {
  DatabaseService,
  DockerPortMapping,
  DockerService,
  Service,
  ServiceRuntime,
} from '@shared/ipc'

/**
 * Dockerode-backed runner. It reuses containers by name and creates them from
 * the configured image when missing.
 */
export class DockerRunner extends ServiceRunner {
  readonly kind = 'docker' as const

  private docker = new Docker(dockerOptionsFromSettings())
  private readonly containers = new Map<string, Docker.Container>()
  private readonly logStreams = new Map<
    string,
    NodeJS.ReadWriteStream & { destroy?: () => void }
  >()

  async start(service: Service): Promise<ServiceRuntime> {
    if (service.kind !== 'docker' && service.kind !== 'database') {
      throw new Error(`DockerRunner cannot start service kind: ${service.kind}`)
    }

    const current = this.getOrInit(service.id)
    if (current.status === 'running' || current.status === 'starting') return current

    this.setStatus(service.id, 'starting')

    try {
      this.docker = new Docker(dockerOptionsFromSettings())
      const dockerConfig = toDockerConfig(service)
      const container = await this.findOrCreateContainer(service, dockerConfig)
      const before = await container.inspect()

      if (!before.State.Running) {
        await container.start()
      }

      const after = await container.inspect()
      this.containers.set(service.id, container)
      this.attachLogs(service.id, container)

      const runtime: ServiceRuntime = {
        serviceId: service.id,
        status: 'running',
        pid: null,
        containerId: after.Id,
        startedAt: after.State.StartedAt || new Date().toISOString(),
        exitCode: null,
        errorMessage: null,
        health: {
          status: 'unknown',
          checkedAt: null,
          port: dockerConfig.ports?.[0]?.hostPort ?? null,
          message: null,
        },
        dockerStats: null,
      }
      this.runtimes.set(service.id, runtime)
      this.emit('status', runtime)
      this.emitSystemLog(service.id, `container ${dockerConfig.containerName} is running`)
      return runtime
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      this.emitSystemLog(service.id, `docker error: ${message}`)
      return this.setStatus(service.id, 'error', {
        pid: null,
        startedAt: null,
        errorMessage: message,
      })
    }
  }

  async stop(serviceId: string): Promise<ServiceRuntime> {
    const container = this.containers.get(serviceId)
    if (!container) return this.getOrInit(serviceId)

    try {
      const inspected = await container.inspect()
      if (inspected.State.Running) {
        await container.stop({ t: 5 })
      }
      this.closeLogStream(serviceId)
      this.containers.delete(serviceId)
      this.emitSystemLog(serviceId, `container stopped`)
      return this.setStatus(serviceId, 'stopped', {
        pid: null,
        startedAt: null,
        exitCode: inspected.State.ExitCode ?? null,
        errorMessage: null,
        health: {
          status: 'unknown',
          checkedAt: new Date().toISOString(),
          port: null,
          message: 'Container stopped',
        },
        dockerStats: null,
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      this.emitSystemLog(serviceId, `docker stop error: ${message}`)
      return this.setStatus(serviceId, 'error', { errorMessage: message })
    }
  }

  async restart(service: DockerService | DatabaseService): Promise<ServiceRuntime> {
    await this.stop(service.id)
    return this.start(service)
  }

  async stopAll(): Promise<void> {
    await Promise.all([...this.containers.keys()].map((id) => this.stop(id)))
  }

  private async findOrCreateContainer(
    service: DockerService | DatabaseService,
    dockerConfig: DockerService['config'],
  ): Promise<Docker.Container> {
    const existing = this.docker.getContainer(dockerConfig.containerName)
    try {
      await existing.inspect()
      return existing
    } catch (err) {
      if (!isDockerNotFound(err)) throw err
    }

    await this.ensureImage(service, dockerConfig.image)

    return this.docker.createContainer({
      name: dockerConfig.containerName,
      Image: dockerConfig.image,
      Tty: false,
      OpenStdin: false,
      AttachStdout: true,
      AttachStderr: true,
      Env: toContainerEnv(service),
      ExposedPorts: toExposedPorts(dockerConfig.ports),
      HostConfig: {
        PortBindings: toPortBindings(dockerConfig.ports),
      },
      Labels: {
        'devdeck.serviceId': service.id,
        'devdeck.workspaceId': service.workspaceId,
      },
    })
  }

  private async ensureImage(
    service: DockerService | DatabaseService,
    image: string,
  ): Promise<void> {
    try {
      await this.docker.getImage(image).inspect()
      return
    } catch (err) {
      if (!isDockerNotFound(err)) throw err
    }

    this.emitSystemLog(service.id, `pulling image ${image}`)
    const stream = await this.docker.pull(image)
    await new Promise<void>((resolve, reject) => {
      this.docker.modem.followProgress(stream, (error) => {
        if (error) reject(error)
        else resolve()
      })
    })
    this.emitSystemLog(service.id, `image ${image} ready`)
  }

  private async attachLogs(
    serviceId: string,
    container: Docker.Container,
  ): Promise<void> {
    if (this.logStreams.has(serviceId)) return

    try {
      const stream = await container.attach({
        stream: true,
        stdout: true,
        stderr: true,
        logs: true,
      })
      this.logStreams.set(serviceId, stream)

      const stdout = new PassThrough()
      const stderr = new PassThrough()

      stdout.setEncoding('utf-8')
      stderr.setEncoding('utf-8')

      stdout.on('data', (data: string) => {
        this.emitLog({
          serviceId,
          stream: 'stdout',
          data,
          timestamp: new Date().toISOString(),
        })
      })

      stderr.on('data', (data: string) => {
        this.emitLog({
          serviceId,
          stream: 'stderr',
          data,
          timestamp: new Date().toISOString(),
        })
      })

      this.docker.modem.demuxStream(stream, stdout, stderr)
      stream.on('end', () => this.closeLogStream(serviceId))
      stream.on('error', (err) => {
        this.emitSystemLog(serviceId, `docker log stream error: ${err.message}`)
        this.closeLogStream(serviceId)
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      this.emitSystemLog(serviceId, `could not attach container logs: ${message}`)
    }
  }

  private closeLogStream(serviceId: string): void {
    const stream = this.logStreams.get(serviceId)
    if (stream?.destroy) stream.destroy()
    this.logStreams.delete(serviceId)
  }
}

function toPortKey(port: DockerPortMapping): string {
  return `${port.containerPort}/${port.protocol ?? 'tcp'}`
}

export function toDockerConfig(
  service: DockerService | DatabaseService,
): DockerService['config'] {
  if (service.kind === 'docker') return service.config
  return {
    containerName: service.config.containerName,
    image: service.config.image,
    ports: [
      {
        hostPort: service.config.hostPort,
        containerPort: service.config.containerPort,
        protocol: 'tcp',
      },
    ],
  }
}

function toContainerEnv(service: DockerService | DatabaseService): string[] | undefined {
  if (service.kind !== 'database') return undefined
  if (service.config.engine === 'postgres') {
    return [
      'POSTGRES_USER=devdeck',
      'POSTGRES_PASSWORD=devdeck',
      'POSTGRES_DB=devdeck',
    ]
  }
  return undefined
}

function toExposedPorts(
  ports: DockerPortMapping[] | undefined,
): Record<string, Record<string, never>> | undefined {
  if (!ports?.length) return undefined
  return Object.fromEntries(ports.map((port) => [toPortKey(port), {}]))
}

function toPortBindings(
  ports: DockerPortMapping[] | undefined,
): Record<string, Array<{ HostPort: string }>> | undefined {
  if (!ports?.length) return undefined
  return Object.fromEntries(
    ports.map((port) => [toPortKey(port), [{ HostPort: String(port.hostPort) }]]),
  )
}

function isDockerNotFound(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'statusCode' in err &&
    (err as { statusCode?: number }).statusCode === 404
  )
}
