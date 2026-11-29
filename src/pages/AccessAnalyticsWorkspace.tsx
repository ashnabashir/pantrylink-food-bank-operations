import { useMemo, useState } from 'react'
import { BarChart3, Eye, KeyRound, LockKeyhole, ShieldCheck, UsersRound } from 'lucide-react'
import { Badge, Button, Card, CardHeader, Field, InlineAlert, PageHeader, Progress, Stat } from '../components/ui'
import type {
  AnalyticsSnapshot,
  ApprovalRecord,
  EquitySlice,
  KpiDefinition,
  PermissionGrant,
  RoleProfile,
  SeparationPolicy,
  UserAccessProfile,
} from '../domain/accessAnalyticsService'
import {
  assessEquity,
  calculateMetric,
  decideAccess,
  validateKpi,
  validateRole,
  validateSeparation,
  validateSnapshot,
} from '../domain/accessAnalyticsService'

type Section = 'access' | 'separation' | 'kpis' | 'equity'
const today = new Date().toISOString().slice(0, 10)
const caseGrant: PermissionGrant = {
  id: 'grant-case-site',
  roleId: 'role-caseworker',
  resource: 'households',
  actions: ['view', 'create', 'update'],
  scope: 'site',
  conditions: [
    { kind: 'training', value: 'PRIVACY-101' },
    { kind: 'site-assignment', value: 'assigned-site' },
    { kind: 'business-hours', value: '06:00-22:00' },
  ],
  sensitiveFields: 'visible',
  exportAllowed: false,
}
const caseRole: RoleProfile = {
  id: 'role-caseworker',
  name: 'Client caseworker',
  description: 'Supports household intake, eligibility, referrals, and service coordination at assigned sites.',
  active: true,
  grants: [caseGrant],
  incompatibleRoleIds: ['role-privacy-auditor'],
  privileged: false,
  owner: 'Client services director',
  reviewedOn: '2026-10-01',
  nextReviewOn: '2027-01-01',
}
const financeGrant: PermissionGrant = {
  id: 'grant-finance-approval',
  roleId: 'role-finance-approver',
  resource: 'finance',
  actions: ['view', 'approve'],
  scope: 'organization',
  conditions: [{ kind: 'step-up-confirmation', value: 'required' }],
  sensitiveFields: 'masked',
  exportAllowed: false,
}
const financeRole: RoleProfile = {
  id: 'role-finance-approver',
  name: 'Finance approver',
  description: 'Reviews independently prepared invoices, expenses, and restricted-fund reconciliations.',
  active: true,
  grants: [financeGrant],
  incompatibleRoleIds: ['role-accounts-payable-entry'],
  maximumAssignmentDays: 365,
  privileged: true,
  owner: 'Finance director',
  reviewedOn: '2026-10-01',
  nextReviewOn: '2027-01-01',
}
const demoUser: UserAccessProfile = {
  id: 'user-local-demo',
  displayAlias: 'Local caseworker demo',
  active: true,
  roleAssignments: [
    {
      id: 'assignment-caseworker',
      roleId: caseRole.id,
      startsOn: '2026-01-01',
      endsOn: '2027-01-01',
      reason: 'Provide household intake and service coordination at the main site.',
      requestedBy: 'Client services manager',
      approvedBy: 'Privacy officer',
      ticketReference: 'ACCESS-DEMO-1042',
    },
  ],
  completedTraining: [
    { code: 'PRIVACY-101', completedOn: '2026-01-15', expiresOn: '2027-01-15' },
  ],
  credentials: [],
  siteIds: ['site-main'],
  programIds: ['program-general'],
  accessReviewOn: '2027-01-01',
  lastActiveAt: `${today}T12:00:00Z`,
}
const invoicePolicy: SeparationPolicy = {
  id: 'policy-invoice',
  name: 'Invoice entry and approval',
  resource: 'finance',
  initiatingActions: ['create', 'update'],
  approvingAction: 'approve',
  prohibitSameActor: true,
  prohibitedRolePairs: [],
  minimumApprovers: 1,
  amountThreshold: 5000,
}
const initialApproval: ApprovalRecord = {
  id: 'approval-invoice',
  policyId: invoicePolicy.id,
  resource: 'finance',
  entityId: 'invoice-demo',
  initiatedBy: 'accounts-payable-clerk',
  initiatedAt: `${today}T09:00:00Z`,
  amount: 6400,
  approvals: [
    {
      actorId: 'finance-manager',
      roleId: 'role-finance-manager',
      decision: 'approved',
      decidedAt: `${today}T10:00:00Z`,
      reason: 'Order, accepted receipt, invoice lines, and restricted-fund coding reconcile.',
    },
  ],
  state: 'pending',
}
const definitions: KpiDefinition[] = [
  {
    id: 'kpi-on-time',
    code: 'ON_TIME_SERVICE',
    name: 'On-time service',
    description: 'Percent of completed appointments starting within fifteen minutes of scheduled time.',
    domain: 'service',
    numerator: {
      dataset: 'appointments',
      measure: 'count',
      filters: [{ field: 'onTime', operator: 'equals', value: true }],
    },
    denominator: {
      dataset: 'appointments',
      measure: 'count',
      filters: [{ field: 'status', operator: 'equals', value: 'completed' }],
    },
    unit: 'percent',
    direction: 'higher-is-better',
    target: 90,
    warningThreshold: 80,
    owner: 'Programs quality lead',
    refresh: 'weekly',
    minimumCellSize: 10,
    active: true,
  },
  {
    id: 'kpi-fefo',
    code: 'FEFO_ADHERENCE',
    name: 'FEFO adherence',
    description: 'Percent of eligible inventory picks using the earliest safe expiry lot available.',
    domain: 'inventory',
    numerator: {
      dataset: 'pickLines',
      measure: 'count',
      filters: [{ field: 'fefoCompliant', operator: 'equals', value: true }],
    },
    denominator: {
      dataset: 'pickLines',
      measure: 'count',
      filters: [{ field: 'status', operator: 'equals', value: 'confirmed' }],
    },
    unit: 'percent',
    direction: 'higher-is-better',
    target: 97,
    warningThreshold: 92,
    owner: 'Warehouse quality lead',
    refresh: 'daily',
    minimumCellSize: 10,
    active: true,
  },
  {
    id: 'kpi-case-age',
    code: 'CASE_MEDIAN_AGE',
    name: 'Median open case age',
    description: 'Median elapsed days for open incident, complaint, and service-quality cases.',
    domain: 'safety',
    numerator: {
      dataset: 'resolutionCases',
      measure: 'median',
      field: 'ageDays',
      filters: [{ field: 'state', operator: 'not-in', value: ['closed', 'cancelled'] }],
    },
    unit: 'days',
    direction: 'lower-is-better',
    target: 10,
    warningThreshold: 14,
    owner: 'Quality manager',
    refresh: 'daily',
    minimumCellSize: 5,
    active: true,
  },
]
const equitySlices: EquitySlice[] = [
  { dimension: 'service area', value: 'North', households: 120, people: 315, pounds: 7560, visits: 168, waitMinutes: 3192, unmetRequests: 7 },
  { dimension: 'service area', value: 'Central', households: 145, people: 360, pounds: 8280, visits: 205, waitMinutes: 3280, unmetRequests: 9 },
  { dimension: 'service area', value: 'West', households: 72, people: 188, pounds: 3196, visits: 102, waitMinutes: 2652, unmetRequests: 15 },
  { dimension: 'service area', value: 'Suppressed rural cell', households: 6, people: 14, pounds: 252, visits: 8, waitMinutes: 304, unmetRequests: 2 },
]

