import { useMemo, useState } from 'react'
import { AlertOctagon, CheckCircle2, FileCheck2, Languages, MessageSquareText, ShieldCheck, Siren, UserRoundCheck, Wrench } from 'lucide-react'
import { Badge, Button, Card, CardHeader, EmptyState, Field, InlineAlert, PageHeader, Progress, Stat } from '../components/ui'
import type {
  ComplaintCommunication,
  CorrectiveAction,
  EvidenceRecord,
  Finding,
  InvestigationTask,
  ResolutionCase,
  ServiceRemedy,
} from '../domain/caseResolutionService'
import {
  caseAging,
  caseMetrics,
  closureReadiness,
  remedyStatus,
  taskSchedule,
  triageCase,
  validateCase,
  validateCommunication,
  validateCorrectiveAction,
  validateEvidence,
  validateFinding,
  validateTask,
} from '../domain/caseResolutionService'

type Section = 'intake' | 'investigation' | 'actions' | 'communications' | 'closure'
const today = new Date().toISOString().slice(0, 10)
const baseCase: ResolutionCase = {
  id: 'case-access-1',
  caseNumber: 'CASE-2026-1042',
  kind: 'accessibility',
  severity: 'moderate',
  state: 'investigating',
  title: 'Requested service accommodation unavailable',
  reportedAt: `${today}T10:30:00Z`,
  occurredAt: `${today}T09:45:00Z`,
  siteId: 'site-main',
  reportedByAlias: 'Household representative',
  complainantRelationship: 'household',
  anonymous: false,
  preferredLanguage: 'Spanish',
  communicationPreference: 'phone',
  contactPermission: true,
  description: 'A requested low-stimulation waiting arrangement was unavailable when the household arrived for service.',
  immediateActions: ['Moved service to a quieter room', 'Assigned an access support volunteer'],
  assignedTeam: 'Client services quality',
  leadInvestigator: 'Quality case reviewer',
  privacyLevel: 'restricted',
  dueOn: today,
  relatedCaseIds: [],
  tags: ['accessibility', 'appointment', 'service'],
}
const initialTasks: InvestigationTask[] = [
  { id: 'task-roster', caseId: baseCase.id, title: 'Review appointment record', description: 'Verify whether the consented accommodation appeared in each handoff.', owner: 'Quality case reviewer', dueOn: today, status: 'completed', completedAt: `${today}T13:00:00Z`, evidenceIds: ['evidence-roster'], requiredForClosure: true },
  { id: 'task-interview', caseId: baseCase.id, title: 'Interview site lead', description: 'Document staffing, room availability, and arrival decisions.', owner: 'Quality case reviewer', dueOn: today, status: 'in-progress', evidenceIds: [], requiredForClosure: true },
  { id: 'task-pattern', caseId: baseCase.id, title: 'Review related access events', description: 'Determine whether the handoff issue affected other service events.', owner: 'Accessibility coordinator', dueOn: today, status: 'open', evidenceIds: [], requiredForClosure: false },
]
const evidenceRecords: EvidenceRecord[] = [
  { id: 'evidence-roster', caseId: baseCase.id, evidenceType: 'access-log', title: 'Appointment roster export metadata', sourceAlias: 'Scheduling system', collectedAt: `${today}T12:00:00Z`, collectedBy: 'Quality case reviewer', storageReference: `${baseCase.caseNumber}/EV-01`, containsSensitiveData: true, integrityHash: 'sha256:fictional-metadata-reference', accessLevel: 'privacy-officer', retentionUntil: '2029-11-29', chainOfCustody: [{ id: 'custody-collect', occurredAt: `${today}T12:00:00Z`, actor: 'Quality case reviewer', action: 'collected', to: 'Restricted case store', reason: 'Evaluate accommodation handoff.' }] },
  { id: 'evidence-procedure', caseId: baseCase.id, evidenceType: 'document-reference', title: 'Accessible arrival procedure', sourceAlias: 'Policy library', collectedAt: `${today}T12:15:00Z`, collectedBy: 'Quality case reviewer', storageReference: `${baseCase.caseNumber}/EV-02`, containsSensitiveData: false, integrityHash: 'sha256:fictional-policy-reference', accessLevel: 'case-team', retentionUntil: '2029-11-29', chainOfCustody: [{ id: 'custody-policy', occurredAt: `${today}T12:15:00Z`, actor: 'Quality case reviewer', action: 'collected', to: 'Case workspace', reason: 'Compare expected procedure.' }] },
]
const findings: Finding[] = [
  { id: 'finding-handoff', caseId: baseCase.id, category: 'procedure', statement: 'The offline arrival roster omitted consented accommodation indicators needed by the site team.', determination: 'substantiated', evidenceIds: ['evidence-roster', 'evidence-procedure'], contributingFactors: ['Offline roster field mapping', 'No verbal pre-shift access briefing'], rootCause: 'The offline roster template did not include accommodation metadata.', approvedBy: 'Quality manager', approvedAt: `${today}T15:00:00Z` },
]
const initialActions: CorrectiveAction[] = [
  { id: 'action-template', caseId: baseCase.id, findingId: 'finding-handoff', title: 'Correct offline roster template', actionType: 'process-change', owner: 'Scheduling administrator', dueOn: today, status: 'verification', successMeasure: 'Every consented accommodation appears in ten sampled offline rosters.', completedAt: `${today}T16:00:00Z`, effectivenessEvidence: [], followUpOn: today },
  { id: 'action-briefing', caseId: baseCase.id, findingId: 'finding-handoff', title: 'Add access needs to shift briefing', actionType: 'training', owner: 'Site operations lead', dueOn: today, status: 'in-progress', successMeasure: 'Five observed briefings include privacy-safe access readiness check.', effectivenessEvidence: [], followUpOn: today },
]
const initialCommunications: ComplaintCommunication[] = [
  { id: 'communication-ack', caseId: baseCase.id, occurredAt: `${today}T11:00:00Z`, direction: 'outbound', channel: 'phone', participantAlias: 'Household representative', language: 'Spanish', interpreterAlias: 'Qualified interpreter alias', templateId: 'complaint-acknowledgment-es', summary: 'Acknowledged the concern, immediate accommodation, review steps, and follow-up timing.', commitments: ['Provide an update by the stated case due date'], nextContactOn: today, recordedBy: 'Client services coordinator' },
]
const remedies: ServiceRemedy[] = [
  { id: 'remedy-access', caseId: baseCase.id, remedyType: 'accessibility-change', description: 'Reserve a quiet arrival space and access support volunteer for the next appointment.', offeredAt: `${today}T11:00:00Z`, offeredBy: 'Client services coordinator', accepted: true, acceptedAt: `${today}T11:05:00Z` },
]

