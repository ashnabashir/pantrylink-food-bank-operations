import { describe, expect, it } from 'vitest'
import type {
  ComplaintCommunication,
  CorrectiveAction,
  EvidenceRecord,
  Finding,
  InvestigationTask,
  ResolutionCase,
  ServiceRemedy,
} from './caseResolutionService'
import {
  caseAging,
  caseMetrics,
  closureReadiness,
  redactCaseForExport,
  remedyStatus,
  taskSchedule,
  triageCase,
  validateCase,
  validateCommunication,
  validateCorrectiveAction,
  validateEvidence,
  validateFinding,
  validatePerson,
  validateTask,
} from './caseResolutionService'

const record: ResolutionCase = {
  id: 'case-1',
  caseNumber: 'CASE-2026-1001',
  kind: 'service-complaint',
  severity: 'moderate',
  state: 'investigating',
  title: 'Missed accessible appointment accommodation',
  reportedAt: '2026-11-20T12:00:00Z',
  occurredAt: '2026-11-20T10:00:00Z',
  siteId: 'site-main',
  reportedByAlias: 'Household representative',
  complainantRelationship: 'household',
  anonymous: false,
  preferredLanguage: 'English',
  communicationPreference: 'phone',
  contactPermission: true,
  description: 'A scheduled accessibility accommodation was not available at arrival, delaying service.',
  immediateActions: ['Provided quiet waiting space', 'Assigned an access support volunteer'],
  assignedTeam: 'Client services',
  leadInvestigator: 'Client services reviewer',
  privacyLevel: 'restricted',
  dueOn: '2026-12-04',
  relatedCaseIds: [],
  tags: ['accessibility', 'appointment'],
}
const evidence: EvidenceRecord = {
  id: 'evidence-1',
  caseId: record.id,
  evidenceType: 'access-log',
  title: 'Appointment access log extract',
  sourceAlias: 'Scheduling system',
  collectedAt: '2026-11-20T14:00:00Z',
  collectedBy: 'Case reviewer',
  storageReference: 'CASE-2026-1001/EV-01',
  containsSensitiveData: true,
  integrityHash: 'sha256:fictional-metadata-only',
  accessLevel: 'privacy-officer',
  retentionUntil: '2029-11-20',
  chainOfCustody: [{ id: 'custody-1', occurredAt: '2026-11-20T14:00:00Z', actor: 'Case reviewer', action: 'collected', to: 'Restricted case store', reason: 'Investigate reported accommodation gap.' }],
}
const tasks: InvestigationTask[] = [
  { id: 'task-1', caseId: record.id, title: 'Review appointment record', description: 'Compare requested accommodation with service notes.', owner: 'Case reviewer', dueOn: '2026-11-25', status: 'completed', completedAt: '2026-11-24T12:00:00Z', evidenceIds: [evidence.id], requiredForClosure: true },
  { id: 'task-2', caseId: record.id, title: 'Interview site lead', description: 'Document staffing and handoff decisions at arrival.', owner: 'Case reviewer', dueOn: '2026-11-27', status: 'in-progress', evidenceIds: [], requiredForClosure: true },
]
const finding: Finding = {
  id: 'finding-1',
  caseId: record.id,
  category: 'procedure',
  statement: 'The accommodation flag did not appear on the printed arrival roster used by the site team.',
  determination: 'substantiated',
  evidenceIds: [evidence.id],
  contributingFactors: ['Offline roster omitted access fields'],
  rootCause: 'The offline roster export did not include required accommodation metadata.',
  approvedBy: 'Quality manager',
  approvedAt: '2026-11-28T12:00:00Z',
}
const action: CorrectiveAction = {
  id: 'action-1',
  caseId: record.id,
  findingId: finding.id,
  title: 'Correct accessible roster export',
  actionType: 'process-change',
  owner: 'Scheduling administrator',
  dueOn: '2026-12-02',
  status: 'effective',
  successMeasure: 'Ten sampled rosters include every consented accommodation flag.',
  completedAt: '2026-12-01T10:00:00Z',
  verifiedBy: 'Quality reviewer',
  verifiedAt: '2026-12-03T10:00:00Z',
  effectivenessEvidence: ['QA-SAMPLE-2026-12'],
}
const communication: ComplaintCommunication = {
  id: 'communication-1',
  caseId: record.id,
  occurredAt: '2026-11-21T12:00:00Z',
  direction: 'outbound',
  channel: 'phone',
  participantAlias: 'Household representative',
  language: 'English',
  summary: 'Acknowledged the complaint, immediate remedy, review steps, and expected follow-up date.',
  commitments: ['Provide status update by December 4'],
  nextContactOn: '2026-12-04',
  recordedBy: 'Case coordinator',
}
const remedy: ServiceRemedy = {
  id: 'remedy-1',
  caseId: record.id,
  remedyType: 'accessibility-change',
  description: 'Reserved accessible service lane and support volunteer for the next appointment.',
  offeredAt: '2026-11-21T12:00:00Z',
  offeredBy: 'Client services lead',
  accepted: true,
  acceptedAt: '2026-11-21T12:10:00Z',
  deliveredAt: '2026-11-28T10:00:00Z',
}

