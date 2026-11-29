import { describe, expect, it } from 'vitest'
import type { AccessRequest, ApprovalRecord, KpiDefinition, PermissionGrant, RoleProfile, SeparationPolicy, UserAccessProfile } from './accessAnalyticsService'
import { assessEquity, calculateMetric, decideAccess, reviewAccessRequest, validateKpi, validateRole, validateSeparation, validateSnapshot } from './accessAnalyticsService'

const grant: PermissionGrant = {
  id: 'grant-caseworker',
  roleId: 'role-caseworker',
  resource: 'households',
  actions: ['view', 'update'],
  scope: 'site',
  conditions: [{ kind: 'training', value: 'PRIVACY-101' }, { kind: 'site-assignment', value: 'assigned' }],
  sensitiveFields: 'visible',
  exportAllowed: false,
}
const role: RoleProfile = {
  id: 'role-caseworker',
  name: 'Client caseworker',
  description: 'Supports assigned-site household intake and service planning.',
  active: true,
  grants: [grant],
  incompatibleRoleIds: ['role-privacy-auditor'],
  privileged: false,
  owner: 'Client services director',
  reviewedOn: '2026-10-01',
  nextReviewOn: '2027-01-01',
}
const user: UserAccessProfile = {
  id: 'user-caseworker',
  displayAlias: 'Caseworker demo',
  active: true,
  roleAssignments: [{ id: 'assignment-current', roleId: role.id, startsOn: '2026-01-01', reason: 'Assigned client-services duties', requestedBy: 'Client services manager', approvedBy: 'Privacy officer', ticketReference: 'ACCESS-DEMO-1' }],
  completedTraining: [{ code: 'PRIVACY-101', completedOn: '2026-01-01', expiresOn: '2027-01-01' }],
  credentials: [],
  siteIds: ['site-main'],
  programIds: ['program-general'],
  accessReviewOn: '2027-01-01',
}
const kpi: KpiDefinition = {
  id: 'kpi-on-time',
  code: 'ON_TIME_SERVICE',
  name: 'On-time service',
  description: 'Percent of completed appointments starting within fifteen minutes of scheduled time.',
  domain: 'service',
  numerator: { dataset: 'appointments', measure: 'count', filters: [{ field: 'onTime', operator: 'equals', value: true }] },
  denominator: { dataset: 'appointments', measure: 'count', filters: [{ field: 'status', operator: 'equals', value: 'completed' }] },
  unit: 'percent',
  direction: 'higher-is-better',
  target: 90,
  warningThreshold: 80,
  owner: 'Programs quality lead',
  refresh: 'weekly',
  minimumCellSize: 10,
  active: true,
}