export function CaseResolutionWorkspace() {
  const [section, setSection] = useState<Section>('intake')
  const [record, setRecord] = useState(baseCase)
  const [tasks, setTasks] = useState(initialTasks)
  const [actions, setActions] = useState(initialActions)
  const [communications, setCommunications] = useState(initialCommunications)
  const [selectedLanguage, setSelectedLanguage] = useState('Spanish')
  const tabs: Array<{ id: Section; label: string }> = [
    { id: 'intake', label: 'Intake & triage' },
    { id: 'investigation', label: 'Investigation' },
    { id: 'actions', label: 'Corrective actions' },
    { id: 'communications', label: 'Communication & remedy' },
    { id: 'closure', label: 'Closure review' },
  ]
  return (
    <>
      <PageHeader eyebrow="Safety, complaints & quality" title="Case resolution center" description="Triage concerns, preserve evidence, investigate fairly, track corrective action, and communicate outcomes without exposing direct identifiers." />
      <div className="ops-tabs wrap" role="tablist" aria-label="Case resolution sections">{tabs.map((tab) => <button key={tab.id} role="tab" aria-selected={section === tab.id} className={section === tab.id ? 'active' : ''} onClick={() => setSection(tab.id)}>{tab.label}</button>)}</div>
      {section === 'intake' && <IntakeSection record={record} setRecord={setRecord} />}
      {section === 'investigation' && <InvestigationSection record={record} tasks={tasks} setTasks={setTasks} />}
      {section === 'actions' && <ActionsSection actions={actions} setActions={setActions} />}
      {section === 'communications' && <CommunicationSection record={record} communications={communications} setCommunications={setCommunications} language={selectedLanguage} setLanguage={setSelectedLanguage} />}
      {section === 'closure' && <ClosureSection record={record} tasks={tasks} actions={actions} communications={communications} setRecord={setRecord} />}
    </>
  )
}

