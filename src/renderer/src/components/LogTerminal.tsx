import { useEffect, useRef } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { useLogs } from '@/store/logs'
import { useSettings } from '@/store/settings'
import type { LogVerbosity, ServiceLogChunk } from '@shared/ipc'

/**
 * xterm.js-backed terminal that renders a single service's log stream.
 *
 * On mount:
 *   1. Create the Terminal + FitAddon and attach to our container.
 *   2. Replay existing buffer so users don't see an empty screen when
 *      opening logs for an already-running service.
 *   3. Subscribe to Zustand log-buffer changes; write only the new tail
 *      to the terminal on each update.
 *
 * ResizeObserver re-fits the terminal whenever the container resizes,
 * so log panels behave correctly in a flex layout.
 */

interface LogTerminalProps {
  serviceId: string
  searchTerm?: string
}

const ANSI = {
  RESET: '\x1b[0m',
  RED: '\x1b[31m',
  DIM: '\x1b[2m',
}

function formatChunk(
  chunk: ServiceLogChunk,
  verbosity: LogVerbosity,
): string {
  const prefix =
    verbosity === 'verbose'
      ? `[${new Date(chunk.timestamp).toLocaleTimeString()} ${chunk.stream}] `
      : ''
  // Always convert bare LF to CRLF so xterm renders line breaks correctly.
  const normalized = `${prefix}${chunk.data}`.replace(/\r?\n/g, '\r\n')
  if (chunk.stream === 'stderr') {
    return `${ANSI.RED}${normalized}${ANSI.RESET}`
  }
  if (chunk.stream === 'system') {
    return `${ANSI.DIM}${normalized}${ANSI.RESET}`
  }
  return normalized
}

export function LogTerminal({ serviceId, searchTerm = '' }: LogTerminalProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const termRef = useRef<Terminal | null>(null)
  const fitRef = useRef<FitAddon | null>(null)
  const cursorRef = useRef(0)
  const verbosity = useSettings((s) => s.settings?.logVerbosity ?? 'normal')

  // ── Terminal lifecycle (one-time per mount) ──────────────────────────────
  useEffect(() => {
    if (!containerRef.current) return

    const term = new Terminal({
      fontFamily:
        'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      fontSize: 12,
      lineHeight: 1.25,
      convertEol: true,
      cursorBlink: false,
      disableStdin: true,
      scrollback: 5_000,
      theme: {
        background: '#0a0a0b',
        foreground: '#e5e5e5',
        cursor: '#0a0a0b',
      },
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(containerRef.current)
    fit.fit()

    termRef.current = term
    fitRef.current = fit

    const ro = new ResizeObserver(() => {
      try {
        fit.fit()
      } catch {
        // Container has zero dimensions (hidden tab, etc) — safe to ignore.
      }
    })
    ro.observe(containerRef.current)

    // Backfill from existing buffer.
    const existing = filterChunks(useLogs.getState().buffers[serviceId] ?? [], searchTerm)
    for (const chunk of existing) {
      term.write(formatChunk(chunk, verbosity))
    }
    cursorRef.current = existing.length

    return () => {
      ro.disconnect()
      term.dispose()
      termRef.current = null
      fitRef.current = null
      cursorRef.current = 0
    }
  }, [serviceId, searchTerm, verbosity])

  // ── Stream new chunks only (avoid re-rendering the whole buffer) ─────────
  useEffect(() => {
    // Subscribe to the slice for THIS service so unrelated services don't
    // trigger writes. Returning the unsubscribe matches Zustand's contract.
    const unsubscribe = useLogs.subscribe((state, prev) => {
      const curr = filterChunks(state.buffers[serviceId] ?? [], searchTerm)
      const before = filterChunks(prev.buffers[serviceId] ?? [], searchTerm)

      // If the buffer shrank, the user hit "clear" — reset the terminal.
      if (curr.length < before.length) {
        termRef.current?.clear()
        cursorRef.current = 0
      }

      const start = cursorRef.current
      if (curr.length <= start) return
      const tail = curr.slice(start)
      cursorRef.current = curr.length

      const term = termRef.current
      if (!term) return
      for (const chunk of tail) {
        term.write(formatChunk(chunk, verbosity))
      }
    })
    return unsubscribe
  }, [serviceId, searchTerm, verbosity])

  return <div ref={containerRef} className="h-full w-full" />
}

function filterChunks(
  chunks: ServiceLogChunk[],
  searchTerm: string,
) {
  const query = searchTerm.trim().toLowerCase()
  if (!query) return chunks
  return chunks.filter((chunk) => chunk.data.toLowerCase().includes(query))
}
