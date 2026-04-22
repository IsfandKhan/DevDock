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
import { useWorkspaces } from '@/store/workspaces'
import { cn } from '@/lib/utils'

interface CreateWorkspaceDialogProps {
  open: boolean
  onClose: () => void
}

/**
 * Curated palette — gives the user meaningful choices without a color
 * picker. Phase 6 can swap this for the full spectrum.
 */
const COLOR_OPTIONS = [
  '#ef4444', // red
  '#f97316', // orange
  '#eab308', // yellow
  '#22c55e', // green
  '#06b6d4', // cyan
  '#3b82f6', // blue
  '#a855f7', // purple
  '#ec4899', // pink
]

export function CreateWorkspaceDialog({ open, onClose }: CreateWorkspaceDialogProps) {
  const create = useWorkspaces((s) => s.create)

  const [name, setName] = useState('')
  const [rootPath, setRootPath] = useState('')
  const [color, setColor] = useState(COLOR_OPTIONS[0])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reset = () => {
    setName('')
    setRootPath('')
    setColor(COLOR_OPTIONS[0])
    setError(null)
    setSubmitting(false)
  }

  const close = () => {
    reset()
    onClose()
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !rootPath.trim()) return
    setSubmitting(true)
    setError(null)
    try {
      await create({ name: name.trim(), rootPath: rootPath.trim(), color })
      close()
    } catch (err) {
      setError((err as Error).message)
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onClose={close}>
      <DialogHeader>
        <DialogTitle>New workspace</DialogTitle>
        <DialogDescription>
          Point DevDeck at a project on disk. You can configure services and
          env profiles after creating it.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ws-name">Name</Label>
          <Input
            id="ws-name"
            autoFocus
            placeholder="my-app"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ws-root">Root path</Label>
          <Input
            id="ws-root"
            placeholder="/Users/you/code/my-app"
            value={rootPath}
            onChange={(e) => setRootPath(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label>Color</Label>
          <div className="flex gap-2">
            {COLOR_OPTIONS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`Pick color ${c}`}
                className={cn(
                  'h-6 w-6 rounded-full ring-offset-background transition-all',
                  c === color
                    ? 'ring-2 ring-ring ring-offset-2'
                    : 'opacity-70 hover:opacity-100',
                )}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>

        {error ? (
          <p className="text-sm text-destructive-foreground">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || !name.trim() || !rootPath.trim()}>
            {submitting ? 'Creating…' : 'Create workspace'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