describe('role and assignment controls', () => {
  it('accepts a coherent privacy-conditioned role', () => {
    expect(validateRole(role)).toEqual([])
  })

  it('requires privacy training for visible household data', () => {
    const changed = { ...role, grants: [{ ...grant, conditions: [] }] }
    expect(validateRole(changed).some((issue) => issue.message.includes('privacy training'))).toBe(true)
  })

  it('requires privileged role for backups', () => {
    const changed = { ...role, grants: [{ ...grant, resource: 'backup' as const }] }
    expect(validateRole(changed).some((issue) => issue.message.includes('privileged'))).toBe(true)
  })

  it('allows trained user at assigned site', () => {
    const result = decideAccess({ user, roles: [role], action: 'view', resource: 'households', recordSiteId: 'site-main', now: '2026-11-29T12:00:00Z', stepUpConfirmed: false })
    expect(result.allowed).toBe(true)
    expect(result.sensitiveFields).toBe('visible')
    expect(result.scope).toBe('site')
  })

  it('blocks access at an unassigned site', () => {
    const result = decideAccess({ user, roles: [role], action: 'view', resource: 'households', recordSiteId: 'site-other', now: '2026-11-29T12:00:00Z', stepUpConfirmed: false })
    expect(result.allowed).toBe(false)
    expect(result.reasons.some((reason) => reason.includes('site'))).toBe(true)
  })

  it('blocks expired training', () => {
    const changed = { ...user, completedTraining: [{ code: 'PRIVACY-101', completedOn: '2025-01-01', expiresOn: '2026-01-01' }] }
    const result = decideAccess({ user: changed, roles: [role], action: 'view', resource: 'households', recordSiteId: 'site-main', now: '2026-11-29T12:00:00Z', stepUpConfirmed: false })
    expect(result.allowed).toBe(false)
  })

  it('blocks unsupported actions', () => {
    const result = decideAccess({ user, roles: [role], action: 'delete', resource: 'households', recordSiteId: 'site-main', now: '2026-11-29T12:00:00Z', stepUpConfirmed: false })
    expect(result.allowed).toBe(false)
    expect(result.grantIds).toEqual([])
  })

  it('blocks inactive users', () => {
    const result = decideAccess({ user: { ...user, active: false }, roles: [role], action: 'view', resource: 'households', recordSiteId: 'site-main', now: '2026-11-29T12:00:00Z', stepUpConfirmed: false })
    expect(result.reasons).toContain('User profile is inactive.')
  })

  it('enforces step-up confirmation', () => {
    const steppedRole = { ...role, grants: [{ ...grant, conditions: [...grant.conditions, { kind: 'step-up-confirmation' as const, value: 'required' }] }] }
    const denied = decideAccess({ user, roles: [steppedRole], action: 'view', resource: 'households', recordSiteId: 'site-main', now: '2026-11-29T12:00:00Z', stepUpConfirmed: false })
    const allowed = decideAccess({ user, roles: [steppedRole], action: 'view', resource: 'households', recordSiteId: 'site-main', now: '2026-11-29T12:00:00Z', stepUpConfirmed: true })
    expect(denied.allowed).toBe(false)
    expect(allowed.allowed).toBe(true)
  })

  it('reviews a well-separated access request', () => {
    const request: AccessRequest = { id: 'request-1', userId: user.id, roleId: role.id, requestedAt: '2026-11-29T10:00:00Z', requestedBy: 'Client services manager', justification: 'Cover household intake at the main service site for an approved assignment.', startsOn: '2026-12-01', endsOn: '2027-01-01', status: 'submitted' }
    const result = reviewAccessRequest(request, user, role, 'Privacy officer', [], [role])
    expect(result.issues).toEqual([])
    expect(result.assignment?.approvedBy).toBe('Privacy officer')
  })

  it('blocks requester self-approval', () => {
    const request: AccessRequest = { id: 'request-1', userId: user.id, roleId: role.id, requestedAt: '2026-11-29T10:00:00Z', requestedBy: 'Client services manager', justification: 'Cover household intake at the main service site for an approved assignment.', startsOn: '2026-12-01', status: 'submitted' }
    expect(reviewAccessRequest(request, user, role, request.requestedBy, [], [role]).issues.some((issue) => issue.field === 'reviewedBy')).toBe(true)
  })
})

describe('separation of duties', () => {
  const policy: SeparationPolicy = { id: 'policy-invoice', name: 'Invoice approval', resource: 'finance', initiatingActions: ['create'], approvingAction: 'approve', prohibitSameActor: true, prohibitedRolePairs: [], minimumApprovers: 1, amountThreshold: 5000 }
  const approval: ApprovalRecord = { id: 'approval-1', policyId: policy.id, resource: 'finance', entityId: 'invoice-1', initiatedBy: 'clerk', initiatedAt: '2026-11-29T10:00:00Z', amount: 1000, approvals: [{ actorId: 'manager', roleId: 'finance-manager', decision: 'approved', decidedAt: '2026-11-29T11:00:00Z', reason: 'Invoice matches order and accepted receipt.' }], state: 'approved' }

  it('accepts independent approval', () => {
    expect(validateSeparation(policy, approval)).toEqual([])
  })

  it('blocks initiator self-approval', () => {
    const changed = { ...approval, approvals: [{ ...approval.approvals[0], actorId: approval.initiatedBy }] }
    expect(validateSeparation(policy, changed).some((issue) => issue.message.includes('Initiator'))).toBe(true)
  })

  it('requires two approvers above threshold', () => {
    expect(validateSeparation(policy, { ...approval, amount: 6000 }).some((issue) => issue.message.includes('two'))).toBe(true)
  })

  it('requires reasons on decisions', () => {
    const changed = { ...approval, approvals: [{ ...approval.approvals[0], reason: '' }] }
    expect(validateSeparation(policy, changed).some((issue) => issue.message.includes('reason'))).toBe(true)
  })
})

