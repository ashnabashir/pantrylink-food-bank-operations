import type { Appointment, Household, ID, ISODate, ValidationIssue } from './types'

export type SlotStatus = 'open' | 'limited' | 'full' | 'closed'
export type VerificationMethod = 'document' | 'self-attestation' | 'categorical' | 'electronic-match'
export type AppealStatus = 'draft' | 'submitted' | 'assigned' | 'reviewing' | 'upheld' | 'reversed' | 'withdrawn'

export interface ServiceSite {
  id: ID
  name: string
  timeZone: string
  active: boolean
  appointmentChannels: Appointment['channel'][]
  accessibilityFeatures: string[]
  maximumQueue: number
  defaultSlotMinutes: number
  defaultStations: number
}

export interface ServiceProgram {
  id: ID
  name: string
  active: boolean
  appointmentRequired: boolean
  visitIntervalDays: number
  maximumVisitsPerPeriod?: number
  periodDays?: number
  householdSizeWeighting: boolean
  allowedSites: ID[]
  eligibilityRuleId?: ID
}

export interface ScheduleTemplate {
  id: ID
  siteId: ID
  programIds: ID[]
  name: string
  startsOn: ISODate
  endsOn?: ISODate
  weekdays: number[]
  opensAt: string
  closesAt: string
  slotMinutes: number
  stations: number
  appointmentsPerStation: number
  reservedWalkIns: number
  active: boolean
}

export interface ScheduleException {
  id: ID
  siteId: ID
  date: ISODate
  kind: 'closed' | 'modified-hours' | 'capacity-adjustment'
  reason: string
  opensAt?: string
  closesAt?: string
  stationAdjustment?: number
  appointmentAdjustment?: number
  approvedBy: string
}

export interface AppointmentSlot {
  id: ID
  siteId: ID
  programIds: ID[]
  startsAt: string
  endsAt: string
  stations: number
  appointmentCapacity: number
  walkInCapacity: number
  bookedAppointments: number
  checkedIn: number
  walkInsWaiting: number
  status: SlotStatus
  exceptionReason?: string
}

export interface AppointmentRequest {
  id: ID
  householdId: ID
  programId: ID
  siteId: ID
  preferredStartsAt: string
  channel: Appointment['channel']
  partySize: number
  accessibilityNeeds: string[]
  interpreterLanguage?: string
  transportationWindow?: { startsAt: string; endsAt: string }
  notes: string
}

export interface BookingDecision {
  allowed: boolean
  slotId?: ID
  reasons: string[]
  warnings: string[]
  alternatives: AppointmentSlot[]
}

export interface WaitlistEntry {
  id: ID
  request: AppointmentRequest
  joinedAt: string
  priority: 'standard' | 'recertification-deadline' | 'accessibility' | 'urgent-food-need'
  offeredSlotId?: ID
  offeredAt?: string
  offerExpiresAt?: string
  status: 'waiting' | 'offered' | 'accepted' | 'declined' | 'expired' | 'removed'
}

export interface CheckInRecord {
  id: ID
  appointmentId: ID
  arrivedAt: string
  checkedInBy: string
  partySize: number
  identityMethod: 'case-number' | 'appointment-code' | 'assisted-lookup'
  accommodationConfirmed: boolean
  eligibilityConfirmed: boolean
  queuePriority: 'standard' | 'accommodation' | 'urgent'
  notes: string
}

export interface NoShowPolicy {
  graceMinutes: number
  autoMarkMinutes: number
  outreachAfterCount: number
  rollingWindowDays: number
  suspendSelfSchedulingAfterCount?: number
  neverBlocksEmergencyFood: boolean
}

export interface NoShowSummary {
  householdId: ID
  count: number
  outreachRequired: boolean
  selfSchedulingAllowed: boolean
  emergencyFoodAllowed: boolean
  reasons: string[]
}

export interface EligibilityRule {
  id: ID
  name: string
  programId: ID
  active: boolean
  effectiveOn: ISODate
  endsOn?: ISODate
  incomePeriod: 'monthly' | 'annual'
  incomeLimits: Record<number, number>
  additionalPersonIncrement: number
  categoricalPrograms: string[]
  residencyRequired: boolean
  serviceAreas: string[]
  certificationDays: number
  recertificationLeadDays: number
  allowsSelfAttestation: boolean
  emergencyOverrideDays: number
}

