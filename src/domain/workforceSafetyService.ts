import { daysBetween, shiftConflicts, todayISO } from './rules'
import type { ID, ISODate, Shift, ValidationIssue, Volunteer, VolunteerHours } from './types'
import type { ShiftAssignmentDecision, ShiftRequirement, TrainingCourse, TrainingRecord } from './operations'

export type OnboardingStatus = 'invited' | 'application' | 'screening' | 'orientation' | 'active' | 'paused' | 'declined'
export type IncidentSeverity = 'near-miss' | 'minor' | 'moderate' | 'serious' | 'critical'
export type IncidentStatus = 'reported' | 'triaged' | 'investigating' | 'corrective-action' | 'closed'
export type InspectionResult = 'pass' | 'conditional' | 'fail'

export interface VolunteerApplication {
  id: ID
  volunteerId?: ID
  displayName: string
  email: string
  phone: string
  status: OnboardingStatus
  availability: string[]
  interests: string[]
  accessibilityNeeds: string[]
  emergencyContactRecorded: boolean
  backgroundCheckRequired: boolean
  backgroundCheckState: 'not-required' | 'pending' | 'clear' | 'review' | 'expired'
  appliedOn: ISODate
  notes: string
}

export interface VolunteerSkill {
  id: ID
  volunteerId: ID
  skill: string
  proficiency: 'learning' | 'independent' | 'trainer'
  verifiedOn: ISODate
  verifiedBy: string
  expiresOn?: ISODate
}

export interface Certification {
  id: ID
  volunteerId: ID
  name: string
  issuer: string
  issuedOn: ISODate
  expiresOn?: ISODate
  verificationReference: string
  status: 'current' | 'expiring' | 'expired' | 'revoked'
}

export interface TimeEntryApproval {
  id: ID
  hoursId: ID
  decision: 'approved' | 'rejected' | 'returned'
  decidedAt: string
  decidedBy: string
  reason?: string
}

export interface RecognitionMilestone {
  id: ID
  name: string
  thresholdHours: number
  active: boolean
  message: string
}

export interface EarnedRecognition {
  volunteerId: ID
  milestoneId: ID
  earnedOn: ISODate
  hoursAtEarning: number
}

export interface SafetyIncident {
  id: ID
  reference: string
  occurredAt: string
  reportedAt: string
  locationId: ID
  severity: IncidentSeverity
  status: IncidentStatus
  category: 'injury' | 'food-safety' | 'vehicle' | 'security' | 'privacy' | 'equipment' | 'near-miss'
  reporterAlias: string
  description: string
  immediateActions: string
  peopleAffectedCount: number
  lotIds: ID[]
  confidential: boolean
  supervisorNotifiedAt?: string
}

export interface CorrectiveAction {
  id: ID
  incidentId: ID
  description: string
  owner: string
  dueOn: ISODate
  status: 'open' | 'in-progress' | 'completed' | 'cancelled'
  completedOn?: ISODate
  evidence: string
}

export interface SanitationChecklistItem {
  id: ID
  label: string
  required: boolean
  frequency: 'per-shift' | 'daily' | 'weekly' | 'monthly'
}

export interface SanitationInspection {
  id: ID
  locationId: ID
  inspectedAt: string
  inspector: string
  result: InspectionResult
  responses: Array<{ itemId: ID; passed: boolean; note: string }>
  correctiveActionIds: ID[]
  nextDueOn: ISODate
}

export interface TemperatureLog {
  id: ID
  locationId: ID
  recordedAt: string
  celsius: number
  minimum: number
  maximum: number
  recordedBy: string
  correctiveAction: string
  resolvedAt?: string
}

export function validateVolunteerApplication(application: VolunteerApplication): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (application.displayName.trim().length < 2) issues.push({ field: 'displayName', message: 'Display name is required.' })
  if (!/^[^\s@]+@[^\s@]+\.example$/.test(application.email) && !application.email.endsWith('.example.invalid')) {
    issues.push({ field: 'email', message: 'Demo volunteer email must use a reserved fictional domain.' })
  }
  if (!application.availability.length) issues.push({ field: 'availability', message: 'Select at least one availability window.' })
  if (!application.interests.length) issues.push({ field: 'interests', message: 'Select at least one volunteer interest.' })
  if (application.backgroundCheckRequired && application.backgroundCheckState === 'not-required') {
    issues.push({ field: 'backgroundCheckState', message: 'Required screening cannot be marked not required.' })
  }
  return issues
}

