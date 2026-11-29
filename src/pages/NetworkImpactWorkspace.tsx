import { useState } from 'react'
import { Award, Building2, CheckCircle2, Clock3, FileBarChart, ShieldCheck, UserCheck, UsersRound } from 'lucide-react'
import { Badge, Button, Card, CardHeader, EmptyState, Field, InlineAlert, PageHeader, Progress, Stat } from '../components/ui'
import { usePantry } from '../data/PantryContext'
import type {
  AgencyAllocationPolicy,
  AgencyComplianceRecord,
  AgencyMonthlyReport,
  AgencyProfile,
  ComplianceRequirement,
  GrantAgreement,
  GrantMilestone,
  PlannedShift,
  TimeEntry,
  VolunteerAvailability,
  VolunteerCredential,
} from '../domain/networkImpactService'
import {
  allocateAgencySupply,
  complianceSummary,
  credentialState,
  milestoneProgress,
  shiftAssignmentDecision,
  timeEntryHours,
  validateAgency,
  validateGrantAgreement,
  validateMonthlyReport,
  validateTimeEntry,
} from '../domain/networkImpactService'

type Section = 'partners' | 'allocations' | 'volunteers' | 'time' | 'grants'
const today = new Date().toISOString().slice(0, 10)

const agencies: AgencyProfile[] = [
  { id: 'agency-north', agencyCode: 'NORTH-01', name: 'North Neighborhood Center', serviceAreas: ['North'], programs: ['Community pantry'], active: true, primaryContactRole: 'Program coordinator', email: 'programs@north.example', phone: '(555) 010-0500', storageZones: ['ambient', 'refrigerated'], maximumPallets: 10, monthlyHouseholdCapacity: 200, languages: ['English', 'Spanish'], accessibilityFeatures: ['Step-free entrance', 'Accessible restroom'], agreementStartsOn: '2026-01-01', agreementEndsOn: '2027-01-01', orderLeadDays: 3, deliveryDays: [2, 4], notes: '' },
  { id: 'agency-south', agencyCode: 'SOUTH-02', name: 'South Community Hub', serviceAreas: ['South'], programs: ['Community pantry', 'Senior boxes'], active: true, primaryContactRole: 'Services coordinator', email: 'services@south.example', phone: '(555) 010-0501', storageZones: ['ambient'], maximumPallets: 6, monthlyHouseholdCapacity: 125, languages: ['English'], accessibilityFeatures: ['Step-free entrance'], agreementStartsOn: '2026-03-01', agreementEndsOn: '2027-03-01', orderLeadDays: 5, deliveryDays: [3], notes: '' },
  { id: 'agency-west', agencyCode: 'WEST-03', name: 'West Family Resource Center', serviceAreas: ['West', 'Rural west'], programs: ['Community pantry'], active: true, primaryContactRole: 'Pantry lead', email: 'pantry@west.example', phone: '(555) 010-0502', storageZones: ['ambient', 'refrigerated', 'frozen'], maximumPallets: 12, monthlyHouseholdCapacity: 175, languages: ['English', 'Spanish', 'Arabic'], accessibilityFeatures: ['Step-free entrance', 'Low service counter'], agreementStartsOn: '2026-02-01', agreementEndsOn: '2027-02-01', orderLeadDays: 4, deliveryDays: [1, 4], notes: '' },
]
const requirements: ComplianceRequirement[] = [
  { id: 'requirement-agreement', name: 'Partner agreement', category: 'agreement', required: true, expires: true, renewalLeadDays: 45, instructions: 'Maintain current signed agreement metadata.' },
  { id: 'requirement-safety', name: 'Food-safety certification', category: 'food-safety', required: true, expires: true, renewalLeadDays: 30, instructions: 'Record certificate metadata and reviewer.' },
  { id: 'requirement-civil-rights', name: 'Civil-rights training', category: 'civil-rights', required: true, expires: true, renewalLeadDays: 30, instructions: 'All designated staff complete annual training.' },
  { id: 'requirement-reporting', name: 'Monthly reporting', category: 'reporting', required: true, expires: false, renewalLeadDays: 0, instructions: 'Submit complete monthly service and inventory report.' },
]
const complianceRecords: AgencyComplianceRecord[] = agencies.flatMap((agency, agencyIndex) => requirements.map((requirement, requirementIndex) => ({
  id: `record-${agency.id}-${requirement.id}`,
  agencyId: agency.id,
  requirementId: requirement.id,
  state: agencyIndex === 1 && requirementIndex === 2 ? 'review' : 'approved',
  metadataReference: `DOC-${agency.agencyCode}-${requirementIndex + 1}`,
  submittedOn: '2026-01-01',
  reviewedOn: agencyIndex === 1 && requirementIndex === 2 ? undefined : '2026-01-03',
  reviewedBy: agencyIndex === 1 && requirementIndex === 2 ? undefined : 'Partner compliance lead',
  effectiveOn: '2026-01-01',
  expiresOn: requirement.expires ? agency.agreementEndsOn : undefined,
  findings: [],
  notes: '',
} as AgencyComplianceRecord)))

