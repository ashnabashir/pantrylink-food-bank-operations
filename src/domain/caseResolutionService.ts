import type { ID, ISODate, ValidationIssue } from './types'

export type CaseKind = 'food-safety' | 'injury' | 'vehicle' | 'facility' | 'privacy' | 'service-complaint' | 'discrimination' | 'harassment' | 'accessibility' | 'fraud-concern'
export type CaseSeverity = 'low' | 'moderate' | 'high' | 'critical'
export type CaseState = 'reported' | 'triage' | 'investigating' | 'corrective-action' | 'resolution-review' | 'closed' | 'cancelled'
export type ComplainantRelationship = 'household' | 'volunteer' | 'employee' | 'donor' | 'partner' | 'visitor' | 'anonymous'

export interface ResolutionCase {
  id: ID
  caseNumber: string
  kind: CaseKind
  severity: CaseSeverity
  state: CaseState
  title: string
  reportedAt: string
  occurredAt: string
  siteId?: ID
  routeId?: ID
  programId?: ID
  reportedByAlias: string
  complainantRelationship?: ComplainantRelationship
  anonymous: boolean
  preferredLanguage?: string
  communicationPreference?: 'phone' | 'sms' | 'email' | 'letter' | 'in-person' | 'none'
  contactPermission: boolean
  description: string
  immediateActions: string[]
  assignedTeam: string
  leadInvestigator?: string
  privacyLevel: 'standard' | 'restricted' | 'legal-hold'
  dueOn: ISODate
  relatedCaseIds: ID[]
  tags: string[]
  closedAt?: string
  closedBy?: string
  resolutionSummary?: string
  complainantNotifiedAt?: string
  appealDeadline?: ISODate
}

export interface CasePerson {
  id: ID
  caseId: ID
  alias: string
  role: 'complainant' | 'subject' | 'witness' | 'responder' | 'support-person'
  minor: boolean
  contactAllowed: boolean
  interpreterNeeded: boolean
  language?: string
  accommodations: string[]
  conflictDeclared: boolean
  interviewState: 'not-needed' | 'planned' | 'completed' | 'declined'
}

export interface EvidenceRecord {
  id: ID
  caseId: ID
  evidenceType: 'note' | 'photo-reference' | 'document-reference' | 'temperature-log' | 'inventory-log' | 'vehicle-log' | 'access-log' | 'witness-statement'
  title: string
  sourceAlias: string
  collectedAt: string
  collectedBy: string
  storageReference: string
  containsSensitiveData: boolean
  integrityHash?: string
  accessLevel: 'case-team' | 'safety-team' | 'privacy-officer' | 'legal'
  retentionUntil: ISODate
  chainOfCustody: CustodyEvent[]
}

export interface CustodyEvent {
  id: ID
  occurredAt: string
  actor: string
  action: 'collected' | 'transferred' | 'reviewed' | 'sealed' | 'returned' | 'disposed'
  from?: string
  to?: string
  reason: string
}

export interface InvestigationTask {
  id: ID
  caseId: ID
  title: string
  description: string
  owner: string
  dueOn: ISODate
  status: 'open' | 'in-progress' | 'blocked' | 'completed' | 'cancelled'
  completedAt?: string
  blockedReason?: string
  evidenceIds: ID[]
  requiredForClosure: boolean
}

export interface Finding {
  id: ID
  caseId: ID
  category: 'policy' | 'procedure' | 'training' | 'equipment' | 'environment' | 'communication' | 'vendor' | 'unknown'
  statement: string
  determination: 'substantiated' | 'partially-substantiated' | 'unsubstantiated' | 'inconclusive'
  evidenceIds: ID[]
  contributingFactors: string[]
  rootCause?: string
  approvedBy?: string
  approvedAt?: string
}

export interface CorrectiveAction {
  id: ID
  caseId: ID
  findingId?: ID
  title: string
  actionType: 'containment' | 'repair' | 'training' | 'policy-change' | 'process-change' | 'notification' | 'monitoring' | 'restorative'
  owner: string
  dueOn: ISODate
  status: 'planned' | 'in-progress' | 'verification' | 'effective' | 'ineffective' | 'cancelled'
  successMeasure: string
  completedAt?: string
  verifiedBy?: string
  verifiedAt?: string
  effectivenessEvidence: string[]
  followUpOn?: ISODate
}