export function transitionOnboarding(application: VolunteerApplication, status: OnboardingStatus): VolunteerApplication {
  const allowed: Record<OnboardingStatus, OnboardingStatus[]> = {
    invited: ['application', 'declined'],
    application: ['screening', 'declined'],
    screening: ['orientation', 'paused', 'declined'],
    orientation: ['active', 'paused', 'declined'],
    active: ['paused'],
    paused: ['screening', 'orientation', 'active', 'declined'],
    declined: [],
  }
  if (!allowed[application.status].includes(status)) throw new Error(`Cannot move onboarding from ${application.status} to ${status}.`)
  if (status === 'active' && application.backgroundCheckRequired && application.backgroundCheckState !== 'clear') {
    throw new Error('Required background screening must be clear before activation.')
  }
  return { ...application, status }
}

export function trainingState(record: TrainingRecord, course: TrainingCourse, asOf = todayISO()): TrainingRecord['state'] {
  if (record.state === 'waived') return 'waived'
  if (!record.completedOn) return record.startedOn ? 'in-progress' : 'not-started'
  const expiry = record.expiresOn ?? (course.validityDays
    ? new Date(new Date(`${record.completedOn}T00:00:00Z`).getTime() + course.validityDays * 86400000).toISOString().slice(0, 10)
    : undefined)
  return expiry && expiry < asOf ? 'expired' : 'completed'
}

export function assignVolunteer(
  volunteer: Volunteer,
  shift: Shift,
  shifts: Shift[],
  requirements: ShiftRequirement[],
  skills: VolunteerSkill[],
  courses: TrainingCourse[],
  training: TrainingRecord[],
  asOf = todayISO(),
): ShiftAssignmentDecision {
  const volunteerSkills = skills.filter((entry) => entry.volunteerId === volunteer.id
    && (!entry.expiresOn || entry.expiresOn >= asOf))
  const missingSkills = requirements.filter((requirement) =>
    !volunteerSkills.some((entry) => entry.skill === requirement.skill && entry.proficiency !== 'learning'))
    .map((requirement) => requirement.skill)
  const requiredCourseIds = [...new Set(requirements.flatMap((requirement) => requirement.trainingCourseIds))]
  const missingTraining = requiredCourseIds.filter((courseId) => {
    const course = courses.find((entry) => entry.id === courseId && entry.active)
    const record = training.find((entry) => entry.volunteerId === volunteer.id && entry.courseId === courseId)
    return !course || !record || !['completed', 'waived'].includes(trainingState(record, course, asOf))
  })
  const conflicts = shiftConflicts(shifts, volunteer.id, shift).map((entry) => entry.id)
  const capacityRemaining = Math.max(0, shift.capacity - shift.volunteerIds.length)
  const reasons: string[] = []
  if (!volunteer.active) reasons.push('Volunteer is inactive.')
  if (capacityRemaining === 0 && !shift.volunteerIds.includes(volunteer.id)) reasons.push('Shift is full.')
  if (missingSkills.length) reasons.push(`Missing skills: ${missingSkills.join(', ')}.`)
  if (missingTraining.length) reasons.push(`Missing training: ${missingTraining.join(', ')}.`)
  if (conflicts.length) reasons.push('Volunteer has an overlapping shift.')
  return {
    allowed: reasons.length === 0,
    volunteerId: volunteer.id,
    shiftId: shift.id,
    missingSkills,
    missingTraining,
    conflicts,
    capacityRemaining,
    reasons,
  }
}

export function approveTimeEntry(
  hours: VolunteerHours,
  decision: TimeEntryApproval,
  shift: Shift | undefined,
): VolunteerHours {
  if (decision.hoursId !== hours.id) throw new Error('Approval does not belong to this time entry.')
  if (hours.approved) throw new Error('Time entry is already approved.')
  if (decision.decision !== 'approved' && !decision.reason?.trim()) throw new Error('Returned or rejected time requires a reason.')
  if (shift) {
    const maximum = (new Date(shift.endsAt).getTime() - new Date(shift.startsAt).getTime()) / 3600000 + 1
    if (hours.hours > maximum) throw new Error('Reported hours materially exceed the related shift.')
  }
  return { ...hours, approved: decision.decision === 'approved', notes: decision.decision === 'approved' ? hours.notes : `${hours.notes}\n${decision.decision}: ${decision.reason}`.trim() }
}

export function earnedRecognitions(
  volunteerId: ID,
  hours: VolunteerHours[],
  milestones: RecognitionMilestone[],
  existing: EarnedRecognition[],
  asOf = todayISO(),
): EarnedRecognition[] {
  const total = hours.filter((entry) => entry.volunteerId === volunteerId && entry.approved && entry.date <= asOf)
    .reduce((sum, entry) => sum + entry.hours, 0)
  const existingIds = new Set(existing.filter((entry) => entry.volunteerId === volunteerId).map((entry) => entry.milestoneId))
  return milestones.filter((milestone) => milestone.active && total >= milestone.thresholdHours && !existingIds.has(milestone.id))
    .map((milestone) => ({ volunteerId, milestoneId: milestone.id, earnedOn: asOf, hoursAtEarning: total }))
}