export function NetworkImpactWorkspace() {
  const [section, setSection] = useState<Section>('partners')
  const tabs: Array<{ id: Section; label: string }> = [
    { id: 'partners', label: 'Partner compliance' },
    { id: 'allocations', label: 'Equitable allocations' },
    { id: 'volunteers', label: 'Credentials & shifts' },
    { id: 'time', label: 'Time approval' },
    { id: 'grants', label: 'Grant outcomes' },
  ]
  return (
    <>
      <PageHeader eyebrow="Community network" title="Partners, volunteers & grant impact" description="Coordinate compliant agencies, equitable supply, qualified volunteers, approved time, and evidence-backed grant outcomes." />
      <div className="ops-tabs wrap" role="tablist" aria-label="Network and impact sections">{tabs.map((tab) => <button key={tab.id} role="tab" aria-selected={section === tab.id} className={section === tab.id ? 'active' : ''} onClick={() => setSection(tab.id)}>{tab.label}</button>)}</div>
      {section === 'partners' && <PartnersSection />}
      {section === 'allocations' && <AllocationsSection />}
      {section === 'volunteers' && <VolunteerSection />}
      {section === 'time' && <TimeSection />}
      {section === 'grants' && <GrantSection />}
    </>
  )
}

function PartnersSection() {
  const [selectedId, setSelectedId] = useState(agencies[0].id)
  const agency = agencies.find((entry) => entry.id === selectedId)!
  const summary = complianceSummary(agency, requirements, complianceRecords, today)
  const report: AgencyMonthlyReport = { id: 'report-preview', agencyId: agency.id, month: today.slice(0, 7), householdsServed: 145, peopleServed: 380, newHouseholds: 22, poundsDistributed: 7425, distributions: 170, serviceAreaCounts: Object.fromEntries(agency.serviceAreas.map((area, index) => [area, index ? 20 : 125])), demographicCounts: {}, inventoryOnHand: 980, wastePounds: 18, incidents: 0, status: 'draft' }
  const reportIssues = validateMonthlyReport(report)
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Active agencies" value={agencies.filter((entry) => entry.active).length} icon={<Building2 />} /><Stat label="Fully compliant" value={agencies.filter((entry) => complianceSummary(entry, requirements, complianceRecords, today).compliant).length} /><Stat label="Requirements tracked" value={requirements.length} /><Stat label="Reports needing review" value={reportIssues.length} /></div>
      <div className="dashboard-grid">
        <Card><CardHeader title="Agency profile" description="Capacity and service capabilities guide ordering." /><div className="ops-form-body"><Field label="Partner agency"><select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>{agencies.map((entry) => <option key={entry.id} value={entry.id}>{entry.agencyCode} · {entry.name}</option>)}</select></Field><div className="detail-list"><div><span>Service areas</span><strong>{agency.serviceAreas.join(', ')}</strong></div><div><span>Monthly capacity</span><strong>{agency.monthlyHouseholdCapacity} households</strong></div><div><span>Storage</span><strong>{agency.storageZones.join(', ')}</strong></div><div><span>Languages</span><strong>{agency.languages.join(', ')}</strong></div><div><span>Agreement ends</span><strong>{agency.agreementEndsOn}</strong></div></div>{validateAgency(agency).length ? <InlineAlert tone="danger">Agency profile needs correction.</InlineAlert> : <InlineAlert tone="success">Agency profile passes validation.</InlineAlert>}</div></Card>
        <Card><CardHeader title="Compliance readiness" description="All required records must be approved and current." /><Progress value={summary.percent} max={100} label="Compliance completion" />{requirements.map((requirement) => { const record = complianceRecords.find((entry) => entry.agencyId === agency.id && entry.requirementId === requirement.id); return <div className="compliance-row" key={requirement.id}>{record?.state === 'approved' ? <CheckCircle2 /> : <Clock3 />}<div><strong>{requirement.name}</strong><span>{record?.state ?? 'missing'}{record?.expiresOn ? ` · expires ${record.expiresOn}` : ''}</span></div></div> })}{summary.blocking.length ? <InlineAlert tone="danger">{summary.blocking.join(' ')}</InlineAlert> : <InlineAlert tone="success">Agency can place orders.</InlineAlert>}</Card>
      </div>
      <Card><CardHeader title="Monthly report preview" description={`${report.month} · ${agency.name}`} /><div className="impact-grid"><div><strong>{report.householdsServed}</strong><span>Households</span></div><div><strong>{report.peopleServed}</strong><span>People</span></div><div><strong>{report.poundsDistributed.toLocaleString()}</strong><span>Pounds</span></div><div><strong>{report.wastePounds}</strong><span>Waste pounds</span></div></div>{reportIssues.length ? <InlineAlert tone="danger">{reportIssues.map((issue) => issue.message).join(' ')}</InlineAlert> : <InlineAlert tone="success">Report relationships and totals pass validation.</InlineAlert>}</Card>
    </div>
  )
}

