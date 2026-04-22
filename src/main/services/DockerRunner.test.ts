import { describe, expect, it } from 'vitest'
import { toDockerConfig } from '@main/services/DockerRunner'
import type { DatabaseService } from '@shared/ipc'

describe('toDockerConfig', () => {
  it('maps database services to Docker container config', () => {
    const service: DatabaseService = {
      id: 'db-1',
      workspaceId: 'workspace-1',
      name: 'postgres',
      kind: 'database',
      createdAt: '2026-04-22T00:00:00.000Z',
      config: {
        engine: 'postgres',
        containerName: 'devdeck-postgres',
        image: 'postgres:16-alpine',
        hostPort: 15432,
        containerPort: 5432,
      },
    }

    expect(toDockerConfig(service)).toEqual({
      containerName: 'devdeck-postgres',
      image: 'postgres:16-alpine',
      ports: [{ hostPort: 15432, containerPort: 5432, protocol: 'tcp' }],
    })
  })
})