describe('case triage and validation', () => {
  it('triages an ordinary complaint to moderate response', () => {
    const result = triageCase(record)
    expect(result.severity).toBe('moderate')
    expect(result.responseMinutes).toBe(240)
    expect(result.escalationTeams).toContain('Client services')
  })

  it('escalates critical food-safety reports', () => {
    const result = triageCase({ ...record, kind: 'food-safety', severity: 'critical' })
    expect(result.severity).toBe('critical')
    expect(result.responseMinutes).toBe(15)
    expect(result.externalNotification).toBe('required')
    expect(result.escalationTeams).toContain('Safety team')
  })

  it('routes accessibility complaints to specialist review', () => {
    expect(triageCase({ ...record, kind: 'accessibility' }).escalationTeams).toContain('Accessibility coordinator')
  })

  it('accepts a complete open case', () => {
    expect(validateCase(record)).toEqual([])
  })

  it('requires structured case number', () => {
    expect(validateCase({ ...record, caseNumber: 'bad' }).some((issue) => issue.field === 'caseNumber')).toBe(true)
  })

  it('rejects occurrence after report time', () => {
    expect(validateCase({ ...record, occurredAt: '2026-11-21T10:00:00Z' }).some((issue) => issue.field === 'occurredAt')).toBe(true)
  })

  it('does not permit contact on anonymous cases', () => {
    expect(validateCase({ ...record, anonymous: true }).some((issue) => issue.field === 'contactPermission')).toBe(true)
  })

  it('requires independent case closure', () => {
    const closed = { ...record, state: 'closed' as const, closedAt: '2026-12-03T10:00:00Z', closedBy: record.leadInvestigator, resolutionSummary: 'The roster defect was corrected and effectiveness testing passed.', complainantNotifiedAt: '2026-12-03T12:00:00Z' }
    expect(validateCase(closed).some((issue) => issue.field === 'closedBy')).toBe(true)
  })
})

describe('people, evidence, and tasks', () => {
  it('requires language when interpreter is needed', () => {
    const person = { id: 'person-1', caseId: record.id, alias: 'Witness A', role: 'witness' as const, minor: false, contactAllowed: true, interpreterNeeded: true, accommodations: [], conflictDeclared: false, interviewState: 'planned' as const }
    expect(validatePerson(person, record).some((issue) => issue.field === 'language')).toBe(true)
  })

  it('requires a safeguarding plan for minor complainants', () => {
    const person = { id: 'person-1', caseId: record.id, alias: 'Protected minor', role: 'complainant' as const, minor: true, contactAllowed: false, interpreterNeeded: false, accommodations: [], conflictDeclared: false, interviewState: 'planned' as const }
    expect(validatePerson(person, record).some((issue) => issue.field === 'accommodations')).toBe(true)
  })

  it('accepts controlled evidence metadata', () => {
    expect(validateEvidence(evidence, record)).toEqual([])
  })

  it('requires evidence chain to begin at collection', () => {
    const changed = { ...evidence, chainOfCustody: [{ ...evidence.chainOfCustody[0], action: 'reviewed' as const }] }
    expect(validateEvidence(changed, record).some((issue) => issue.field === 'chainOfCustody')).toBe(true)
  })

  it('requires hashes for external evidence', () => {
    expect(validateEvidence({ ...evidence, integrityHash: undefined }, record).some((issue) => issue.field === 'integrityHash')).toBe(true)
  })

  it('sorts overdue tasks before later work', () => {
    const schedule = taskSchedule(tasks, '2026-11-30')
    expect(schedule[0].id).toBe('task-2')
    expect(schedule[0].overdue).toBe(true)
  })

  it('requires detail for blocked tasks', () => {
    expect(validateTask({ ...tasks[1], status: 'blocked', blockedReason: 'wait' }).some((issue) => issue.field === 'blockedReason')).toBe(true)
  })

  it('requires completion timestamp for completed tasks', () => {
    expect(validateTask({ ...tasks[0], completedAt: undefined }).some((issue) => issue.field === 'completedAt')).toBe(true)
  })
})

