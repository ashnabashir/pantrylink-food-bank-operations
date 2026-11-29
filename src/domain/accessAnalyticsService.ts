import type { ID, ISODate, ValidationIssue } from './types'

export type Resource =
  | 'inventory'
  | 'households'
  | 'eligibility'
  | 'appointments'
  | 'distributions'
  | 'donors'
  | 'volunteers'
  | 'procurement'
  | 'finance'
  | 'grants'
  | 'partners'
  | 'incidents'
  | 'reports'
  | 'settings'
  | 'audit'
  | 'backup'
export type PermissionAction = 'view' | 'create' | 'update' | 'approve' | 'delete' | 'export' | 'restore'
export type DataScope = 'none' | 'assigned' | 'site' | 'program' | 'organization'

export interface PermissionGrant {
  id: ID
  roleId: ID
  resource: Resource
  actions: PermissionAction[]
  scope: DataScope
  conditions: PermissionCondition[]
  sensitiveFields: 'hidden' | 'masked' | 'visible'
  exportAllowed: boolean
}

export interface PermissionCondition {
  kind: 'training' | 'credential' | 'site-assignment' | 'program-assignment' | 'business-hours' | 'step-up-confirmation'
  value: string
}

export interface RoleProfile {
  id: ID
  name: string
  description: string
  active: boolean
  grants: PermissionGrant[]
  incompatibleRoleIds: ID[]
  maximumAssignmentDays?: number
  privileged: boolean
  owner: string
  reviewedOn: ISODate
  nextReviewOn: ISODate
}

export interface UserAccessProfile {
  id: ID
  displayAlias: string
  active: boolean
  roleAssignments: RoleAssignment[]
  completedTraining: Array<{ code: string; completedOn: ISODate; expiresOn?: ISODate }>
  credentials: Array<{ code: string; state: 'active' | 'expired' | 'revoked'; expiresOn?: ISODate }>
  siteIds: ID[]
  programIds: ID[]
  accessReviewOn: ISODate
  lastActiveAt?: string
}

export interface RoleAssignment {
  id: ID
  roleId: ID
  startsOn: ISODate
  endsOn?: ISODate
  reason: string
  requestedBy: string
  approvedBy: string
  ticketReference: string
}

export interface AccessRequest {
  id: ID
  userId: ID
  roleId: ID
  requestedAt: string
  requestedBy: string
  justification: string
  startsOn: ISODate
  endsOn?: ISODate
  status: 'draft' | 'submitted' | 'approved' | 'denied' | 'implemented' | 'expired'
  reviewedBy?: string
  reviewedAt?: string
  decisionReason?: string
}

export interface AccessContext {
  user: UserAccessProfile
  roles: RoleProfile[]
  action: PermissionAction
  resource: Resource
  recordSiteId?: ID
  recordProgramId?: ID
  recordAssigneeId?: ID
  now: string
  stepUpConfirmed: boolean
}

export interface AccessDecision {
  allowed: boolean
  scope: DataScope
  sensitiveFields: 'hidden' | 'masked' | 'visible'
  exportAllowed: boolean
  reasons: string[]
  grantIds: ID[]
}

export interface SeparationPolicy {
  id: ID
  name: string
  resource: Resource
  initiatingActions: PermissionAction[]
  approvingAction: PermissionAction
  prohibitSameActor: boolean
  prohibitedRolePairs: Array<[ID, ID]>
  minimumApprovers: number
  amountThreshold?: number
}

export interface ApprovalRecord {
  id: ID
  policyId: ID
  resource: Resource
  entityId: ID
  initiatedBy: string
  initiatedAt: string
  amount?: number
  approvals: Array<{ actorId: string; roleId: ID; decision: 'approved' | 'denied'; decidedAt: string; reason: string }>
  state: 'pending' | 'approved' | 'denied' | 'cancelled'
}

export interface KpiDefinition {
  id: ID
  code: string
  name: string
  description: string
  domain: 'access' | 'inventory' | 'service' | 'equity' | 'nutrition' | 'volunteer' | 'partner' | 'finance' | 'safety' | 'continuity'
  numerator: MetricExpression
  denominator?: MetricExpression
  unit: 'count' | 'percent' | 'pounds' | 'hours' | 'currency' | 'days' | 'score'
  direction: 'higher-is-better' | 'lower-is-better' | 'neutral'
  target?: number
  warningThreshold?: number
  owner: string
  refresh: 'live' | 'daily' | 'weekly' | 'monthly' | 'quarterly'
  minimumCellSize?: number
  active: boolean
}

