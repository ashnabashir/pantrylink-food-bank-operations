import { describe, expect, it } from 'vitest'
import type { Appointment, Household } from './types'
import type {
  AppointmentRequest,
  AppointmentSlot,
  CheckInRecord,
  EligibilityApplication,
  EligibilityAppeal,
  EligibilityDecisionRecord,
  EligibilityRule,
  RecertificationCase,
  ScheduleTemplate,
  ServiceProgram,
  ServiceSite,
  VerificationRequirement,
  WaitlistEntry,
} from './servicePlanningService'
import {
  createEligibilityDecision,
  decideBooking,
  evaluateEligibility,
  expireWaitlistOffers,
  generateSlots,
  incomeLimit,
  noShowSummary,
  offerWaitlistSlot,
  prioritizeWaitlist,
  recertificationPriority,
  validateAppeal,
  validateAppointmentRequest,
  validateCheckIn,
  validateContactAttempt,
  validateEligibilityApplication,
  validateScheduleTemplate,
} from './servicePlanningService'

const site: ServiceSite = {
  id: 'site-main',
  name: 'Main pantry',
  timeZone: 'Local',
  active: true,
  appointmentChannels: ['online', 'phone', 'walk-in'],
  accessibilityFeatures: ['Step-free entrance', 'Seated waiting'],
  maximumQueue: 25,
  defaultSlotMinutes: 30,
  defaultStations: 2,
}

const program: ServiceProgram = {
  id: 'program-pantry',
  name: 'Community pantry',
  active: true,
  appointmentRequired: true,
  visitIntervalDays: 14,
  maximumVisitsPerPeriod: 2,
  periodDays: 30,
  householdSizeWeighting: true,
  allowedSites: [site.id],
  eligibilityRuleId: 'rule-pantry',
}

const template: ScheduleTemplate = {
  id: 'template-monday',
  siteId: site.id,
  programIds: [program.id],
  name: 'Monday service',
  startsOn: '2026-11-01',
  endsOn: '2026-12-31',
  weekdays: [1],
  opensAt: '09:00',
  closesAt: '11:00',
  slotMinutes: 30,
  stations: 2,
  appointmentsPerStation: 2,
  reservedWalkIns: 1,
  active: true,
}

const household: Household = {
  id: 'household-1',
  caseNumber: 'HH-1001',
  displayName: 'Maple household',
  neighborhood: 'North',
  householdSize: 3,
  members: [
    { id: 'member-1', ageBand: 'adult', dietaryNeeds: [] },
    { id: 'member-2', ageBand: 'adult', dietaryNeeds: [] },
    { id: 'member-3', ageBand: 'child', dietaryNeeds: [] },
  ],
  monthlyIncome: 1800,
  incomeLimit: 2500,
  eligibilityStatus: 'eligible',
  eligibilityExpiresOn: '2027-01-31',
  consentToText: true,
  phoneMasked: '***-***-0101',
  notes: '',
}

const request: AppointmentRequest = {
  id: 'request-1',
  householdId: household.id,
  programId: program.id,
  siteId: site.id,
  preferredStartsAt: '2026-11-30T09:00:00.000Z',
  channel: 'online',
  partySize: 3,
  accessibilityNeeds: ['Seated waiting'],
  interpreterLanguage: 'Spanish',
  notes: '',
}

const slots: AppointmentSlot[] = [
  { id: 'slot-one', siteId: site.id, programIds: [program.id], startsAt: request.preferredStartsAt, endsAt: '2026-11-30T09:30:00.000Z', stations: 2, appointmentCapacity: 4, walkInCapacity: 1, bookedAppointments: 2, checkedIn: 0, walkInsWaiting: 0, status: 'open' },
  { id: 'slot-two', siteId: site.id, programIds: [program.id], startsAt: '2026-11-30T09:30:00.000Z', endsAt: '2026-11-30T10:00:00.000Z', stations: 2, appointmentCapacity: 4, walkInCapacity: 1, bookedAppointments: 3, checkedIn: 0, walkInsWaiting: 0, status: 'limited' },
]

