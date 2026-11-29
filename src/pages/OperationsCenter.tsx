import { useMemo, useState } from 'react'
import {
  Accessibility,
  ArchiveRestore,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  Goal,
  MapPinned,
  Megaphone,
  Plus,
  Route,
  ShieldCheck,
  Truck,
  WalletCards,
} from 'lucide-react'
import { usePantry } from '../data/PantryContext'
import { useAdvanced } from '../data/AdvancedContext'
import { detectHouseholdDuplicates, manifestCapacity, validateGoal, validateRoute } from '../domain/caseLogisticsService'
import { createBackup, evaluateKpi, previewCsv, validateFormDefinition } from '../domain/administrationService'
import type { FormDefinition, HouseholdGoal, MobileRoute, MobileStop, Vehicle } from '../domain/advancedTypes'
import { todayISO } from '../domain/rules'
import { Badge, Button, Card, CardHeader, Dialog, Field, InlineAlert, PageHeader, Progress, Stat } from '../components/ui'

type Section = 'cases' | 'mobile' | 'funding' | 'communications' | 'forms' | 'governance' | 'help'

const demoVehicles: Vehicle[] = [
  { id: 'vehicle-1', name: 'Community van', vehicleType: 'van', plateAlias: 'VAN-01', maximumWeight: 2200, ambientCapacity: 900, refrigeratedCapacity: 300, frozenCapacity: 0, active: true, inspectionDueOn: '2027-02-01', mileage: 18420 },
  { id: 'vehicle-2', name: 'Cold-chain truck', vehicleType: 'refrigerated-truck', plateAlias: 'COLD-02', maximumWeight: 6800, ambientCapacity: 1500, refrigeratedCapacity: 2500, frozenCapacity: 1200, active: true, inspectionDueOn: '2027-01-15', mileage: 32140 },
]

const demoDate = todayISO()
const demoRoutes: MobileRoute[] = [
  { id: 'route-1', name: 'North neighborhood loop', serviceDate: demoDate, vehicleId: 'vehicle-2', driverVolunteerId: 'vol-603', status: 'loading', startsAt: demoDate + 'T09:00:00Z', expectedReturnAt: demoDate + 'T15:00:00Z', notes: 'Two partner stops.' },
]

const demoStops: MobileStop[] = [
  { id: 'stop-1', routeId: 'route-1', sequence: 1, name: 'North library', addressAlias: 'North district site', appointmentCapacity: 20, walkInCapacity: 15, serviceStartsAt: demoDate + 'T10:00:00Z', serviceEndsAt: demoDate + 'T11:30:00Z', status: 'planned', householdsServed: 0, peopleServed: 0 },
  { id: 'stop-2', routeId: 'route-1', sequence: 2, name: 'Community center', addressAlias: 'Ridge district site', appointmentCapacity: 25, walkInCapacity: 10, serviceStartsAt: demoDate + 'T12:15:00Z', serviceEndsAt: demoDate + 'T14:00:00Z', status: 'planned', householdsServed: 0, peopleServed: 0 },
]