function AllocationsSection() {
  const [available, setAvailable] = useState(600)
  const [reserve, setReserve] = useState(10)
  const [method, setMethod] = useState<AgencyAllocationPolicy['method']>('households-served')
  const policy: AgencyAllocationPolicy = { id: 'policy-preview', name: 'Network allocation', programId: 'general-pantry', method, reservePercent: reserve, minimumShare: 0, priorityServiceAreas: ['Rural west'], active: true }
  const allocations = allocateAgencySupply(available, agencies.map((agency) => ({ agency, requested: Math.round(agency.monthlyHouseholdCapacity * 1.5), priorityScore: agency.serviceAreas.includes('Rural west') ? 3 : 1 })), policy)
  const allocated = allocations.reduce((sum, entry) => sum + entry.recommended, 0)
  return (
    <div className="workspace-stack">
      <div className="dashboard-grid">
        <Card><CardHeader title="Allocation policy" description="Reserve is held before transparent weighted allocation." /><div className="ops-form-body"><Field label="Available cases"><input type="number" min={0} value={available} onChange={(event) => setAvailable(Number(event.target.value))} /></Field><Field label="Reserve percent"><input type="number" min={0} max={100} value={reserve} onChange={(event) => setReserve(Number(event.target.value))} /></Field><Field label="Allocation method"><select value={method} onChange={(event) => setMethod(event.target.value as AgencyAllocationPolicy['method'])}><option value="equal-share">Equal share</option><option value="households-served">Household capacity</option><option value="capacity-weighted">Storage capacity</option><option value="priority-score">Priority score</option></select></Field></div></Card>
        <Card><CardHeader title="Allocation summary" /><div className="impact-grid"><div><strong>{available}</strong><span>Available</span></div><div><strong>{allocated}</strong><span>Recommended</span></div><div><strong>{Math.round(available * reserve / 100)}</strong><span>Reserved</span></div><div><strong>{available - allocated}</strong><span>Remaining</span></div></div><InlineAlert tone="success">Reasons remain attached to every recommendation for review.</InlineAlert></Card>
      </div>
      <Card><CardHeader title="Agency recommendations" description="Human approval can lower but not silently inflate recommendations." /><div className="responsive-table"><table><thead><tr><th>Agency</th><th>Requested</th><th>Recommended</th><th>Score</th><th>Reason</th></tr></thead><tbody>{allocations.map((allocation) => <tr key={allocation.agencyId}><td>{agencies.find((entry) => entry.id === allocation.agencyId)?.name}</td><td>{allocation.requested}</td><td><strong>{allocation.recommended}</strong></td><td>{allocation.score}</td><td>{allocation.reasons.join(' ')}</td></tr>)}</tbody></table></div></Card>
    </div>
  )
}