export interface MetricExpression {
  dataset: string
  measure: 'count' | 'distinct-count' | 'sum' | 'average' | 'median' | 'maximum' | 'minimum'
  field?: string
  distinctField?: string
  filters: MetricFilter[]
}

export interface MetricFilter {
  field: string
  operator: 'equals' | 'not-equals' | 'in' | 'not-in' | 'greater-than' | 'greater-or-equal' | 'less-than' | 'less-or-equal' | 'is-present'
  value?: string | number | boolean | Array<string | number>
}

export interface MetricResult {
  kpiId: ID
  periodStartsOn: ISODate
  periodEndsOn: ISODate
  numerator: number
  denominator?: number
  value: number | null
  suppressed: boolean
  state: 'on-target' | 'warning' | 'off-target' | 'no-target' | 'suppressed'
  calculatedAt: string
  sourceRows: number
  notes: string[]
}

export interface EquitySlice {
  dimension: string
  value: string
  households: number
  people: number
  pounds: number
  visits: number
  waitMinutes: number
  unmetRequests: number
}

export interface EquityAssessment {
  dimension: string
  slices: Array<EquitySlice & { poundsPerPerson: number; visitsPerHousehold: number; unmetRate: number }>
  disparityRatio: number | null
  suppressed: string[]
  flags: string[]
}

export interface AnalyticsSnapshot {
  id: ID
  generatedAt: string
  generatedBy: string
  periodStartsOn: ISODate
  periodEndsOn: ISODate
  kpis: MetricResult[]
  equityAssessments: EquityAssessment[]
  dataQualityIssues: string[]
  methodologyVersion: string
  approvedBy?: string
  approvedAt?: string
}

export function validateRole(role: RoleProfile): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (role.name.trim().length < 3 || role.description.trim().length < 15) issues.push({ field: 'name', message: 'Role needs a clear name and purpose.' })
  if (!role.owner.trim()) issues.push({ field: 'owner', message: 'Role requires accountable owner.' })
  if (role.nextReviewOn <= role.reviewedOn) issues.push({ field: 'nextReviewOn', message: 'Next review must follow completed review.' })
  if (!role.grants.length) issues.push({ field: 'grants', message: 'Role requires at least one grant.' })
  for (const grant of role.grants) {
    if (grant.roleId !== role.id) issues.push({ field: grant.id, message: 'Grant belongs to another role.' })
    if (!grant.actions.length || grant.scope === 'none') issues.push({ field: grant.id, message: 'Grant requires actions and non-empty scope.' })
    if (grant.actions.includes('export') && !grant.exportAllowed) issues.push({ field: grant.id, message: 'Export action conflicts with disabled export flag.' })
    if (grant.resource === 'households' && grant.sensitiveFields === 'visible' && !grant.conditions.some((condition) => condition.kind === 'training')) issues.push({ field: grant.id, message: 'Visible household fields require privacy training condition.' })
    if (['backup', 'settings'].includes(grant.resource) && !role.privileged) issues.push({ field: grant.id, message: 'Backup and settings grants require privileged role.' })
  }
  if (role.maximumAssignmentDays !== undefined && role.maximumAssignmentDays < 1) issues.push({ field: 'maximumAssignmentDays', message: 'Maximum assignment days must be positive.' })
  return issues
}

