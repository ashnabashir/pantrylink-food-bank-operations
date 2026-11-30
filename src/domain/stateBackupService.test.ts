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

  it('accepts complete recurring shift metadata and rejects incomplete or inconsistent series', () => {
    const state = createSeedState()
    const base = {
      id: 'series-shift',
      title: 'Produce receiving',
      startsAt: '2026-12-03T09:00:00.000Z',
      endsAt: '2026-12-03T12:00:00.000Z',
      capacity: 4,
      volunteerIds: [],
      waitlistVolunteerIds: [],
      attendance: {},
      status: 'open' as const,
      requiredSkills: ['Inventory'],
      notes: '',
      seriesId: 'series-weekly',
      seriesLength: 2,
    }
    state.shifts = [
      { ...base, seriesOccurrence: 1 },
      { ...base, id: 'series-shift-two', seriesOccurrence: 2 },
    ]
    expect(validateBackupState(state).shifts).toHaveLength(2)
    expect(() => validateBackupState({ ...state, shifts: state.shifts.slice(0, 1) }))
      .toThrow('Recurring shift series is incomplete')
    expect(() => validateBackupState({
      ...state,
      shifts: state.shifts.map((shift) => ({ ...shift, seriesOccurrence: 1 })),
    })).toThrow('duplicate occurrence positions')
  })

  it('validates volunteer availability while preserving older records without it', () => {
    const state = createSeedState()
    state.volunteers[0].availability = {
      mode: 'weekly',
      weeklyWindows: [{ weekday: 2, startsAt: '08:00', endsAt: '12:00' }],
      unavailableDates: ['2026-12-10'],
    }
    expect(validateBackupState(state).volunteers[0].availability).toEqual(state.volunteers[0].availability)
    expect(() => validateBackupState({
      ...state,
      volunteers: [{
        ...state.volunteers[0],
        availability: {
          mode: 'weekly',
          weeklyWindows: [{ weekday: 2, startsAt: '13:00', endsAt: '12:00' }],
          unavailableDates: [],
        },
      }],
    })).toThrow('Availability windows must use valid times')
  })

  it('refuses to create a backup from malformed state', () => {
    const state = createSeedState()
    state.lots = [] as typeof state.lots
    expect(() => createPantryBackup({ ...state, version: 2 })).toThrow('Unsupported pantry data version')
  })
})