export interface ComplaintCommunication {
  id: ID
  caseId: ID
  occurredAt: string
  direction: 'inbound' | 'outbound'
  channel: 'phone' | 'sms' | 'email' | 'letter' | 'in-person'
  participantAlias: string
  language: string
  interpreterAlias?: string
  templateId?: ID
  summary: string
  commitments: string[]
  nextContactOn?: ISODate
  recordedBy: string
}

export interface ServiceRemedy {
  id: ID
  caseId: ID
  remedyType: 'replacement-food' | 'rescheduled-service' | 'transportation' | 'accessibility-change' | 'apology' | 'fee-reversal' | 'referral' | 'other'
  description: string
  offeredAt: string
  offeredBy: string
  accepted?: boolean
  acceptedAt?: string
  deliveredAt?: string
  value?: number
  fundingSource?: string
}

export interface TriageDecision {
  severity: CaseSeverity
  responseMinutes: number
  escalationTeams: string[]
  preserveEvidence: boolean
  externalNotification: 'none' | 'assess' | 'required'
  reasons: string[]
}

export interface ClosureReadiness {
  ready: boolean
  blockers: string[]
  warnings: string[]
  taskCompletionPercent: number
  actionEffectivenessPercent: number
}

export function triageCase(record: ResolutionCase): TriageDecision {
  let score = record.severity === 'critical' ? 8 : record.severity === 'high' ? 5 : record.severity === 'moderate' ? 3 : 1
  const escalationTeams = new Set<string>([record.assignedTeam])
  const reasons: string[] = [`Reported severity is ${record.severity}.`]
  if (['injury', 'food-safety', 'vehicle'].includes(record.kind)) {
    score += 2
    escalationTeams.add('Safety team')
    reasons.push('Safety-related case requires rapid preservation and assessment.')
  }
  if (['privacy', 'discrimination', 'harassment'].includes(record.kind)) {
    score += 2
    escalationTeams.add(record.kind === 'privacy' ? 'Privacy officer' : 'People and equity lead')
    reasons.push('Restricted subject matter requires specialist review.')
  }
  if (record.kind === 'accessibility') {
    escalationTeams.add('Accessibility coordinator')
    reasons.push('Accessibility coordinator must assess immediate service access.')
  }
  if (record.anonymous) reasons.push('Anonymous report limits follow-up; preserve the available narrative.')
  if (record.immediateActions.length === 0 && score >= 5) reasons.push('No immediate containment action is recorded.')
  const severity: CaseSeverity = score >= 9 ? 'critical' : score >= 6 ? 'high' : score >= 3 ? 'moderate' : 'low'
  const responseMinutes = severity === 'critical' ? 15 : severity === 'high' ? 60 : severity === 'moderate' ? 240 : 1440
  const externalNotification = ['injury', 'food-safety', 'privacy', 'vehicle'].includes(record.kind) && severity === 'critical' ? 'required' : severity === 'high' ? 'assess' : 'none'
  return { severity, responseMinutes, escalationTeams: [...escalationTeams], preserveEvidence: severity !== 'low' || record.kind === 'fraud-concern', externalNotification, reasons }
}

export function validateCase(record: ResolutionCase): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!/^CASE-\d{4}-\d{4,}$/.test(record.caseNumber)) issues.push({ field: 'caseNumber', message: 'Case number must use CASE-year-sequence format.' })
  if (record.title.trim().length < 8) issues.push({ field: 'title', message: 'Case title must be specific.' })
  if (record.description.trim().length < 30) issues.push({ field: 'description', message: 'Case narrative must provide enough facts for triage.' })
  if (record.occurredAt > record.reportedAt) issues.push({ field: 'occurredAt', message: 'Occurrence cannot be after report time.' })
  if (!record.siteId && !record.routeId && !record.programId) issues.push({ field: 'location', message: 'Case requires site, route, or program context.' })
  if (!record.anonymous && !record.reportedByAlias.trim()) issues.push({ field: 'reportedByAlias', message: 'Non-anonymous report requires a privacy-safe alias.' })
  if (record.anonymous && record.contactPermission) issues.push({ field: 'contactPermission', message: 'Anonymous case cannot grant follow-up contact permission.' })
  if (record.contactPermission && !record.communicationPreference) issues.push({ field: 'communicationPreference', message: 'Contact permission requires communication preference.' })
  if (!record.assignedTeam.trim()) issues.push({ field: 'assignedTeam', message: 'Case requires an assigned team.' })
  if (record.dueOn < record.reportedAt.slice(0, 10)) issues.push({ field: 'dueOn', message: 'Case due date cannot precede report.' })
  if (record.state === 'closed') {
    if (!record.closedAt || !record.closedBy || (record.resolutionSummary?.trim().length ?? 0) < 30) issues.push({ field: 'closure', message: 'Closed case requires time, independent closer, and useful resolution.' })
    if (record.leadInvestigator === record.closedBy) issues.push({ field: 'closedBy', message: 'Lead investigator cannot independently close the case.' })
    if (record.contactPermission && !record.complainantNotifiedAt) issues.push({ field: 'complainantNotifiedAt', message: 'Contact-permitted complainant must receive closure notice.' })
  }
  return issues
}