export function AccessAnalyticsWorkspace() {
  const [section, setSection] = useState<Section>('access')
  const tabs: Array<{ id: Section; label: string }> = [
    { id: 'access', label: 'Access simulator' },
    { id: 'separation', label: 'Approval controls' },
    { id: 'kpis', label: 'KPI registry' },
    { id: 'equity', label: 'Equity review' },
  ]
  return (
    <>
      <PageHeader
        eyebrow="Governance & insight"
        title="Access and analytics control room"
        description="Evaluate least-privilege access, separation of duties, governed KPI calculations, and privacy-preserving equity signals."
      />
      <div className="ops-tabs wrap" role="tablist" aria-label="Access and analytics sections">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={section === tab.id}
            className={section === tab.id ? 'active' : ''}
            onClick={() => setSection(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {section === 'access' && <AccessSection />}
      {section === 'separation' && <SeparationSection />}
      {section === 'kpis' && <KpiSection />}
      {section === 'equity' && <EquitySection />}
    </>
  )
}

function AccessSection() {
  const [resource, setResource] = useState<'households' | 'finance'>('households')
  const [action, setAction] = useState<'view' | 'update' | 'approve'>('view')
  const [site, setSite] = useState('site-main')
  const [stepUp, setStepUp] = useState(false)
  const roles = resource === 'finance' ? [caseRole, financeRole] : [caseRole]
  const decision = decideAccess({
    user: demoUser,
    roles,
    action,
    resource,
    recordSiteId: resource === 'households' ? site : undefined,
    now: `${today}T12:00:00Z`,
    stepUpConfirmed: stepUp,
  })
  const roleIssues = roles.flatMap(validateRole)
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact">
        <Stat label="Decision" value={decision.allowed ? 'Allowed' : 'Denied'} icon={<KeyRound />} />
        <Stat label="Effective scope" value={decision.scope} />
        <Stat label="Sensitive fields" value={decision.sensitiveFields} />
        <Stat label="Active grants" value={decision.grantIds.length} />
      </div>
      <div className="dashboard-grid">
        <Card>
          <CardHeader title="Simulate access request" description="Change context to see conditions and scope enforced." />
          <div className="ops-form-body">
            <Field label="Resource">
              <select value={resource} onChange={(event) => setResource(event.target.value as 'households' | 'finance')}>
                <option value="households">Household records</option>
                <option value="finance">Finance records</option>
              </select>
            </Field>
            <Field label="Action">
              <select value={action} onChange={(event) => setAction(event.target.value as 'view' | 'update' | 'approve')}>
                <option value="view">View</option>
                <option value="update">Update</option>
                <option value="approve">Approve</option>
              </select>
            </Field>
            <Field label="Record site">
              <select value={site} onChange={(event) => setSite(event.target.value)} disabled={resource !== 'households'}>
                <option value="site-main">Assigned main site</option>
                <option value="site-west">Unassigned west site</option>
              </select>
            </Field>
            <label className="checkbox-row">
              <input type="checkbox" checked={stepUp} onChange={(event) => setStepUp(event.target.checked)} />
              Step-up confirmation completed
            </label>
          </div>
        </Card>
        <Card>
          <CardHeader title="Access decision" description={`${demoUser.displayAlias} · ${resource}.${action}`} />
          <div className="detail-list">
            <div><span>Allowed</span><strong>{decision.allowed ? 'Yes' : 'No'}</strong></div>
            <div><span>Data scope</span><strong>{decision.scope}</strong></div>
            <div><span>Field treatment</span><strong>{decision.sensitiveFields}</strong></div>
            <div><span>Export</span><strong>{decision.exportAllowed ? 'Allowed' : 'Blocked'}</strong></div>
          </div>
          {decision.reasons.map((reason) => (
            <InlineAlert tone={decision.allowed ? 'success' : 'danger'} key={reason}>{reason}</InlineAlert>
          ))}
          {roleIssues.length ? (
            <InlineAlert tone="danger">{roleIssues.map((issue) => issue.message).join(' ')}</InlineAlert>
          ) : (
            <InlineAlert tone="success">Role definitions pass owner, review, privilege, and condition checks.</InlineAlert>
          )}
        </Card>
      </div>
      <Card>
        <CardHeader title="Active role assignment" description="Temporary scope, request, and approval remain reviewable." />
        <div className="responsive-table">
          <table>
            <thead>
              <tr><th>Role</th><th>Starts</th><th>Ends</th><th>Requested by</th><th>Approved by</th><th>Reason</th></tr>
            </thead>
            <tbody>
              {demoUser.roleAssignments.map((assignment) => (
                <tr key={assignment.id}>
                  <td>{roles.find((role) => role.id === assignment.roleId)?.name ?? assignment.roleId}</td>
                  <td>{assignment.startsOn}</td>
                  <td>{assignment.endsOn ?? 'No end date'}</td>
                  <td>{assignment.requestedBy}</td>
                  <td>{assignment.approvedBy}</td>
                  <td>{assignment.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

function SeparationSection() {
  const [approval, setApproval] = useState(initialApproval)
  const issues = validateSeparation(invoicePolicy, approval)
  function addSecondApproval() {
    if (approval.approvals.some((entry) => entry.actorId === 'finance-director')) return
    setApproval({
      ...approval,
      approvals: [
        ...approval.approvals,
        {
          actorId: 'finance-director',
          roleId: 'role-finance-director',
          decision: 'approved',
          decidedAt: new Date().toISOString(),
          reason: 'High-value threshold review confirms match, budget, and independent preparation.',
        },
      ],
      state: 'approved',
    })
  }
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact">
        <Stat label="Transaction amount" value={`$${approval.amount?.toLocaleString()}`} icon={<LockKeyhole />} />
        <Stat label="Approvals recorded" value={approval.approvals.length} />
        <Stat label="Required minimum" value={(approval.amount ?? 0) >= (invoicePolicy.amountThreshold ?? Infinity) ? 2 : invoicePolicy.minimumApprovers} />
        <Stat label="Control issues" value={issues.length} />
      </div>
      <div className="dashboard-grid">
        <Card>
          <CardHeader title={invoicePolicy.name} description="High-value transactions require two independent approvals." />
          <div className="detail-list">
            <div><span>Initiator</span><strong>{approval.initiatedBy}</strong></div>
            <div><span>Resource</span><strong>{approval.resource}</strong></div>
            <div><span>Threshold</span><strong>${invoicePolicy.amountThreshold?.toLocaleString()}</strong></div>
            <div><span>Same actor prohibited</span><strong>{invoicePolicy.prohibitSameActor ? 'Yes' : 'No'}</strong></div>
          </div>
          <Button onClick={addSecondApproval} disabled={approval.approvals.length >= 2}>Add independent approval</Button>
        </Card>
        <Card>
          <CardHeader title="Control result" />
          {issues.length ? issues.map((issue) => (
            <InlineAlert tone="danger" key={issue.message}>{issue.message}</InlineAlert>
          )) : (
            <InlineAlert tone="success">Initiation and required approvals are independently assigned.</InlineAlert>
          )}
          {approval.approvals.map((entry) => (
            <div className="credential-row" key={entry.actorId}>
              <ShieldCheck />
              <div><strong>{entry.actorId}</strong><span>{entry.reason}</span></div>
              <Badge tone="success">{entry.decision}</Badge>
            </div>
          ))}
        </Card>
      </div>
    </div>
  )
}

function KpiSection() {
  const [onTime, setOnTime] = useState(86)
  const results = useMemo(() => [
    calculateMetric(definitions[0], onTime, 100, 100, today.slice(0, 8) + '01', today),
    calculateMetric(definitions[1], 473, 500, 500, today.slice(0, 8) + '01', today),
    calculateMetric(definitions[2], 8, undefined, 24, today.slice(0, 8) + '01', today),
  ], [onTime])
  const snapshot: AnalyticsSnapshot = {
    id: 'snapshot-current',
    generatedAt: `${today}T12:00:00Z`,
    generatedBy: 'Analytics preparer',
    periodStartsOn: today.slice(0, 8) + '01',
    periodEndsOn: today,
    kpis: results,
    equityAssessments: [],
    dataQualityIssues: [],
    methodologyVersion: '1.0',
    approvedBy: 'Quality manager',
    approvedAt: `${today}T14:00:00Z`,
  }
  const definitionIssues = definitions.flatMap(validateKpi)
  const snapshotIssues = validateSnapshot(snapshot, definitions)
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact">
        <Stat label="Active KPIs" value={definitions.length} icon={<BarChart3 />} />
        <Stat label="On target" value={results.filter((result) => result.state === 'on-target').length} />
        <Stat label="Warnings" value={results.filter((result) => result.state === 'warning').length} />
        <Stat label="Off target" value={results.filter((result) => result.state === 'off-target').length} />
      </div>
      <Card>
        <CardHeader title="KPI registry" description="Definitions keep source, method, owner, target, privacy threshold, and refresh cadence explicit." />
        <div className="responsive-table">
          <table>
            <thead>
              <tr><th>KPI</th><th>Domain</th><th>Value</th><th>Target</th><th>State</th><th>Owner</th></tr>
            </thead>
            <tbody>
              {definitions.map((definition, index) => {
                const result = results[index]
                return (
                  <tr key={definition.id}>
                    <td><strong>{definition.name}</strong><br /><small>{definition.code}</small></td>
                    <td>{definition.domain}</td>
                    <td>{result.value === null ? 'Suppressed' : `${result.value}${definition.unit === 'percent' ? '%' : ` ${definition.unit}`}`}</td>
                    <td>{definition.target ?? 'No target'}</td>
                    <td><Badge tone={result.state === 'on-target' ? 'success' : result.state === 'warning' ? 'warning' : 'danger'}>{result.state}</Badge></td>
                    <td>{definition.owner}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="dashboard-grid">
        <Card>
          <CardHeader title="Scenario control" description="Adjust completed appointments starting on time." />
          <div className="ops-form-body">
            <Field label="On-time appointments out of 100">
              <input type="number" min={0} max={100} value={onTime} onChange={(event) => setOnTime(Number(event.target.value))} />
            </Field>
            <Progress value={onTime} max={100} label={`${onTime}% on time`} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Publication controls" />
          {definitionIssues.length || snapshotIssues.length ? (
            <InlineAlert tone="danger">{[...definitionIssues, ...snapshotIssues].map((issue) => issue.message).join(' ')}</InlineAlert>
          ) : (
            <InlineAlert tone="success">Definitions validate and the snapshot has independent approval.</InlineAlert>
          )}
          <div className="detail-list">
            <div><span>Prepared by</span><strong>{snapshot.generatedBy}</strong></div>
            <div><span>Approved by</span><strong>{snapshot.approvedBy}</strong></div>
            <div><span>Methodology</span><strong>{snapshot.methodologyVersion}</strong></div>
            <div><span>Data quality issues</span><strong>{snapshot.dataQualityIssues.length}</strong></div>
          </div>
        </Card>
      </div>
    </div>
  )
}

function EquitySection() {
  const [minimumCellSize, setMinimumCellSize] = useState(10)
  const assessment = assessEquity('service area', equitySlices, minimumCellSize)
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact">
        <Stat label="Visible groups" value={assessment.slices.length} icon={<UsersRound />} />
        <Stat label="Suppressed groups" value={assessment.suppressed.length} />
        <Stat label="Disparity ratio" value={assessment.disparityRatio ?? 'Not available'} />
        <Stat label="Review flags" value={assessment.flags.length} />
      </div>
      <div className="dashboard-grid">
        <Card>
          <CardHeader title="Privacy threshold" description="Groups below the threshold are excluded from comparison." />
          <div className="ops-form-body">
            <Field label="Minimum household cell size">
              <input type="number" min={5} max={50} value={minimumCellSize} onChange={(event) => setMinimumCellSize(Number(event.target.value))} />
            </Field>
          </div>
          <InlineAlert tone="warning">A disparity signal prompts contextual review; it does not prove unfair treatment or justify reducing service.</InlineAlert>
        </Card>
        <Card>
          <CardHeader title="Assessment flags" />
          {assessment.flags.map((flag) => (
            <div className="credential-row" key={flag}>
              <Eye />
              <div><strong>Review signal</strong><span>{flag}</span></div>
            </div>
          ))}
          {!assessment.flags.length ? <InlineAlert tone="success">No configured review threshold is triggered.</InlineAlert> : null}
        </Card>
      </div>
      <Card>
        <CardHeader title="Visible service-area comparison" description="Small cells remain suppressed and are not displayed." />
        <div className="responsive-table">
          <table>
            <thead>
              <tr><th>Service area</th><th>Households</th><th>People</th><th>Pounds</th><th>Pounds/person</th><th>Visits/household</th><th>Unmet rate</th></tr>
            </thead>
            <tbody>
              {assessment.slices.map((slice) => (
                <tr key={slice.value}>
                  <td>{slice.value}</td>
                  <td>{slice.households}</td>
                  <td>{slice.people}</td>
                  <td>{slice.pounds.toLocaleString()}</td>
                  <td>{slice.poundsPerPerson}</td>
                  <td>{slice.visitsPerHousehold}</td>
                  <td>{slice.unmetRate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <InlineAlert tone="warning">
          Suppressed: {assessment.suppressed.join(', ') || 'none'}. Review transportation, operating hours, language, accessibility, inventory mix, and documented need before changing allocations.
        </InlineAlert>
      </Card>
    </div>
  )
}