function VolunteerSection() {
  const { state } = usePantry()
  const volunteer = state.volunteers[0]
  const [credentialExpiry, setCredentialExpiry] = useState('2027-03-01')
  const shift: PlannedShift = { id: 'shift-preview', siteId: 'site-main', title: 'Community distribution', startsAt: `${nextMonday()}T09:00:00Z`, endsAt: `${nextMonday()}T13:00:00Z`, minimumPeople: 2, maximumPeople: 6, requirements: [{ skill: 'distribution', minimumPeople: 2, credentialTypes: ['food-handler', 'confidentiality'] }], assignedVolunteerIds: [], waitlistedVolunteerIds: [], status: 'open' }
  const availability: VolunteerAvailability | undefined = volunteer && { id: 'availability', volunteerId: volunteer.id, startsOn: today, weekdays: [new Date(shift.startsAt).getUTCDay()], earliestStart: '08:00', latestEnd: '17:00', maximumHoursPerWeek: 12, preferredSites: ['site-main'], unavailableDates: [], notes: '' }
  const credentials: VolunteerCredential[] = volunteer ? ['food-handler', 'confidentiality'].map((type, index) => ({ id: `credential-${index}`, volunteerId: volunteer.id, credentialType: type as VolunteerCredential['credentialType'], state: 'active', issuedOn: today, expiresOn: credentialExpiry, metadataReference: `CRED-DEMO-${index}`, verifiedBy: 'Volunteer coordinator', verifiedOn: today, restrictions: [], notes: '' })) : []
  const decision = volunteer ? shiftAssignmentDecision(volunteer.id, shift, availability, credentials, [...volunteer.skills, 'distribution'], [], []) : null
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Active volunteers" value={state.volunteers.filter((entry) => entry.active).length} icon={<UsersRound />} /><Stat label="Credential checks" value={credentials.length} /><Stat label="Shift result" value={decision?.allowed ? 'Qualified' : 'Blocked'} /><Stat label="Projected hours" value={decision?.projectedWeeklyHours ?? 0} /></div>
      <div className="dashboard-grid">
        <Card><CardHeader title="Assignment preview" description={volunteer?.displayName ?? 'No volunteer available'} /><div className="ops-form-body"><Field label="Credential expiry"><input type="date" value={credentialExpiry} onChange={(event) => setCredentialExpiry(event.target.value)} /></Field><div className="detail-list"><div><span>Shift</span><strong>{shift.title}</strong></div><div><span>Time</span><strong>{shift.startsAt.slice(11, 16)}–{shift.endsAt.slice(11, 16)}</strong></div><div><span>Skills</span><strong>{shift.requirements.map((entry) => entry.skill).join(', ')}</strong></div></div>{decision?.allowed ? <InlineAlert tone="success">Volunteer satisfies availability, skill, credential, overlap, and weekly-hour rules.</InlineAlert> : <InlineAlert tone="danger">{decision?.reasons.join(' ') || 'No volunteer selected.'}</InlineAlert>}</div></Card>
        <Card><CardHeader title="Credential lifecycle" description="Metadata only; sensitive source documents stay outside this demo." />{credentials.map((credential) => <div className="credential-row" key={credential.id}><UserCheck /><div><strong>{credential.credentialType}</strong><span>Expires {credential.expiresOn}</span></div><Badge tone={credentialState(credential, today) === 'active' ? 'success' : 'warning'}>{credentialState(credential, today)}</Badge></div>)}</Card>
      </div>
    </div>
  )
}

