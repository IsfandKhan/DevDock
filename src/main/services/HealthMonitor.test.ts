import { describe, expect, it } from 'vitest'
import { calculateCpuPercent } from '@main/services/HealthMonitor'
import type Docker from 'dockerode'

describe('calculateCpuPercent', () => {
  it('calculates Docker CPU percentage from current and previous samples', () => {
    const stats = {
      cpu_stats: {
        cpu_usage: { total_usage: 300, percpu_usage: [0, 0] },
        system_cpu_usage: 1_000,
        online_cpus: 2,
      },
      precpu_stats: {
        cpu_usage: { total_usage: 100, percpu_usage: [0, 0] },
        system_cpu_usage: 500,
      },
    } as Docker.ContainerStats

    expect(calculateCpuPercent(stats)).toBe(80)
  })

  it('returns null for unusable deltas', () => {
    const stats = {
      cpu_stats: {
        cpu_usage: { total_usage: 100, percpu_usage: [0] },
        system_cpu_usage: 100,
        online_cpus: 1,
      },
      precpu_stats: {
        cpu_usage: { total_usage: 100, percpu_usage: [0] },
        system_cpu_usage: 100,
      },
    } as Docker.ContainerStats

    expect(calculateCpuPercent(stats)).toBeNull()
  })
})
