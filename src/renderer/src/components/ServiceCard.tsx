import { Button } from '@/components/ui/Button'
import { useServices } from '@/store/services'
import { cn } from '@/lib/utils'
import type {
  Service,
  ServiceHealthStatus,
  ServiceRuntime,
  ServiceStatus,
} from '@shared/ipc'

interface ServiceCardProps {
  service: Service
  runtime: ServiceRuntime | undefined
  selected: boolean
  onSelect: () => void
}

/**
 * A compact card for a single service.
 *
 * Left: name, command, status pill.
 * Right: start/stop/restart controls + delete.
 * Clicking the body selects the service so its logs show in the log panel.
 */
export function ServiceCard({ service, runtime, selected, onSelect }: ServiceCardProps) {
  const { start, stop, restart, remove } = useServices()
  const status: ServiceStatus = runtime?.status ?? 'stopped'
  const isRunning = status === 'running' || status === 'starting'

  return (
    <div
      onClick={onSelect}
      className={cn(
        'flex cursor-pointer items-center justify-between gap-4 rounded-md border border-border bg-background p-4 transition-colors',
        selected ? 'border-ring' : 'hover:border-muted-foreground/40',
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <StatusPill status={status} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-sm font-semibold">{service.name}</h3>
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
              {service.kind}
            </span>
          </div>
          <p className="truncate font-mono text-xs text-muted-foreground">
            {describeService(service)}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <HealthPill runtime={runtime} />
            {(service.kind === 'docker' || service.kind === 'database') &&
            runtime?.dockerStats ? (
              <DockerStats runtime={runtime} />
            ) : null}
          </div>
          {runtime?.errorMessage ? (
            <p className="mt-1 truncate text-xs text-destructive-foreground">
              {runtime.errorMessage}
            </p>
          ) : null}
        </div>
      </div>

      <div
        className="flex items-center gap-1"
        // Buttons shouldn't bubble up and steal the click-to-select.
        onClick={(e) => e.stopPropagation()}
      >
        {isRunning ? (
          <Button size="sm" variant="outline" onClick={() => stop(service.id)}>
            Stop
          </Button>
        ) : (
          <Button size="sm" onClick={() => start(service.id)}>
            Start
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => restart(service.id)}
          disabled={!isRunning}
        >
          Restart
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => remove(service.id)}
          className="text-muted-foreground hover:text-destructive-foreground"
        >
          Delete
        </Button>
      </div>
    </div>
  )
}

function describeService(service: Service): string {
  if (service.kind === 'npm') {
    const cwd = service.config.cwd ? ` · ${service.config.cwd}` : ''
    const port = service.config.healthPort ? ` · health:${service.config.healthPort}` : ''
    return `${service.config.command}${cwd}${port}`
  }

  if (service.kind === 'database') {
    return `${service.config.engine} · ${service.config.image} · ${service.config.hostPort}:${service.config.containerPort}`
  }

  const ports = service.config.ports?.length
    ? ` · ${service.config.ports
        .map((port) => `${port.hostPort}:${port.containerPort}`)
        .join(', ')}`
    : ''
  return `${service.config.image} · ${service.config.containerName}${ports}`
}

function HealthPill({ runtime }: { runtime: ServiceRuntime | undefined }) {
  const health = runtime?.health ?? {
    status: 'unknown' as const,
    checkedAt: null,
    port: null,
    message: null,
  }
  const config: Record<ServiceHealthStatus, { dot: string; text: string; label: string }> = {
    unknown: {
      dot: 'bg-muted-foreground',
      text: 'text-muted-foreground',
      label: health.port ? `Health pending :${health.port}` : 'Health unknown',
    },
    healthy: {
      dot: 'bg-green-500',
      text: 'text-green-500',
      label: health.port ? `Healthy :${health.port}` : 'Healthy',
    },
    unhealthy: {
      dot: 'bg-red-500',
      text: 'text-red-500',
      label: health.port ? `Unhealthy :${health.port}` : 'Unhealthy',
    },
  }
  const { dot, text, label } = config[health.status]
  return (
    <span
      title={health.message ?? undefined}
      className={cn('inline-flex items-center gap-1.5 text-[11px] font-medium', text)}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', dot)} />
      {label}
    </span>
  )
}

function DockerStats({ runtime }: { runtime: ServiceRuntime }) {
  const stats = runtime.dockerStats
  if (!stats) return null

  const cpu =
    stats.cpuPercent === null ? 'CPU --' : `CPU ${stats.cpuPercent.toFixed(1)}%`
  const memory =
    stats.memoryUsageBytes === null
      ? 'Mem --'
      : `Mem ${formatBytes(stats.memoryUsageBytes)}`

  return (
    <span className="font-mono text-[11px] text-muted-foreground">
      {cpu} · {memory}
    </span>
  )
}

function formatBytes(value: number): string {
  if (value < 1024) return `${value} B`
  const units = ['KB', 'MB', 'GB']
  let current = value / 1024
  let index = 0
  while (current >= 1024 && index < units.length - 1) {
    current /= 1024
    index += 1
  }
  return `${current.toFixed(current >= 10 ? 0 : 1)} ${units[index]}`
}

function StatusPill({ status }: { status: ServiceStatus }) {
  const config: Record<ServiceStatus, { dot: string; label: string; text: string }> = {
    stopped: { dot: 'bg-muted-foreground', label: 'Stopped', text: 'text-muted-foreground' },
    starting: { dot: 'bg-yellow-500 animate-pulse', label: 'Starting', text: 'text-yellow-500' },
    running: { dot: 'bg-green-500', label: 'Running', text: 'text-green-500' },
    error: { dot: 'bg-red-500', label: 'Error', text: 'text-red-500' },
  }
  const { dot, label, text } = config[status]
  return (
    <div className="flex items-center gap-2">
      <span className={cn('h-2 w-2 shrink-0 rounded-full', dot)} />
      <span className={cn('text-xs font-medium', text)}>{label}</span>
    </div>
  )
}
