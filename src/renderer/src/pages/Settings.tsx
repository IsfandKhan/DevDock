import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { useSettings } from '@/store/settings'
import type { AppSettings, EnvActivationMode, LogVerbosity } from '@shared/ipc'

export function Settings() {
  const settings = useSettings((s) => s.settings)
  const update = useSettings((s) => s.update)
  const [draft, setDraft] = useState<AppSettings | null>(settings)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setDraft(settings)
  }, [settings])

  if (!draft) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        Loading settings...
      </div>
    )
  }

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      await update(draft)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-border px-6 py-4">
        <h1 className="text-lg font-semibold">Settings</h1>
        <p className="text-xs text-muted-foreground">
          Global preferences for Docker, health checks, logs, tray, and env files.
        </p>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-6">
        <div className="grid max-w-3xl gap-4">
          <section className="rounded-md border border-border bg-background p-4">
            <h2 className="text-sm font-semibold">Docker</h2>
            <div className="mt-4 flex flex-col gap-1.5">
              <Label htmlFor="docker-socket">Docker socket path</Label>
              <Input
                id="docker-socket"
                placeholder="/var/run/docker.sock"
                value={draft.dockerSocketPath}
                onChange={(event) =>
                  setDraft({ ...draft, dockerSocketPath: event.target.value })
                }
              />
              <p className="text-xs text-muted-foreground">
                Leave blank to use Dockerode defaults.
              </p>
            </div>
          </section>

          <section className="rounded-md border border-border bg-background p-4">
            <h2 className="text-sm font-semibold">Health</h2>
            <div className="mt-4 flex max-w-xs flex-col gap-1.5">
              <Label htmlFor="health-interval">Check interval seconds</Label>
              <Input
                id="health-interval"
                type="number"
                min={2}
                max={120}
                value={draft.healthIntervalSeconds}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    healthIntervalSeconds: Number(event.target.value),
                  })
                }
              />
            </div>
          </section>

          <section className="rounded-md border border-border bg-background p-4">
            <h2 className="text-sm font-semibold">Logs</h2>
            <Segmented
              value={draft.logVerbosity}
              options={['normal', 'verbose']}
              onChange={(value) =>
                setDraft({ ...draft, logVerbosity: value as LogVerbosity })
              }
            />
          </section>

          <section className="rounded-md border border-border bg-background p-4">
            <h2 className="text-sm font-semibold">Tray</h2>
            <div className="mt-4 grid gap-3">
              <Toggle
                label="Minimize to tray"
                checked={draft.minimizeToTray}
                onChange={(checked) => setDraft({ ...draft, minimizeToTray: checked })}
              />
              <Toggle
                label="Close to tray"
                checked={draft.closeToTray}
                onChange={(checked) => setDraft({ ...draft, closeToTray: checked })}
              />
            </div>
          </section>

          <section className="rounded-md border border-border bg-background p-4">
            <h2 className="text-sm font-semibold">Env activation</h2>
            <Segmented
              value={draft.envActivationMode}
              options={['copy', 'symlink']}
              onChange={(value) =>
                setDraft({
                  ...draft,
                  envActivationMode: value as EnvActivationMode,
                })
              }
            />
          </section>

          {error ? (
            <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive-foreground">
              {error}
            </p>
          ) : null}

          <div className="flex justify-end">
            <Button onClick={save} disabled={saving}>
              {saving ? 'Saving...' : 'Save settings'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Segmented({
  value,
  options,
  onChange,
}: {
  value: string
  options: string[]
  onChange: (value: string) => void
}) {
  return (
    <div className="mt-4 inline-grid grid-cols-2 gap-1 rounded-md border border-border bg-muted/20 p-1">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          className={
            value === option
              ? 'rounded bg-background px-3 py-2 text-sm font-medium capitalize text-foreground shadow-sm'
              : 'rounded px-3 py-2 text-sm font-medium capitalize text-muted-foreground transition-colors hover:text-foreground'
          }
        >
          {option}
        </button>
      ))}
    </div>
  )
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex items-center justify-between gap-4 rounded-md border border-border px-3 py-2 text-sm">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 accent-primary"
      />
    </label>
  )
}
