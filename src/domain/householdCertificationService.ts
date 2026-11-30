import type { ID, ISODate, ValidationIssue } from './types'
import type { EligibilityProgram, IntakeDocument, HouseholdIntakeDraft, ProgramEnrollment } from './operations'
import { createEnrollment, decideEligibility, recertificationStatus, validateIntake } from './eligibilityService'

export type CertificationCaseState = 'intake' | 'verification' | 'decision' | 'active' | 'renewal-due' | 'closed'
export type VerificationOutcome = 'pending' | 'accepted' | 'rejected' | 'expired'

export interface CertificationEvidence {
  id: ID
  caseId: ID
  kind: IntakeDocument['kind']
  outcome: VerificationOutcome
  receivedOn: ISODate
  reviewedOn?: ISODate
  reviewedBy?: string
  expiresOn?: ISODate
  reference: string
  rejectionReason?: string
}

export interface CertificationContact {
  id: ID
  caseId: ID
  occurredAt: string
  channel: 'phone' | 'sms' | 'email' | 'letter' | 'in-person'
  language: string
  purpose: 'missing-evidence' | 'decision' | 'renewal' | 'appeal'
  result: 'reached' | 'message-left' | 'sent' | 'failed' | 'declined'
  actor: string
}

export interface CertificationCase {
  id: ID
  householdId: ID
  programCode: string
  openedOn: ISODate
  state: CertificationCaseState
  assignedTo: string
  intake: HouseholdIntakeDraft
  evidence: CertificationEvidence[]
  contacts: CertificationContact[]
  enrollment?: ProgramEnrollment
  decisionReason?: string
  nextReviewOn?: ISODate
  closedOn?: ISODate
}

export interface CertificationAssessment {
  caseId: ID
  eligible: boolean
  state: CertificationCaseState
  missing: IntakeDocument['kind'][]
  issues: ValidationIssue[]
  reasons: string[]
  enrollment?: ProgramEnrollment
}

function documentView(evidence: CertificationEvidence, householdId: ID): IntakeDocument {
  return {
    id: evidence.id,
    householdId,
    kind: evidence.kind,
    state: evidence.outcome === 'accepted' ? 'verified' : evidence.outcome === 'pending' ? 'requested' : evidence.outcome,
    receivedOn: evidence.receivedOn,
    verifiedOn: evidence.reviewedOn,
    reviewedOn: evidence.reviewedOn,
    reviewedBy: evidence.reviewedBy,
    verifierAlias: evidence.reviewedBy,
    expiresOn: evidence.expiresOn,
    metadataOnly: true,
    reference: evidence.reference,
    rejectionReason: evidence.rejectionReason,
    notes: evidence.rejectionReason ? `${evidence.reference}: ${evidence.rejectionReason}` : evidence.reference,
  }
}

export function validateCertificationCase(record: CertificationCase): ValidationIssue[] {
  const issues = [...validateIntake(record.intake).issues]
  if (!record.householdId) issues.push({ field: 'householdId', message: 'A household is required.' })
  if (!record.assignedTo.trim()) issues.push({ field: 'assignedTo', message: 'Assign a case worker.' })
  if (record.evidence.some((item) => !item.reference.trim())) issues.push({ field: 'evidence', message: 'Evidence requires a metadata reference.' })
  if (record.evidence.some((item) => item.outcome === 'accepted' && (!item.reviewedBy || !item.reviewedOn))) {
    issues.push({ field: 'evidence', message: 'Accepted evidence requires reviewer and review date.' })
  }
  if (new Set(record.evidence.map((item) => item.id)).size !== record.evidence.length) {
    issues.push({ field: 'evidence', message: 'Evidence identifiers must be unique.' })
  }
  if (record.state === 'closed' && !record.closedOn) issues.push({ field: 'closedOn', message: 'Closed cases require a close date.' })
  return issues
}

export function assessCertification(
  record: CertificationCase,
  program: EligibilityProgram,
  verifier: string,
  asOf: ISODate,
): CertificationAssessment {
  const issues = validateCertificationCase(record)
  const documents = record.evidence.map((item) => documentView(item, record.householdId))
  const decision = decideEligibility(record.intake, program, documents, asOf)
  const missing = decision.requiredDocuments.filter((kind) =>
    !documents.some((document) => document.kind === kind && document.state === 'verified'
      && (!document.expiresOn || document.expiresOn >= asOf)))
  const enrollment = decision.eligible
    ? createEnrollment(record.householdId, decision, `enrollment-${record.id}`, verifier, asOf)
    : undefined
  return {
    caseId: record.id,
    eligible: decision.eligible && issues.length === 0,
    state: issues.length || missing.length ? 'verification' : decision.eligible ? 'active' : 'decision',
    missing,
    issues: [...issues, ...decision.issues],
    reasons: decision.reasons,
    enrollment,
  }
}

export function applyCertificationDecision(
  record: CertificationCase,
  assessment: CertificationAssessment,
  decidedOn: ISODate,
): CertificationCase {
  if (assessment.issues.length) throw new Error('Resolve certification validation issues before decision.')
  return {
    ...record,
    state: assessment.eligible ? 'active' : 'decision',
    enrollment: assessment.enrollment,
    decisionReason: assessment.reasons.join(' '),
    nextReviewOn: assessment.enrollment?.expiresOn,
    contacts: [...record.contacts, {
      id: `contact-${record.id}-${record.contacts.length + 1}`,
      caseId: record.id,
      occurredAt: `${decidedOn}T12:00:00Z`,
      channel: 'letter',
      language: record.intake.preferredLanguage,
      purpose: 'decision',
      result: 'sent',
      actor: 'Certification service',
    }],
  }
}

export function certificationRenewalQueue(
  records: CertificationCase[],
  asOf: ISODate,
  warningDays = 30,
): Array<{ record: CertificationCase; daysRemaining?: number; action: string }> {
  return records.flatMap((record) => {
    if (!record.enrollment) return []
    const status = recertificationStatus(
      record.enrollment,
      record.evidence.map((item) => documentView(item, record.householdId)),
      warningDays,
      asOf,
    )
    if (status.state === 'current') return []
    return [{ record, daysRemaining: status.daysRemaining, action: status.actions.join(' ') || 'Review certification.' }]
  }).toSorted((a, b) => (a.daysRemaining ?? -9999) - (b.daysRemaining ?? -9999))
}

export function replaceCertificationEvidence(
  record: CertificationCase,
  evidence: CertificationEvidence,
): CertificationCase {
  if (evidence.caseId !== record.id) throw new Error('Evidence belongs to another certification case.')
  const found = record.evidence.some((item) => item.id === evidence.id)
  return {
    ...record,
    state: 'verification',
    evidence: found
      ? record.evidence.map((item) => item.id === evidence.id ? evidence : item)
      : [...record.evidence, evidence],
  }
}