function TimeSection() {
  const { state } = usePantry()
  const volunteer = state.volunteers[0]
  const [entries, setEntries] = useState<TimeEntry[]>(volunteer ? [{ id: 'time-preview', volunteerId: volunteer.id, shiftId: 'shift-preview', siteId: 'site-main', startsAt: `${today}T09:00:00Z`, endsAt: `${today}T13:30:00Z`, breakMinutes: 30, source: 'kiosk', status: 'submitted', submittedBy: volunteer.displayName, notes: '' }] : [])
  function approve(entry: TimeEntry) {
    setEntries((current) => current.map((item) => item.id === entry.id ? { ...item, status: 'approved', approvedBy: 'Volunteer supervisor' } : item))
  }
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Submitted entries" value={entries.filter((entry) => entry.status === 'submitted').length} icon={<Clock3 />} /><Stat label="Approved hours" value={entries.filter((entry) => entry.status === 'approved').reduce((sum, entry) => sum + timeEntryHours(entry), 0)} /><Stat label="Correction requests" value={entries.filter((entry) => entry.status === 'corrected').length} /><Stat label="Validation issues" value={entries.flatMap(validateTimeEntry).length} /></div>
      <Card><CardHeader title="Time approval queue" description="Submitter cannot approve their own time; corrections preserve a reason." />{entries.length ? <div className="responsive-table"><table><thead><tr><th>Volunteer</th><th>Start</th><th>End</th><th>Break</th><th>Net hours</th><th>Status</th><th>Action</th></tr></thead><tbody>{entries.map((entry) => <tr key={entry.id}><td>{state.volunteers.find((item) => item.id === entry.volunteerId)?.displayName}</td><td>{entry.startsAt.slice(11, 16)}</td><td>{entry.endsAt.slice(11, 16)}</td><td>{entry.breakMinutes} min</td><td>{timeEntryHours(entry)}</td><td><Badge tone={entry.status === 'approved' ? 'success' : 'warning'}>{entry.status}</Badge></td><td><Button variant="secondary" disabled={entry.status !== 'submitted'} onClick={() => approve(entry)}>Approve</Button></td></tr>)}</tbody></table></div> : <EmptyState title="No time entries" description="Submitted volunteer time appears here for independent approval." />}</Card>
    </div>
  )
}