export function validatePerson(person: CasePerson, record: ResolutionCase): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (person.caseId !== record.id) issues.push({ field: 'caseId', message: 'Person belongs to another case.' })
  if (!person.alias.trim()) issues.push({ field: 'alias', message: 'Privacy-safe alias is required.' })
  if (person.interpreterNeeded && !person.language) issues.push({ field: 'language', message: 'Interpreter need requires language.' })
  if (person.role === 'subject' && person.interviewState === 'completed' && person.conflictDeclared) issues.push({ field: 'conflictDeclared', message: 'Conflicted interviewer cannot complete subject interview.' })
  if (person.minor && person.role === 'complainant' && !person.accommodations.some((entry) => entry.toLowerCase().includes('guardian'))) issues.push({ field: 'accommodations', message: 'Minor complainant workflow requires guardian or safeguarding plan.' })
  return issues
}

export function validateEvidence(evidence: EvidenceRecord, record: ResolutionCase): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (evidence.caseId !== record.id) issues.push({ field: 'caseId', message: 'Evidence belongs to another case.' })
  if (!evidence.title.trim() || !evidence.sourceAlias.trim()) issues.push({ field: 'title', message: 'Evidence title and source alias are required.' })
  if (!evidence.storageReference.trim()) issues.push({ field: 'storageReference', message: 'Evidence requires a controlled storage reference.' })
  if (evidence.containsSensitiveData && evidence.accessLevel === 'case-team' && record.privacyLevel !== 'standard') issues.push({ field: 'accessLevel', message: 'Sensitive restricted-case evidence needs specialist access level.' })
  if (evidence.retentionUntil < evidence.collectedAt.slice(0, 10)) issues.push({ field: 'retentionUntil', message: 'Retention date cannot precede collection.' })
  if (!evidence.chainOfCustody.length || evidence.chainOfCustody[0].action !== 'collected') issues.push({ field: 'chainOfCustody', message: 'Evidence chain must begin with collection.' })
  const ordered = evidence.chainOfCustody.every((entry, index, list) => index === 0 || entry.occurredAt >= list[index - 1].occurredAt)
  if (!ordered) issues.push({ field: 'chainOfCustody', message: 'Custody events must be chronological.' })
  if (evidence.evidenceType !== 'note' && !evidence.integrityHash) issues.push({ field: 'integrityHash', message: 'External evidence reference requires integrity hash metadata.' })
  return issues
}

export function taskSchedule(tasks: InvestigationTask[], asOf: ISODate): Array<InvestigationTask & { overdue: boolean; blocked: boolean }> {
  return tasks
    .map((task) => ({ ...task, overdue: !['completed', 'cancelled'].includes(task.status) && task.dueOn < asOf, blocked: task.status === 'blocked' }))
    .toSorted((left, right) => Number(right.overdue) - Number(left.overdue) || left.dueOn.localeCompare(right.dueOn))
}

export function validateTask(task: InvestigationTask): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (task.title.trim().length < 5 || task.description.trim().length < 15) issues.push({ field: 'description', message: 'Task needs a clear title and investigation purpose.' })
  if (!task.owner.trim()) issues.push({ field: 'owner', message: 'Task requires owner.' })
  if (task.status === 'blocked' && (task.blockedReason?.trim().length ?? 0) < 10) issues.push({ field: 'blockedReason', message: 'Blocked task requires a useful reason.' })
  if (task.status === 'completed' && !task.completedAt) issues.push({ field: 'completedAt', message: 'Completed task requires completion time.' })
  return issues
}