export function OperationsCenter() {
  const { state } = usePantry()
  const { state: advanced, actions: advancedActions } = useAdvanced()
  const [section, setSection] = useState<Section>('cases')
  const [goalOpen, setGoalOpen] = useState(false)
  const [backupMessage, setBackupMessage] = useState('')
  const [csv, setCsv] = useState('case_number,household_size\nHH-9001,3\nHH-9002,invalid')
  const [goal, setGoal] = useState<Omit<HouseholdGoal, 'id'>>({
    householdId: state.households[0]?.id ?? '',
    category: 'food-access',
    title: '',
    description: '',
    status: 'planned',
    openedOn: todayISO(),
    ownerAlias: 'Case worker',
    progressPercent: 0,
    nextStep: '',
  })
  const duplicates = useMemo(() => detectHouseholdDuplicates(state.households, 0.35), [state.households])
  const csvPreview = useMemo(() => previewCsv(csv, { case_number: 'caseNumber', household_size: 'householdSize' }, {
    caseNumber(value) {
      if (!/^HH-\d+$/.test(value.trim())) throw new Error('Use HH- followed by digits.')
      return value.trim()
    },
    householdSize(value) {
      const parsed = Number(value)
      if (!Number.isInteger(parsed) || parsed < 1) throw new Error('Household size must be a positive whole number.')
      return parsed
    },
  }), [csv])
  const currentRoute = advanced.routes[0] ?? demoRoutes[0]
  const currentVehicle = advanced.vehicles.find((vehicle) => vehicle.id === currentRoute.vehicleId) ?? demoVehicles[1]
  const currentStops = advanced.stops.filter((stop) => stop.routeId === currentRoute.id)
  const displayedStops = currentStops.length ? currentStops : demoStops
  const routeIssues = validateRoute(currentRoute, currentVehicle, displayedStops)
  const form: FormDefinition = {
    id: 'form-demo',
    name: 'Mobile stop feedback',
    description: 'Collect accessible service feedback.',
    version: 1,
    status: 'published',
    entityType: 'mobile-stop',
    createdAt: `${todayISO()}T00:00:00Z`,
    fields: [
      { id: 'field-1', key: 'wait_minutes', label: 'Wait time', type: 'number', required: true, helpText: 'Approximate minutes', minimum: 0, maximum: 240, sensitive: false },
      { id: 'field-2', key: 'accommodation_met', label: 'Accommodation met', type: 'checkbox', required: true, helpText: '', sensitive: false },
      { id: 'field-3', key: 'comments', label: 'Comments', type: 'textarea', required: false, helpText: 'Do not enter names.', maximum: 500, sensitive: true },
    ],
  }
  const tabs: Array<{ id: Section; label: string; icon: typeof Goal }> = [
    { id: 'cases', label: 'Case services', icon: Goal },
    { id: 'mobile', label: 'Mobile pantry', icon: Route },
    { id: 'funding', label: 'Funding', icon: WalletCards },
    { id: 'communications', label: 'Communications', icon: Megaphone },
    { id: 'forms', label: 'Forms & imports', icon: FileSpreadsheet },
    { id: 'governance', label: 'Governance', icon: ShieldCheck },
    { id: 'help', label: 'Help', icon: Accessibility },
  ]

  function saveGoal(event: React.FormEvent) {
    event.preventDefault()
    const issues = validateGoal({ ...goal, id: 'draft-goal' })
    if (issues.length) return
    setGoalOpen(false)
  }

  function downloadBackup() {
    const backup = createBackup(state, 'Local operator')
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `pantrylink-backup-${backup.createdAt.slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
    setBackupMessage(`Backup created with schema ${backup.schemaVersion} and checksum ${backup.checksum}.`)
  }

  return (
    <>
      <PageHeader eyebrow="Extended operations" title="Operations center" description="Coordinate case services, mobile delivery, funding, communications, data tools, and governance." />
      <div className="ops-tabs" role="tablist" aria-label="Operations center sections">
        {tabs.map(({ id, label, icon: Icon }) => <button key={id} role="tab" aria-selected={section === id} className={section === id ? 'active' : ''} onClick={() => setSection(id)}><Icon />{label}</button>)}
      </div>
      {section === 'cases' && <CaseSection households={state.households.length} duplicates={duplicates.length} onAddGoal={() => setGoalOpen(true)} />}
      {section === 'mobile' && <MobileSection route={currentRoute} vehicle={currentVehicle} stops={displayedStops} routeIssues={routeIssues.length} onPersist={() => {
        if (!advanced.routes.some((entry) => entry.id === demoRoutes[0].id)) advancedActions.add('routes', demoRoutes[0])
        for (const stop of demoStops) if (!advanced.stops.some((entry) => entry.id === stop.id)) advancedActions.add('stops', stop)
      }} />}
      {section === 'funding' && <FundingSection />}
      {section === 'communications' && <CommunicationsSection />}
      {section === 'forms' && <FormsSection csv={csv} setCsv={setCsv} preview={csvPreview} formIssues={validateFormDefinition(form)} />}
      {section === 'governance' && <GovernanceSection backupMessage={backupMessage} onBackup={downloadBackup} auditCount={state.audit.length} />}
      {section === 'help' && <HelpSection />}
      <Dialog open={goalOpen} onClose={() => setGoalOpen(false)} title="Create household goal" description="Goals use aliases and operational outcomes, never sensitive narrative.">
        <form onSubmit={saveGoal}><div className="form-grid">
          <Field label="Household"><select value={goal.householdId} onChange={(event) => setGoal({ ...goal, householdId: event.target.value })}>{state.households.map((household) => <option key={household.id} value={household.id}>{household.caseNumber} · {household.displayName}</option>)}</select></Field>
          <Field label="Category"><select value={goal.category} onChange={(event) => setGoal({ ...goal, category: event.target.value as HouseholdGoal['category'] })}>{['food-access', 'benefits', 'housing', 'employment', 'healthcare', 'transportation', 'other'].map((value) => <option key={value}>{value}</option>)}</select></Field>
          <Field label="Goal title"><input required value={goal.title} onChange={(event) => setGoal({ ...goal, title: event.target.value })} /></Field>
          <Field label="Target date"><input type="date" min={goal.openedOn} value={goal.targetOn ?? ''} onChange={(event) => setGoal({ ...goal, targetOn: event.target.value || undefined })} /></Field>
        </div><Field label="Outcome description"><textarea required minLength={10} rows={3} value={goal.description} onChange={(event) => setGoal({ ...goal, description: event.target.value })} /></Field><Field label="Next step"><input value={goal.nextStep} onChange={(event) => setGoal({ ...goal, nextStep: event.target.value })} /></Field><div className="dialog-actions"><Button type="button" variant="secondary" onClick={() => setGoalOpen(false)}>Cancel</Button><Button type="submit">Create goal</Button></div></form>
      </Dialog>
    </>
  )
}

function CaseSection({ households, duplicates, onAddGoal }: { households: number; duplicates: number; onAddGoal(): void }) {
  return <><div className="stats-grid compact"><Stat label="Active households" value={households} icon={<Goal />} /><Stat label="Duplicate reviews" value={duplicates} /><Stat label="Referrals due" value={2} /><Stat label="Profile reviews" value={3} icon={<Accessibility />} /></div><div className="dashboard-grid"><Card><CardHeader title="Case workflow" description="Goal-oriented, consent-aware service coordination" action={<Button onClick={onAddGoal}><Plus /> New goal</Button>} /><div className="ops-checklist">{['Confirm current consent before a referral', 'Use household aliases in narrative', 'Review dietary and accessibility needs', 'Record referral outcome and next step'].map((item) => <div key={item}><CheckCircle2 /><span>{item}</span></div>)}</div></Card><Card><CardHeader title="Data quality" description="Potential conflicts requiring human review" /><div className="ops-callout"><strong>{duplicates}</strong><span>possible duplicate pair(s)</span><p>Matches are suggestions only. A case worker must review and document any merge.</p></div></Card></div></>
}

function MobileSection({ route, vehicle, stops, routeIssues, onPersist }: { route: MobileRoute; vehicle: Vehicle; stops: MobileStop[]; routeIssues: number; onPersist(): void }) {
  const capacity = manifestCapacity([], [], vehicle)
  return <><div className="stats-grid compact"><Stat label="Vehicle" value={vehicle.name} icon={<Truck />} /><Stat label="Route status" value={route.status} icon={<MapPinned />} /><Stat label="Planned stops" value={stops.length} /><Stat label="Route issues" value={routeIssues} /></div><div className="dashboard-grid"><Card><CardHeader title={route.name} description={`${stops.length} stops · ${vehicle.name}`} action={<Button variant="secondary" onClick={onPersist}>Save route locally</Button>} /><div className="route-line">{stops.map((stop) => <div key={stop.id}><span>{stop.sequence}</span><div><strong>{stop.name}</strong><small>{new Date(stop.serviceStartsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · capacity {stop.appointmentCapacity + stop.walkInCapacity}</small></div><Badge>{stop.status}</Badge></div>)}</div></Card><Card><CardHeader title="Load planning" description="Capacity and cold-chain readiness" /><Progress value={capacity.totalWeight} max={vehicle.maximumWeight} label="Vehicle weight" /><div className="ops-checklist">{['Manifest quantities trace to lots', 'Cold zones have departure readings', 'Driver training is current', 'Returned stock will be reconciled'].map((item) => <div key={item}><ClipboardCheck /><span>{item}</span></div>)}</div></Card></div></>
}

function FundingSection() {
  return <div className="dashboard-grid"><Card><CardHeader title="Restricted-fund controls" description="Expenses must satisfy grant, program, and category rules" /><div className="impact-grid"><div><strong>$84k</strong><span>Active awards</span></div><div><strong>$31k</strong><span>Approved spend</span></div><div><strong>37%</strong><span>Utilization</span></div><div><strong>2</strong><span>Reports due</span></div></div></Card><Card><CardHeader title="Separation of duties" /><div className="ops-checklist">{['Submitter cannot approve an expense', 'Allocations must equal expense total', 'Restricted categories enforced', 'Outcome commitments track target vs actual'].map((item) => <div key={item}><ShieldCheck /><span>{item}</span></div>)}</div></Card></div>
}

function CommunicationsSection() {
  return <div className="dashboard-grid"><Card><CardHeader title="Template center" description="Consent-aware messages with validated variables" /><div className="template-preview"><Badge tone="info">SMS</Badge><h3>Appointment reminder</h3><p>Reminder: your PantryLink pickup is {'{{appointment_time}}'}. Reply is not monitored. Call the pantry to change your visit.</p><small>Variables: appointment_time · pantry_phone</small></div></Card><Card><CardHeader title="Delivery simulation" /><div className="donut-legend"><div><span className="legend-dot" /><span>Delivered</span><strong>84</strong></div><div><span className="legend-dot color-1" /><span>Suppressed by preference</span><strong>12</strong></div><div><span className="legend-dot color-4" /><span>Failed</span><strong>4</strong></div></div><InlineAlert tone="success">No messages leave this local demo.</InlineAlert></Card></div>
}

function FormsSection({ csv, setCsv, preview, formIssues }: { csv: string; setCsv(value: string): void; preview: ReturnType<typeof previewCsv>; formIssues: unknown[] }) {
  return <div className="dashboard-grid"><Card><CardHeader title="CSV import preview" description="Map, validate, correct, then explicitly commit" /><div className="ops-form-body"><Field label="CSV content"><textarea rows={7} value={csv} onChange={(event) => setCsv(event.target.value)} /></Field><div className="import-summary"><Badge tone="success">{preview.validRows} valid</Badge><Badge tone={preview.invalidRows ? 'danger' : 'success'}>{preview.invalidRows} invalid</Badge></div>{preview.rows.map((row) => <div className={`import-row ${row.accepted ? 'valid' : 'invalid'}`} key={row.rowNumber}><strong>Row {row.rowNumber}</strong><span>{row.accepted ? JSON.stringify(row.mapped) : row.issues.map((issue) => issue.message).join(' ')}</span></div>)}</div></Card><Card><CardHeader title="Published form" description="Mobile stop feedback · version 1" /><div className="ops-checklist">{['Wait time · number · required', 'Accommodation met · checkbox · required', 'Comments · sensitive textarea'].map((item) => <div key={item}><ClipboardCheck /><span>{item}</span></div>)}</div>{formIssues.length ? <InlineAlert tone="danger">Form has configuration errors.</InlineAlert> : <InlineAlert tone="success">Form definition passes validation.</InlineAlert>}<div className="ops-callout"><strong>{evaluateKpi({ id: 'kpi', name: 'Valid rows', description: '', source: 'import', aggregation: 'count', unit: 'rows', privacyThreshold: 1 }, preview.rows.map((row) => ({ ...row })))}</strong><span>preview rows evaluated</span></div></Card></div>
}

function GovernanceSection({ backupMessage, onBackup, auditCount }: { backupMessage: string; onBackup(): void; auditCount: number }) {
  return <div className="dashboard-grid"><Card><CardHeader title="Backup & restore" description="Versioned local export with payload checksum" /><div className="ops-form-body"><p className="muted">Backups may contain operational data. Store them according to your privacy and retention policy.</p><Button onClick={onBackup}><ArchiveRestore /> Create encrypted-storage-ready backup</Button>{backupMessage && <InlineAlert tone="success">{backupMessage}</InlineAlert>}</div></Card><Card><CardHeader title="Governance controls" /><div className="impact-grid"><div><strong>{auditCount}</strong><span>Audit events</span></div><div><strong>4</strong><span>Local roles</span></div><div><strong>2</strong><span>Approvals pending</span></div><div><strong>1</strong><span>Retention review</span></div></div></Card></div>
}

function HelpSection() {
  const shortcuts = [['Open navigation', 'Alt + N'], ['Focus search', '/'], ['Close dialog', 'Escape'], ['Move through tabs', 'Arrow keys']]
  return <div className="dashboard-grid"><Card><CardHeader title="Operator onboarding" description="A safe first-day path" /><ol className="help-steps"><li><strong>Review privacy boundaries</strong><span>Use aliases and minimum necessary data.</span></li><li><strong>Practice receiving</strong><span>Inspect, temperature-check, and locate each lot.</span></li><li><strong>Run a distribution</strong><span>Verify eligibility and review FEFO substitutions.</span></li><li><strong>Close the loop</strong><span>Reconcile inventory and document exceptions.</span></li></ol></Card><Card><CardHeader title="Keyboard & accessibility" /><div className="shortcut-list">{shortcuts.map(([label, key]) => <div key={label}><span>{label}</span><kbd>{key}</kbd></div>)}</div><InlineAlert tone="success">All critical status uses text in addition to color.</InlineAlert></Card></div>
}
