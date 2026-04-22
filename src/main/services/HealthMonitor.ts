import { Socket } from 'node:net'
import Docker from 'dockerode'
import { store } from '@main/store'
import { ServiceSupervisor } from '@main/services/ServiceSupervisor'
import { dockerOptionsFromSettings, getSettings } from '@main/services/settings'
import type {
  DockerResourceStats,
  DockerService,
  Service,
  ServiceHealth,
} from '@shared/ipc'

const PORT_TIMEOUT_MS = 1_500

export class HealthMonitor {
  private docker = new Docker(dockerOptionsFromSettings())
  private timer: NodeJS.Timeout | null = null
  private running = false

  constructor(private readonly supervisor: ServiceSupervisor) {
    store.onDidChange('settings', () => this.restart())
  }

  start(): void {
    if (this.timer) return
    this.docker = new Docker(dockerOptionsFromSettings())
    this.timer = setInterval(
      () => void this.checkAll(),
      getSettings().healthIntervalSeconds * 1000,
    )
    void this.checkAll()
  }

  stop(): void {
    if (!this.timer) return
    clearInterval(this.timer)
    this.timer = null
  }

  private restart(): void {
    const wasRunning = this.timer !== null
    this.stop()
    this.docker = new Docker(dockerOptionsFromSettings())
    if (wasRunning) this.start()
  }

  private async checkAll(): Promise<void> {
    if (this.running) return
    this.running = true
    try {
      const services = store.get('services')
      await Promise.all(services.map((service) => this.checkService(service)))
    } finally {
      this.running = false
    }
  }

  private async checkService(service: Service): Promise<void> {
    const runtime = this.supervisor
      .listRuntimes()
      .find((candidate) => candidate.serviceId === service.id)

    if (!runtime || runtime.status !== 'running') {
      this.supervisor.patchRuntime(service, {
        health: {
          status: 'unknown',
          checkedAt: new Date().toISOString(),
          port: getHealthPort(service),
          message: 'Service is not running',
        },
        dockerStats: service.kind === 'docker' || service.kind === 'database' ? null : undefined,
      })
      return
    }

    const [health, dockerStats] = await Promise.all([
      checkPortHealth(getHealthPort(service)),
      service.kind === 'docker' || service.kind === 'database'
        ? this.readDockerStats(service)
        : Promise.resolve(null),
    ])

    this.supervisor.patchRuntime(service, {
      health,
      dockerStats,
    })
  }

  private async readDockerStats(
    service: DockerService | Extract<Service, { kind: 'database' }>,
  ): Promise<DockerResourceStats | null> {
    try {
      const stats = await this.docker
        .getContainer(service.config.containerName)
        .stats({ stream: false, 'one-shot': true })

      return {
        cpuPercent: calculateCpuPercent(stats),
        memoryUsageBytes: stats.memory_stats?.usage ?? null,
        memoryLimitBytes: stats.memory_stats?.limit ?? null,
      }
    } catch {
      return null
    }
  }
}

function getHealthPort(service: Service): number | null {
  if (service.kind === 'npm') return service.config.healthPort ?? null
  if (service.kind === 'database') return service.config.hostPort
  return service.config.ports?.[0]?.hostPort ?? null
}

async function checkPortHealth(port: number | null): Promise<ServiceHealth> {
  if (!port) {
    return {
      status: 'unknown',
      checkedAt: new Date().toISOString(),
      port: null,
      message: 'No health port configured',
    }
  }

  const ok = await pingPort(port)
  return {
    status: ok ? 'healthy' : 'unhealthy',
    checkedAt: new Date().toISOString(),
    port,
    message: ok ? `localhost:${port} is reachable` : `localhost:${port} did not respond`,
  }
}

function pingPort(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new Socket()
    let settled = false

    const finish = (ok: boolean) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(ok)
    }

    socket.setTimeout(PORT_TIMEOUT_MS)
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
    socket.connect(port, '127.0.0.1')
  })
}

export function calculateCpuPercent(stats: Docker.ContainerStats): number | null {
  const cpuDelta =
    stats.cpu_stats.cpu_usage.total_usage -
    stats.precpu_stats.cpu_usage.total_usage
  const systemDelta =
    stats.cpu_stats.system_cpu_usage - stats.precpu_stats.system_cpu_usage

  if (cpuDelta <= 0 || systemDelta <= 0) return null

  const onlineCpus =
    stats.cpu_stats.online_cpus || stats.cpu_stats.cpu_usage.percpu_usage?.length || 1
  return Number(((cpuDelta / systemDelta) * onlineCpus * 100).toFixed(2))
}
