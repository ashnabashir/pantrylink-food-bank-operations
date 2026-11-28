import { daysBetween, todayISO } from './rules'
import type { Household, HouseholdMember, ID, ISODate, ValidationIssue } from './types'
import type {
  ConsentRecord,
  EligibilityDecision,
  EligibilityProgram,
  HouseholdIntakeDraft,
  IntakeDocument,
  IntakeDocumentKind,
  PrivacyPreference,
  ProgramCode,
  ProgramEnrollment,
} from './operations'

export interface RecertificationStatus {
  enrollmentId: ID
  householdId: ID
  programCode: ProgramCode
  state: 'current' | 'due-soon' | 'expired' | 'incomplete'
  daysRemaining?: number
  missingDocuments: IntakeDocumentKind[]
  actions: string[]
}

export interface CaseNote {
  id: ID
  householdId: ID
  occurredAt: string
  authorAlias: string
  category: 'eligibility' | 'service' | 'contact' | 'accommodation' | 'safety'
  body: string
  sensitive: boolean
  visibility: 'all-staff' | 'case-workers' | 'supervisors'
  supersedesId?: ID
  voidedAt?: string
  voidReason?: string
}

export interface HouseholdAccommodation {
  householdId: ID
  mobility: Array<'wheelchair-access' | 'seated-waiting' | 'curbside' | 'delivery'>
  communication: Array<'interpreter' | 'large-print' | 'plain-language' | 'text-only' | 'relay-service'>
  sensory: Array<'low-stimulation' | 'no-fragrance' | 'quiet-space'>
  pickupDelegateAllowed: boolean
  notes: string
}

export interface IntakeValidationResult {
  valid: boolean
  issues: ValidationIssue[]
  warnings: string[]
  normalized: HouseholdIntakeDraft
}

function datePlusDays(date: ISODate, days: number): ISODate {
  const result = new Date(`${date}T00:00:00Z`)
  result.setUTCDate(result.getUTCDate() + days)
  return result.toISOString().slice(0, 10)
}

export function incomeLimitFor(program: EligibilityProgram, householdSize: number): number {
  if (!Number.isInteger(householdSize) || householdSize < 1) return 0
  const configuredSizes = Object.keys(program.incomeLimitByHouseholdSize).map(Number).toSorted((a, b) => a - b)
  if (!configuredSizes.length) return 0
  const exact = program.incomeLimitByHouseholdSize[householdSize]
  if (exact !== undefined) return exact
  const maximumSize = configuredSizes.at(-1)!
  const maximumLimit = program.incomeLimitByHouseholdSize[maximumSize]
  if (householdSize < maximumSize) {
    const nearest = configuredSizes.find((size) => size >= householdSize) ?? maximumSize
    return program.incomeLimitByHouseholdSize[nearest]
  }
  const previousSize = configuredSizes.at(-2) ?? maximumSize
  const increment = maximumSize === previousSize
    ? 0
    : (maximumLimit - program.incomeLimitByHouseholdSize[previousSize]) / (maximumSize - previousSize)
  return Math.round(maximumLimit + increment * (householdSize - maximumSize))
}

export function validateIntake(draft: HouseholdIntakeDraft): IntakeValidationResult {
  const issues: ValidationIssue[] = []
  const warnings: string[] = []
  const normalized: HouseholdIntakeDraft = {
    ...draft,
    caseNumber: draft.caseNumber.trim().toUpperCase(),
    displayName: draft.displayName.trim(),
    neighborhood: draft.neighborhood.trim(),
    preferredLanguage: draft.preferredLanguage.trim() || 'English',
    categoricalPrograms: [...new Set(draft.categoricalPrograms.map((entry) => entry.trim()).filter(Boolean))],
    requestedPrograms: [...new Set(draft.requestedPrograms)],
    dietaryNeeds: [...new Set(draft.dietaryNeeds.map((entry) => entry.trim().toLowerCase()).filter(Boolean))],
    consentChannels: [...new Set(draft.consentChannels)],
  }
  if (!/^HH-[A-Z0-9-]{3,20}$/.test(normalized.caseNumber)) {
    issues.push({ field: 'caseNumber', message: 'Case number must begin HH- and use letters, numbers, or hyphens.' })
  }
  if (normalized.displayName.length < 3) issues.push({ field: 'displayName', message: 'Household alias must contain at least three characters.' })
  if (normalized.displayName.split(/\s+/).length > 4) warnings.push('Use a short household alias instead of a person’s full name.')
  if (!Number.isInteger(normalized.householdSize) || normalized.householdSize < 1 || normalized.householdSize > 30) {
    issues.push({ field: 'householdSize', message: 'Household size must be between 1 and 30.' })
  }
  if (!Number.isFinite(normalized.monthlyIncome) || normalized.monthlyIncome < 0) {
    issues.push({ field: 'monthlyIncome', message: 'Monthly income must be zero or greater.' })
  }
  if (!normalized.requestedPrograms.length) issues.push({ field: 'requestedPrograms', message: 'Select at least one assistance program.' })
  if (!normalized.neighborhood) warnings.push('Neighborhood is missing; geographic equity reports will be incomplete.')
  return { valid: issues.length === 0, issues, warnings, normalized }
}