const rule: EligibilityRule = {
  id: 'rule-pantry',
  name: 'Community pantry eligibility',
  programId: program.id,
  active: true,
  effectiveOn: '2026-01-01',
  incomePeriod: 'monthly',
  incomeLimits: { 1: 1700, 2: 2300, 3: 2900, 4: 3500 },
  additionalPersonIncrement: 600,
  categoricalPrograms: ['SNAP', 'WIC'],
  residencyRequired: true,
  serviceAreas: ['North', 'Central'],
  certificationDays: 180,
  recertificationLeadDays: 30,
  allowsSelfAttestation: true,
  emergencyOverrideDays: 7,
}

const application: EligibilityApplication = {
  id: 'application-1',
  householdId: household.id,
  programId: program.id,
  submittedOn: '2026-11-29',
  householdSize: 3,
  reportedIncome: 1800,
  incomePeriod: 'monthly',
  categoricalPrograms: [],
  serviceArea: 'North',
  emergencyNeed: false,
  attestedByAlias: household.displayName,
  status: 'submitted',
}

const verified: VerificationRequirement[] = [
  { id: 'verification-income', applicationId: application.id, kind: 'income', required: true, method: 'document', state: 'verified', verifiedOn: '2026-11-29', verifiedBy: 'Eligibility specialist' },
  { id: 'verification-residency', applicationId: application.id, kind: 'residency', required: true, method: 'document', state: 'verified', verifiedOn: '2026-11-29', verifiedBy: 'Eligibility specialist' },
]

describe('schedule templates and generated slots', () => {
  it('accepts a coherent schedule template', () => {
    expect(validateScheduleTemplate(template, [site], [program])).toEqual([])
  })

  it('requires an active site', () => {
    expect(validateScheduleTemplate(template, [{ ...site, active: false }], [program]).some((issue) => issue.field === 'siteId')).toBe(true)
  })

  it('rejects repeated weekdays', () => {
    expect(validateScheduleTemplate({ ...template, weekdays: [1, 1] }, [site], [program]).some((issue) => issue.message.includes('repeat'))).toBe(true)
  })

  it('rejects closing before opening', () => {
    expect(validateScheduleTemplate({ ...template, closesAt: '08:00' }, [site], [program]).some((issue) => issue.field === 'closesAt')).toBe(true)
  })

  it('requires approved slot intervals', () => {
    expect(validateScheduleTemplate({ ...template, slotMinutes: 17 }, [site], [program]).some((issue) => issue.field === 'slotMinutes')).toBe(true)
  })

  it('generates slots only on configured weekdays', () => {
    const generated = generateSlots(template, [], [], '2026-11-29', '2026-12-01')
    expect(generated).toHaveLength(4)
    expect(generated.every((slot) => slot.startsAt.startsWith('2026-11-30'))).toBe(true)
  })

  it('applies full-day closure exceptions', () => {
    const generated = generateSlots(template, [{ id: 'closed', siteId: site.id, date: '2026-11-30', kind: 'closed', reason: 'Safety inspection', approvedBy: 'Supervisor' }], [], '2026-11-29', '2026-12-01')
    expect(generated).toEqual([])
  })

  it('applies modified hours', () => {
    const generated = generateSlots(template, [{ id: 'hours', siteId: site.id, date: '2026-11-30', kind: 'modified-hours', reason: 'Staff meeting', opensAt: '10:00', closesAt: '11:00', approvedBy: 'Supervisor' }], [], '2026-11-29', '2026-12-01')
    expect(generated).toHaveLength(2)
    expect(generated[0].startsAt).toContain('T10:00:00')
  })

  it('marks slots full from active appointments', () => {
    const appointments: Appointment[] = new Array(4).fill(null).map((_, index) => ({ id: `appointment-${index}`, householdId: household.id, startsAt: request.preferredStartsAt, status: 'scheduled', partySize: 1, channel: 'online', notes: '' }))
    const generated = generateSlots(template, [], appointments, '2026-11-30', '2026-11-30')
    expect(generated[0].status).toBe('full')
  })

  it('applies capacity adjustments', () => {
    const generated = generateSlots(template, [{ id: 'capacity', siteId: site.id, date: '2026-11-30', kind: 'capacity-adjustment', reason: 'One station unavailable', stationAdjustment: -1, approvedBy: 'Supervisor' }], [], '2026-11-30', '2026-11-30')
    expect(generated[0].appointmentCapacity).toBe(2)
  })
})

