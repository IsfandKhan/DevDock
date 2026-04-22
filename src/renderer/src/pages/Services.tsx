import { useMemo, useState } from 'react'
import { useWorkspaces } from '@/store/workspaces'
import { useServices, selectServicesForWorkspace } from '@/store/services'
import { useLogs } from '@/store/logs'
import { ServiceCard } from '@/components/ServiceCard'
import { LogTerminal } from '@/components/LogTerminal'
import { CreateServiceDialog } from '@/components/CreateServiceDialog'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'

/**
 * Services page layout:
 *
 *   ┌────────────────────────────────────────────────┐
 *   │ Header: workspace name · "+ New service"       │
 *   ├────────────────────────────────────────────────┤
 *   │ Service cards (scrolls)                        │
 *   │  - click a card to select it                   │
 *   ├────────────────────────────────────────────────┤
 *   │ LogTerminal for the selected service (40% h)   │
 *   └────────────────────────────────────────────────┘
 */
export function Services() {
  const workspaces = useWorkspaces((s) => s.workspaces)
  const activeId = useWorkspaces((s) => s.activeId)
  const services = useServices(selectServicesForWorkspace(activeId))
  const runtimes = useServices((s) => s.runtimes)
  const clearLogs = useLogs((s) => s.clear)

  const active = workspaces.find((w) => w.id === activeId) ?? null
  const [createOpen, setCreateOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [logSearch, setLogSearch] = useState('')

  // If the selected service was deleted or we switched workspaces, clear it.
  const selectedService = useMemo(
    () => services.find((s) => s.id === selectedId) ?? services[0] ?? null,
    [services, selectedId],
  )

  if (!active) {
    return (
      <EmptyState
        title="No workspace selected"
        description="Select or create a workspace from the sidebar to manage its services."
      />
    )
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-border px-6 py-4">
        <div>
          <h1 className="text-lg font-semibold">{active.name}</h1>
          <p className="text-xs text-muted-foreground">Services</p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>+ New service</Button>
      </header>

      {services.length === 0 ? (
        <div className="flex-1">
          <EmptyState
            title="No services yet"
            description="Add your first service to start streaming logs and control it from here."
            action={<Button onClick={() => setCreateOpen(true)}>Add service</Button>}
          />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Cards: flexible, scrolls on overflow */}
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <div className="flex flex-col gap-2">
              {services.map((service) => (
                <ServiceCard
                  key={service.id}
                  service={service}
                  runtime={runtimes[service.id]}
                  selected={selectedService?.id === service.id}
                  onSelect={() => setSelectedId(service.id)}
                />
              ))}
            </div>
          </div>

          {/* Log panel: fixed fraction so logs don't push cards off-screen */}
          <div className="flex h-[40%] flex-col border-t border-border">
            <div className="flex items-center justify-between border-b border-border px-4 py-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Logs — {selectedService?.name ?? 'none'}
              </h2>
              <div className="flex items-center gap-2">
                <Input
                  className="h-8 w-48 font-mono text-xs"
                  placeholder="Search logs"
                  value={logSearch}
                  onChange={(event) => setLogSearch(event.target.value)}
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!selectedService}
                  onClick={() => selectedService && clearLogs(selectedService.id)}
                >
                  Clear
                </Button>
              </div>
            </div>
            <div className="min-h-0 flex-1 bg-[#0a0a0b]">
              {selectedService ? (
                <LogTerminal
                  // Key forces a fresh terminal when the selected service
                  // changes — simpler than re-wiring one terminal's state.
                  key={selectedService.id}
                  serviceId={selectedService.id}
                  searchTerm={logSearch}
                />
              ) : null}
            </div>
          </div>
        </div>
      )}

      <CreateServiceDialog
        open={createOpen}
        workspaceId={active.id}
        onClose={() => setCreateOpen(false)}
      />
    </div>
  )
}