function IntakeSection({ record, setRecord }: { record: ResolutionCase; setRecord: (record: ResolutionCase) => void }) {
  const triage = triageCase(record)
  const issues = validateCase(record)
  const aging = caseAging(record, today)
  const metrics = caseMetrics([record], today)
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Triage severity" value={triage.severity} icon={<Siren />} /><Stat label="Response target" value={`${triage.responseMinutes} min`} /><Stat label="Case age" value={`${aging.ageDays} days`} /><Stat label="Open cases" value={metrics.open} /></div>
      <div className="dashboard-grid">
        <Card><CardHeader title="Privacy-safe intake" description={record.caseNumber} /><div className="ops-form-body"><Field label="Case kind"><select value={record.kind} onChange={(event) => setRecord({ ...record, kind: event.target.value as ResolutionCase['kind'] })}><option value="accessibility">Accessibility</option><option value="service-complaint">Service complaint</option><option value="food-safety">Food safety</option><option value="injury">Injury</option><option value="facility">Facility</option><option value="privacy">Privacy</option><option value="discrimination">Discrimination</option><option value="harassment">Harassment</option><option value="vehicle">Vehicle</option><option value="fraud-concern">Fraud concern</option></select></Field><Field label="Reported severity"><select value={record.severity} onChange={(event) => setRecord({ ...record, severity: event.target.value as ResolutionCase['severity'] })}><option value="low">Low</option><option value="moderate">Moderate</option><option value="high">High</option><option value="critical">Critical</option></select></Field><Field label="Case title"><input value={record.title} onChange={(event) => setRecord({ ...record, title: event.target.value })} /></Field><Field label="Factual narrative"><textarea rows={5} value={record.description} onChange={(event) => setRecord({ ...record, description: event.target.value })} /></Field></div></Card>
        <Card><CardHeader title="Triage decision" description="Severity may escalate based on subject matter." /><div className="detail-list"><div><span>Calculated level</span><strong>{triage.severity}</strong></div><div><span>Evidence preservation</span><strong>{triage.preserveEvidence ? 'Required' : 'Standard notes'}</strong></div><div><span>External notice</span><strong>{triage.externalNotification}</strong></div><div><span>Teams</span><strong>{triage.escalationTeams.join(', ')}</strong></div><div><span>Privacy</span><strong>{record.privacyLevel}</strong></div></div><div className="ops-checklist">{triage.reasons.map((reason) => <div key={reason}><ShieldCheck /><span>{reason}</span></div>)}</div></Card>
      </div>
      {issues.length ? <InlineAlert tone="danger">{issues.map((issue) => issue.message).join(' ')}</InlineAlert> : <InlineAlert tone="success">Intake has enough context, consent, ownership, and timing for investigation.</InlineAlert>}
    </div>
  )
}