export function validateFinding(finding: Finding, evidence: EvidenceRecord[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (finding.statement.trim().length < 20) issues.push({ field: 'statement', message: 'Finding statement must explain what the evidence supports.' })
  if (!finding.evidenceIds.length && finding.determination !== 'inconclusive') issues.push({ field: 'evidenceIds', message: 'Determination requires supporting evidence.' })
  const missing = finding.evidenceIds.filter((id) => !evidence.some((record) => record.id === id))
  if (missing.length) issues.push({ field: 'evidenceIds', message: `Finding references missing evidence: ${missing.join(', ')}.` })
  if (finding.determination === 'substantiated' && !finding.rootCause?.trim()) issues.push({ field: 'rootCause', message: 'Substantiated finding requires root-cause statement.' })
  if (finding.approvedAt && !finding.approvedBy) issues.push({ field: 'approvedBy', message: 'Finding approval time requires approver.' })
  return issues
}

export function validateCorrectiveAction(action: CorrectiveAction): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (action.title.trim().length < 5 || !action.owner.trim()) issues.push({ field: 'action', message: 'Corrective action needs title and owner.' })
  if (action.successMeasure.trim().length < 15) issues.push({ field: 'successMeasure', message: 'Action requires an objective effectiveness measure.' })
  if (['verification', 'effective', 'ineffective'].includes(action.status) && !action.completedAt) issues.push({ field: 'completedAt', message: 'Verification requires action completion time.' })
  if (['effective', 'ineffective'].includes(action.status)) {
    if (!action.verifiedBy || !action.verifiedAt) issues.push({ field: 'verifiedBy', message: 'Effectiveness conclusion requires verifier and time.' })
    if (!action.effectivenessEvidence.length) issues.push({ field: 'effectivenessEvidence', message: 'Effectiveness conclusion requires evidence.' })
  }
  if (action.status === 'effective' && action.verifiedBy === action.owner) issues.push({ field: 'verifiedBy', message: 'Action owner cannot independently verify effectiveness.' })
  return issues
}

export function validateCommunication(entry: ComplaintCommunication, record: ResolutionCase): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (entry.caseId !== record.id) issues.push({ field: 'caseId', message: 'Communication belongs to another case.' })
  if (entry.summary.trim().length < 15) issues.push({ field: 'summary', message: 'Communication requires a useful privacy-safe summary.' })
  if (!entry.language.trim()) issues.push({ field: 'language', message: 'Communication language must be recorded.' })
  if (entry.interpreterAlias && entry.interpreterAlias === entry.recordedBy) issues.push({ field: 'interpreterAlias', message: 'Recorder cannot also attest as interpreter.' })
  if (entry.direction === 'outbound' && !record.contactPermission) issues.push({ field: 'direction', message: 'Outbound contact is not allowed without recorded permission.' })
  if (record.communicationPreference && entry.direction === 'outbound' && entry.channel !== record.communicationPreference) issues.push({ field: 'channel', message: 'Outbound channel differs from recorded preference.' })
  return issues
}

export function closureReadiness(
  record: ResolutionCase,
  tasks: InvestigationTask[],
  findings: Finding[],
  actions: CorrectiveAction[],
  communications: ComplaintCommunication[],
  remedies: ServiceRemedy[],
): ClosureReadiness {
  const blockers: string[] = []
  const warnings: string[] = []
  const requiredTasks = tasks.filter((task) => task.requiredForClosure && task.status !== 'cancelled')
  const completedTasks = requiredTasks.filter((task) => task.status === 'completed')
  const relevantActions = actions.filter((action) => action.status !== 'cancelled')
  const effectiveActions = relevantActions.filter((action) => action.status === 'effective')
  if (requiredTasks.some((task) => task.status !== 'completed')) blockers.push('Required investigation tasks remain incomplete.')
  if (!findings.length) blockers.push('Case has no approved investigative finding.')
  if (findings.some((finding) => !finding.approvedBy || !finding.approvedAt)) blockers.push('Every finding requires approval.')
  if (relevantActions.some((action) => !['effective', 'ineffective'].includes(action.status))) blockers.push('Corrective actions have not completed effectiveness review.')
  if (relevantActions.some((action) => action.status === 'ineffective')) blockers.push('An ineffective corrective action requires replacement action.')
  if (record.contactPermission && !communications.some((entry) => entry.direction === 'outbound')) blockers.push('Permitted complainant follow-up has not been recorded.')
  if (record.kind === 'service-complaint' && !remedies.length) warnings.push('No service remedy is recorded.')
  if (record.appealDeadline && record.appealDeadline < record.dueOn) warnings.push('Appeal deadline precedes planned case completion.')
  if (record.relatedCaseIds.length) warnings.push('Related cases should be cross-reviewed before closure.')
  const taskCompletionPercent = requiredTasks.length ? Number((completedTasks.length / requiredTasks.length * 100).toFixed(1)) : 100
  const actionEffectivenessPercent = relevantActions.length ? Number((effectiveActions.length / relevantActions.length * 100).toFixed(1)) : 100
  return { ready: blockers.length === 0, blockers, warnings, taskCompletionPercent, actionEffectivenessPercent }
}