export function validateAssignment(assignment: RoleAssignment, role: RoleProfile, existing: RoleAssignment[], roles: RoleProfile[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (assignment.roleId !== role.id) issues.push({ field: 'roleId', message: 'Assignment role does not match reviewed role.' })
  if (!assignment.reason.trim() || !assignment.ticketReference.trim()) issues.push({ field: 'reason', message: 'Assignment requires business reason and ticket reference.' })
  if (assignment.requestedBy === assignment.approvedBy) issues.push({ field: 'approvedBy', message: 'Requester cannot approve their own access.' })
  if (assignment.endsOn && assignment.endsOn < assignment.startsOn) issues.push({ field: 'endsOn', message: 'Assignment end cannot precede start.' })
  if (role.maximumAssignmentDays && assignment.endsOn) {
    const days = Math.ceil((new Date(`${assignment.endsOn}T00:00:00Z`).getTime() - new Date(`${assignment.startsOn}T00:00:00Z`).getTime()) / 86400000)
    if (days > role.maximumAssignmentDays) issues.push({ field: 'endsOn', message: 'Assignment exceeds role maximum duration.' })
  }
  for (const current of existing) {
    const currentRole = roles.find((entry) => entry.id === current.roleId)
    if (currentRole && (role.incompatibleRoleIds.includes(currentRole.id) || currentRole.incompatibleRoleIds.includes(role.id))) issues.push({ field: 'roleId', message: `${role.name} conflicts with ${currentRole.name}.` })
  }
  return issues
}

export function decideAccess(context: AccessContext): AccessDecision {
  const reasons: string[] = []
  if (!context.user.active) return { allowed: false, scope: 'none', sensitiveFields: 'hidden', exportAllowed: false, reasons: ['User profile is inactive.'], grantIds: [] }
  const date = context.now.slice(0, 10)
  const assignments = context.user.roleAssignments.filter((assignment) => assignment.startsOn <= date && (!assignment.endsOn || assignment.endsOn >= date))
  const roles = context.roles.filter((role) => role.active && assignments.some((assignment) => assignment.roleId === role.id))
  const grants = roles.flatMap((role) => role.grants).filter((grant) => grant.resource === context.resource && grant.actions.includes(context.action))
  if (!grants.length) return { allowed: false, scope: 'none', sensitiveFields: 'hidden', exportAllowed: false, reasons: ['No active role grant permits this action.'], grantIds: [] }
  const valid = grants.filter((grant) => {
    for (const condition of grant.conditions) {
      if (condition.kind === 'training') {
        const training = context.user.completedTraining.find((entry) => entry.code === condition.value)
        if (!training || training.expiresOn && training.expiresOn < date) { reasons.push(`Training ${condition.value} is missing or expired.`); return false }
      }
      if (condition.kind === 'credential') {
        const credential = context.user.credentials.find((entry) => entry.code === condition.value)
        if (!credential || credential.state !== 'active' || credential.expiresOn && credential.expiresOn < date) { reasons.push(`Credential ${condition.value} is not active.`); return false }
      }
      if (condition.kind === 'site-assignment' && context.recordSiteId && !context.user.siteIds.includes(context.recordSiteId)) { reasons.push('Record site is outside assigned sites.'); return false }
      if (condition.kind === 'program-assignment' && context.recordProgramId && !context.user.programIds.includes(context.recordProgramId)) { reasons.push('Record program is outside assigned programs.'); return false }
      if (condition.kind === 'business-hours') {
        const hour = new Date(context.now).getUTCHours()
        if (hour < 6 || hour >= 22) { reasons.push('Access is outside configured operating hours.'); return false }
      }
      if (condition.kind === 'step-up-confirmation' && !context.stepUpConfirmed) { reasons.push('Step-up confirmation is required.'); return false }
    }
    if (grant.scope === 'assigned' && context.recordAssigneeId && context.recordAssigneeId !== context.user.id) { reasons.push('Record is not assigned to this user.'); return false }
    if (grant.scope === 'site' && context.recordSiteId && !context.user.siteIds.includes(context.recordSiteId)) { reasons.push('Record site is outside grant scope.'); return false }
    if (grant.scope === 'program' && context.recordProgramId && !context.user.programIds.includes(context.recordProgramId)) { reasons.push('Record program is outside grant scope.'); return false }
    return true
  })
  if (!valid.length) return { allowed: false, scope: 'none', sensitiveFields: 'hidden', exportAllowed: false, reasons: reasons.length ? reasons : ['Grant scope does not include this record.'], grantIds: [] }
  const scopeRank: Record<DataScope, number> = { none: 0, assigned: 1, site: 2, program: 3, organization: 4 }
  const fieldRank = { hidden: 0, masked: 1, visible: 2 }
  const bestScope = valid.map((grant) => grant.scope).toSorted((left, right) => scopeRank[right] - scopeRank[left])[0]
  const bestFields = valid.map((grant) => grant.sensitiveFields).toSorted((left, right) => fieldRank[right] - fieldRank[left])[0]
  return { allowed: true, scope: bestScope, sensitiveFields: bestFields, exportAllowed: context.action === 'export' && valid.some((grant) => grant.exportAllowed), reasons: ['An active role grant and all conditions permit access.'], grantIds: valid.map((grant) => grant.id) }
}

export function reviewAccessRequest(request: AccessRequest, user: UserAccessProfile, role: RoleProfile, actor: string, existing: RoleAssignment[], roles: RoleProfile[]): { issues: ValidationIssue[]; assignment?: RoleAssignment } {
  const issues: ValidationIssue[] = []
  if (request.userId !== user.id || request.roleId !== role.id) issues.push({ field: 'request', message: 'Request user or role does not match review context.' })
  if (request.justification.trim().length < 20) issues.push({ field: 'justification', message: 'Access request requires a specific business justification.' })
  if (request.requestedBy === actor) issues.push({ field: 'reviewedBy', message: 'Requester cannot review their own request.' })
  if (request.endsOn && request.endsOn < request.startsOn) issues.push({ field: 'endsOn', message: 'Requested end cannot precede start.' })
  const assignment: RoleAssignment = { id: `assignment-${request.id}`, roleId: role.id, startsOn: request.startsOn, endsOn: request.endsOn, reason: request.justification, requestedBy: request.requestedBy, approvedBy: actor, ticketReference: request.id }
  issues.push(...validateAssignment(assignment, role, existing, roles))
  return issues.length ? { issues } : { issues, assignment }
}

export function validateSeparation(policy: SeparationPolicy, record: ApprovalRecord): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (record.policyId !== policy.id || record.resource !== policy.resource) issues.push({ field: 'policyId', message: 'Approval record does not match separation policy.' })
  const approvals = record.approvals.filter((approval) => approval.decision === 'approved')
  if (policy.prohibitSameActor && approvals.some((approval) => approval.actorId === record.initiatedBy)) issues.push({ field: 'approvals', message: 'Initiator cannot approve this transaction.' })
  if (record.state === 'approved' && approvals.length < policy.minimumApprovers) issues.push({ field: 'approvals', message: 'Transaction lacks minimum independent approvals.' })
  if (policy.amountThreshold !== undefined && (record.amount ?? 0) >= policy.amountThreshold && approvals.length < Math.max(2, policy.minimumApprovers)) issues.push({ field: 'approvals', message: 'High-value transaction requires two approvals.' })
  for (const [left, right] of policy.prohibitedRolePairs) {
    if (approvals.some((approval) => approval.roleId === left) && approvals.some((approval) => approval.roleId === right)) issues.push({ field: 'approvals', message: `Prohibited role pair ${left} and ${right} approved together.` })
  }
  if (record.approvals.some((approval) => !approval.reason.trim())) issues.push({ field: 'approvals', message: 'Every approval decision requires reason.' })
  return issues
}