describe('appointment booking and check-in', () => {
  it('accepts a complete appointment request', () => {
    expect(validateAppointmentRequest(request, [site], [program], [household])).toEqual([])
  })

  it('rejects unsupported channels', () => {
    const phoneOnly = { ...site, appointmentChannels: ['phone' as const] }
    expect(validateAppointmentRequest(request, [phoneOnly], [program], [household]).some((issue) => issue.field === 'channel')).toBe(true)
  })

  it('rejects programs at an unsupported site', () => {
    expect(validateAppointmentRequest(request, [site], [{ ...program, allowedSites: ['other'] }], [household]).some((issue) => issue.field === 'siteId')).toBe(true)
  })

  it('allows booking an available matching slot', () => {
    const decision = decideBooking(request, slots, [], [program])
    expect(decision.allowed).toBe(true)
    expect(decision.slotId).toBe('slot-one')
    expect(decision.warnings.some((warning) => warning.includes('interpreter'))).toBe(true)
  })

  it('blocks duplicate household bookings', () => {
    const existing: Appointment[] = [{ id: 'existing', householdId: household.id, startsAt: request.preferredStartsAt, status: 'scheduled', partySize: 3, channel: 'phone', notes: '' }]
    expect(decideBooking(request, slots, existing, [program]).reasons[0]).toContain('already')
  })

  it('offers later alternatives when preferred slot is full', () => {
    const fullSlots = slots.map((slot, index) => index ? slot : { ...slot, status: 'full' as const, bookedAppointments: slot.appointmentCapacity })
    const decision = decideBooking(request, fullSlots, [], [program])
    expect(decision.allowed).toBe(false)
    expect(decision.alternatives[0].id).toBe('slot-two')
  })

  it('prioritizes urgent and deadline waitlist requests', () => {
    const entries: WaitlistEntry[] = [
      { id: 'standard', request, joinedAt: '2026-11-29T08:00:00Z', priority: 'standard', status: 'waiting' },
      { id: 'deadline', request, joinedAt: '2026-11-29T09:00:00Z', priority: 'recertification-deadline', status: 'waiting' },
      { id: 'urgent', request, joinedAt: '2026-11-29T10:00:00Z', priority: 'urgent-food-need', status: 'waiting' },
    ]
    expect(prioritizeWaitlist(entries).map((entry) => entry.id)).toEqual(['urgent', 'deadline', 'standard'])
  })

  it('creates a time-limited waitlist offer', () => {
    const entry: WaitlistEntry = { id: 'entry', request, joinedAt: '2026-11-29T08:00:00Z', priority: 'standard', status: 'waiting' }
    const offered = offerWaitlistSlot(entry, slots[0], '2026-11-29T10:00:00Z', 60)
    expect(offered.status).toBe('offered')
    expect(offered.offerExpiresAt).toBe('2026-11-29T11:00:00.000Z')
  })

  it('expires old waitlist offers', () => {
    const entry: WaitlistEntry = { id: 'entry', request, joinedAt: '', priority: 'standard', status: 'offered', offeredSlotId: slots[0].id, offeredAt: '', offerExpiresAt: '2026-11-29T11:00:00Z' }
    expect(expireWaitlistOffers([entry], new Date('2026-11-29T12:00:00Z'))[0].status).toBe('expired')
  })

  it('validates eligibility at check-in', () => {
    const appointment: Appointment = { id: 'appointment', householdId: household.id, startsAt: slots[0].startsAt, status: 'scheduled', partySize: 3, channel: 'online', notes: '' }
    const record: CheckInRecord = { id: 'checkin', appointmentId: appointment.id, arrivedAt: '', checkedInBy: 'Operator', partySize: 3, identityMethod: 'appointment-code', accommodationConfirmed: true, eligibilityConfirmed: false, queuePriority: 'standard', notes: '' }
    expect(validateCheckIn(record, appointment, slots[0]).some((issue) => issue.field === 'eligibilityConfirmed')).toBe(true)
  })

  it('requires confirmation for accommodation queue priority', () => {
    const appointment: Appointment = { id: 'appointment', householdId: household.id, startsAt: slots[0].startsAt, status: 'scheduled', partySize: 3, channel: 'online', notes: '' }
    const record: CheckInRecord = { id: 'checkin', appointmentId: appointment.id, arrivedAt: '', checkedInBy: 'Operator', partySize: 3, identityMethod: 'appointment-code', accommodationConfirmed: false, eligibilityConfirmed: true, queuePriority: 'accommodation', notes: '' }
    expect(validateCheckIn(record, appointment, slots[0]).some((issue) => issue.field === 'accommodationConfirmed')).toBe(true)
  })

  it('tracks no-shows without blocking emergency food', () => {
    const appointments: Appointment[] = [
      { id: 'one', householdId: household.id, startsAt: '2026-11-01T10:00:00Z', status: 'no-show', partySize: 3, channel: 'phone', notes: '' },
      { id: 'two', householdId: household.id, startsAt: '2026-11-15T10:00:00Z', status: 'no-show', partySize: 3, channel: 'phone', notes: '' },
    ]
    const summary = noShowSummary(household.id, appointments, { graceMinutes: 15, autoMarkMinutes: 60, outreachAfterCount: 2, rollingWindowDays: 60, suspendSelfSchedulingAfterCount: 2, neverBlocksEmergencyFood: true }, new Date('2026-11-29T12:00:00Z'))
    expect(summary.outreachRequired).toBe(true)
    expect(summary.selfSchedulingAllowed).toBe(false)
    expect(summary.emergencyFoodAllowed).toBe(true)
  })
})