export function validateIncident(incident: SafetyIncident): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!/^INC-\d{4}-\d{4,}$/.test(incident.reference)) issues.push({ field: 'reference', message: 'Incident reference must use INC-YYYY-sequence.' })
  if (incident.reportedAt < incident.occurredAt) issues.push({ field: 'reportedAt', message: 'Report time cannot precede occurrence time.' })
  if (incident.description.trim().length < 20) issues.push({ field: 'description', message: 'Describe what happened with at least 20 characters.' })
  if (!incident.immediateActions.trim()) issues.push({ field: 'immediateActions', message: 'Record immediate safety actions.' })
  if (incident.peopleAffectedCount < 0 || !Number.isInteger(incident.peopleAffectedCount)) issues.push({ field: 'peopleAffectedCount', message: 'People affected must be a whole nonnegative number.' })
  if (['serious', 'critical'].includes(incident.severity) && !incident.supervisorNotifiedAt) {
    issues.push({ field: 'supervisorNotifiedAt', message: 'Serious and critical incidents require supervisor notification.' })
  }
  return issues
}

export function transitionIncident(incident: SafetyIncident, status: IncidentStatus): SafetyIncident {
  const allowed: Record<IncidentStatus, IncidentStatus[]> = {
    reported: ['triaged'],
    triaged: ['investigating', 'corrective-action', 'closed'],
    investigating: ['corrective-action', 'closed'],
    'corrective-action': ['investigating', 'closed'],
    closed: [],
  }
  if (!allowed[incident.status].includes(status)) throw new Error(`Cannot move incident from ${incident.status} to ${status}.`)
  return { ...incident, status }
}

export function canCloseIncident(incident: SafetyIncident, actions: CorrectiveAction[]): { allowed: boolean; reasons: string[] } {
  const reasons: string[] = []
  const related = actions.filter((action) => action.incidentId === incident.id && action.status !== 'cancelled')
  if (related.some((action) => action.status !== 'completed')) reasons.push('All corrective actions must be completed.')
  if (['serious', 'critical'].includes(incident.severity) && !related.length) reasons.push('Serious incidents require at least one corrective action.')
  if (validateIncident(incident).length) reasons.push('Incident record has unresolved validation issues.')
  return { allowed: reasons.length === 0, reasons }
}

export function overdueCorrectiveActions(actions: CorrectiveAction[], asOf = todayISO()): CorrectiveAction[] {
  return actions.filter((action) => ['open', 'in-progress'].includes(action.status) && action.dueOn < asOf)
    .toSorted((a, b) => a.dueOn.localeCompare(b.dueOn))
}

export function evaluateSanitationInspection(
  inspection: SanitationInspection,
  checklist: SanitationChecklistItem[],
): InspectionResult {
  const responseMap = new Map(inspection.responses.map((response) => [response.itemId, response]))
  const missingRequired = checklist.some((item) => item.required && !responseMap.has(item.id))
  const failedRequired = checklist.some((item) => item.required && responseMap.get(item.id)?.passed === false)
  const failedOptional = checklist.some((item) => !item.required && responseMap.get(item.id)?.passed === false)
  if (missingRequired || failedRequired) return 'fail'
  if (failedOptional) return 'conditional'
  return 'pass'
}

export function temperatureException(log: TemperatureLog): { exception: boolean; severity: 'none' | 'warning' | 'critical'; message: string } {
  if (log.celsius >= log.minimum && log.celsius <= log.maximum) return { exception: false, severity: 'none', message: 'Temperature is within range.' }
  const deviation = log.celsius < log.minimum ? log.minimum - log.celsius : log.celsius - log.maximum
  return {
    exception: true,
    severity: deviation >= 5 ? 'critical' : 'warning',
    message: `${log.celsius}°C is ${deviation.toFixed(1)}°C outside the allowed range.`,
  }
}

export function temperatureCompliance(logs: TemperatureLog[], from: ISODate, to: ISODate): {
  readings: number
  exceptions: number
  unresolved: number
  compliancePercent: number
} {
  const selected = logs.filter((log) => log.recordedAt.slice(0, 10) >= from && log.recordedAt.slice(0, 10) <= to)
  const exceptions = selected.filter((log) => temperatureException(log).exception)
  return {
    readings: selected.length,
    exceptions: exceptions.length,
    unresolved: exceptions.filter((log) => !log.resolvedAt).length,
    compliancePercent: selected.length ? Number(((selected.length - exceptions.length) / selected.length * 100).toFixed(1)) : 100,
  }
}

export function certificationRenewals(certifications: Certification[], withinDays: number, asOf = todayISO()): Certification[] {
  return certifications.filter((certification) => certification.expiresOn
    && daysBetween(asOf, certification.expiresOn) >= 0
    && daysBetween(asOf, certification.expiresOn) <= withinDays)
    .toSorted((a, b) => (a.expiresOn ?? '').localeCompare(b.expiresOn ?? ''))
}