function InvestigationSection({ record, tasks, setTasks }: { record: ResolutionCase; tasks: InvestigationTask[]; setTasks: (tasks: InvestigationTask[]) => void }) {
  const schedule = taskSchedule(tasks, today)
  const evidenceIssues = evidenceRecords.flatMap((entry) => validateEvidence(entry, record))
  const findingIssues = findings.flatMap((entry) => validateFinding(entry, evidenceRecords))
  function completeTask(id: string) {
    setTasks(tasks.map((task) => task.id === id ? { ...task, status: 'completed', completedAt: new Date().toISOString() } : task))
  }
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Evidence records" value={evidenceRecords.length} icon={<FileCheck2 />} /><Stat label="Required tasks" value={tasks.filter((task) => task.requiredForClosure).length} /><Stat label="Tasks complete" value={tasks.filter((task) => task.status === 'completed').length} /><Stat label="Approved findings" value={findings.filter((finding) => finding.approvedBy).length} /></div>
      <Card><CardHeader title="Investigation task plan" description="Required tasks must complete before closure." /><div className="responsive-table"><table><thead><tr><th>Task</th><th>Owner</th><th>Due</th><th>Evidence</th><th>Status</th><th>Action</th></tr></thead><tbody>{schedule.map((task) => <tr key={task.id}><td><strong>{task.title}</strong><br /><small>{task.description}</small></td><td>{task.owner}</td><td>{task.dueOn}{task.overdue ? ' · overdue' : ''}</td><td>{task.evidenceIds.length}</td><td><Badge tone={task.status === 'completed' ? 'success' : task.overdue ? 'danger' : 'warning'}>{task.status}</Badge></td><td><Button variant="secondary" disabled={task.status === 'completed'} onClick={() => completeTask(task.id)}>Complete</Button></td></tr>)}</tbody></table></div>{tasks.flatMap(validateTask).length ? <InlineAlert tone="danger">One or more tasks need correction.</InlineAlert> : null}</Card>
      <div className="dashboard-grid">
        <Card><CardHeader title="Evidence register" description="References only; sensitive contents are not stored in this demo." />{evidenceRecords.map((evidence) => <div className="credential-row" key={evidence.id}><FileCheck2 /><div><strong>{evidence.title}</strong><span>{evidence.evidenceType} · {evidence.storageReference}</span></div><Badge tone={evidenceIssues.length ? 'warning' : 'success'}>{evidence.accessLevel}</Badge></div>)}{evidenceIssues.length ? <InlineAlert tone="danger">{evidenceIssues.map((issue) => issue.message).join(' ')}</InlineAlert> : <InlineAlert tone="success">Evidence metadata has provenance, retention, integrity, and controlled access.</InlineAlert>}</Card>
        <Card><CardHeader title="Approved findings" />{findings.map((finding) => <article className="activity-item" key={finding.id}><span className="activity-icon"><UserRoundCheck /></span><div><strong>{finding.determination}</strong><p>{finding.statement}</p><small>Root cause: {finding.rootCause}</small></div></article>)}{findingIssues.length ? <InlineAlert tone="danger">{findingIssues.map((issue) => issue.message).join(' ')}</InlineAlert> : <InlineAlert tone="success">Findings are evidence-linked and independently approved.</InlineAlert>}</Card>
      </div>
    </div>
  )
}

