import { useEffect, useState } from 'react'
import { Sidebar } from '@/components/Sidebar'
import { CreateWorkspaceDialog } from '@/components/CreateWorkspaceDialog'
import { Dashboard } from '@/pages/Dashboard'
import { Services } from '@/pages/Services'
import { EnvProfiles } from '@/pages/EnvProfiles'
import { Settings } from '@/pages/Settings'
import { useWorkspaces } from '@/store/workspaces'
import { useServices } from '@/store/services'
import { useEnvProfiles } from '@/store/envProfiles'
import { useSettings } from '@/store/settings'
import { useLogs } from '@/store/logs'
import { ipc } from '@/lib/ipc'

/**
 * A small union of view ids replaces a router for Phase 1. When routing
 * grows (deep links, per-service views), swap in react-router here — the
 * rest of the app is routing-agnostic.
 */
export type View = 'dashboard' | 'services' | 'env' | 'settings'

export function App() {
  const loadWorkspaces = useWorkspaces((s) => s.load)
  const loadServices = useServices((s) => s.load)
  const loadEnvProfiles = useEnvProfiles((s) => s.load)
  const loadSettings = useSettings((s) => s.load)
  const applySettings = useSettings((s) => s.apply)
  const applyActiveWorkspace = useWorkspaces((s) => s.applyActive)
  const applyRuntime = useServices((s) => s.applyRuntime)
  const appendLog = useLogs((s) => s.append)

  const [view, setView] = useState<View>('dashboard')
  const [createOpen, setCreateOpen] = useState(false)

  // Hydrate both stores from disk on mount.
  useEffect(() => {
    loadWorkspaces()
    loadServices()
    loadEnvProfiles()
    loadSettings()
  }, [loadWorkspaces, loadServices, loadEnvProfiles, loadSettings])

  // Subscribe to main→renderer push events exactly once. Returning the
  // composed teardown keeps React's effect cleanup contract happy.
  useEffect(() => {
    const offLog = ipc.events.onServiceLog(appendLog)
    const offStatus = ipc.events.onServiceStatus(applyRuntime)
    const offActiveWorkspace = ipc.events.onWorkspaceActive(({ id }) =>
      applyActiveWorkspace(id),
    )
    const offSettings = ipc.events.onSettingsChanged(applySettings)
    return () => {
      offLog()
      offStatus()
      offActiveWorkspace()
      offSettings()
    }
  }, [appendLog, applyRuntime, applyActiveWorkspace, applySettings])

  return (
    <div className="flex h-screen w-screen overflow-hidden">
      <Sidebar
        view={view}
        onViewChange={setView}
        onCreateClick={() => setCreateOpen(true)}
      />

      <main className="flex-1 overflow-hidden">
        {view === 'dashboard' && (
          <Dashboard onCreateWorkspace={() => setCreateOpen(true)} />
        )}
        {view === 'services' && <Services />}
        {view === 'env' && <EnvProfiles />}
        {view === 'settings' && <Settings />}
      </main>

      <CreateWorkspaceDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />
    </div>
  )
}