export function decideEligibility(
  draft: HouseholdIntakeDraft,
  program: EligibilityProgram,
  documents: IntakeDocument[],
  asOf = todayISO(),
): EligibilityDecision {
  const issues: ValidationIssue[] = []
  const reasons: string[] = []
  const requiredDocuments: IntakeDocumentKind[] = []
  const incomeLimit = incomeLimitFor(program, draft.householdSize)
  const incomeEligible = draft.monthlyIncome <= incomeLimit
  const qualifyingProgram = draft.categoricalPrograms.find((entry) =>
    program.categoricalPrograms.some((allowed) => allowed.toLowerCase() === entry.toLowerCase()))
  let basis: ProgramEnrollment['basis'] | undefined
  if (qualifyingProgram) {
    basis = 'categorical'
    reasons.push(`Categorically eligible through ${qualifyingProgram}.`)
    requiredDocuments.push('program-enrollment')
  } else if (incomeEligible) {
    basis = 'income'
    reasons.push(`Reported income is within the ${program.name} limit.`)
    requiredDocuments.push('income')
  } else {
    reasons.push(`Reported income exceeds the ${program.name} limit by ${draft.monthlyIncome - incomeLimit}.`)
  }
  if (program.requiresAddress) requiredDocuments.push('address')
  if (program.allowsSelfAttestation && requiredDocuments.includes('income')) {
    const hasIncomeEvidence = documents.some((document) =>
      document.kind === 'income' && document.state === 'verified'
      && (!document.expiresOn || document.expiresOn >= asOf))
    if (!hasIncomeEvidence) requiredDocuments.push('self-attestation')
  }
  const uniqueRequired = [...new Set(requiredDocuments)]
  for (const kind of uniqueRequired) {
    const valid = documents.some((document) => document.kind === kind && document.state === 'verified'
      && (!document.expiresOn || document.expiresOn >= asOf))
    if (!valid) issues.push({ field: 'documents', message: `${kind.replace('-', ' ')} verification is incomplete.` })
  }
  const eligible = Boolean(program.active && basis && issues.length === 0)
  if (!program.active) reasons.push('Program is not currently accepting enrollments.')
  return {
    programCode: program.code,
    eligible,
    basis,
    incomeLimit,
    reportedIncome: draft.monthlyIncome,
    certificationDays: program.certificationDays,
    expiresOn: eligible ? datePlusDays(asOf, program.certificationDays) : undefined,
    reasons,
    requiredDocuments: uniqueRequired,
    issues,
  }
}

export function createEnrollment(
  householdId: ID,
  decision: EligibilityDecision,
  id: ID,
  verifier: string,
  asOf = todayISO(),
): ProgramEnrollment {
  if (!decision.eligible || !decision.basis || !decision.expiresOn) {
    return {
      id,
      householdId,
      programCode: decision.programCode,
      status: 'denied',
      appliedOn: asOf,
      basis: decision.basis ?? 'income',
      denialReason: decision.reasons.join(' '),
    }
  }
  return {
    id,
    householdId,
    programCode: decision.programCode,
    status: 'active',
    appliedOn: asOf,
    certifiedOn: asOf,
    expiresOn: decision.expiresOn,
    basis: decision.basis,
    verifiedBy: verifier,
  }
}