function ActionsSection({ actions, setActions }: { actions: CorrectiveAction[]; setActions: (actions: CorrectiveAction[]) => void }) {
  const issues = actions.flatMap(validateCorrectiveAction)
  function verify(id: string) {
    setActions(actions.map((action) => action.id === id ? { ...action, status: 'effective', completedAt: action.completedAt ?? new Date().toISOString(), verifiedBy: 'Independent quality reviewer', verifiedAt: new Date().toISOString(), effectivenessEvidence: ['QA-SAMPLE-ACCESS-10'] } : action))
  }
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Corrective actions" value={actions.length} icon={<Wrench />} /><Stat label="In progress" value={actions.filter((action) => action.status === 'in-progress').length} /><Stat label="Awaiting verification" value={actions.filter((action) => action.status === 'verification').length} /><Stat label="Effective" value={actions.filter((action) => action.status === 'effective').length} /></div>
      <Card><CardHeader title="Corrective action register" description="Completion is not effectiveness; an independent reviewer verifies the defined measure." /><div className="responsive-table"><table><thead><tr><th>Action</th><th>Type</th><th>Owner</th><th>Measure</th><th>Status</th><th>Action</th></tr></thead><tbody>{actions.map((action) => <tr key={action.id}><td>{action.title}</td><td>{action.actionType}</td><td>{action.owner}</td><td>{action.successMeasure}</td><td><Badge tone={action.status === 'effective' ? 'success' : 'warning'}>{action.status}</Badge></td><td><Button variant="secondary" disabled={action.status === 'effective'} onClick={() => verify(action.id)}>Verify effectiveness</Button></td></tr>)}</tbody></table></div>{issues.length ? <InlineAlert tone="warning">{issues.map((issue) => issue.message).join(' ')}</InlineAlert> : <InlineAlert tone="success">All actions have objective measures and independent evidence.</InlineAlert>}</Card>
      <div className="dashboard-grid"><Card><CardHeader title="Control hierarchy" /><div className="ops-checklist">{['Contain immediate risk before investigation', 'Prefer durable process and equipment controls', 'Assign one accountable action owner', 'Define a measurable success threshold', 'Verify after enough operating evidence', 'Replace actions shown to be ineffective'].map((item) => <div key={item}><CheckCircle2 /><span>{item}</span></div>)}</div></Card><Card><CardHeader title="Effectiveness evidence" />{actions.flatMap((action) => action.effectivenessEvidence.map((reference) => <div className="credential-row" key={`${action.id}-${reference}`}><FileCheck2 /><div><strong>{reference}</strong><span>{action.title} · verified by {action.verifiedBy}</span></div></div>))}{!actions.some((action) => action.effectivenessEvidence.length) ? <EmptyState title="No effectiveness evidence" description="Complete actions and collect the defined sample before verification." /> : null}</Card></div>
    </div>
  )
}

function CommunicationSection({ record, communications, setCommunications, language, setLanguage }: { record: ResolutionCase; communications: ComplaintCommunication[]; setCommunications: (entries: ComplaintCommunication[]) => void; language: string; setLanguage: (language: string) => void }) {
  const issues = communications.flatMap((entry) => validateCommunication(entry, record))
  function addUpdate() {
    const channel = record.communicationPreference === 'none' ? 'phone' : record.communicationPreference ?? 'phone'
    const entry: ComplaintCommunication = { id: `communication-${Date.now()}`, caseId: record.id, occurredAt: new Date().toISOString(), direction: 'outbound', channel, participantAlias: 'Household representative', language, interpreterAlias: language === 'English' ? undefined : 'Qualified interpreter alias', templateId: language === 'Spanish' ? 'case-update-es' : 'case-update-en', summary: 'Shared investigation status, remaining review steps, and the next expected contact date.', commitments: ['Send closure and appeal information after independent review'], nextContactOn: today, recordedBy: 'Client services coordinator' }
    setCommunications([...communications, entry])
  }
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Recorded contacts" value={communications.length} icon={<MessageSquareText />} /><Stat label="Preferred channel" value={record.communicationPreference ?? 'none'} /><Stat label="Preferred language" value={record.preferredLanguage ?? 'not recorded'} /><Stat label="Remedy state" value={remedyStatus(remedies[0])} /></div>
      <div className="dashboard-grid">
        <Card><CardHeader title="Send privacy-safe update" description="The selected language controls the approved template and interpreter workflow." /><div className="ops-form-body"><Field label="Communication language"><select value={language} onChange={(event) => setLanguage(event.target.value)}><option>English</option><option>Spanish</option><option>Arabic</option><option>Vietnamese</option></select></Field><div className="detail-list"><div><span>Contact permission</span><strong>{record.contactPermission ? 'Granted' : 'Not granted'}</strong></div><div><span>Channel</span><strong>{record.communicationPreference}</strong></div><div><span>Interpreter</span><strong>{language === 'English' ? 'Not required' : 'Qualified interpreter required'}</strong></div></div><Button onClick={addUpdate} disabled={!record.contactPermission}>Record status update</Button></div></Card>
        <Card><CardHeader title="Service remedy" description="Remedy does not replace investigation or corrective action." /><div className="detail-list"><div><span>Type</span><strong>{remedies[0].remedyType}</strong></div><div><span>Description</span><strong>{remedies[0].description}</strong></div><div><span>Accepted</span><strong>{remedies[0].accepted ? 'Yes' : 'Pending'}</strong></div><div><span>Delivered</span><strong>{remedies[0].deliveredAt ?? 'Scheduled at next appointment'}</strong></div></div></Card>
      </div>
      <Card><CardHeader title="Communication timeline" />{communications.map((entry) => <article className="activity-item" key={entry.id}><span className="activity-icon"><Languages /></span><div><strong>{entry.direction} · {entry.channel} · {entry.language}</strong><p>{entry.summary}</p><small>{entry.occurredAt.replace('T', ' ').slice(0, 16)} · recorded by {entry.recordedBy}</small></div></article>)}{issues.length ? <InlineAlert tone="danger">{issues.map((issue) => issue.message).join(' ')}</InlineAlert> : <InlineAlert tone="success">Communications follow consent, channel, language, and interpreter controls.</InlineAlert>}</Card>
    </div>
  )
}

