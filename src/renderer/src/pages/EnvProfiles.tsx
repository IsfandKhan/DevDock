import { useState, type FormEvent } from 'react'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import {
  useEnvProfiles,
  selectEnvProfilesForWorkspace,
} from '@/store/envProfiles'
import { useWorkspaces } from '@/store/workspaces'
import { cn } from '@/lib/utils'
import type { EnvProfile } from '@shared/ipc'

export function EnvProfiles() {
  const workspaces = useWorkspaces((s) => s.workspaces)
  const activeId = useWorkspaces((s) => s.activeId)
  const profiles = useEnvProfiles(selectEnvProfilesForWorkspace(activeId))

  const create = useEnvProfiles((s) => s.create)
  const update = useEnvProfiles((s) => s.update)
  const remove = useEnvProfiles((s) => s.remove)
  const activate = useEnvProfiles((s) => s.activate)

  const active = workspaces.find((w) => w.id === activeId) ?? null
  const [name, setName] = useState('')
  const [filePath, setFilePath] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!active) {
    return (
      <EmptyState
        title="No workspace selected"
        description="Select or create a workspace from the sidebar to manage env profiles."
      />
    )
  }

  const resetForm = () => {
    setName('')
    setFilePath('')
    setEditingId(null)
    setError(null)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim() || !filePath.trim()) return

    setBusyId('form')
    setError(null)
    try {
      if (editingId) {
        await update(editingId, {
          name: name.trim(),
          filePath: filePath.trim(),
        })
      } else {
        await create({
          workspaceId: active.id,
          name: name.trim(),
          filePath: filePath.trim(),
        })
      }
      resetForm()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  const startEdit = (profile: EnvProfile) => {
    setEditingId(profile.id)
    setName(profile.name)
    setFilePath(profile.filePath)
    setError(null)
  }

  const activateProfile = async (profile: EnvProfile) => {
    setBusyId(profile.id)
    setError(null)
    try {
      await activate(profile.id)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  const deleteProfile = async (profile: EnvProfile) => {
    setBusyId(profile.id)
    setError(null)
    try {
      await remove(profile.id)
      if (editingId === profile.id) resetForm()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-border px-6 py-4">
        <div>
          <h1 className="text-lg font-semibold">{active.name}</h1>
          <p className="text-xs text-muted-foreground">Env Profiles</p>
        </div>
        <ActiveBadge profile={profiles.find((profile) => profile.active) ?? null} />
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(280px,360px)_1fr] gap-6 overflow-hidden p-6">
        <form
          onSubmit={submit}
          className="flex h-fit flex-col gap-4 rounded-md border border-border bg-background p-4"
        >
          <div>
            <h2 className="text-sm font-semibold">
              {editingId ? 'Edit profile' : 'New profile'}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Activation copies the selected file to `.env` in the workspace root.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="env-name">Name</Label>
            <Input
              id="env-name"
              placeholder="Local"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="env-path">Profile file</Label>
            <Input
              id="env-path"
              placeholder=".env.local"
              value={filePath}
              onChange={(event) => setFilePath(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Relative paths only. Example: `.env.staging`.
            </p>
          </div>

          {error ? (
            <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive-foreground">
              {error}
            </p>
          ) : null}

          <div className="flex justify-end gap-2">
            {editingId ? (
              <Button type="button" variant="ghost" onClick={resetForm}>
                Cancel
              </Button>
            ) : null}
            <Button
              type="submit"
              disabled={busyId === 'form' || !name.trim() || !filePath.trim()}
            >
              {busyId === 'form'
                ? 'Saving...'
                : editingId
                  ? 'Save profile'
                  : 'Create profile'}
            </Button>
          </div>
        </form>

        <div className="min-h-0 overflow-y-auto">
          {profiles.length === 0 ? (
            <EmptyState
              title="No env profiles yet"
              description="Create profiles such as .env.local and .env.staging, then activate the one this workspace should use."
            />
          ) : (
            <div className="grid gap-3">
              {profiles.map((profile) => (
                <ProfileRow
                  key={profile.id}
                  profile={profile}
                  busy={busyId === profile.id}
                  onActivate={() => activateProfile(profile)}
                  onEdit={() => startEdit(profile)}
                  onDelete={() => deleteProfile(profile)}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function ActiveBadge({ profile }: { profile: EnvProfile | null }) {
  return (
    <div
      className={cn(
        'rounded-md border px-3 py-1.5 text-xs font-medium',
        profile
          ? 'border-green-500/30 bg-green-500/10 text-green-500'
          : 'border-border text-muted-foreground',
      )}
    >
      {profile ? `Active: ${profile.filePath}` : 'No active profile'}
    </div>
  )
}

function ProfileRow({
  profile,
  busy,
  onActivate,
  onEdit,
  onDelete,
}: {
  profile: EnvProfile
  busy: boolean
  onActivate: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-md border border-border bg-background p-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h3 className="truncate text-sm font-semibold">{profile.name}</h3>
          {profile.active ? (
            <span className="rounded border border-green-500/30 bg-green-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-green-500">
              Active
            </span>
          ) : null}
        </div>
        <p className="mt-1 truncate font-mono text-xs text-muted-foreground">
          {profile.filePath} {'->'} .env
        </p>
        {profile.activatedAt ? (
          <p className="mt-1 text-xs text-muted-foreground">
            Last activated {new Date(profile.activatedAt).toLocaleString()}
          </p>
        ) : null}
      </div>

      <div className="flex shrink-0 gap-1">
        <Button
          size="sm"
          variant={profile.active ? 'secondary' : 'outline'}
          onClick={onActivate}
          disabled={busy}
        >
          {busy ? 'Working...' : profile.active ? 'Active' : 'Activate'}
        </Button>
        <Button size="sm" variant="ghost" onClick={onEdit} disabled={busy}>
          Edit
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={onDelete}
          disabled={busy}
          className="text-muted-foreground hover:text-destructive-foreground"
        >
          Delete
        </Button>
      </div>
    </div>
  )
}