export interface EligibilityApplication {
  id: ID
  householdId: ID
  programId: ID
  submittedOn: ISODate
  householdSize: number
  reportedIncome: number
  incomePeriod: 'monthly' | 'annual'
  categoricalPrograms: string[]
  serviceArea: string
  emergencyNeed: boolean
  attestedByAlias: string
  status: 'draft' | 'submitted' | 'pending-verification' | 'approved' | 'denied' | 'withdrawn'
}

export interface VerificationRequirement {
  id: ID
  applicationId: ID
  kind: 'identity' | 'residency' | 'income' | 'categorical-enrollment' | 'household-composition'
  required: boolean
  method?: VerificationMethod
  state: 'needed' | 'requested' | 'received' | 'verified' | 'rejected' | 'waived'
  metadataReference?: string
  receivedOn?: ISODate
  verifiedOn?: ISODate
  verifiedBy?: string
  expiresOn?: ISODate
  rejectionReason?: string
  waiverReason?: string
}

export interface EligibilityEvaluation {
  applicationId: ID
  eligible: boolean
  provisional: boolean
  basis?: 'income' | 'categorical' | 'emergency'
  incomeLimit: number
  normalizedIncome: number
  missingRequirements: VerificationRequirement['kind'][]
  reasons: string[]
  issues: ValidationIssue[]
  certificationEndsOn?: ISODate
}

export interface RecertificationCase {
  id: ID
  householdId: ID
  programId: ID
  currentCertificationEndsOn: ISODate
  dueOn: ISODate
  openedOn: ISODate
  status: 'not-started' | 'contacting' | 'in-progress' | 'ready-review' | 'completed' | 'closed-ineligible'
  contactAttempts: ContactAttempt[]
  requirements: VerificationRequirement[]
  assignedTo?: string
  decisionId?: ID
}

export interface ContactAttempt {
  id: ID
  attemptedAt: string
  channel: 'phone' | 'sms' | 'email' | 'letter' | 'in-person'
  consentConfirmed: boolean
  outcome: 'reached' | 'message-left' | 'no-answer' | 'invalid-destination' | 'declined'
  actor: string
  notes: string
}

export interface EligibilityDecisionRecord {
  id: ID
  applicationId: ID
  householdId: ID
  programId: ID
  decision: 'approved' | 'denied' | 'provisional'
  basis?: EligibilityEvaluation['basis']
  decidedOn: ISODate
  effectiveOn: ISODate
  expiresOn?: ISODate
  decidedBy: string
  reasonCodes: string[]
  explanation: string
  appealBy?: ISODate
  supersedesDecisionId?: ID
}

export interface EligibilityAppeal {
  id: ID
  decisionId: ID
  householdId: ID
  filedOn: ISODate
  status: AppealStatus
  reason: string
  requestedAccommodation?: string
  assignedReviewer?: string
  reviewDueOn: ISODate
  evidenceMetadata: string[]
  resolution?: string
  resolvedOn?: ISODate
  resolvedBy?: string
}

function isoDateAt(date: ISODate, time: string): Date {
  return new Date(`${date}T${time}:00Z`)
}

function dateOnly(value: Date): ISODate {
  return value.toISOString().slice(0, 10)
}

export function validateScheduleTemplate(template: ScheduleTemplate, sites: ServiceSite[], programs: ServiceProgram[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!sites.some((site) => site.id === template.siteId && site.active)) issues.push({ field: 'siteId', message: 'Template requires an active service site.' })
  if (!template.name.trim()) issues.push({ field: 'name', message: 'Schedule name is required.' })
  if (!template.weekdays.length || template.weekdays.some((day) => day < 0 || day > 6)) issues.push({ field: 'weekdays', message: 'Select valid service weekdays.' })
  if (new Set(template.weekdays).size !== template.weekdays.length) issues.push({ field: 'weekdays', message: 'Service weekdays cannot repeat.' })
  if (template.closesAt <= template.opensAt) issues.push({ field: 'closesAt', message: 'Closing time must follow opening time.' })
  if (![10, 15, 20, 30, 45, 60].includes(template.slotMinutes)) issues.push({ field: 'slotMinutes', message: 'Slot length must use an approved interval.' })
  if (template.stations < 1 || template.appointmentsPerStation < 1) issues.push({ field: 'capacity', message: 'Stations and appointments per station must be positive.' })
  if (template.reservedWalkIns < 0) issues.push({ field: 'reservedWalkIns', message: 'Reserved walk-ins cannot be negative.' })
  if (!template.programIds.length || template.programIds.some((id) => !programs.some((program) => program.id === id && program.active))) issues.push({ field: 'programIds', message: 'Template requires active programs.' })
  if (template.endsOn && template.endsOn < template.startsOn) issues.push({ field: 'endsOn', message: 'Schedule end cannot precede start.' })
  return issues
}