function ClosureSection({ record, tasks, actions, communications, setRecord }: { record: ResolutionCase; tasks: InvestigationTask[]; actions: CorrectiveAction[]; communications: ComplaintCommunication[]; setRecord: (record: ResolutionCase) => void }) {
  const readiness = useMemo(() => closureReadiness(record, tasks, findings, actions, communications, remedies), [record, tasks, actions, communications])
  function closeCase() {
    if (!readiness.ready) return
    setRecord({ ...record, state: 'closed', closedAt: new Date().toISOString(), closedBy: 'Quality manager', resolutionSummary: 'Investigation substantiated an offline roster handoff defect. Corrective actions were independently verified and the household received outcome and appeal information.', complainantNotifiedAt: new Date().toISOString(), appealDeadline: today })
  }
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Closure state" value={readiness.ready ? 'Ready' : 'Blocked'} icon={<AlertOctagon />} /><Stat label="Task completion" value={`${readiness.taskCompletionPercent}%`} /><Stat label="Action effectiveness" value={`${readiness.actionEffectivenessPercent}%`} /><Stat label="Warnings" value={readiness.warnings.length} /></div>
      <div className="dashboard-grid">
        <Card><CardHeader title="Closure checklist" description="Independent review protects complainants and the integrity of findings." /><Progress value={readiness.taskCompletionPercent} max={100} label="Required investigation tasks" /><Progress value={readiness.actionEffectivenessPercent} max={100} label="Corrective action effectiveness" /><div className="ops-checklist">{['Approved evidence-linked findings', 'Required tasks complete', 'Corrective actions proven effective', 'Complainant status communication recorded', 'Service remedy considered', 'Independent closer identified', 'Appeal information prepared'].map((item) => <div key={item}><ShieldCheck /><span>{item}</span></div>)}</div></Card>
        <Card><CardHeader title="Decision" description={`Current case state: ${record.state}`} />{readiness.blockers.length ? readiness.blockers.map((blocker) => <InlineAlert tone="danger" key={blocker}>{blocker}</InlineAlert>) : <InlineAlert tone="success">All mandatory closure controls pass.</InlineAlert>}{readiness.warnings.map((warning) => <InlineAlert tone="warning" key={warning}>{warning}</InlineAlert>)}<Button onClick={closeCase} disabled={!readiness.ready || record.state === 'closed'}>Approve and close case</Button>{record.closedAt ? <div className="detail-list"><div><span>Closed</span><strong>{record.closedAt}</strong></div><div><span>Closed by</span><strong>{record.closedBy}</strong></div><div><span>Outcome notice</span><strong>{record.complainantNotifiedAt}</strong></div></div> : null}</Card>
      </div>
    </div>
  )
}
