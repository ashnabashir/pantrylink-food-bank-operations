import { useMemo, useState } from 'react'
import { AlertTriangle, CalendarClock, CheckCircle2, ClipboardCheck, FileCheck2, Plus, Scale } from 'lucide-react'
import { Badge, Button, Card, CardHeader, EmptyState, Field, InlineAlert, PageHeader, Stat } from '../components/ui'
import { usePantry } from '../data/PantryContext'
import type {
  AppointmentRequest,
  EligibilityApplication,
  EligibilityRule,
  RecertificationCase,
  ScheduleException,
  ScheduleTemplate,
  ServiceProgram,
  ServiceSite,
  VerificationRequirement,
  WaitlistEntry,
} from '../domain/servicePlanningService'
import {
  createEligibilityDecision,
  decideBooking,
  evaluateEligibility,
  generateSlots,
  noShowSummary,
  offerWaitlistSlot,
  prioritizeWaitlist,
  recertificationPriority,
  validateAppointmentRequest,
  validateEligibilityApplication,
  validateScheduleTemplate,
} from '../domain/servicePlanningService'

type Section = 'calendar' | 'capacity' | 'eligibility' | 'recertification' | 'appeals'
const today = new Date().toISOString().slice(0, 10)
const nextMonday = (() => {
  const date = new Date(`${today}T12:00:00Z`)
  while (date.getUTCDay() !== 1) date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
})()

const site: ServiceSite = {
  id: 'site-main',
  name: 'Main community pantry',
  timeZone: 'Local',
  active: true,
  appointmentChannels: ['online', 'phone', 'walk-in'],
  accessibilityFeatures: ['Step-free entrance', 'Seated waiting', 'Low-stimulation check-in'],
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
  id: 'template-weekday',
  siteId: site.id,
  programIds: [program.id],
  name: 'Monday service',
  startsOn: today,
  weekdays: [1],
  opensAt: '09:00',
  closesAt: '14:00',
  slotMinutes: 30,
  stations: 3,
  appointmentsPerStation: 2,
  reservedWalkIns: 2,
  active: true,
}

const eligibilityRule: EligibilityRule = {
  id: 'rule-pantry',
  name: 'Community pantry eligibility',
  programId: program.id,
  active: true,
  effectiveOn: '2026-01-01',
  incomePeriod: 'monthly',
  incomeLimits: { 1: 1700, 2: 2300, 3: 2900, 4: 3500, 5: 4100 },
  additionalPersonIncrement: 600,
  categoricalPrograms: ['SNAP', 'WIC', 'School meals'],
  residencyRequired: true,
  serviceAreas: ['North', 'Central', 'South', 'West'],
  certificationDays: 180,
  recertificationLeadDays: 30,
  allowsSelfAttestation: true,
  emergencyOverrideDays: 7,
}

export function ServicePlanningWorkspace() {
  const [section, setSection] = useState<Section>('calendar')
  const tabs: Array<{ id: Section; label: string }> = [
    { id: 'calendar', label: 'Calendar' },
    { id: 'capacity', label: 'Capacity & waitlist' },
    { id: 'eligibility', label: 'Eligibility review' },
    { id: 'recertification', label: 'Recertification' },
    { id: 'appeals', label: 'Appeals' },
  ]
  return (
    <>
      <PageHeader eyebrow="Client access" title="Service planning & eligibility" description="Publish accessible capacity, book fairly, verify eligibility, recertify proactively, and preserve independent appeal review." />
      <div className="ops-tabs wrap" role="tablist" aria-label="Service planning sections">{tabs.map((tab) => <button key={tab.id} role="tab" aria-selected={section === tab.id} className={section === tab.id ? 'active' : ''} onClick={() => setSection(tab.id)}>{tab.label}</button>)}</div>
      {section === 'calendar' && <CalendarSection />}
      {section === 'capacity' && <CapacitySection />}
      {section === 'eligibility' && <EligibilitySection />}
      {section === 'recertification' && <RecertificationSection />}
      {section === 'appeals' && <AppealsSection />}
    </>
  )
}