export function validateKpi(definition: KpiDefinition): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!/^[A-Z][A-Z0-9_]{2,30}$/.test(definition.code)) issues.push({ field: 'code', message: 'KPI code must be uppercase snake case.' })
  if (definition.name.trim().length < 4 || definition.description.trim().length < 20) issues.push({ field: 'description', message: 'KPI requires clear name and methodology description.' })
  if (!definition.numerator.dataset.trim()) issues.push({ field: 'numerator', message: 'Numerator requires dataset.' })
  if (definition.unit === 'percent' && !definition.denominator) issues.push({ field: 'denominator', message: 'Percent KPI requires denominator.' })
  if (definition.denominator && definition.denominator.dataset !== definition.numerator.dataset) issues.push({ field: 'denominator', message: 'Cross-dataset denominator requires a modeled join and is unsupported.' })
  if (definition.minimumCellSize !== undefined && definition.minimumCellSize < 5) issues.push({ field: 'minimumCellSize', message: 'Privacy cell suppression minimum cannot be below five.' })
  if (!definition.owner.trim()) issues.push({ field: 'owner', message: 'KPI requires accountable owner.' })
  return issues
}

export function calculateMetric(definition: KpiDefinition, numerator: number, denominator: number | undefined, sourceRows: number, periodStartsOn: ISODate, periodEndsOn: ISODate): MetricResult {
  const notes: string[] = []
  const minimum = definition.minimumCellSize ?? 0
  const suppressed = minimum > 0 && sourceRows < minimum
  let value: number | null = suppressed ? null : definition.denominator ? denominator && denominator > 0 ? numerator / denominator * 100 : null : numerator
  if (value !== null) value = Number(value.toFixed(2))
  if (definition.denominator && (!denominator || denominator <= 0)) notes.push('Denominator is zero or missing; value is not calculated.')
  if (suppressed) notes.push(`Result suppressed because source rows are below ${minimum}.`)
  let state: MetricResult['state'] = suppressed ? 'suppressed' : definition.target === undefined || value === null ? 'no-target' : 'on-target'
  if (value !== null && definition.target !== undefined) {
    const onTarget = definition.direction === 'higher-is-better' ? value >= definition.target : definition.direction === 'lower-is-better' ? value <= definition.target : true
    if (!onTarget) {
      const warning = definition.warningThreshold !== undefined && (definition.direction === 'higher-is-better' ? value >= definition.warningThreshold : value <= definition.warningThreshold)
      state = warning ? 'warning' : 'off-target'
    }
  }
  return { kpiId: definition.id, periodStartsOn, periodEndsOn, numerator, denominator, value, suppressed, state, calculatedAt: new Date().toISOString(), sourceRows, notes }
}