export function generateSlots(
  template: ScheduleTemplate,
  exceptions: ScheduleException[],
  appointments: Appointment[],
  from: ISODate,
  through: ISODate,
): AppointmentSlot[] {
  const slots: AppointmentSlot[] = []
  const cursor = new Date(`${from}T12:00:00Z`)
  const final = new Date(`${through}T12:00:00Z`)
  while (cursor <= final) {
    const date = dateOnly(cursor)
    if (date >= template.startsOn && (!template.endsOn || date <= template.endsOn) && template.weekdays.includes(cursor.getUTCDay())) {
      const exception = exceptions.find((entry) => entry.siteId === template.siteId && entry.date === date)
      if (exception?.kind !== 'closed') {
        const opensAt = exception?.opensAt ?? template.opensAt
        const closesAt = exception?.closesAt ?? template.closesAt
        const open = isoDateAt(date, opensAt)
        const close = isoDateAt(date, closesAt)
        const stations = Math.max(0, template.stations + (exception?.stationAdjustment ?? 0))
        for (let starts = open; starts < close; starts = new Date(starts.getTime() + template.slotMinutes * 60000)) {
          const ends = new Date(starts.getTime() + template.slotMinutes * 60000)
          if (ends > close) break
          const startsAt = starts.toISOString()
          const endsAt = ends.toISOString()
          const booked = appointments.filter((appointment) => appointment.startsAt === startsAt && !['cancelled', 'no-show'].includes(appointment.status)).length
          const appointmentCapacity = Math.max(0, stations * template.appointmentsPerStation + (exception?.appointmentAdjustment ?? 0))
          const remaining = appointmentCapacity - booked
          slots.push({
            id: `${template.id}-${startsAt}`,
            siteId: template.siteId,
            programIds: template.programIds,
            startsAt,
            endsAt,
            stations,
            appointmentCapacity,
            walkInCapacity: Math.max(0, template.reservedWalkIns),
            bookedAppointments: booked,
            checkedIn: 0,
            walkInsWaiting: 0,
            status: appointmentCapacity <= 0 ? 'closed' : remaining <= 0 ? 'full' : remaining <= Math.max(1, appointmentCapacity * .2) ? 'limited' : 'open',
            exceptionReason: exception?.reason,
          })
        }
      }
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return slots
}

export function validateAppointmentRequest(request: AppointmentRequest, sites: ServiceSite[], programs: ServiceProgram[], households: Household[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const site = sites.find((entry) => entry.id === request.siteId && entry.active)
  const program = programs.find((entry) => entry.id === request.programId && entry.active)
  if (!households.some((entry) => entry.id === request.householdId)) issues.push({ field: 'householdId', message: 'Select a known household.' })
  if (!site) issues.push({ field: 'siteId', message: 'Select an active site.' })
  if (!program) issues.push({ field: 'programId', message: 'Select an active program.' })
  if (program && !program.allowedSites.includes(request.siteId)) issues.push({ field: 'siteId', message: 'Program is not offered at the selected site.' })
  if (site && !site.appointmentChannels.includes(request.channel)) issues.push({ field: 'channel', message: 'Site does not support this booking channel.' })
  if (!Number.isInteger(request.partySize) || request.partySize < 1 || request.partySize > 30) issues.push({ field: 'partySize', message: 'Party size must be between 1 and 30.' })
  if (request.interpreterLanguage !== undefined && !request.interpreterLanguage.trim()) issues.push({ field: 'interpreterLanguage', message: 'Interpreter language cannot be blank.' })
  if (request.transportationWindow && request.transportationWindow.endsAt <= request.transportationWindow.startsAt) issues.push({ field: 'transportationWindow', message: 'Transportation window end must follow start.' })
  return issues
}

function slotFitsRequest(slot: AppointmentSlot, request: AppointmentRequest): boolean {
  if (slot.siteId !== request.siteId || !slot.programIds.includes(request.programId)) return false
  if (!['open', 'limited'].includes(slot.status) || slot.bookedAppointments >= slot.appointmentCapacity) return false
  if (request.transportationWindow && (slot.startsAt < request.transportationWindow.startsAt || slot.endsAt > request.transportationWindow.endsAt)) return false
  return true
}

export function decideBooking(request: AppointmentRequest, slots: AppointmentSlot[], existing: Appointment[], programs: ServiceProgram[]): BookingDecision {
  const reasons: string[] = []
  const warnings: string[] = []
  const program = programs.find((entry) => entry.id === request.programId)
  const desired = slots.find((slot) => slot.startsAt === request.preferredStartsAt && slot.siteId === request.siteId)
  const duplicate = existing.some((appointment) => appointment.householdId === request.householdId && appointment.startsAt === request.preferredStartsAt && appointment.status !== 'cancelled')
  if (duplicate) reasons.push('Household already has an appointment at this time.')
  if (!desired) reasons.push('Requested time is not a published service slot.')
  else if (!slotFitsRequest(desired, request)) reasons.push(desired.status === 'full' ? 'Requested slot is full.' : 'Requested slot does not meet the service request.')
  if (!program?.appointmentRequired) warnings.push('Program permits walk-in service; booking remains optional.')
  if (request.accessibilityNeeds.length) warnings.push('Confirm requested accommodations before arrival.')
  if (request.interpreterLanguage) warnings.push(`Arrange a qualified ${request.interpreterLanguage} interpreter.`)
  const alternatives = slots.filter((slot) => slotFitsRequest(slot, request) && slot.startsAt > request.preferredStartsAt).slice(0, 3)
  return { allowed: reasons.length === 0, slotId: reasons.length ? undefined : desired?.id, reasons, warnings, alternatives }
}

export function prioritizeWaitlist(entries: WaitlistEntry[]): WaitlistEntry[] {
  const priority: Record<WaitlistEntry['priority'], number> = { 'urgent-food-need': 0, 'recertification-deadline': 1, accessibility: 2, standard: 3 }
  return entries.filter((entry) => entry.status === 'waiting').toSorted((left, right) => priority[left.priority] - priority[right.priority] || left.joinedAt.localeCompare(right.joinedAt))
}

export function offerWaitlistSlot(entry: WaitlistEntry, slot: AppointmentSlot, at = new Date().toISOString(), offerMinutes = 120): WaitlistEntry {
  if (entry.status !== 'waiting') throw new Error('Only waiting entries can receive an offer.')
  if (!slotFitsRequest(slot, entry.request)) throw new Error('Slot does not satisfy the waitlist request.')
  const expires = new Date(new Date(at).getTime() + offerMinutes * 60000).toISOString()
  return { ...entry, status: 'offered', offeredSlotId: slot.id, offeredAt: at, offerExpiresAt: expires }
}

export function expireWaitlistOffers(entries: WaitlistEntry[], at = new Date()): WaitlistEntry[] {
  return entries.map((entry) => entry.status === 'offered' && entry.offerExpiresAt && new Date(entry.offerExpiresAt) < at ? { ...entry, status: 'expired' } : entry)
}

export function validateCheckIn(record: CheckInRecord, appointment: Appointment, slot: AppointmentSlot): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (record.appointmentId !== appointment.id) issues.push({ field: 'appointmentId', message: 'Check-in does not match appointment.' })
  if (appointment.startsAt !== slot.startsAt) issues.push({ field: 'slotId', message: 'Appointment does not belong to selected slot.' })
  if (!['scheduled', 'checked-in'].includes(appointment.status)) issues.push({ field: 'status', message: 'Appointment is not eligible for check-in.' })
  if (record.partySize < 1 || record.partySize > 30) issues.push({ field: 'partySize', message: 'Check-in party size must be between 1 and 30.' })
  if (!record.eligibilityConfirmed) issues.push({ field: 'eligibilityConfirmed', message: 'Eligibility must be confirmed or routed for override.' })
  if (record.queuePriority === 'accommodation' && !record.accommodationConfirmed) issues.push({ field: 'accommodationConfirmed', message: 'Accommodation priority requires confirmation.' })
  return issues
}

export function noShowSummary(
  householdId: ID,
  appointments: Appointment[],
  policy: NoShowPolicy,
  asOf = new Date(),
): NoShowSummary {
  const starts = new Date(asOf.getTime() - policy.rollingWindowDays * 86400000)
  const count = appointments.filter((appointment) => appointment.householdId === householdId && appointment.status === 'no-show' && new Date(appointment.startsAt) >= starts && new Date(appointment.startsAt) <= asOf).length
  const reasons: string[] = []
  const outreachRequired = count >= policy.outreachAfterCount
  const selfSchedulingAllowed = policy.suspendSelfSchedulingAfterCount === undefined || count < policy.suspendSelfSchedulingAfterCount
  if (outreachRequired) reasons.push('Offer barrier-sensitive outreach before the next appointment.')
  if (!selfSchedulingAllowed) reasons.push('Route scheduling through staff to review transportation and accessibility barriers.')
  if (policy.neverBlocksEmergencyFood) reasons.push('Emergency food remains available regardless of appointment history.')
  return { householdId, count, outreachRequired, selfSchedulingAllowed, emergencyFoodAllowed: policy.neverBlocksEmergencyFood, reasons }
}

export function incomeLimit(rule: EligibilityRule, householdSize: number): number {
  if (!Number.isInteger(householdSize) || householdSize < 1) return 0
  const sizes = Object.keys(rule.incomeLimits).map(Number).toSorted((left, right) => left - right)
  if (!sizes.length) return 0
  if (rule.incomeLimits[householdSize] !== undefined) return rule.incomeLimits[householdSize]
  const largest = sizes.at(-1)!
  if (householdSize > largest) return rule.incomeLimits[largest] + (householdSize - largest) * rule.additionalPersonIncrement
  const nearest = sizes.find((size) => size >= householdSize)!
  return rule.incomeLimits[nearest]
}

export function validateEligibilityApplication(application: EligibilityApplication, rule: EligibilityRule, households: Household[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!households.some((household) => household.id === application.householdId)) issues.push({ field: 'householdId', message: 'Application requires a known household.' })
  if (application.programId !== rule.programId) issues.push({ field: 'programId', message: 'Application and eligibility rule program do not match.' })
  if (!Number.isInteger(application.householdSize) || application.householdSize < 1 || application.householdSize > 30) issues.push({ field: 'householdSize', message: 'Household size must be between 1 and 30.' })
  if (!Number.isFinite(application.reportedIncome) || application.reportedIncome < 0) issues.push({ field: 'reportedIncome', message: 'Reported income must be zero or greater.' })
  if (!application.attestedByAlias.trim()) issues.push({ field: 'attestedByAlias', message: 'Attesting household alias is required.' })
  if (rule.residencyRequired && !application.serviceArea.trim()) issues.push({ field: 'serviceArea', message: 'Service area is required.' })
  if (application.submittedOn < rule.effectiveOn || (rule.endsOn && application.submittedOn > rule.endsOn)) issues.push({ field: 'submittedOn', message: 'No eligibility rule is effective on the application date.' })
  return issues
}

export function evaluateEligibility(
  application: EligibilityApplication,
  rule: EligibilityRule,
  requirements: VerificationRequirement[],
): EligibilityEvaluation {
  const issues: ValidationIssue[] = []
  const reasons: string[] = []
  const normalizedIncome = application.incomePeriod === rule.incomePeriod ? application.reportedIncome : rule.incomePeriod === 'annual' ? application.reportedIncome * 12 : application.reportedIncome / 12
  const limit = incomeLimit(rule, application.householdSize)
  const categorical = application.categoricalPrograms.find((program) => rule.categoricalPrograms.map((entry) => entry.toLocaleLowerCase()).includes(program.toLocaleLowerCase()))
  const incomeEligible = normalizedIncome <= limit
  const residencyEligible = !rule.residencyRequired || rule.serviceAreas.includes(application.serviceArea)
  const missingRequirements = requirements.filter((requirement) => requirement.required && !['verified', 'waived'].includes(requirement.state)).map((requirement) => requirement.kind)
  let basis: EligibilityEvaluation['basis']
  let provisional = false
  if (application.emergencyNeed && rule.emergencyOverrideDays > 0) {
    basis = 'emergency'
    provisional = true
    reasons.push(`Emergency provisional eligibility for ${rule.emergencyOverrideDays} days.`)
  } else if (categorical) {
    basis = 'categorical'
    reasons.push(`Categorically eligible through ${categorical}.`)
  } else if (incomeEligible) {
    basis = 'income'
    reasons.push('Normalized reported income is within the program limit.')
  } else reasons.push('Normalized reported income exceeds the program limit.')
  if (!residencyEligible) reasons.push('Household service area is outside the program area.')
  if (missingRequirements.length && !provisional) reasons.push('Required verification remains incomplete.')
  if (!rule.active) issues.push({ field: 'rule', message: 'Eligibility rule is inactive.' })
  const eligible = Boolean(rule.active && basis && residencyEligible && (provisional || !missingRequirements.length))
  const days = provisional ? rule.emergencyOverrideDays : rule.certificationDays
  const end = new Date(`${application.submittedOn}T12:00:00Z`)
  end.setUTCDate(end.getUTCDate() + days)
  return { applicationId: application.id, eligible, provisional, basis, incomeLimit: limit, normalizedIncome: Number(normalizedIncome.toFixed(2)), missingRequirements: [...new Set(missingRequirements)], reasons, issues, certificationEndsOn: eligible ? dateOnly(end) : undefined }
}

export function createEligibilityDecision(
  id: ID,
  application: EligibilityApplication,
  evaluation: EligibilityEvaluation,
  actor: string,
): EligibilityDecisionRecord {
  const decision = evaluation.eligible ? evaluation.provisional ? 'provisional' : 'approved' : 'denied'
  const appeal = new Date(`${application.submittedOn}T12:00:00Z`)
  appeal.setUTCDate(appeal.getUTCDate() + 30)
  return {
    id,
    applicationId: application.id,
    householdId: application.householdId,
    programId: application.programId,
    decision,
    basis: evaluation.basis,
    decidedOn: application.submittedOn,
    effectiveOn: application.submittedOn,
    expiresOn: evaluation.certificationEndsOn,
    decidedBy: actor,
    reasonCodes: evaluation.reasons,
    explanation: evaluation.reasons.join(' '),
    appealBy: decision === 'denied' ? dateOnly(appeal) : undefined,
  }
}

export function recertificationPriority(cases: RecertificationCase[], asOf: ISODate): RecertificationCase[] {
  const rank: Record<RecertificationCase['status'], number> = { 'ready-review': 0, 'in-progress': 1, contacting: 2, 'not-started': 3, completed: 4, 'closed-ineligible': 5 }
  return cases.filter((entry) => !['completed', 'closed-ineligible'].includes(entry.status)).toSorted((left, right) => {
    const leftOverdue = left.dueOn < asOf ? 0 : 1
    const rightOverdue = right.dueOn < asOf ? 0 : 1
    return leftOverdue - rightOverdue || left.dueOn.localeCompare(right.dueOn) || rank[left.status] - rank[right.status]
  })
}

export function validateContactAttempt(attempt: ContactAttempt): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (['phone', 'sms', 'email'].includes(attempt.channel) && !attempt.consentConfirmed) issues.push({ field: 'consentConfirmed', message: 'Digital or phone contact requires confirmed consent.' })
  if (!attempt.actor.trim()) issues.push({ field: 'actor', message: 'Contact attempt requires an actor alias.' })
  if (attempt.notes.length > 500) issues.push({ field: 'notes', message: 'Contact notes cannot exceed 500 characters.' })
  return issues
}

export function validateAppeal(appeal: EligibilityAppeal, decision: EligibilityDecisionRecord): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (appeal.decisionId !== decision.id || appeal.householdId !== decision.householdId) issues.push({ field: 'decisionId', message: 'Appeal does not match the decision and household.' })
  if (appeal.reason.trim().length < 10) issues.push({ field: 'reason', message: 'Appeal requires a meaningful reason.' })
  if (decision.appealBy && appeal.filedOn > decision.appealBy) issues.push({ field: 'filedOn', message: 'Appeal was filed after the deadline; record an exception review.' })
  if (appeal.reviewDueOn < appeal.filedOn) issues.push({ field: 'reviewDueOn', message: 'Review due date cannot precede filing.' })
  if (['upheld', 'reversed'].includes(appeal.status) && (!appeal.resolution?.trim() || !appeal.resolvedOn || !appeal.resolvedBy)) issues.push({ field: 'resolution', message: 'Resolved appeal requires outcome, date, and reviewer.' })
  if (appeal.assignedReviewer && appeal.assignedReviewer === decision.decidedBy) issues.push({ field: 'assignedReviewer', message: 'Appeal reviewer must be independent from the original decision maker.' })
  return issues
}
