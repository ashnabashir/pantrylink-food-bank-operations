import type { PantryState, ValidationIssue } from './types'

const BACKUP_FORMAT = 'pantrylink-local-backup'
const BACKUP_VERSION = 1

type FieldKind = 'string' | 'number' | 'boolean' | 'array' | 'object'
type CollectionName = Exclude<keyof PantryState, 'version' | 'settings'>

const collectionFields: Record<CollectionName, Record<string, FieldKind>> = {
  items: { id: 'string', name: 'string', category: 'string', unit: 'string', storage: 'string', allergens: 'array', lowStockThreshold: 'number' },
  lots: { id: 'string', itemId: 'string', donorId: 'string', donationId: 'string', receivedOn: 'string', expiresOn: 'string', quantityReceived: 'number', quantityAvailable: 'number', location: 'string', status: 'string', notes: 'string' },
  donors: { id: 'string', organization: 'string', contactAlias: 'string', email: 'string', phone: 'string', donorType: 'string', active: 'boolean', totalPounds: 'number', notes: 'string' },
  donations: { id: 'string', donorId: 'string', receivedOn: 'string', reference: 'string', totalPounds: 'number', status: 'string', acknowledged: 'boolean', notes: 'string' },
  households: { id: 'string', caseNumber: 'string', displayName: 'string', neighborhood: 'string', householdSize: 'number', members: 'array', monthlyIncome: 'number', incomeLimit: 'number', eligibilityStatus: 'string', eligibilityExpiresOn: 'string', consentToText: 'boolean', phoneMasked: 'string', notes: 'string' },
  distributions: { id: 'string', householdId: 'string', distributedOn: 'string', householdSize: 'number', pounds: 'number', lines: 'array', notes: 'string' },
  appointments: { id: 'string', householdId: 'string', startsAt: 'string', status: 'string', partySize: 'number', channel: 'string', notes: 'string' },
  volunteers: { id: 'string', displayName: 'string', email: 'string', phone: 'string', skills: 'array', active: 'boolean', joinedOn: 'string' },
  shifts: { id: 'string', title: 'string', startsAt: 'string', endsAt: 'string', capacity: 'number', volunteerIds: 'array', requiredSkills: 'array', notes: 'string' },
  hours: { id: 'string', volunteerId: 'string', date: 'string', hours: 'number', approved: 'boolean', notes: 'string' },
  audit: { id: 'string', occurredAt: 'string', actor: 'string', action: 'string', entityType: 'string', entityId: 'string', summary: 'string' },
}

const stringArrayFields: Partial<Record<CollectionName, string[]>> = {
  items: ['allergens'],
  volunteers: ['skills'],
  shifts: ['volunteerIds', 'requiredSkills'],
}