export function recertificationStatus(
  enrollment: ProgramEnrollment,
  documents: IntakeDocument[],
  warningDays = 30,
  asOf = todayISO(),
): RecertificationStatus {
  const missingDocuments = documents
    .filter((document) => document.householdId === enrollment.householdId
      && ['expired', 'rejected', 'requested'].includes(document.state))
    .map((document) => document.kind)
  const actions: string[] = []
  if (!enrollment.expiresOn) {
    actions.push('Complete certification and assign an expiry date.')
    return { enrollmentId: enrollment.id, householdId: enrollment.householdId, programCode: enrollment.programCode, state: 'incomplete', missingDocuments, actions }
  }
  const daysRemaining = daysBetween(asOf, enrollment.expiresOn)
  if (daysRemaining < 0) actions.push('Pause program distributions until recertification is complete.')
  else if (daysRemaining <= warningDays) actions.push('Contact household using an approved channel and begin recertification.')
  if (missingDocuments.length) actions.push('Resolve missing or expired verification metadata.')
  return {
    enrollmentId: enrollment.id,
    householdId: enrollment.householdId,
    programCode: enrollment.programCode,
    state: daysRemaining < 0 ? 'expired' : missingDocuments.length ? 'incomplete' : daysRemaining <= warningDays ? 'due-soon' : 'current',
    daysRemaining,
    missingDocuments: [...new Set(missingDocuments)],
    actions,
  }
}

export function effectiveConsents(records: ConsentRecord[], householdId: ID): Map<ConsentRecord['channel'], ConsentRecord> {
  const result = new Map<ConsentRecord['channel'], ConsentRecord>()
  const ordered = records.filter((record) => record.householdId === householdId)
    .toSorted((a, b) => a.capturedAt.localeCompare(b.capturedAt))
  for (const record of ordered) result.set(record.channel, record)
  return result
}

export function canContact(
  channel: ConsentRecord['channel'],
  consents: ConsentRecord[],
  preference: PrivacyPreference | undefined,
  at = new Date(),
): { allowed: boolean; reason?: string } {
  if (!['sms', 'email', 'phone'].includes(channel)) return { allowed: false, reason: 'Channel is not a contact method.' }
  const latest = effectiveConsents(consents, consents[0]?.householdId ?? '').get(channel)
  if (!latest?.granted || latest.withdrawnAt) return { allowed: false, reason: `No current ${channel} consent.` }
  if (preference && !preference.safeContactChannels.includes(channel as 'sms' | 'email' | 'phone')) {
    return { allowed: false, reason: `${channel} is not marked as a safe contact channel.` }
  }
  const hour = at.getHours()
  const hourLabel = `${String(hour).padStart(2, '0')}:00`
  if (preference?.unsafeContactTimes.includes(hourLabel)) return { allowed: false, reason: 'Current hour is marked unsafe for contact.' }
  return { allowed: true }
}

export function validateCaseNote(input: Omit<CaseNote, 'id' | 'occurredAt'>): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const body = input.body.trim()
  if (body.length < 3) issues.push({ field: 'body', message: 'Case note is too short.' })
  if (body.length > 2000) issues.push({ field: 'body', message: 'Case note cannot exceed 2,000 characters.' })
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(body)) issues.push({ field: 'body', message: 'Do not enter government identifiers.' })
  if (/\b(?:password|passcode|secret|token)\b/i.test(body)) issues.push({ field: 'body', message: 'Do not store authentication information in case notes.' })
  if (/\b[A-Z][a-z]+ [A-Z][a-z]+\b/.test(body)) issues.push({ field: 'body', message: 'Use household aliases instead of full personal names.' })
  if (!input.authorAlias.trim()) issues.push({ field: 'authorAlias', message: 'Author alias is required.' })
  if (input.sensitive && input.visibility === 'all-staff') issues.push({ field: 'visibility', message: 'Sensitive notes require restricted visibility.' })
  return issues
}

export function voidCaseNote(note: CaseNote, reason: string, at = new Date().toISOString()): CaseNote {
  if (note.voidedAt) throw new Error('Case note is already voided.')
  if (reason.trim().length < 5) throw new Error('A meaningful void reason is required.')
  return { ...note, voidedAt: at, voidReason: reason.trim() }
}

export function householdDataQuality(
  household: Household,
  members: HouseholdMember[],
  enrollments: ProgramEnrollment[],
  documents: IntakeDocument[],
): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (household.householdSize !== members.length) issues.push({ field: 'householdSize', message: 'Household size does not match member count.' })
  if (new Set(members.map((member) => member.id)).size !== members.length) issues.push({ field: 'members', message: 'Duplicate household member identifiers.' })
  if (!enrollments.some((entry) => entry.householdId === household.id && entry.status === 'active')) {
    issues.push({ field: 'enrollments', message: 'Household has no active program enrollment.' })
  }
  for (const document of documents.filter((entry) => entry.householdId === household.id)) {
    if (!document.metadataOnly) issues.push({ field: document.id, message: 'Demo records must store metadata only, never document contents.' })
  }
  return issues
}