describe('findings and corrective actions', () => {
  it('accepts a supported approved finding', () => {
    expect(validateFinding(finding, [evidence])).toEqual([])
  })

  it('rejects missing evidence references', () => {
    expect(validateFinding({ ...finding, evidenceIds: ['missing'] }, [evidence]).some((issue) => issue.message.includes('missing'))).toBe(true)
  })

  it('requires root cause for substantiated finding', () => {
    expect(validateFinding({ ...finding, rootCause: undefined }, [evidence]).some((issue) => issue.field === 'rootCause')).toBe(true)
  })

  it('accepts independently verified effective action', () => {
    expect(validateCorrectiveAction(action)).toEqual([])
  })

  it('rejects self-verification of effectiveness', () => {
    expect(validateCorrectiveAction({ ...action, verifiedBy: action.owner }).some((issue) => issue.message.includes('own'))).toBe(true)
  })

  it('requires effectiveness evidence', () => {
    expect(validateCorrectiveAction({ ...action, effectivenessEvidence: [] }).some((issue) => issue.field === 'effectivenessEvidence')).toBe(true)
  })
})

describe('communications and closure', () => {
  it('accepts consented preferred-channel follow-up', () => {
    expect(validateCommunication(communication, record)).toEqual([])
  })

  it('blocks outbound contact without permission', () => {
    expect(validateCommunication(communication, { ...record, contactPermission: false }).some((issue) => issue.field === 'direction')).toBe(true)
  })

  it('flags a channel that differs from preference', () => {
    expect(validateCommunication({ ...communication, channel: 'email' }, record).some((issue) => issue.field === 'channel')).toBe(true)
  })

  it('blocks closure while required task is open', () => {
    const result = closureReadiness(record, tasks, [finding], [action], [communication], [remedy])
    expect(result.ready).toBe(false)
    expect(result.taskCompletionPercent).toBe(50)
  })

  it('allows closure when controls are complete', () => {
    const completed = tasks.map((task) => ({ ...task, status: 'completed' as const, completedAt: task.completedAt ?? '2026-11-30T12:00:00Z' }))
    const result = closureReadiness(record, completed, [finding], [action], [communication], [remedy])
    expect(result.ready).toBe(true)
    expect(result.taskCompletionPercent).toBe(100)
  })

  it('requires replacement for ineffective action', () => {
    const result = closureReadiness(record, [tasks[0]], [finding], [{ ...action, status: 'ineffective' }], [communication], [remedy])
    expect(result.blockers.some((blocker) => blocker.includes('ineffective'))).toBe(true)
  })
})

describe('case analytics and safe exports', () => {
  it('calculates open case aging', () => {
    const aging = caseAging(record, '2026-11-30')
    expect(aging.ageDays).toBe(11)
    expect(aging.state).toBe('on-track')
  })

  it('marks cases overdue after due date', () => {
    expect(caseAging({ ...record, dueOn: '2026-11-25' }, '2026-11-30').state).toBe('overdue')
  })

  it('returns closed state for closed cases', () => {
    expect(caseAging({ ...record, state: 'closed', closedAt: '2026-11-25T12:00:00Z' }, '2026-11-30').state).toBe('closed')
  })

  it('reports delivered remedy status', () => {
    expect(remedyStatus(remedy)).toBe('delivered')
  })

  it('redacts reporter and direct contact patterns', () => {
    const safe = redactCaseForExport({ ...record, description: 'Call 555-010-1000 or demo.person@example.invalid for follow-up.' })
    expect(safe.reportedByAlias).toBe('Protected reporter')
    expect(safe.description).not.toContain('example.invalid')
    expect(safe.description).toContain('[redacted phone]')
  })

  it('aggregates case workload', () => {
    const closed = { ...record, id: 'case-2', kind: 'facility' as const, state: 'closed' as const, closedAt: '2026-11-22T12:00:00Z' }
    const critical = { ...record, id: 'case-3', kind: 'food-safety' as const, severity: 'critical' as const, dueOn: '2026-11-21' }
    const metrics = caseMetrics([record, closed, critical], '2026-11-30')
    expect(metrics.open).toBe(2)
    expect(metrics.criticalOpen).toBe(1)
    expect(metrics.overdue).toBe(1)
    expect(metrics.byKind['food-safety']).toBe(1)
    expect(metrics.closureRatePercent).toBe(33.3)
  })
})
