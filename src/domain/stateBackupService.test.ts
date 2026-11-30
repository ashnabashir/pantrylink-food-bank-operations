import { describe, expect, it } from 'vitest'
import { createSeedState } from '../data/seed'
import { createPantryBackup, parsePantryBackup, validateBackupState } from './stateBackupService'

describe('local workspace backups', () => {
  it('round-trips the complete state in a versioned backup envelope', () => {
    const state = createSeedState()
    const contents = createPantryBackup(state, new Date('2026-11-30T12:00:00Z'))
    const parsed = JSON.parse(contents) as { format: string; formatVersion: number; exportedAt: string }

    expect(parsed).toMatchObject({
      format: 'pantrylink-local-backup',
      formatVersion: 1,
      exportedAt: '2026-11-30T12:00:00.000Z',
    })
    expect(parsePantryBackup(contents)).toEqual(state)
  })

  it('rejects invalid JSON, unrelated files, unsupported formats, and invalid timestamps', () => {
    expect(() => parsePantryBackup('{')).toThrow('not valid JSON')
    expect(() => parsePantryBackup('{}')).toThrow('not a PantryLink backup')
    expect(() => parsePantryBackup(JSON.stringify({
      format: 'pantrylink-local-backup',
      formatVersion: 99,
      exportedAt: '2026-11-30T00:00:00Z',
      state: createSeedState(),
    }))).toThrow('version is not supported')
    expect(() => parsePantryBackup(JSON.stringify({
      format: 'pantrylink-local-backup',
      formatVersion: 1,
      exportedAt: 'yesterday',
      state: createSeedState(),
    }))).toThrow('timestamp is invalid')
  })

  it('validates every collection, required record fields, and unique identifiers before restore', () => {
    const malformed = JSON.parse(JSON.stringify(createSeedState())) as Record<string, unknown>
    malformed.lots = [{ id: 'lot-1' }]
    expect(() => validateBackupState(malformed)).toThrow('lots[0].itemId')

    const duplicate = createSeedState()
    duplicate.items.push({ ...duplicate.items[0] })
    expect(() => validateBackupState(duplicate)).toThrow('unique within each collection')
  })

  it('rejects invalid versions and operational settings', () => {
    const malformed = JSON.parse(JSON.stringify(createSeedState())) as Record<string, unknown>
    malformed.version = 2
    malformed.appointments = 'not-an-array'
    expect(() => validateBackupState(malformed)).toThrow('Unsupported pantry data version')

    const state = createSeedState()
    expect(() => validateBackupState({
      ...state,
      settings: { ...state.settings, appointmentCapacity: 0 },
    })).toThrow('Appointment capacity must be positive')
    expect(() => validateBackupState({
      ...state,
      settings: { ...state.settings, appointmentSlotMinutes: 17 },
    })).toThrow('five-minute increments')
  })

  it('rejects malformed nested household data instead of restoring an unusable workspace', () => {
    const state = createSeedState()
    state.households[0].members[0].dietaryNeeds = [42 as unknown as string]
    expect(() => validateBackupState(state)).toThrow('Dietary needs must contain only strings')
  })

  it('refuses to create a backup from malformed state', () => {
    const state = createSeedState()
    state.lots = [] as typeof state.lots
    expect(() => createPantryBackup({ ...state, version: 2 })).toThrow('Unsupported pantry data version')
  })
})