function GrantSection() {
  const grant: GrantAgreement = { id: 'grant-impact', grantCode: 'GR-1001', name: 'Community food access award', funder: 'Fictional Community Foundation', status: 'active', startsOn: '2026-01-01', endsOn: '2026-12-31', awardAmount: 100000, matchRequired: 10000, indirectRatePercent: 10, programIds: ['general-pantry', 'mobile-pantry'], restrictions: ['Food', 'Transportation', 'Outreach'], reportingSchedule: 'quarterly', owner: 'Program director', financeOwner: 'Finance manager', approvedBy: 'Executive director' }
  const [milestones, setMilestones] = useState<GrantMilestone[]>([
    { id: 'milestone-households', grantId: grant.id, title: 'Households served', description: 'Distinct households served through pantry and mobile sites.', dueOn: '2026-12-31', state: 'in-progress', owner: 'Program director', target: 1200, actual: 945, unit: 'households', evidenceReferences: ['KPI-HOUSEHOLDS'], risks: [] },
    { id: 'milestone-mobile', grantId: grant.id, title: 'Mobile distributions', description: 'Completed mobile pantry service events.', dueOn: '2026-12-15', state: 'in-progress', owner: 'Field operations lead', target: 36, actual: 24, unit: 'events', evidenceReferences: ['KPI-MOBILE'], risks: ['Winter vehicle maintenance may reduce route capacity.'] },
    { id: 'milestone-partners', grantId: grant.id, title: 'Partner agencies active', description: 'Compliant partner agencies receiving allocation.', dueOn: '2026-11-30', state: 'in-progress', owner: 'Partner manager', target: 8, actual: 7, unit: 'agencies', evidenceReferences: ['KPI-PARTNERS'], risks: [] },
  ])
  const progress = milestones.map((milestone) => ({ milestone, progress: milestoneProgress(milestone, today) }))
  const complete = progress.filter((entry) => entry.progress.state === 'completed').length
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Award" value={`$${grant.awardAmount.toLocaleString()}`} icon={<Award />} /><Stat label="Milestones" value={milestones.length} /><Stat label="Completed" value={complete} /><Stat label="At risk" value={progress.filter((entry) => ['at-risk', 'missed'].includes(entry.progress.state)).length} /></div>
      <div className="dashboard-grid">
        <Card><CardHeader title={grant.name} description={`${grant.grantCode} · ${grant.status}`} /><div className="detail-list"><div><span>Funder</span><strong>{grant.funder}</strong></div><div><span>Term</span><strong>{grant.startsOn} – {grant.endsOn}</strong></div><div><span>Match required</span><strong>${grant.matchRequired.toLocaleString()}</strong></div><div><span>Indirect rate</span><strong>{grant.indirectRatePercent}%</strong></div><div><span>Program owner</span><strong>{grant.owner}</strong></div><div><span>Finance owner</span><strong>{grant.financeOwner}</strong></div></div>{validateGrantAgreement(grant).length ? <InlineAlert tone="danger">Grant configuration requires attention.</InlineAlert> : <InlineAlert tone="success">Grant agreement passes control checks.</InlineAlert>}</Card>
        <Card><CardHeader title="Reporting controls" /><div className="ops-checklist">{['Program and finance ownership are separated', 'Outcome evidence references source KPIs', 'Narrative explains target variance', 'Preparer cannot approve own report', 'Restricted spending reconciles before submission', 'Submission receipt is stored as metadata'].map((item) => <div key={item}><ShieldCheck /><span>{item}</span></div>)}</div></Card>
      </div>
      <Card><CardHeader title="Outcome milestones" description="Actuals, due dates, and risks determine status." /><div className="milestone-grid">{progress.map(({ milestone, progress: result }) => <article key={milestone.id}><div><FileBarChart /><strong>{milestone.title}</strong><Badge tone={result.state === 'completed' ? 'success' : result.state === 'at-risk' || result.state === 'missed' ? 'danger' : 'warning'}>{result.state}</Badge></div><Progress value={milestone.actual} max={milestone.target} label={`${milestone.actual} / ${milestone.target} ${milestone.unit}`} /><small>{result.daysRemaining} days remaining · {milestone.owner}</small>{result.reasons.map((reason) => <p key={reason}>{reason}</p>)}<Button variant="secondary" onClick={() => setMilestones((current) => current.map((entry) => entry.id === milestone.id ? { ...entry, actual: Math.min(entry.target, entry.actual + Math.ceil(entry.target * .05)) } : entry))}>Record progress</Button></article>)}</div></Card>
    </div>
  )
}

function nextMonday(): string {
  const date = new Date(`${today}T12:00:00Z`)
  while (date.getUTCDay() !== 1) date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}
