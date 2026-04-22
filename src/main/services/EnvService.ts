import { copyFile, rm, stat, symlink } from 'node:fs/promises'
import { isAbsolute, relative, resolve } from 'node:path'
import { getSettings } from '@main/services/settings'

/**
 * Owns filesystem mutations for env profile activation.
 */
export class EnvService {
  async activate(workspaceRoot: string, profilePath: string): Promise<void> {
    const source = resolveEnvProfilePath(workspaceRoot, profilePath)
    const target = resolve(workspaceRoot, '.env')

    const info = await stat(source)
    if (!info.isFile()) {
      throw new Error(`Env profile is not a file: ${profilePath}`)
    }

    if (getSettings().envActivationMode === 'symlink') {
      await rm(target, { force: true })
      await symlink(source, target)
      return
    }

    await copyFile(source, target)
  }
}

export function resolveEnvProfilePath(workspaceRoot: string, filePath: string): string {
  if (isAbsolute(filePath)) {
    throw new Error('Env profile path must be relative to the workspace root')
  }

  const root = resolve(workspaceRoot)
  const target = resolve(root, filePath)
  const rel = relative(root, target)

  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error('Env profile path cannot leave the workspace root')
  }

  return target
}
