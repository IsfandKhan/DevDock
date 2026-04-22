import { useWorkspaces } from '@/store/workspaces'
import { useEnvProfiles, selectActiveEnvProfileForWorkspace } from '@/store/envProfiles'
import { useServices, selectServicesForWorkspace } from '@/store/services'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/Button'
import type { ServiceStatus } from '@shared/ipc'

interface DashboardProps {
  onCreateWorkspace: () => void
}

/**
 * Dashboard — at-a-glance view of the active workspace:
 *  - metadata (name, color, root path)
 *  - Start All / Stop All controls
 *  - a counts-by-status summary row
 *
 * Detailed controls and logs live on the Services page; the Dashboard
 * is intentionally read-mostly.
 */
export function Dashboard({ onCreateWorkspace }: DashboardProps) {
  const { workspaces, activeId, remove } = useWorkspaces()
  const services = useServices(selectServicesForWorkspace(activeId))
  const activeEnvProfile = useEnvProfiles(selectActiveEnvProfileForWorkspace(activeId))
  const runtimes = useServices((s) => s.runtimes)
  const start = useServices((s) => s.start)
  const stop = useServices((s) => s.stop)

  const active = workspaces.find((w) => w.id === activeId) ?? null

  if (!active) {
    return (
      <EmptyState
        title="No workspace selected"
        description="Create your first workspace to start managing services, env profiles, and logs for a project."
        action={<Button onClick={onCreateWorkspace}>Create a workspace</Button>}
      />
    )
  }

  const counts = summarizeStatuses(services.map((s) => runtimes[s.id]?.status ?? 'stopped'))
  const anyRunning = counts.running > 0 || counts.starting > 0
  const anyStoppedOrErrored = counts.stopped > 0 || counts.error > 0

  const startAll = () =>
    services
      .filter((s) => (runtimes[s.id]?.status ?? 'stopped') !== 'running')
      .forEach((s) => void start(s.id))
  const stopAll = () =>
    services
      .filter((s) => {
        const st = runtimes[s.id]?.status ?? 'stopped'
        return st === 'running' || st === 'starting'
      })
      .forEach((s) => void stop(s.id))

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-border px-6 py-4">
        <div className="flex items-center gap-3">
          <span
            className="h-3 w-3 rounded-full"
            style={{ backgroundColor: active.color }}
          />
          <div>
            <h1 className="text-lg font-semibold">{active.name}</h1>
            <p className="text-xs text-muted-foreground">{active.rootPath}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Env:{' '}
              <span className="font-mono text-foreground">
                {activeEnvProfile?.filePath ?? 'none'}
              </span>
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={startAll}
            disabled={services.length === 0 || !anyStoppedOrErrored}
          >
            Start all
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={stopAll}
            disabled={!anyRunning}
          >
            Stop all
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => remove(active.id)}
            className="text-muted-foreground hover:text-destructive-foreground"
          >
            Delete workspace
          </Button>
        </div>
      </header>

      <div className="flex-1 p-6">
        {services.length === 0 ? (
          <EmptyState
            title="No services yet"
            description="Jump to the Services tab to add your first service — a Docker container, npm script, or database."
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <SummaryCard label="Total" value={services.length} />
            <SummaryCard label="Running" value={counts.running} accent="green" />
            <SummaryCard label="Stopped" value={counts.stopped} />
            <SummaryCard label="Errors" value={counts.error} accent="red" />
          </div>
        )}
      </div>
    </div>
  )
}

function summarizeStatuses(statuses: ServiceStatus[]): Record<ServiceStatus, number> {
  const counts: Record<ServiceStatus, number> = {
    stopped: 0,
    starting: 0,
    running: 0,
    error: 0,
  }
  for (const s of statuses) counts[s] += 1
  return counts
}

function SummaryCard({
  label,
  value,
  accent,
}: {
  label: string
  value: number
  accent?: 'green' | 'red'
}) {
  const accentClass =
    accent === 'green'
      ? 'text-green-500'
      : accent === 'red'
      ? 'text-red-500'
      : 'text-foreground'
  return (
    <div className="rounded-md border border-border bg-background p-4">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${accentClass}`}>
        {value}
      </p>
    </div>
  )
}
