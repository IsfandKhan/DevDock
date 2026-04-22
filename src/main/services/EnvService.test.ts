import { describe, expect, it } from 'vitest'
import { resolveEnvProfilePath } from '@main/services/EnvService'

describe('resolveEnvProfilePath', () => {
  it('resolves relative env files inside the workspace root', () => {
    expect(resolveEnvProfilePath('/repo/app', '.env.local')).toBe(
      '/repo/app/.env.local',
    )
  })

  it('rejects absolute paths', () => {
    expect(() => resolveEnvProfilePath('/repo/app', '/tmp/.env')).toThrow(
      'must be relative',
    )
  })

  it('rejects paths that leave the workspace root', () => {
    expect(() => resolveEnvProfilePath('/repo/app', '../.env')).toThrow(
      'cannot leave',
    )
  })
})