const nestedRecordFields: Partial<Record<CollectionName, Record<string, Record<string, FieldKind>>>> = {
  households: {
    members: { id: 'string', ageBand: 'string', dietaryNeeds: 'array' },
  },
  distributions: {
    lines: { id: 'string', lotId: 'string', itemId: 'string', quantity: 'number' },
  },
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function matchesKind(value: unknown, kind: FieldKind): boolean {
  if (kind === 'number') return typeof value === 'number' && Number.isFinite(value)
  if (kind === 'array') return Array.isArray(value)
  if (kind === 'object') return isRecord(value)
  return typeof value === kind
}

function validateRecord(value: unknown, schema: Record<string, FieldKind>, label: string): ValidationIssue[] {
  if (!isRecord(value)) return [{ field: label, message: `${label} must be an object.` }]
  return Object.entries(schema).flatMap(([field, kind]) =>
    matchesKind(value[field], kind) ? [] : [{ field: `${label}.${field}`, message: `${label}.${field} must be ${kind === 'array' ? 'an array' : `a ${kind}`}.` }])
}

export function validateBackupState(value: unknown): PantryState {
  const issues: ValidationIssue[] = []
  if (!isRecord(value)) throw new Error('Backup state must be an object.')
  if (value.version !== 1) issues.push({ field: 'version', message: 'Unsupported pantry data version.' })

  for (const [name, schema] of Object.entries(collectionFields) as Array<[CollectionName, Record<string, FieldKind>]>) {
    const records = value[name]
    if (!Array.isArray(records)) {
      issues.push({ field: name, message: `${name} must be an array.` })
      continue
    }
    const identifiers = new Set<string>()
    const shiftSeries = new Map<string, { length: number; positions: Set<number> }>()
    records.forEach((record, index) => {
      const label = `${name}[${index}]`
      issues.push(...validateRecord(record, schema, label))
      if (!isRecord(record) || typeof record.id !== 'string' || !record.id.trim()) return
      if (identifiers.has(record.id)) issues.push({ field: `${label}.id`, message: 'Record identifiers must be unique within each collection.' })
      identifiers.add(record.id)
      for (const field of stringArrayFields[name] ?? []) {
        const values = record[field]
        if (Array.isArray(values) && values.some((entry) => typeof entry !== 'string')) issues.push({ field: `${label}.${field}`, message: `${label}.${field} must contain only strings.` })
      }
      if (name === 'shifts' && isRecord(record)) {
        const waitlist = record.waitlistVolunteerIds
        if (waitlist !== undefined && (!Array.isArray(waitlist) || waitlist.some((entry) => typeof entry !== 'string'))) {
          issues.push({ field: `${label}.waitlistVolunteerIds`, message: 'Shift waitlist must contain volunteer identifiers.' })
        }
        if (Array.isArray(waitlist) && new Set(waitlist).size !== waitlist.length) {
          issues.push({ field: `${label}.waitlistVolunteerIds`, message: 'A volunteer can appear only once on a shift waitlist.' })
        }
        const assigned = record.volunteerIds
        if (Array.isArray(assigned) && Array.isArray(waitlist)
          && assigned.some((volunteerId) => waitlist.includes(volunteerId))) {
          issues.push({ field: label, message: 'A volunteer cannot be both assigned and waitlisted for a shift.' })
        }
        const attendance = record.attendance
        if (attendance !== undefined && !isRecord(attendance)) {
          issues.push({ field: `${label}.attendance`, message: 'Shift attendance must be an object.' })
        } else if (isRecord(attendance)) {
          for (const [volunteerId, status] of Object.entries(attendance)) {
            if (typeof status !== 'string' || !['expected', 'attended', 'no-show'].includes(status)) {
              issues.push({ field: `${label}.attendance.${volunteerId}`, message: 'Attendance status is not supported.' })
            }
            if (Array.isArray(assigned) && !assigned.includes(volunteerId)) {
              issues.push({ field: `${label}.attendance.${volunteerId}`, message: 'Attendance can only be recorded for an assigned volunteer.' })
            }
          }
        }
        if (record.status !== undefined
          && (typeof record.status !== 'string' || !['open', 'completed', 'cancelled'].includes(record.status))) {
          issues.push({ field: `${label}.status`, message: 'Shift status is not supported.' })
        }
        const seriesFields = ['seriesId', 'seriesOccurrence', 'seriesLength'] as const
        if (record.seriesId !== undefined && (typeof record.seriesId !== 'string' || !record.seriesId.trim())) {
          issues.push({ field: `${label}.seriesId`, message: 'Shift series identifier must be a non-empty string.' })
        }
        for (const field of ['seriesOccurrence', 'seriesLength'] as const) {
          if (record[field] !== undefined && (!Number.isInteger(record[field]) || Number(record[field]) < 1 || Number(record[field]) > 12)) {
            issues.push({ field: `${label}.${field}`, message: 'Shift series position must be a whole number from 1 to 12.' })
          }
        }
        if (seriesFields.some((field) => record[field] !== undefined)
          && seriesFields.some((field) => record[field] === undefined)) {
          issues.push({ field: label, message: 'Recurring shift metadata must include its identifier, position, and series length.' })
        }
        if (typeof record.seriesOccurrence === 'number' && typeof record.seriesLength === 'number'
          && record.seriesOccurrence > record.seriesLength) {
          issues.push({ field: `${label}.seriesOccurrence`, message: 'Shift series position cannot exceed its series length.' })
        }
        if (typeof record.seriesId === 'string'
          && Number.isInteger(record.seriesOccurrence)
          && Number.isInteger(record.seriesLength)) {
          const current = shiftSeries.get(record.seriesId)
          if (!current) {
            shiftSeries.set(record.seriesId, {
              length: Number(record.seriesLength),
              positions: new Set([Number(record.seriesOccurrence)]),
            })
          } else {
            if (current.length !== record.seriesLength) {
              issues.push({ field: `${label}.seriesLength`, message: 'All shifts in a series must declare the same length.' })
            }
            if (current.positions.has(Number(record.seriesOccurrence))) {
              issues.push({ field: `${label}.seriesOccurrence`, message: 'A series cannot contain duplicate occurrence positions.' })
            }
            current.positions.add(Number(record.seriesOccurrence))
          }
        }
      }
      if (name === 'volunteers' && isRecord(record) && record.availability !== undefined) {
        const availability = record.availability
        if (!isRecord(availability)) {
          issues.push({ field: `${label}.availability`, message: 'Volunteer availability must be an object.' })
        } else {
          if (typeof availability.mode !== 'string' || !['weekly', 'unrestricted'].includes(availability.mode)) {
            issues.push({ field: `${label}.availability.mode`, message: 'Volunteer availability mode is not supported.' })
          }
          if (!Array.isArray(availability.weeklyWindows)) {
            issues.push({ field: `${label}.availability.weeklyWindows`, message: 'Weekly availability must be an array.' })
          } else {
            if (availability.weeklyWindows.length > 7) {
              issues.push({ field: `${label}.availability.weeklyWindows`, message: 'At most seven weekly availability windows are allowed.' })
            }
            if (availability.mode === 'weekly' && availability.weeklyWindows.length === 0) {
              issues.push({ field: `${label}.availability.weeklyWindows`, message: 'Add at least one weekly availability window.' })
            }
            const weekdays = new Set<number>()
            availability.weeklyWindows.forEach((window, windowIndex) => {
              const windowLabel = `${label}.availability.weeklyWindows[${windowIndex}]`
              if (!isRecord(window)) {
                issues.push({ field: windowLabel, message: 'Availability window must be an object.' })
                return
              }
              if (!Number.isInteger(window.weekday) || Number(window.weekday) < 0 || Number(window.weekday) > 6) {
                issues.push({ field: `${windowLabel}.weekday`, message: 'Availability weekday must be between Sunday and Saturday.' })
              }
              if (weekdays.has(Number(window.weekday))) {
                issues.push({ field: `${windowLabel}.weekday`, message: 'Only one weekly time window can be set for each day.' })
              }
              weekdays.add(Number(window.weekday))
              if (typeof window.startsAt !== 'string' || typeof window.endsAt !== 'string'
                || !/^([01]\d|2[0-3]):[0-5]\d$/.test(window.startsAt)
                || !/^([01]\d|2[0-3]):[0-5]\d$/.test(window.endsAt)
                || window.endsAt <= window.startsAt) {
                issues.push({ field: windowLabel, message: 'Availability windows must use valid times and end after they start.' })
              }
            })
          }
          if (!Array.isArray(availability.unavailableDates)
            || availability.unavailableDates.some((date) => typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date))) {
            issues.push({ field: `${label}.availability.unavailableDates`, message: 'Unavailable dates must use YYYY-MM-DD format.' })
          } else if (new Set(availability.unavailableDates).size !== availability.unavailableDates.length) {
            issues.push({ field: `${label}.availability.unavailableDates`, message: 'Unavailable dates must be unique.' })
          }
        }
      }
      for (const [field, nestedSchema] of Object.entries(nestedRecordFields[name] ?? {})) {
        const values = record[field]
        if (!Array.isArray(values)) continue
        const nestedIds = new Set<string>()
        values.forEach((entry, nestedIndex) => {
          const nestedLabel = `${label}.${field}[${nestedIndex}]`
          issues.push(...validateRecord(entry, nestedSchema, nestedLabel))
          if (!isRecord(entry) || typeof entry.id !== 'string' || !entry.id.trim()) return
          if (nestedIds.has(entry.id)) issues.push({ field: `${nestedLabel}.id`, message: 'Nested record identifiers must be unique.' })
          nestedIds.add(entry.id)
          if (Array.isArray(entry.dietaryNeeds) && entry.dietaryNeeds.some((need) => typeof need !== 'string')) {
            issues.push({ field: `${nestedLabel}.dietaryNeeds`, message: 'Dietary needs must contain only strings.' })
          }
        })
      }
    })
    if (name === 'shifts') {
      for (const [seriesId, series] of shiftSeries) {
        if (series.positions.size !== series.length) {
          issues.push({ field: `shifts.${seriesId}`, message: 'Recurring shift series is incomplete.' })
        }
      }
    }
  }

  const settings = value.settings
  const settingsSchema: Record<string, FieldKind> = {
    pantryName: 'string',
    timezone: 'string',
    expiryWarningDays: 'number',
    appointmentSlotMinutes: 'number',
    appointmentCapacity: 'number',
    defaultVisitIntervalDays: 'number',
    theme: 'string',
  }
  issues.push(...validateRecord(settings, settingsSchema, 'settings'))
  if (isRecord(settings)) {
    if (typeof settings.expiryWarningDays === 'number' && settings.expiryWarningDays < 1) issues.push({ field: 'settings.expiryWarningDays', message: 'Expiry warning must be at least one day.' })
    if (typeof settings.appointmentCapacity === 'number' && settings.appointmentCapacity < 1) issues.push({ field: 'settings.appointmentCapacity', message: 'Appointment capacity must be positive.' })
    if (typeof settings.expiryWarningDays === 'number' && settings.expiryWarningDays > 90) issues.push({ field: 'settings.expiryWarningDays', message: 'Expiry warning cannot exceed 90 days.' })
    if (typeof settings.appointmentSlotMinutes === 'number'
      && (settings.appointmentSlotMinutes < 10 || settings.appointmentSlotMinutes > 120 || settings.appointmentSlotMinutes % 5 !== 0)) {
      issues.push({ field: 'settings.appointmentSlotMinutes', message: 'Appointment slots must be 10–120 minutes in five-minute increments.' })
    }
    if (typeof settings.appointmentCapacity === 'number' && settings.appointmentCapacity > 20) issues.push({ field: 'settings.appointmentCapacity', message: 'Appointment capacity cannot exceed 20.' })
    if (typeof settings.defaultVisitIntervalDays === 'number'
      && (settings.defaultVisitIntervalDays < 0 || settings.defaultVisitIntervalDays > 90)) {
      issues.push({ field: 'settings.defaultVisitIntervalDays', message: 'Visit interval must be between zero and 90 days.' })
    }
    if (typeof settings.theme === 'string' && !['light', 'dark', 'system'].includes(settings.theme)) issues.push({ field: 'settings.theme', message: 'Theme must be light, dark, or system.' })
  }
  if (issues.length) throw new Error(issues.map((issue) => issue.message).join(' '))
  return value as unknown as PantryState
}

export function createPantryBackup(state: PantryState, exportedAt = new Date()): string {
  validateBackupState(state)
  return JSON.stringify({
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_VERSION,
    exportedAt: exportedAt.toISOString(),
    state,
  }, null, 2)
}

export function parsePantryBackup(contents: string): PantryState {
  let value: unknown
  try {
    value = JSON.parse(contents)
  } catch {
    throw new Error('The selected file is not valid JSON.')
  }
  if (!isRecord(value) || value.format !== BACKUP_FORMAT) throw new Error('This file is not a PantryLink backup.')
  if (value.formatVersion !== BACKUP_VERSION) throw new Error('This PantryLink backup version is not supported.')
  if (typeof value.exportedAt !== 'string' || !Number.isFinite(Date.parse(value.exportedAt))) throw new Error('Backup export timestamp is invalid.')
  return validateBackupState(value.state)
}