describe('KPI definitions and results', () => {
  it('accepts a well-defined percentage KPI', () => {
    expect(validateKpi(kpi)).toEqual([])
  })

  it('requires a denominator for percentages', () => {
    expect(validateKpi({ ...kpi, denominator: undefined }).some((issue) => issue.field === 'denominator')).toBe(true)
  })

  it('requires privacy cell size of at least five', () => {
    expect(validateKpi({ ...kpi, minimumCellSize: 3 }).some((issue) => issue.field === 'minimumCellSize')).toBe(true)
  })

  it('calculates on-target percentages', () => {
    const result = calculateMetric(kpi, 95, 100, 100, '2026-11-01', '2026-11-30')
    expect(result.value).toBe(95)
    expect(result.state).toBe('on-target')
  })

  it('marks near-target values warning', () => {
    const result = calculateMetric(kpi, 82, 100, 100, '2026-11-01', '2026-11-30')
    expect(result.state).toBe('warning')
  })

  it('marks low values off target', () => {
    const result = calculateMetric(kpi, 70, 100, 100, '2026-11-01', '2026-11-30')
    expect(result.state).toBe('off-target')
  })

  it('suppresses small source cells', () => {
    const result = calculateMetric(kpi, 4, 5, 5, '2026-11-01', '2026-11-30')
    expect(result.suppressed).toBe(true)
    expect(result.value).toBeNull()
    expect(result.state).toBe('suppressed')
  })

  it('does not divide by zero', () => {
    const result = calculateMetric(kpi, 0, 0, 20, '2026-11-01', '2026-11-30')
    expect(result.value).toBeNull()
    expect(result.notes[0]).toContain('Denominator')
  })
})

describe('equity and publication controls', () => {
  const slices = [
    { dimension: 'service area', value: 'North', households: 100, people: 250, pounds: 5000, visits: 140, waitMinutes: 2800, unmetRequests: 5 },
    { dimension: 'service area', value: 'West', households: 50, people: 100, pounds: 1000, visits: 75, waitMinutes: 1800, unmetRequests: 12 },
    { dimension: 'service area', value: 'Small cell', households: 3, people: 5, pounds: 100, visits: 4, waitMinutes: 40, unmetRequests: 0 },
  ]

  it('suppresses small equity cells', () => {
    const result = assessEquity('service area', slices, 10)
    expect(result.suppressed).toEqual(['Small cell'])
    expect(result.slices).toHaveLength(2)
  })

  it('flags meaningful distribution disparity', () => {
    const result = assessEquity('service area', slices, 10)
    expect(result.disparityRatio).toBe(0.5)
    expect(result.flags.some((flag) => flag.includes('0.80'))).toBe(true)
  })

  it('flags high unmet request rate', () => {
    expect(assessEquity('service area', slices, 10).flags.some((flag) => flag.includes('unmet'))).toBe(true)
  })

  it('accepts independently approved snapshot', () => {
    const result = calculateMetric(kpi, 90, 100, 100, '2026-11-01', '2026-11-30')
    const snapshot = { id: 'snapshot-1', generatedAt: '2026-11-30T12:00:00Z', generatedBy: 'Analytics preparer', periodStartsOn: '2026-11-01', periodEndsOn: '2026-11-30', kpis: [result], equityAssessments: [assessEquity('service area', slices)], dataQualityIssues: [], methodologyVersion: '1.0', approvedBy: 'Quality manager', approvedAt: '2026-11-30T14:00:00Z' }
    expect(validateSnapshot(snapshot, [kpi])).toEqual([])
  })

  it('blocks self-approval of snapshot', () => {
    const result = calculateMetric(kpi, 90, 100, 100, '2026-11-01', '2026-11-30')
    const snapshot = { id: 'snapshot-1', generatedAt: '2026-11-30T12:00:00Z', generatedBy: 'Analytics preparer', periodStartsOn: '2026-11-01', periodEndsOn: '2026-11-30', kpis: [result], equityAssessments: [], dataQualityIssues: [], methodologyVersion: '1.0', approvedBy: 'Analytics preparer', approvedAt: '2026-11-30T14:00:00Z' }
    expect(validateSnapshot(snapshot, [kpi]).some((issue) => issue.message.includes('cannot'))).toBe(true)
  })
})