export function assessEquity(dimension: string, slices: EquitySlice[], minimumCellSize = 10): EquityAssessment {
  const suppressed = slices.filter((slice) => slice.households < minimumCellSize).map((slice) => slice.value)
  const visible = slices.filter((slice) => !suppressed.includes(slice.value)).map((slice) => ({
    ...slice,
    poundsPerPerson: slice.people ? Number((slice.pounds / slice.people).toFixed(2)) : 0,
    visitsPerHousehold: slice.households ? Number((slice.visits / slice.households).toFixed(2)) : 0,
    unmetRate: slice.visits ? Number((slice.unmetRequests / slice.visits * 100).toFixed(2)) : 0,
  }))
  const rates = visible.map((slice) => slice.poundsPerPerson).filter((value) => value > 0)
  const disparityRatio = rates.length > 1 ? Number((Math.min(...rates) / Math.max(...rates)).toFixed(3)) : null
  const flags: string[] = []
  if (disparityRatio !== null && disparityRatio < .8) flags.push('Pounds-per-person disparity ratio is below 0.80; investigate access and need context.')
  if (visible.some((slice) => slice.unmetRate > 10)) flags.push('At least one visible group has unmet request rate above 10%.')
  if (suppressed.length) flags.push(`${suppressed.length} small cell${suppressed.length === 1 ? '' : 's'} suppressed for privacy.`)
  if (!visible.length) flags.push('No groups meet minimum cell size; do not publish comparative result.')
  return { dimension, slices: visible, disparityRatio, suppressed, flags }
}

export function validateSnapshot(snapshot: AnalyticsSnapshot, definitions: KpiDefinition[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (snapshot.periodEndsOn < snapshot.periodStartsOn) issues.push({ field: 'period', message: 'Snapshot end cannot precede start.' })
  if (!snapshot.generatedBy.trim() || !snapshot.methodologyVersion.trim()) issues.push({ field: 'generatedBy', message: 'Snapshot requires generator and methodology version.' })
  const unknown = snapshot.kpis.filter((result) => !definitions.some((definition) => definition.id === result.kpiId))
  if (unknown.length) issues.push({ field: 'kpis', message: 'Snapshot includes results without definitions.' })
  if (snapshot.approvedAt && !snapshot.approvedBy) issues.push({ field: 'approvedBy', message: 'Approval time requires approver.' })
  if (snapshot.approvedBy === snapshot.generatedBy) issues.push({ field: 'approvedBy', message: 'Snapshot generator cannot independently approve publication.' })
  if (snapshot.kpis.some((result) => result.suppressed && result.value !== null)) issues.push({ field: 'kpis', message: 'Suppressed KPI cannot retain display value.' })
  return issues
}