export function caseAging(record: ResolutionCase, asOf: string): { ageDays: number; overdueDays: number; targetDays: number; state: 'on-track' | 'due-soon' | 'overdue' | 'closed' } {
  const start = new Date(record.reportedAt).getTime()
  const end = record.closedAt ? new Date(record.closedAt).getTime() : new Date(`${asOf}T23:59:59Z`).getTime()
  const ageDays = Math.max(0, Math.ceil((end - start) / 86400000))
  const targetDays = record.severity === 'critical' ? 2 : record.severity === 'high' ? 7 : record.severity === 'moderate' ? 14 : 30
  if (record.state === 'closed') return { ageDays, overdueDays: Math.max(0, ageDays - targetDays), targetDays, state: 'closed' }
  const due = new Date(`${record.dueOn}T23:59:59Z`).getTime()
  const overdueDays = Math.max(0, Math.ceil((end - due) / 86400000))
  const daysUntilDue = Math.ceil((due - end) / 86400000)
  return { ageDays, overdueDays, targetDays, state: overdueDays > 0 ? 'overdue' : daysUntilDue <= 2 ? 'due-soon' : 'on-track' }
}

export function remedyStatus(remedy: ServiceRemedy): 'offered' | 'declined' | 'accepted' | 'delivered' {
  if (remedy.deliveredAt) return 'delivered'
  if (remedy.accepted === true) return 'accepted'
  if (remedy.accepted === false) return 'declined'
  return 'offered'
}

export function redactCaseForExport(record: ResolutionCase): Omit<ResolutionCase, 'reportedByAlias'> & { reportedByAlias: string } {
  return {
    ...record,
    reportedByAlias: record.anonymous ? 'Anonymous' : 'Protected reporter',
    description: record.description.replace(/\b\d{3}[-.)\s]\d{3}[-.\s]\d{4}\b/g, '[redacted phone]').replace(/\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b/g, '[redacted email]'),
  }
}

export function caseMetrics(records: ResolutionCase[], asOf: ISODate): {
  open: number
  criticalOpen: number
  overdue: number
  medianAgeDays: number
  byKind: Record<CaseKind, number>
  closureRatePercent: number
} {
  const open = records.filter((record) => !['closed', 'cancelled'].includes(record.state))
  const ages = open.map((record) => caseAging(record, asOf).ageDays).toSorted((left, right) => left - right)
  const middle = Math.floor(ages.length / 2)
  const medianAgeDays = !ages.length ? 0 : ages.length % 2 ? ages[middle] : Number(((ages[middle - 1] + ages[middle]) / 2).toFixed(1))
  const kinds: CaseKind[] = ['food-safety', 'injury', 'vehicle', 'facility', 'privacy', 'service-complaint', 'discrimination', 'harassment', 'accessibility', 'fraud-concern']
  const byKind = Object.fromEntries(kinds.map((kind) => [kind, records.filter((record) => record.kind === kind).length])) as Record<CaseKind, number>
  const completed = records.filter((record) => ['closed', 'cancelled'].includes(record.state)).length
  return {
    open: open.length,
    criticalOpen: open.filter((record) => record.severity === 'critical').length,
    overdue: open.filter((record) => caseAging(record, asOf).state === 'overdue').length,
    medianAgeDays,
    byKind,
    closureRatePercent: records.length ? Number((completed / records.length * 100).toFixed(1)) : 0,
  }
}