function CalendarSection() {
  const { state } = usePantry()
  const [exceptions, setExceptions] = useState<ScheduleException[]>([])
  const [exceptionDate, setExceptionDate] = useState(nextMonday)
  const [exceptionKind, setExceptionKind] = useState<ScheduleException['kind']>('capacity-adjustment')
  const [message, setMessage] = useState('')
  const through = new Date(`${nextMonday}T12:00:00Z`)
  through.setUTCDate(through.getUTCDate() + 28)
  const slots = generateSlots(template, exceptions, state.appointments, nextMonday, through.toISOString().slice(0, 10))
  const dates = [...new Set(slots.map((slot) => slot.startsAt.slice(0, 10)))]
  function addException(event: React.FormEvent) {
    event.preventDefault()
    if (exceptions.some((entry) => entry.date === exceptionDate)) { setMessage('This date already has an exception.'); return }
    setExceptions((current) => [...current, {
      id: `exception-${Date.now()}`,
      siteId: site.id,
      date: exceptionDate,
      kind: exceptionKind,
      reason: exceptionKind === 'closed' ? 'Approved service closure' : 'Approved operational adjustment',
      stationAdjustment: exceptionKind === 'capacity-adjustment' ? -1 : undefined,
      opensAt: exceptionKind === 'modified-hours' ? '10:00' : undefined,
      closesAt: exceptionKind === 'modified-hours' ? '13:00' : undefined,
      approvedBy: 'Operations supervisor',
    }])
    setMessage('Calendar exception applied locally.')
  }
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Published dates" value={dates.length} icon={<CalendarClock />} /><Stat label="Open slots" value={slots.filter((slot) => slot.status === 'open').length} /><Stat label="Limited/full" value={slots.filter((slot) => ['limited', 'full'].includes(slot.status)).length} /><Stat label="Exceptions" value={exceptions.length} /></div>
      <div className="dashboard-grid">
        <Card><CardHeader title="Schedule template" description={`${template.name} · ${template.opensAt}–${template.closesAt}`} /><div className="detail-list"><div><span>Service site</span><strong>{site.name}</strong></div><div><span>Slot interval</span><strong>{template.slotMinutes} minutes</strong></div><div><span>Stations</span><strong>{template.stations}</strong></div><div><span>Appointments per station</span><strong>{template.appointmentsPerStation}</strong></div><div><span>Reserved walk-ins</span><strong>{template.reservedWalkIns}</strong></div></div>{validateScheduleTemplate(template, [site], [program]).length ? <InlineAlert tone="danger">Template needs correction.</InlineAlert> : <InlineAlert tone="success">Template passes publication checks.</InlineAlert>}</Card>
        <Card><CardHeader title="Calendar exception" description="Closures and capacity reductions require approval and a reason." /><form className="ops-form-body" onSubmit={addException}><Field label="Service date"><input type="date" min={today} value={exceptionDate} onChange={(event) => setExceptionDate(event.target.value)} /></Field><Field label="Exception type"><select value={exceptionKind} onChange={(event) => setExceptionKind(event.target.value as ScheduleException['kind'])}><option value="capacity-adjustment">Capacity adjustment</option><option value="modified-hours">Modified hours</option><option value="closed">Closed</option></select></Field><Button type="submit"><Plus /> Apply exception</Button>{message && <InlineAlert tone={message.includes('already') ? 'danger' : 'success'}>{message}</InlineAlert>}</form></Card>
      </div>
      <Card><CardHeader title="Published service slots" description="Capacity reflects active appointments and approved exceptions." /><div className="slot-calendar">{dates.map((date) => <section key={date}><h3>{new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</h3><div>{slots.filter((slot) => slot.startsAt.startsWith(date)).map((slot) => <article key={slot.id}><strong>{new Date(slot.startsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</strong><Badge tone={slot.status === 'open' ? 'success' : slot.status === 'limited' ? 'warning' : 'danger'}>{slot.status}</Badge><span>{slot.bookedAppointments}/{slot.appointmentCapacity} booked</span>{slot.exceptionReason && <small>{slot.exceptionReason}</small>}</article>)}</div></section>)}</div></Card>
    </div>
  )
}

function CapacitySection() {
  const { state } = usePantry()
  const slots = generateSlots(template, [], state.appointments, nextMonday, nextMonday)
  const [householdId, setHouseholdId] = useState(state.households[0]?.id ?? '')
  const [preferred, setPreferred] = useState(slots[0]?.startsAt ?? '')
  const [interpreter, setInterpreter] = useState('')
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([])
  const [decisionText, setDecisionText] = useState('')
  const household = state.households.find((entry) => entry.id === householdId)
  const request: AppointmentRequest = {
    id: 'request-preview',
    householdId,
    programId: program.id,
    siteId: site.id,
    preferredStartsAt: preferred,
    channel: 'phone',
    partySize: household?.householdSize ?? 1,
    accessibilityNeeds: [],
    interpreterLanguage: interpreter || undefined,
    notes: '',
  }
  function book(event: React.FormEvent) {
    event.preventDefault()
    const issues = validateAppointmentRequest(request, [site], [program], state.households)
    if (issues.length) { setDecisionText(issues.map((issue) => issue.message).join(' ')); return }
    const decision = decideBooking(request, slots, state.appointments, [program])
    if (decision.allowed) setDecisionText(`Slot can be booked. ${decision.warnings.join(' ')}`)
    else {
      setDecisionText(`${decision.reasons.join(' ')} Added to the local waitlist.`)
      setWaitlist((current) => [...current, { id: `wait-${Date.now()}`, request, joinedAt: new Date().toISOString(), priority: interpreter ? 'accessibility' : 'standard', status: 'waiting' }])
    }
  }
  const ordered = prioritizeWaitlist(waitlist)
  function offer(entry: WaitlistEntry) {
    const available = slots.find((slot) => slot.status === 'open')
    if (!available) { setDecisionText('No fitting slot is currently available.'); return }
    setWaitlist((current) => current.map((item) => item.id === entry.id ? offerWaitlistSlot(item, available) : item))
  }
  return (
    <div className="workspace-stack">
      <div className="dashboard-grid">
        <Card><CardHeader title="Book service appointment" description="Capacity, duplicate bookings, access needs, and transportation windows are checked together." /><form className="ops-form-body" onSubmit={book}><Field label="Household"><select value={householdId} onChange={(event) => setHouseholdId(event.target.value)}>{state.households.map((entry) => <option key={entry.id} value={entry.id}>{entry.caseNumber} · {entry.displayName}</option>)}</select></Field><Field label="Preferred slot"><select value={preferred} onChange={(event) => setPreferred(event.target.value)}>{slots.map((slot) => <option key={slot.id} value={slot.startsAt}>{new Date(slot.startsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · {slot.status}</option>)}</select></Field><Field label="Interpreter language" hint="Leave blank if not requested"><input value={interpreter} onChange={(event) => setInterpreter(event.target.value)} /></Field><Button type="submit">Check and book</Button>{decisionText && <InlineAlert tone={decisionText.startsWith('Slot can') ? 'success' : 'warning'}>{decisionText}</InlineAlert>}</form></Card>
        <Card><CardHeader title="Barrier-sensitive no-show review" description="Appointment history prompts outreach, never denial of emergency food." />{state.households.slice(0, 4).map((entry) => { const summary = noShowSummary(entry.id, state.appointments, { graceMinutes: 15, autoMarkMinutes: 60, outreachAfterCount: 2, rollingWindowDays: 90, suspendSelfSchedulingAfterCount: 3, neverBlocksEmergencyFood: true }); return <div className="no-show-row" key={entry.id}><div><strong>{entry.caseNumber}</strong><span>{summary.count} no-shows in rolling window</span></div><Badge tone={summary.outreachRequired ? 'warning' : 'success'}>{summary.outreachRequired ? 'Outreach' : 'No action'}</Badge></div> })}<InlineAlert tone="success">Emergency food remains available regardless of appointment history.</InlineAlert></Card>
      </div>
      <Card><CardHeader title="Waitlist" description="Urgent food need, recertification deadlines, and access needs receive transparent priority." />{ordered.length ? <div className="waitlist">{ordered.map((entry, index) => <article key={entry.id}><span>{index + 1}</span><div><strong>{state.households.find((householdEntry) => householdEntry.id === entry.request.householdId)?.caseNumber}</strong><small>{entry.priority} · joined {new Date(entry.joinedAt).toLocaleTimeString()}</small></div><Badge>{entry.status}</Badge><Button variant="secondary" onClick={() => offer(entry)}>Offer next slot</Button></article>)}</div> : <EmptyState title="Waitlist is clear" description="Requests that cannot fit a preferred slot appear here." />}</Card>
    </div>
  )
}

function EligibilitySection() {
  const { state } = usePantry()
  const [householdId, setHouseholdId] = useState(state.households[0]?.id ?? '')
  const household = state.households.find((entry) => entry.id === householdId)
  const [income, setIncome] = useState(household?.monthlyIncome ?? 0)
  const [serviceArea, setServiceArea] = useState(household?.neighborhood ?? 'North')
  const [categorical, setCategorical] = useState('')
  const [emergency, setEmergency] = useState(false)
  const [incomeVerified, setIncomeVerified] = useState(true)
  const [residencyVerified, setResidencyVerified] = useState(true)
  const application: EligibilityApplication = {
    id: 'application-preview',
    householdId,
    programId: program.id,
    submittedOn: today,
    householdSize: household?.householdSize ?? 1,
    reportedIncome: income,
    incomePeriod: 'monthly',
    categoricalPrograms: categorical ? [categorical] : [],
    serviceArea,
    emergencyNeed: emergency,
    attestedByAlias: household?.displayName ?? '',
    status: 'submitted',
  }
  const requirements: VerificationRequirement[] = [
    { id: 'income', applicationId: application.id, kind: 'income', required: !categorical, method: incomeVerified ? 'document' : undefined, state: incomeVerified ? 'verified' : 'needed', verifiedOn: incomeVerified ? today : undefined, verifiedBy: incomeVerified ? 'Eligibility specialist' : undefined },
    { id: 'residency', applicationId: application.id, kind: 'residency', required: true, method: residencyVerified ? 'document' : undefined, state: residencyVerified ? 'verified' : 'needed', verifiedOn: residencyVerified ? today : undefined, verifiedBy: residencyVerified ? 'Eligibility specialist' : undefined },
  ]
  const applicationIssues = validateEligibilityApplication(application, eligibilityRule, state.households)
  const evaluation = evaluateEligibility(application, eligibilityRule, requirements)
  const decision = createEligibilityDecision('decision-preview', application, evaluation, 'Eligibility specialist')
  return (
    <div className="workspace-stack">
      <div className="dashboard-grid">
        <Card><CardHeader title="Eligibility application" description="Reported facts remain distinct from verification metadata." /><div className="ops-form-body"><Field label="Household"><select value={householdId} onChange={(event) => { const selected = state.households.find((entry) => entry.id === event.target.value); setHouseholdId(event.target.value); setIncome(selected?.monthlyIncome ?? 0); setServiceArea(selected?.neighborhood ?? '') }}>{state.households.map((entry) => <option key={entry.id} value={entry.id}>{entry.caseNumber} · {entry.householdSize} people</option>)}</select></Field><Field label="Monthly income"><input type="number" min={0} value={income} onChange={(event) => setIncome(Number(event.target.value))} /></Field><Field label="Service area"><input value={serviceArea} onChange={(event) => setServiceArea(event.target.value)} /></Field><Field label="Categorical program"><select value={categorical} onChange={(event) => setCategorical(event.target.value)}><option value="">None reported</option>{eligibilityRule.categoricalPrograms.map((entry) => <option key={entry}>{entry}</option>)}</select></Field><label className="check-row"><input type="checkbox" checked={emergency} onChange={(event) => setEmergency(event.target.checked)} /><span>Emergency provisional need</span></label></div></Card>
        <Card><CardHeader title="Verification checklist" description="Metadata only; document contents are never stored in this demo." /><label className="verification-row"><input type="checkbox" checked={incomeVerified} onChange={(event) => setIncomeVerified(event.target.checked)} /><span><strong>Income verification</strong><small>Required unless categorical or emergency basis applies</small></span></label><label className="verification-row"><input type="checkbox" checked={residencyVerified} onChange={(event) => setResidencyVerified(event.target.checked)} /><span><strong>Service area verification</strong><small>Required for this program rule</small></span></label><div className="detail-list"><div><span>Household income limit</span><strong>${evaluation.incomeLimit.toLocaleString()}</strong></div><div><span>Normalized income</span><strong>${evaluation.normalizedIncome.toLocaleString()}</strong></div><div><span>Missing requirements</span><strong>{evaluation.missingRequirements.length}</strong></div><div><span>Certification ends</span><strong>{evaluation.certificationEndsOn ?? 'Not certified'}</strong></div></div></Card>
      </div>
      <Card><CardHeader title="Decision preview" description="Human-readable reasons accompany structured reason codes." /><div className={`decision-banner ${decision.decision}`}><div>{evaluation.eligible ? <CheckCircle2 /> : <AlertTriangle />}<span><strong>{decision.decision}</strong>{decision.basis && <small>{decision.basis} basis</small>}</span></div><p>{decision.explanation}</p></div>{applicationIssues.length ? <InlineAlert tone="danger">{applicationIssues.map((issue) => issue.message).join(' ')}</InlineAlert> : evaluation.eligible ? <InlineAlert tone="success">Application can be recorded after specialist review.</InlineAlert> : <InlineAlert tone="warning">Application requires follow-up or a denial notice with appeal rights.</InlineAlert>}</Card>
    </div>
  )
}

function RecertificationSection() {
  const { state } = usePantry()
  const cases: RecertificationCase[] = useMemo(() => state.households.slice(0, 6).map((household, index) => {
    const end = household.eligibilityExpiresOn
    const due = new Date(`${end}T12:00:00Z`)
    due.setUTCDate(due.getUTCDate() - eligibilityRule.recertificationLeadDays)
    return {
      id: `recert-${household.id}`,
      householdId: household.id,
      programId: program.id,
      currentCertificationEndsOn: end,
      dueOn: due.toISOString().slice(0, 10),
      openedOn: today,
      status: index % 3 === 0 ? 'ready-review' : index % 3 === 1 ? 'contacting' : 'not-started',
      contactAttempts: [],
      requirements: [{ id: `requirement-${index}`, applicationId: `recert-${index}`, kind: 'income', required: true, state: index % 3 === 0 ? 'verified' : 'needed' }],
      assignedTo: index % 2 ? 'Case team B' : 'Case team A',
    } as RecertificationCase
  }), [state.households])
  const prioritized = recertificationPriority(cases, today)
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Open cases" value={prioritized.length} icon={<FileCheck2 />} /><Stat label="Ready review" value={prioritized.filter((entry) => entry.status === 'ready-review').length} /><Stat label="Overdue" value={prioritized.filter((entry) => entry.dueOn < today).length} /><Stat label="Unassigned" value={prioritized.filter((entry) => !entry.assignedTo).length} /></div>
      <Card><CardHeader title="Prioritized recertification queue" description="Overdue cases sort first, then due date and workflow readiness." /><div className="responsive-table"><table><thead><tr><th>Household</th><th>Certification ends</th><th>Due</th><th>Status</th><th>Verification</th><th>Owner</th></tr></thead><tbody>{prioritized.map((entry) => <tr key={entry.id}><td>{state.households.find((household) => household.id === entry.householdId)?.caseNumber}</td><td>{entry.currentCertificationEndsOn}</td><td><Badge tone={entry.dueOn < today ? 'danger' : 'neutral'}>{entry.dueOn}</Badge></td><td>{entry.status}</td><td>{entry.requirements.filter((requirement) => ['verified', 'waived'].includes(requirement.state)).length}/{entry.requirements.length}</td><td>{entry.assignedTo ?? 'Unassigned'}</td></tr>)}</tbody></table></div></Card>
      <Card><CardHeader title="Safe outreach protocol" description="Each attempt confirms consent and records only operational outcomes." /><div className="ops-checklist">{['Confirm current channel consent before contact', 'Avoid program or eligibility details in voicemail', 'Offer language and accessibility support', 'Record outcome without sensitive narrative', 'Escalate urgent food need to provisional review', 'Never close solely because contact attempts failed'].map((step) => <div key={step}><ClipboardCheck /><span>{step}</span></div>)}</div></Card>
    </div>
  )
}

function AppealsSection() {
  const [assigned, setAssigned] = useState(false)
  const [resolution, setResolution] = useState('')
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Open appeals" value={1} icon={<Scale />} /><Stat label="Due this week" value={1} /><Stat label="Independent reviewer" value={assigned ? 'Assigned' : 'Needed'} /><Stat label="Overdue" value={0} /></div>
      <div className="dashboard-grid">
        <Card><CardHeader title="Eligibility appeal AP-1001" description="Fictional household · income denial review" /><div className="detail-list"><div><span>Filed</span><strong>{today}</strong></div><div><span>Reason</span><strong>Corrected income period requested</strong></div><div><span>Evidence metadata</span><strong>2 references</strong></div><div><span>Original decision maker</span><strong>Eligibility specialist A</strong></div></div><Button onClick={() => setAssigned(true)} disabled={assigned}>{assigned ? 'Independent reviewer assigned' : 'Assign independent reviewer'}</Button></Card>
        <Card><CardHeader title="Resolution review" description="The reviewer may uphold, reverse, or return for additional verification." /><div className="ops-form-body"><Field label="Resolution rationale"><textarea rows={5} value={resolution} onChange={(event) => setResolution(event.target.value)} placeholder="Explain facts reviewed, policy applied, and outcome…" /></Field><div className="button-row"><Button variant="secondary" disabled={!assigned || resolution.trim().length < 20}>Uphold decision</Button><Button disabled={!assigned || resolution.trim().length < 20}>Reverse decision</Button></div></div></Card>
      </div>
      <InlineAlert tone="success">Emergency food access continues while an appeal is pending.</InlineAlert>
    </div>
  )
}
