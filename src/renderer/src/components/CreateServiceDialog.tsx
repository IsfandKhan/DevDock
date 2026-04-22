import { useState, type FormEvent } from 'react'
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { useServices } from '@/store/services'
import { cn } from '@/lib/utils'
import type { DatabaseEngine, ServiceKind } from '@shared/ipc'

interface CreateServiceDialogProps {
  open: boolean
  workspaceId: string
  onClose: () => void
}

export function CreateServiceDialog({
  open,
  workspaceId,
  onClose,
}: CreateServiceDialogProps) {
  const create = useServices((s) => s.create)

  const [kind, setKind] = useState<ServiceKind>('npm')
  const [name, setName] = useState('')
  const [command, setCommand] = useState('')
  const [cwd, setCwd] = useState('')
  const [healthPort, setHealthPort] = useState('')
  const [containerName, setContainerName] = useState('')
  const [image, setImage] = useState('')
  const [ports, setPorts] = useState('')
  const [databaseEngine, setDatabaseEngine] = useState<DatabaseEngine>('postgres')
  const [databaseHostPort, setDatabaseHostPort] = useState('15432')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reset = () => {
    setKind('npm')
    setName('')
    setCommand('')
    setCwd('')
    setHealthPort('')
    setContainerName('')
    setImage('')
    setPorts('')
    setDatabaseEngine('postgres')
    setDatabaseHostPort('15432')
    setError(null)
    setSubmitting(false)
  }

  const close = () => {
    reset()
    onClose()
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    if (kind === 'npm' && !command.trim()) return
    if (kind === 'docker' && (!containerName.trim() || !image.trim())) return
    if (kind === 'database' && (!containerName.trim() || !databaseHostPort.trim())) return

    setSubmitting(true)
    setError(null)
    try {
      if (kind === 'npm') {
        await create({
          workspaceId,
          name: name.trim(),
          kind: 'npm',
          config: {
            command: command.trim(),
            cwd: cwd.trim() || undefined,
            healthPort: parseOptionalPort(healthPort),
          },
        })
      } else if (kind === 'docker') {
        await create({
          workspaceId,
          name: name.trim(),
          kind: 'docker',
          config: {
            containerName: containerName.trim(),
            image: image.trim(),
            ports: parsePorts(ports),
          },
        })
      } else {
        const preset = getDatabasePreset(databaseEngine)
        await create({
          workspaceId,
          name: name.trim(),
          kind: 'database',
          config: {
            engine: databaseEngine,
            containerName: containerName.trim(),
            image: image.trim() || preset.image,
            hostPort: parseRequiredPort(databaseHostPort, 'database host port'),
            containerPort: preset.containerPort,
          },
        })
      }
      close()
    } catch (err) {
      setError((err as Error).message)
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onClose={close}>
      <DialogHeader>
        <DialogTitle>New service</DialogTitle>
        <DialogDescription>
          Define an npm command, Docker container, or local database for this workspace.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-2 rounded-md border border-border bg-muted/20 p-1">
          {(['npm', 'docker', 'database'] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setKind(option)}
              className={cn(
                'rounded px-3 py-2 text-sm font-medium capitalize transition-colors',
                kind === option
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {option}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="svc-name">Name</Label>
          <Input
            id="svc-name"
            autoFocus
            placeholder="web"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        {kind === 'npm' ? (
          <>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="svc-command">Command</Label>
              <Input
                id="svc-command"
                placeholder="npm run dev"
                value={command}
                onChange={(e) => setCommand(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="svc-cwd">Working directory (optional)</Label>
              <Input
                id="svc-cwd"
                placeholder="./apps/web"
                value={cwd}
                onChange={(e) => setCwd(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Relative to workspace root. Leave blank for the workspace itself.
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="svc-health-port">Health port (optional)</Label>
              <Input
                id="svc-health-port"
                placeholder="5173"
                value={healthPort}
                onChange={(e) => setHealthPort(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Checked on localhost every 10 seconds.
              </p>
            </div>
          </>
        ) : kind === 'docker' ? (
          <>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="svc-container-name">Container name</Label>
              <Input
                id="svc-container-name"
                placeholder="devdeck-postgres"
                value={containerName}
                onChange={(e) => setContainerName(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="svc-image">Image</Label>
              <Input
                id="svc-image"
                placeholder="postgres:16-alpine"
                value={image}
                onChange={(e) => setImage(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="svc-ports">Ports (optional)</Label>
              <Input
                id="svc-ports"
                placeholder="15432:5432, 18080:80"
                value={ports}
                onChange={(e) => setPorts(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Use host:container pairs, separated by commas.
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-muted/20 p-1">
              {(['postgres', 'mongo'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => {
                    const preset = getDatabasePreset(option)
                    setDatabaseEngine(option)
                    setImage(preset.image)
                    setDatabaseHostPort(String(preset.hostPort))
                  }}
                  className={cn(
                    'rounded px-3 py-2 text-sm font-medium capitalize transition-colors',
                    databaseEngine === option
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {option}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="svc-db-container-name">Container name</Label>
              <Input
                id="svc-db-container-name"
                placeholder={
                  databaseEngine === 'postgres' ? 'devdeck-postgres' : 'devdeck-mongo'
                }
                value={containerName}
                onChange={(e) => setContainerName(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="svc-db-image">Image</Label>
              <Input
                id="svc-db-image"
                placeholder={getDatabasePreset(databaseEngine).image}
                value={image}
                onChange={(e) => setImage(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="svc-db-port">Host port</Label>
              <Input
                id="svc-db-port"
                placeholder={String(getDatabasePreset(databaseEngine).hostPort)}
                value={databaseHostPort}
                onChange={(e) => setDatabaseHostPort(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Maps to container port {getDatabasePreset(databaseEngine).containerPort}.
              </p>
            </div>
          </>
        )}

        {error ? (
          <p className="text-sm text-destructive-foreground">{error}</p>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={
              submitting ||
              !name.trim() ||
              (kind === 'npm' && !command.trim()) ||
              (kind === 'docker' && (!containerName.trim() || !image.trim())) ||
              (kind === 'database' &&
                (!containerName.trim() || !databaseHostPort.trim()))
            }
          >
            {submitting ? 'Creating…' : 'Create service'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}

function getDatabasePreset(engine: DatabaseEngine) {
  return engine === 'postgres'
    ? { image: 'postgres:16-alpine', hostPort: 15432, containerPort: 5432 }
    : { image: 'mongo:7', hostPort: 27017, containerPort: 27017 }
}

function parsePorts(value: string) {
  const entries = value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)

  if (entries.length === 0) return undefined

  return entries.map((entry) => {
    const [host, container] = entry.split(':').map((part) => Number(part.trim()))
    if (!Number.isInteger(host) || !Number.isInteger(container)) {
      throw new Error(`Invalid port mapping: ${entry}`)
    }
    return {
      hostPort: host,
      containerPort: container,
      protocol: 'tcp' as const,
    }
  })
}

function parseOptionalPort(value: string): number | undefined {
  const trimmed = value.trim()
  if (!trimmed) return undefined
  const port = Number(trimmed)
  if (!Number.isInteger(port) || port <= 0 || port > 65_535) {
    throw new Error(`Invalid health port: ${value}`)
  }
  return port
}

function parseRequiredPort(value: string, label: string): number {
  const port = parseOptionalPort(value)
  if (!port) throw new Error(`Invalid ${label}: ${value}`)
  return port
}
