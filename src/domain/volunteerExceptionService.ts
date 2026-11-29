import type { ID, ISODate, ValidationIssue, Volunteer } from './types'
import type { PlannedShift, TimeEntry, VolunteerAvailability, VolunteerCredential } from './networkImpactService'
import { credentialState, shiftAssignmentDecision, timeEntryHours, validateTimeEntry } from './networkImpactService'

export interface CredentialBundle {
  volunteerId: ID
  credentials: VolunteerCredential[]
  reviewedOn: ISODate
  reviewedBy: string
  restrictions: string[]
}

export interface TimeException {
  id: ID
  entryId: ID
  volunteerId: ID
  kind: 'missed-punch' | 'overlap' | 'long-shift' | 'missing-break' | 'site-mismatch' | 'manual-correction'
  reportedAt: string
  reportedBy: string
  explanation: string
  proposedStart?: string
  proposedEnd?: string
  proposedBreakMinutes?: number
  status: 'open' | 'approved' | 'rejected'
  reviewedBy?: string
  reviewedAt?: string
}

export interface VolunteerReadiness {
  volunteerId: ID
  shiftId: ID
  ready: boolean
  credentialStates: Array<{ type: string; state: ReturnType<typeof credentialState> }>
  reasons: string[]
  projectedHours: number
}

export function validateCredentialBundle(bundle: CredentialBundle): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!bundle.reviewedBy.trim()) issues.push({ field: 'reviewedBy', message: 'Credential bundle requires a reviewer.' })
  if (bundle.credentials.some((credential) => credential.volunteerId !== bundle.volunteerId)) issues.push({ field: 'credentials', message: 'Credential belongs to another volunteer.' })
  if (new Set(bundle.credentials.map((credential) => credential.credentialType)).size !== bundle.credentials.length) issues.push({ field: 'credentials', message: 'Credential types must be unique within a bundle.' })
  return issues
}

export function volunteerReadiness(
  volunteer: Volunteer,
  shift: PlannedShift,
  availability: VolunteerAvailability | undefined,
  bundle: CredentialBundle,
  priorShifts: PlannedShift[],
  timeEntries: TimeEntry[],
  asOf: ISODate,
): VolunteerReadiness {
  const issues = validateCredentialBundle(bundle)
  const decision = shiftAssignmentDecision(
    volunteer.id,
    shift,
    availability,
    bundle.credentials,
    volunteer.skills,
    priorShifts,
    timeEntries,
  )
  const credentialStates = bundle.credentials.map((credential) => ({
    type: credential.credentialType,
    state: credentialState(credential, asOf),
  }))
  const inactive = credentialStates.filter((entry) => entry.state !== 'active')
  return {
    volunteerId: volunteer.id,
    shiftId: shift.id,
    ready: volunteer.active && decision.allowed && issues.length === 0 && inactive.length === 0,
    credentialStates,
    reasons: [
      ...issues.map((issue) => issue.message),
      ...decision.reasons,
      ...inactive.map((entry) => `${entry.type} credential is ${entry.state}.`),
      ...bundle.restrictions.map((restriction) => `Restriction: ${restriction}`),
    ],
    projectedHours: decision.projectedWeeklyHours,
  }
}

export function detectTimeExceptions(entry: TimeEntry, others: TimeEntry[]): TimeException[] {
  const exceptions: TimeException[] = []
  const create = (kind: TimeException['kind'], explanation: string): TimeException => ({
    id: `exception-${entry.id}-${kind}`,
    entryId: entry.id,
    volunteerId: entry.volunteerId,
    kind,
    reportedAt: new Date().toISOString(),
    reportedBy: 'Time control service',
    explanation,
    status: 'open',
  })
  validateTimeEntry(entry).forEach((issue) => exceptions.push(create(
    issue.field === 'breakMinutes' ? 'missing-break' : 'missed-punch',
    issue.message,
  )))
  if (timeEntryHours(entry) > 10) exceptions.push(create('long-shift', 'Net shift exceeds ten hours and requires review.'))
  if (others.some((other) => other.id !== entry.id && other.volunteerId === entry.volunteerId
    && Date.parse(other.startsAt) < Date.parse(entry.endsAt) && Date.parse(other.endsAt) > Date.parse(entry.startsAt))) {
    exceptions.push(create('overlap', 'Time entry overlaps another entry for this volunteer.'))
  }
  return exceptions
}

export function resolveTimeException(exception: TimeException, reviewer: string, approve: boolean): TimeException {
  if (exception.status !== 'open') throw new Error('Time exception has already been reviewed.')
  if (!reviewer.trim() || reviewer === exception.reportedBy) throw new Error('Time exception needs an independent reviewer.')
  return { ...exception, status: approve ? 'approved' : 'rejected', reviewedBy: reviewer, reviewedAt: new Date().toISOString() }
}

export function applyApprovedTimeException(entry: TimeEntry, exception: TimeException): TimeEntry {
  if (exception.entryId !== entry.id || exception.status !== 'approved') throw new Error('Approved exception must reference this time entry.')
  const changed: TimeEntry = {
    ...entry,
    startsAt: exception.proposedStart ?? entry.startsAt,
    endsAt: exception.proposedEnd ?? entry.endsAt,
    breakMinutes: exception.proposedBreakMinutes ?? entry.breakMinutes,
    status: 'corrected',
    notes: `${entry.notes} Correction ${exception.id}: ${exception.explanation}`.trim(),
  }
  const issues = validateTimeEntry(changed)
  if (issues.length) throw new Error(issues.map((issue) => issue.message).join(' '))
  return changed
}

export function expiringCredentialQueue(bundles: CredentialBundle[], asOf: ISODate): VolunteerCredential[] {
  return bundles.flatMap((bundle) => bundle.credentials)
    .filter((credential) => ['expiring', 'expired', 'suspended'].includes(credentialState(credential, asOf)))
    .toSorted((a, b) => (a.expiresOn ?? '9999-12-31').localeCompare(b.expiresOn ?? '9999-12-31'))
}
