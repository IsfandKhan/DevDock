import { spawn, type ChildProcess } from 'node:child_process'
import { isAbsolute, resolve as resolvePath } from 'node:path'
import { ServiceRunner } from '@main/services/ServiceRunner'
import type { NpmService, Service, ServiceLogStream, ServiceRuntime } from '@shared/ipc'

/**
 * Runs npm/node-style shell commands for services authored by the user.
 */
export class NpmRunner extends ServiceRunner {
  readonly kind = 'npm' as const

  private readonly children = new Map<string, ChildProcess>()
  private readonly stopGracePeriodMs = 5_000

  start(service: Service, workspaceRoot: string): ServiceRuntime {
    if (service.kind !== 'npm') {
      throw new Error(`NpmRunner cannot start service kind: ${service.kind}`)
    }

    const existing = this.children.get(service.id)
    if (existing && !existing.killed) return this.getOrInit(service.id)

    const cwd = this.resolveCwd(workspaceRoot, service.config.cwd)
    this.setStatus(service.id, 'starting')

    const child = spawn(service.config.command, {
      cwd,
      shell: true,
      env: process.env,
      detached: false,
    })

    this.children.set(service.id, child)

    const runtime: ServiceRuntime = {
      serviceId: service.id,
      status: 'running',
      pid: child.pid ?? null,
      containerId: null,
      startedAt: new Date().toISOString(),
      exitCode: null,
      errorMessage: null,
      health: {
        status: 'unknown',
        checkedAt: null,
        port: service.config.healthPort ?? null,
        message: null,
      },
      dockerStats: null,
    }
    this.runtimes.set(service.id, runtime)
    this.emit('status', runtime)

    this.pipeStream(service.id, child, 'stdout')
    this.pipeStream(service.id, child, 'stderr')

    child.on('error', (err) => {
      this.emitSystemLog(service.id, `spawn error: ${err.message}`)
      this.setStatus(service.id, 'error', { errorMessage: err.message })
    })

    child.on('exit', (code, signal) => {
      this.children.delete(service.id)
      const reason =
        signal !== null
          ? `exited with signal ${signal}`
          : `exited with code ${code ?? 0}`
      this.emitSystemLog(service.id, reason)

      const didError = code !== null && code !== 0 && signal === null
      this.setStatus(service.id, didError ? 'error' : 'stopped', {
        exitCode: code,
        pid: null,
        startedAt: null,
        errorMessage: didError ? `Process exited with code ${code}` : null,
        health: {
          status: 'unknown',
          checkedAt: new Date().toISOString(),
          port: service.config.healthPort ?? null,
          message: didError ? `Process exited with code ${code}` : 'Service stopped',
        },
      })
    })

    return runtime
  }

  async stop(serviceId: string): Promise<ServiceRuntime> {
    const child = this.children.get(serviceId)
    if (!child || child.killed) return this.getOrInit(serviceId)

    return new Promise<ServiceRuntime>((resolve) => {
      const onExit = () => resolve(this.getOrInit(serviceId))
      child.once('exit', onExit)
      child.kill('SIGTERM')

      setTimeout(() => {
        if (!child.killed) {
          this.emitSystemLog(serviceId, 'SIGTERM ignored; escalating to SIGKILL')
          child.kill('SIGKILL')
        }
      }, this.stopGracePeriodMs)
    })
  }

  async restart(service: NpmService, workspaceRoot: string): Promise<ServiceRuntime> {
    await this.stop(service.id)
    return this.start(service, workspaceRoot)
  }

  async stopAll(): Promise<void> {
    await Promise.all([...this.children.keys()].map((id) => this.stop(id)))
  }

  private resolveCwd(workspaceRoot: string, relOrAbs: string | undefined): string {
    if (!relOrAbs) return workspaceRoot
    return isAbsolute(relOrAbs) ? relOrAbs : resolvePath(workspaceRoot, relOrAbs)
  }

  private pipeStream(
    serviceId: string,
    child: ChildProcess,
    stream: Exclude<ServiceLogStream, 'system'>,
  ): void {
    const src = stream === 'stdout' ? child.stdout : child.stderr
    if (!src) return
    src.setEncoding('utf-8')
    src.on('data', (data: string) => {
      this.emitLog({
        serviceId,
        stream,
        data,
        timestamp: new Date().toISOString(),
      })
    })
  }
}
