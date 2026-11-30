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