describe('eligibility, recertification, and appeals', () => {
  it('uses exact and incremental household income limits', () => {
    expect(incomeLimit(rule, 3)).toBe(2900)
    expect(incomeLimit(rule, 6)).toBe(4700)
  })

  it('rejects invalid household sizes', () => {
    expect(incomeLimit(rule, 0)).toBe(0)
  })

  it('accepts a coherent application', () => {
    expect(validateEligibilityApplication(application, rule, [household])).toEqual([])
  })

  it('requires a current effective rule', () => {
    expect(validateEligibilityApplication({ ...application, submittedOn: '2025-01-01' }, rule, [household]).some((issue) => issue.field === 'submittedOn')).toBe(true)
  })

  it('approves income eligibility with complete verification', () => {
    const evaluation = evaluateEligibility(application, rule, verified)
    expect(evaluation.eligible).toBe(true)
    expect(evaluation.basis).toBe('income')
    expect(evaluation.incomeLimit).toBe(2900)
    expect(evaluation.certificationEndsOn).toBe('2027-05-28')
  })

  it('normalizes annual income to a monthly rule', () => {
    const evaluation = evaluateEligibility({ ...application, incomePeriod: 'annual', reportedIncome: 21600 }, rule, verified)
    expect(evaluation.normalizedIncome).toBe(1800)
    expect(evaluation.eligible).toBe(true)
  })

  it('uses categorical eligibility independent of income', () => {
    const evaluation = evaluateEligibility({ ...application, reportedIncome: 9000, categoricalPrograms: ['SNAP'] }, rule, verified)
    expect(evaluation.basis).toBe('categorical')
    expect(evaluation.eligible).toBe(true)
  })

  it('blocks incomplete verification for standard eligibility', () => {
    const requirements = verified.map((entry, index) => index ? entry : { ...entry, state: 'requested' as const })
    const evaluation = evaluateEligibility(application, rule, requirements)
    expect(evaluation.eligible).toBe(false)
    expect(evaluation.missingRequirements).toContain('income')
  })

  it('grants time-limited emergency provisional eligibility', () => {
    const evaluation = evaluateEligibility({ ...application, emergencyNeed: true, reportedIncome: 9999 }, rule, verified.map((entry) => ({ ...entry, state: 'needed' })))
    expect(evaluation.eligible).toBe(true)
    expect(evaluation.provisional).toBe(true)
    expect(evaluation.basis).toBe('emergency')
    expect(evaluation.certificationEndsOn).toBe('2026-12-06')
  })

  it('denies service areas outside the rule', () => {
    const evaluation = evaluateEligibility({ ...application, serviceArea: 'Outside' }, rule, verified)
    expect(evaluation.eligible).toBe(false)
    expect(evaluation.reasons.some((reason) => reason.includes('outside'))).toBe(true)
  })

  it('creates an approved decision record', () => {
    const evaluation = evaluateEligibility(application, rule, verified)
    const decision = createEligibilityDecision('decision-1', application, evaluation, 'Eligibility specialist')
    expect(decision.decision).toBe('approved')
    expect(decision.expiresOn).toBe(evaluation.certificationEndsOn)
    expect(decision.appealBy).toBeUndefined()
  })

  it('creates an appeal deadline for denials', () => {
    const evaluation = evaluateEligibility({ ...application, reportedIncome: 9999 }, rule, verified)
    const decision = createEligibilityDecision('decision-1', application, evaluation, 'Eligibility specialist')
    expect(decision.decision).toBe('denied')
    expect(decision.appealBy).toBe('2026-12-29')
  })

  it('prioritizes overdue recertification cases', () => {
    const cases: RecertificationCase[] = [
      { id: 'future', householdId: 'one', programId: program.id, currentCertificationEndsOn: '2027-03-01', dueOn: '2027-02-01', openedOn: '2026-11-01', status: 'in-progress', contactAttempts: [], requirements: [] },
      { id: 'overdue', householdId: 'two', programId: program.id, currentCertificationEndsOn: '2026-11-01', dueOn: '2026-10-01', openedOn: '2026-09-01', status: 'contacting', contactAttempts: [], requirements: [] },
      { id: 'ready', householdId: 'three', programId: program.id, currentCertificationEndsOn: '2027-01-01', dueOn: '2026-12-01', openedOn: '2026-11-01', status: 'ready-review', contactAttempts: [], requirements: [] },
    ]
    expect(recertificationPriority(cases, '2026-11-29').map((entry) => entry.id)).toEqual(['overdue', 'ready', 'future'])
  })

  it('requires contact consent for phone outreach', () => {
    const issues = validateContactAttempt({ id: 'attempt', attemptedAt: '', channel: 'phone', consentConfirmed: false, outcome: 'no-answer', actor: 'Worker', notes: '' })
    expect(issues.some((issue) => issue.field === 'consentConfirmed')).toBe(true)
  })

  it('allows mailed outreach without digital consent', () => {
    expect(validateContactAttempt({ id: 'attempt', attemptedAt: '', channel: 'letter', consentConfirmed: false, outcome: 'reached', actor: 'Worker', notes: '' })).toEqual([])
  })

  it('requires an independent appeal reviewer', () => {
    const decision: EligibilityDecisionRecord = { id: 'decision', applicationId: application.id, householdId: household.id, programId: program.id, decision: 'denied', decidedOn: '2026-11-29', effectiveOn: '2026-11-29', decidedBy: 'Original worker', reasonCodes: ['income'], explanation: 'Income exceeds limit.', appealBy: '2026-12-29' }
    const appeal: EligibilityAppeal = { id: 'appeal', decisionId: decision.id, householdId: household.id, filedOn: '2026-12-01', status: 'assigned', reason: 'Household reports corrected income information.', assignedReviewer: 'Original worker', reviewDueOn: '2026-12-15', evidenceMetadata: [] }
    expect(validateAppeal(appeal, decision).some((issue) => issue.field === 'assignedReviewer')).toBe(true)
  })

  it('requires resolution metadata for decided appeals', () => {
    const decision: EligibilityDecisionRecord = { id: 'decision', applicationId: application.id, householdId: household.id, programId: program.id, decision: 'denied', decidedOn: '2026-11-29', effectiveOn: '2026-11-29', decidedBy: 'Original worker', reasonCodes: ['income'], explanation: 'Income exceeds limit.', appealBy: '2026-12-29' }
    const appeal: EligibilityAppeal = { id: 'appeal', decisionId: decision.id, householdId: household.id, filedOn: '2026-12-01', status: 'reversed', reason: 'Household reports corrected income information.', assignedReviewer: 'Independent reviewer', reviewDueOn: '2026-12-15', evidenceMetadata: [] }
    expect(validateAppeal(appeal, decision).some((issue) => issue.field === 'resolution')).toBe(true)
  })
})
