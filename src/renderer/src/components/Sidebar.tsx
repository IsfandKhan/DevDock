import { useWorkspaces } from '@/store/workspaces'
import { useEnvProfiles } from '@/store/envProfiles'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'
import type { View } from '@/App'
// Note: `View` is imported as a type only, so this doesn't create a runtime
// cycle between App.tsx and Sidebar.tsx.

interface SidebarProps {
  view: View
  onViewChange: (view: View) => void
  onCreateClick: () => void
}

const NAV: Array<{ id: View; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'services', label: 'Services' },
  { id: 'env', label: 'Env Profiles' },
  { id: 'settings', label: 'Settings' },
]

/**
 * Sidebar houses two concerns: the workspace picker (top) and in-workspace
 * navigation (bottom). Both are state-driven — no routing library for Phase 1
 * because we only have a handful of views and the cost of a router isn't
 * justified yet.
 */
export function Sidebar({ view, onViewChange, onCreateClick }: SidebarProps) {
  const { workspaces, activeId, setActive } = useWorkspaces()
  const envProfiles = useEnvProfiles((s) => s.profiles)

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-border bg-background">
      <div className="drag-region flex h-11 items-center border-b border-border pl-[156px] pr-4">
        <span className="text-sm font-semibold tracking-tight">DevDeck</span>
      </div>

      <div className="flex flex-col gap-2 p-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Workspaces
          </span>
          <button
            onClick={onCreateClick}
            aria-label="Create workspace"
            className="no-drag text-muted-foreground transition-colors hover:text-foreground"
          >
            <PlusIcon />
          </button>
        </div>

        <nav className="flex flex-col gap-1">
          {workspaces.length === 0 ? (
            <p className="px-2 py-2 text-xs text-muted-foreground">
              No workspaces yet.
            </p>
          ) : (
            workspaces.map((w) => {
              const activeProfile = envProfiles.find(
                (profile) => profile.workspaceId === w.id && profile.active,
              )
              return (
                <button
                  key={w.id}
                  onClick={() => setActive(w.id)}
                  className={cn(
                    'no-drag group flex flex-col gap-1 rounded-md px-2 py-1.5 text-left text-sm transition-colors',
                    w.id === activeId
                      ? 'bg-muted text-foreground'
                      : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: w.color }}
                    />
                    <span className="truncate">{w.name}</span>
                  </span>
                  {activeProfile ? (
                    <span className="ml-4 max-w-[11rem] truncate rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                      {activeProfile.filePath}
                    </span>
                  ) : null}
                </button>
              )
            })
          )}
        </nav>
      </div>

      <div className="mt-2 border-t border-border p-3">
        <nav className="flex flex-col gap-1">
          {NAV.map((item) => (
            <Button
              key={item.id}
              variant={item.id === view ? 'secondary' : 'ghost'}
              size="sm"
              className="no-drag justify-start"
              onClick={() => onViewChange(item.id)}
            >
              {item.label}
            </Button>
          ))}
        </nav>
      </div>

      <div className="mt-auto border-t border-border p-3">
        <Button
          variant="outline"
          size="sm"
          className="no-drag w-full"
          onClick={onCreateClick}
        >
          New workspace
        </Button>
      </div>
    </aside>
  )
}

function PlusIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}
