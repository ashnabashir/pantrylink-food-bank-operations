import { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, ClipboardCheck, PackageCheck, Route, ShieldAlert, Snowflake, Truck, Wrench } from 'lucide-react'
import { Badge, Button, Card, CardHeader, EmptyState, Field, InlineAlert, PageHeader, Progress, Stat } from '../components/ui'
import { usePantry } from '../data/PantryContext'
import type { PurchaseOrder } from '../domain/supplyService'
import type {
  ContinuityDrill,
  DeliveryAttemptRecord,
  DeliveryProof,
  DeliveryRoutePlan,
  FailedDeliveryRecovery,
  InvoiceRecord,
  MaintenanceCompletion,
  PreventiveMaintenancePlan,
  RecallCase,
  ReceiptSummaryLine,
  TemperatureExcursion,
} from '../domain/assuranceService'
import {
  applyExcursionHold,
  drillReadiness,
  drillScore,
  evaluateExcursion,
  preventiveMaintenanceDue,
  recallEffectiveness,
  recalledLotStatuses,
  routeTimeline,
  threeWayMatch,
  validateDeliveryAttempt,
  validateDeliveryProof,
  validateInvoiceApproval,
  validateMaintenanceCompletion,
  validateRecall,
  validateRecovery,
  validateRoutePlan,
} from '../domain/assuranceService'

type Section = 'delivery' | 'cold-chain' | 'recalls' | 'invoices' | 'maintenance' | 'drills'
const today = new Date().toISOString().slice(0, 10)
const route: DeliveryRoutePlan = {
  id: 'route-assurance',
  routeCode: 'RT-4102',
  serviceDate: today,
  vehicleId: 'vehicle-cold-1',
  driverId: 'driver-qualified-1',
  dispatcher: 'Dispatch operator',
  startsAt: `${today}T09:00:00Z`,
  mustReturnAt: `${today}T15:00:00Z`,
  maximumWeight: 1200,
  maximumStops: 12,
  status: 'approved',
  approvedBy: 'Field operations supervisor',
  stops: [
    { id: 'stop-north', routeId: 'route-assurance', sequence: 1, householdId: 'household-1', addressAlias: 'North district delivery point', serviceWindowStartsAt: `${today}T09:30:00Z`, serviceWindowEndsAt: `${today}T10:30:00Z`, estimatedServiceMinutes: 15, estimatedTravelMinutes: 20, packageCount: 2, estimatedWeight: 46, storageZones: ['ambient'], accessibilityInstructions: ['Use step-free entrance'], contactInstruction: 'Call only under recorded consent.', state: 'planned' },
    { id: 'stop-agency', routeId: 'route-assurance', sequence: 2, agencyId: 'agency-north', addressAlias: 'North partner receiving dock', serviceWindowStartsAt: `${today}T10:00:00Z`, serviceWindowEndsAt: `${today}T11:30:00Z`, estimatedServiceMinutes: 25, estimatedTravelMinutes: 15, packageCount: 16, estimatedWeight: 420, storageZones: ['ambient', 'refrigerated'], accessibilityInstructions: [], contactInstruction: 'Check in at program desk.', state: 'planned' },
    { id: 'stop-west', routeId: 'route-assurance', sequence: 3, householdId: 'household-2', addressAlias: 'West district delivery point', serviceWindowStartsAt: `${today}T11:00:00Z`, serviceWindowEndsAt: `${today}T12:15:00Z`, estimatedServiceMinutes: 15, estimatedTravelMinutes: 25, packageCount: 3, estimatedWeight: 62, storageZones: ['ambient', 'frozen'], accessibilityInstructions: ['Knock loudly; household contact has hearing access need'], contactInstruction: 'Do not leave unattended.', state: 'planned' },
  ],
  notes: 'Fictional operational route; no precise addresses retained.',
}

const initialAttempts: DeliveryAttemptRecord[] = [
  { id: 'attempt-north', stopId: 'stop-north', routeId: route.id, attemptNumber: 1, arrivedAt: `${today}T09:30:00Z`, completedAt: `${today}T09:42:00Z`, state: 'delivered', contactAttempted: false, contactChannel: 'none', proofId: 'proof-north', recordedBy: 'Driver alias' },
  { id: 'attempt-agency', stopId: 'stop-agency', routeId: route.id, attemptNumber: 1, arrivedAt: `${today}T10:05:00Z`, completedAt: `${today}T10:28:00Z`, state: 'delivered', contactAttempted: true, contactChannel: 'intercom', proofId: 'proof-agency', recordedBy: 'Driver alias' },
  { id: 'attempt-west', stopId: 'stop-west', routeId: route.id, attemptNumber: 1, arrivedAt: `${today}T11:00:00Z`, completedAt: `${today}T11:12:00Z`, state: 'failed', failureReason: 'no-answer', contactAttempted: true, contactChannel: 'phone', recordedBy: 'Driver alias' },
]
const proofs: DeliveryProof[] = [
  { id: 'proof-north', attemptId: 'attempt-north', stopId: 'stop-north', recordedAt: `${today}T09:42:00Z`, recipientAlias: 'Household representative', recipientRole: 'Authorized household contact', packageCount: 2, sealIntact: true, temperatureConfirmed: true, deliveryLocation: 'Step-free entrance', signatureMethod: 'typed-alias', exceptions: [], notes: '' },
  { id: 'proof-agency', attemptId: 'attempt-agency', stopId: 'stop-agency', recordedAt: `${today}T10:28:00Z`, recipientAlias: 'Partner receiver', recipientRole: 'Receiving coordinator', packageCount: 16, sealIntact: true, temperatureConfirmed: true, deliveryLocation: 'Receiving dock', signatureMethod: 'partner-code', exceptions: [], notes: '' },
]
const recovery: FailedDeliveryRecovery = { id: 'recovery-west', attemptId: 'attempt-west', stopId: 'stop-west', openedAt: `${today}T11:12:00Z`, openedBy: 'Dispatcher', foodRecovered: true, returnedAt: `${today}T12:00:00Z`, returnTemperatureC: -14, stockDisposition: 'quarantine', householdContactAllowed: true, nextAction: 'reschedule', rescheduledFor: `${today}T14:00:00Z`, assignedTo: 'Client services coordinator', resolution: '' }

const initialExcursions: TemperatureExcursion[] = [
  { id: 'excursion-route', source: 'route', sourceId: route.id, zone: 'frozen', detectedAt: `${today}T11:20:00Z`, detectedBy: 'Driver alias', minimumObservedC: -16, maximumObservedC: -8, safeMinimumC: -24, safeMaximumC: -12, estimatedStartAt: `${today}T10:40:00Z`, endedAt: `${today}T11:25:00Z`, affectedLotIds: ['lot-1'], immediateActions: ['Move food to backup container', 'Notify food-safety lead'], disposition: 'pending' },
]

const recall: RecallCase = {
  id: 'recall-demo',
  noticeReference: 'RCL-DEMO-2026-04',
  title: 'Fictional undeclared-allergen recall',
  initiatedAt: `${today}T08:30:00Z`,
  initiatedBy: 'Food-safety lead',
  source: 'vendor',
  classification: 'class-ii',
  reason: 'A fictional supplier notice identifies a potentially undeclared allergen.',
  affectedItemIds: [],
  affectedLotIds: ['lot-1'],
  status: 'active',
  distributionCutoffAt: `${today}T08:35:00Z`,
  quantityOnHand: 12,
  quantityQuarantined: 12,
  quantityDistributed: 8,
  quantityRecovered: 2,
  quantityDisposed: 0,
  contactTasks: [
    { id: 'contact-household', recallId: 'recall-demo', recipientType: 'household', recipientId: 'household-1', destinationMasked: '***-***-0101', language: 'English', channel: 'phone', status: 'confirmed', attempts: 1, lastAttemptAt: `${today}T09:00:00Z`, confirmedAt: `${today}T09:00:00Z`, outcome: 'Notice understood; product isolated.' },
    { id: 'contact-agency', recallId: 'recall-demo', recipientType: 'agency', recipientId: 'agency-north', destinationMasked: 'program desk', language: 'Spanish', channel: 'phone', status: 'attempted', attempts: 1, lastAttemptAt: `${today}T09:15:00Z`, outcome: 'Follow-up with bilingual program lead scheduled.' },
  ],
}

const purchaseOrder: PurchaseOrder = {
  id: 'po-assurance',
  number: 'PO-4102',
  vendorId: 'vendor-demo',
  status: 'partially-received',
  requestedBy: 'Procurement planner',
  approvedBy: 'Operations director',
  orderedOn: today,
  expectedOn: today,
  shippingCost: 25,
  taxCost: 0,
  lines: [
    { id: 'po-line-rice', itemId: 'item-rice', description: 'Rice cases', orderedQuantity: 100, receivedQuantity: 90, unitCost: 18, unit: 'case', requestedDeliveryOn: today, notes: '' },
    { id: 'po-line-beans', itemId: 'item-beans', description: 'Bean cases', orderedQuantity: 80, receivedQuantity: 80, unitCost: 22, unit: 'case', requestedDeliveryOn: today, notes: '' },
  ],
  notes: 'Fictional procurement record.',
}
const receipts: ReceiptSummaryLine[] = [
  { purchaseOrderLineId: 'po-line-rice', acceptedQuantity: 90, rejectedQuantity: 0, lastReceivedAt: `${today}T08:30:00Z` },
  { purchaseOrderLineId: 'po-line-beans', acceptedQuantity: 78, rejectedQuantity: 2, lastReceivedAt: `${today}T08:45:00Z` },
]
const initialInvoice: InvoiceRecord = {
  id: 'invoice-assurance',
  invoiceNumber: 'INV-DEMO-4102',
  vendorId: 'vendor-demo',
  purchaseOrderId: purchaseOrder.id,
  invoiceDate: today,
  dueOn: today,
  subtotal: 3336,
  shipping: 25,
  tax: 0,
  total: 3361,
  lines: [
    { id: 'invoice-rice', purchaseOrderLineId: 'po-line-rice', description: 'Rice cases', quantity: 90, unitPrice: 18, amount: 1620 },
    { id: 'invoice-beans', purchaseOrderLineId: 'po-line-beans', description: 'Bean cases', quantity: 78, unitPrice: 22, amount: 1716 },
  ],
  status: 'review',
  enteredBy: 'Accounts payable clerk',
}

const maintenancePlan: PreventiveMaintenancePlan = {
  id: 'maintenance-cooler',
  assetId: 'asset-cooler-1',
  title: 'Walk-in cooler monthly inspection',
  frequency: 'monthly',
  interval: 1,
  lastCompletedOn: '2026-10-15',
  nextDueOn: today,
  checklist: [
    { id: 'check-seal', sequence: 1, instruction: 'Inspect door seal and automatic closer.', required: true, responseType: 'pass-fail', safetyCritical: true },
    { id: 'check-temperature', sequence: 2, instruction: 'Record stabilized air temperature.', required: true, responseType: 'number', minimum: 0, maximum: 5, safetyCritical: true },
    { id: 'check-drain', sequence: 3, instruction: 'Inspect floor drain and surrounding sanitation.', required: true, responseType: 'acknowledgment', safetyCritical: false },
  ],
  ownerRole: 'Facilities lead',
  active: true,
}
const maintenanceCompletion: MaintenanceCompletion = {
  id: 'completion-cooler',
  planId: maintenancePlan.id,
  assetId: maintenancePlan.assetId,
  completedAt: `${today}T07:30:00Z`,
  completedBy: 'Facilities technician',
  responses: [
    { checklistItemId: 'check-seal', value: true, notes: 'Seal and closer pass.' },
    { checklistItemId: 'check-temperature', value: 3.2, notes: 'Stable after ten minutes.' },
    { checklistItemId: 'check-drain', value: true, notes: 'Clean and unobstructed.' },
  ],
  failedItemIds: [],
  followUpWorkOrderIds: [],
  returnedToService: true,
  verifiedBy: 'Facilities lead',
}
const continuityDrill: ContinuityDrill = {
  id: 'drill-cold-outage',
  planId: 'continuity-cold-storage',
  name: 'Cold-storage outage exercise',
  scenario: 'A simulated utility outage removes power from all cold storage during receiving.',
  scheduledAt: `${today}T13:00:00Z`,
  startedAt: `${today}T13:00:00Z`,
  endedAt: `${today}T14:00:00Z`,
  facilitator: 'Continuity coordinator',
  participants: ['Warehouse lead', 'Programs lead', 'Driver lead'],
  objectives: [
    { id: 'objective-detect', description: 'Acknowledge alarm and identify affected assets.', targetMinutes: 5, achievedMinutes: 4, result: 'met' },
    { id: 'objective-transfer', description: 'Prioritize and move at-risk lots.', targetMinutes: 30, achievedMinutes: 36, result: 'partially-met' },
    { id: 'objective-notify', description: 'Notify leadership and receiving partners.', targetMinutes: 15, achievedMinutes: 13, result: 'met' },
  ],
  observations: [
    { id: 'observation-strength', category: 'strength', observation: 'Lot hold list was available offline.', status: 'recorded' },
    { id: 'observation-gap', category: 'logistics', observation: 'Backup vehicle arrival exceeded transfer target.', correctiveAction: 'Add alternate drivers to activation call tree.', owner: 'Fleet lead', dueOn: today, status: 'assigned' },
  ],
  status: 'completed',
  afterActionDueOn: today,
}

export function AssuranceWorkspace() {
  const [section, setSection] = useState<Section>('delivery')
  const tabs: Array<{ id: Section; label: string }> = [
    { id: 'delivery', label: 'Delivery assurance' },
    { id: 'cold-chain', label: 'Cold chain' },
    { id: 'recalls', label: 'Recalls' },
    { id: 'invoices', label: 'Invoice match' },
    { id: 'maintenance', label: 'Maintenance' },
    { id: 'drills', label: 'Continuity drills' },
  ]
  return (
    <>
      <PageHeader eyebrow="Operational assurance" title="Proof, safety & control center" description="Recover failed deliveries, contain temperature and recall risk, reconcile invoices, maintain critical equipment, and exercise continuity plans." />
      <div className="ops-tabs wrap" role="tablist" aria-label="Operational assurance sections">
        {tabs.map((tab) => <button key={tab.id} role="tab" aria-selected={section === tab.id} className={section === tab.id ? 'active' : ''} onClick={() => setSection(tab.id)}>{tab.label}</button>)}
      </div>
      {section === 'delivery' && <DeliverySection />}
      {section === 'cold-chain' && <ColdChainSection />}
      {section === 'recalls' && <RecallSection />}
      {section === 'invoices' && <InvoiceSection />}
      {section === 'maintenance' && <MaintenanceSection />}
      {section === 'drills' && <DrillSection />}
    </>
  )
}

function DeliverySection() {
  const [attempts, setAttempts] = useState(initialAttempts)
  const [selectedId, setSelectedId] = useState(route.stops[0].id)
  const selectedStop = route.stops.find((stop) => stop.id === selectedId)!
  const attempt = attempts.find((entry) => entry.stopId === selectedId)
  const selectedProof = proofs.find((entry) => entry.stopId === selectedId)
  const timeline = routeTimeline(route)
  const routeIssues = validateRoutePlan(route)
  const attemptIssues = attempt ? validateDeliveryAttempt(attempt, selectedStop) : []
  const proofIssues = attempt && selectedProof ? validateDeliveryProof(selectedProof, attempt, selectedStop) : []
  const recoveryIssues = attempt?.id === recovery.attemptId ? validateRecovery(recovery, attempt) : []
  function markEnRoute() {
    setAttempts((current) => current.map((entry) => entry.stopId === selectedId && entry.state === 'planned' ? { ...entry, state: 'en-route' } : entry))
  }
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Route stops" value={route.stops.length} icon={<Route />} /><Stat label="Delivered" value={attempts.filter((entry) => entry.state === 'delivered').length} /><Stat label="Failed" value={attempts.filter((entry) => entry.state === 'failed').length} /><Stat label="Route issues" value={routeIssues.length} /></div>
      <div className="dashboard-grid">
        <Card><CardHeader title={`${route.routeCode} route plan`} description={`${route.serviceDate} · ${route.status}`} /><div className="detail-list"><div><span>Driver / vehicle</span><strong>{route.driverId} · {route.vehicleId}</strong></div><div><span>Weight planned</span><strong>{route.stops.reduce((sum, stop) => sum + stop.estimatedWeight, 0)} / {route.maximumWeight} lb</strong></div><div><span>Dispatcher</span><strong>{route.dispatcher}</strong></div><div><span>Independent approver</span><strong>{route.approvedBy}</strong></div></div>{routeIssues.length ? <InlineAlert tone="danger">{routeIssues.map((issue) => issue.message).join(' ')}</InlineAlert> : <InlineAlert tone="success">Capacity, timing, ownership, and approval controls pass.</InlineAlert>}</Card>
        <Card><CardHeader title="Stop assurance" description="Select a stop to inspect proof and recovery." /><div className="ops-form-body"><Field label="Route stop"><select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>{route.stops.map((stop) => <option value={stop.id} key={stop.id}>{stop.sequence}. {stop.addressAlias}</option>)}</select></Field><div className="detail-list"><div><span>State</span><strong>{attempt?.state ?? selectedStop.state}</strong></div><div><span>Packages</span><strong>{selectedStop.packageCount}</strong></div><div><span>Storage</span><strong>{selectedStop.storageZones.join(', ')}</strong></div><div><span>Access</span><strong>{selectedStop.accessibilityInstructions.join('; ') || 'No special instruction'}</strong></div></div><Button variant="secondary" onClick={markEnRoute} disabled={attempt?.state !== 'planned'}>Mark en route</Button></div></Card>
      </div>
      <Card><CardHeader title="Route timeline" description="Travel and service estimates are compared with service windows." /><div className="responsive-table"><table><thead><tr><th>Stop</th><th>Window</th><th>Expected arrival</th><th>Departure</th><th>Result</th></tr></thead><tbody>{timeline.map((entry) => { const stop = route.stops.find((item) => item.id === entry.stopId)!; return <tr key={entry.stopId}><td>{stop.sequence}. {stop.addressAlias}</td><td>{stop.serviceWindowStartsAt.slice(11, 16)}–{stop.serviceWindowEndsAt.slice(11, 16)}</td><td>{entry.arriveAt.slice(11, 16)}</td><td>{entry.departAt.slice(11, 16)}</td><td><Badge tone={entry.late ? 'danger' : 'success'}>{entry.late ? 'late' : 'within window'}</Badge></td></tr> })}</tbody></table></div></Card>
      <div className="dashboard-grid">
        <Card><CardHeader title="Delivery proof" description={selectedProof ? `Captured ${selectedProof.recordedAt.slice(11, 16)}` : 'Proof is required after delivery.'} />{selectedProof ? <><div className="detail-list"><div><span>Recipient</span><strong>{selectedProof.recipientAlias}</strong></div><div><span>Method</span><strong>{selectedProof.signatureMethod}</strong></div><div><span>Seal</span><strong>{selectedProof.sealIntact ? 'Intact' : 'Exception'}</strong></div><div><span>Temperature</span><strong>{selectedProof.temperatureConfirmed ? 'Confirmed' : 'Not confirmed'}</strong></div></div>{attemptIssues.length || proofIssues.length ? <InlineAlert tone="danger">{[...attemptIssues, ...proofIssues].map((issue) => issue.message).join(' ')}</InlineAlert> : <InlineAlert tone="success">Attempt and proof reconcile with the planned stop.</InlineAlert>}</> : <EmptyState title="No proof recorded" description="Failed and future stops do not have delivery proof." />}</Card>
        <Card><CardHeader title="Failed-delivery recovery" description="Food custody and household follow-up remain linked." />{attempt?.id === recovery.attemptId ? <><div className="detail-list"><div><span>Failure</span><strong>{attempt.failureReason}</strong></div><div><span>Food disposition</span><strong>{recovery.stockDisposition}</strong></div><div><span>Return temperature</span><strong>{recovery.returnTemperatureC}°C</strong></div><div><span>Next action</span><strong>{recovery.nextAction} · {recovery.rescheduledFor?.slice(11, 16)}</strong></div><div><span>Owner</span><strong>{recovery.assignedTo}</strong></div></div>{recoveryIssues.length ? <InlineAlert tone="danger">{recoveryIssues.map((issue) => issue.message).join(' ')}</InlineAlert> : <InlineAlert tone="success">Recovery protects food safety and honors contact permission.</InlineAlert>}</> : <EmptyState title="No recovery needed" description="Successful deliveries need no failed-stop recovery case." />}</Card>
      </div>
    </div>
  )
}

function ColdChainSection() {
  const { state, actions } = usePantry()
  const [excursions, setExcursions] = useState(initialExcursions)
  const selected = excursions[0]
  const evaluation = evaluateExcursion(selected)
  function quarantine() {
    const changed = applyExcursionHold(state.lots, selected)
    changed.forEach((lot) => {
      const current = state.lots.find((entry) => entry.id === lot.id)
      if (current && current.status !== lot.status) actions.updateLot(lot.id, { status: lot.status, notes: lot.notes })
    })
    setExcursions((current) => current.map((entry) => entry.id === selected.id ? { ...entry, disposition: 'quarantined', assessedBy: 'Food-safety lead', assessedAt: new Date().toISOString(), rationale: 'Temperature exceeded validated frozen range; hold pending product assessment.' } : entry))
  }
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Open excursions" value={excursions.filter((entry) => entry.disposition === 'pending').length} icon={<Snowflake />} /><Stat label="Affected lots" value={selected.affectedLotIds.length} /><Stat label="Duration" value={`${evaluation.durationMinutes ?? 'Unknown'} min`} /><Stat label="Required actions" value={evaluation.actions.length} /></div>
      <div className="dashboard-grid">
        <Card><CardHeader title="Excursion assessment" description={`${selected.source} · ${selected.sourceId}`} /><div className="detail-list"><div><span>Observed range</span><strong>{selected.minimumObservedC}°C to {selected.maximumObservedC}°C</strong></div><div><span>Safe range</span><strong>{selected.safeMinimumC}°C to {selected.safeMaximumC}°C</strong></div><div><span>Detected by</span><strong>{selected.detectedBy}</strong></div><div><span>Disposition</span><strong>{selected.disposition}</strong></div></div><Button onClick={quarantine} disabled={selected.disposition !== 'pending'}>Quarantine affected lots</Button></Card>
        <Card><CardHeader title="Containment actions" description="A final release requires authorized assessment and rationale." /><div className="ops-checklist">{evaluation.actions.map((action) => <div key={action}><ShieldAlert /><span>{action}</span></div>)}</div>{evaluation.safe ? <InlineAlert tone="success">Observed range is safe.</InlineAlert> : <InlineAlert tone="danger">Cold-chain integrity is not established. Distribution must remain blocked.</InlineAlert>}</Card>
      </div>
      <Card><CardHeader title="Affected lot status" /><div className="responsive-table"><table><thead><tr><th>Lot</th><th>Item</th><th>Location</th><th>Available</th><th>Status</th></tr></thead><tbody>{selected.affectedLotIds.map((id) => { const item = state.lots.find((lot) => lot.id === id); return item ? <tr key={id}><td>{id}</td><td>{state.items.find((entry) => entry.id === item.itemId)?.name}</td><td>{item.location}</td><td>{item.quantityAvailable}</td><td><Badge tone={item.status === 'available' ? 'warning' : 'danger'}>{item.status}</Badge></td></tr> : <tr key={id}><td>{id}</td><td colSpan={4}>Lot reference not found; investigate import or traceability gap.</td></tr> })}</tbody></table></div></Card>
    </div>
  )
}

function RecallSection() {
  const { state, actions } = usePantry()
  const [record, setRecord] = useState(recall)
  const effectiveness = recallEffectiveness(record)
  const issues = validateRecall(record, state.lots)
  function holdInventory() {
    recalledLotStatuses(state.lots, record).forEach((lot) => {
      const current = state.lots.find((entry) => entry.id === lot.id)
      if (current && current.status !== lot.status) actions.updateLot(lot.id, { status: lot.status, notes: lot.notes })
    })
  }
  function confirmContact(id: string) {
    setRecord((current) => ({ ...current, contactTasks: current.contactTasks.map((task) => task.id === id ? { ...task, status: 'confirmed', attempts: task.attempts + 1, lastAttemptAt: new Date().toISOString(), confirmedAt: new Date().toISOString(), outcome: 'Recipient confirmed notice and isolation steps.' } : task) }))
  }
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Recall class" value={record.classification.toUpperCase()} icon={<AlertTriangle />} /><Stat label="Effectiveness" value={`${effectiveness.percent}%`} /><Stat label="Pending contacts" value={effectiveness.pending.length} /><Stat label="Recovered" value={`${record.quantityRecovered} units`} /></div>
      <div className="dashboard-grid">
        <Card><CardHeader title={record.title} description={record.noticeReference} /><div className="detail-list"><div><span>Source</span><strong>{record.source}</strong></div><div><span>Cutoff</span><strong>{record.distributionCutoffAt.replace('T', ' ')}</strong></div><div><span>On hand / held</span><strong>{record.quantityOnHand} / {record.quantityQuarantined}</strong></div><div><span>Distributed / recovered</span><strong>{record.quantityDistributed} / {record.quantityRecovered}</strong></div></div><Button onClick={holdInventory}>Apply recall hold</Button>{issues.length ? <InlineAlert tone="danger">{issues.map((issue) => issue.message).join(' ')}</InlineAlert> : <InlineAlert tone="success">Recall case data passes current controls.</InlineAlert>}</Card>
        <Card><CardHeader title="Contact effectiveness" description="No direct contact details are displayed or exported." /><Progress value={effectiveness.percent} max={100} label={`${effectiveness.percent}% confirmed`} /><InlineAlert tone={effectiveness.state === 'effective' ? 'success' : 'warning'}>{effectiveness.state}. Closure stays blocked until every required recipient confirms.</InlineAlert></Card>
      </div>
      <Card><CardHeader title="Recipient notification queue" /><div className="responsive-table"><table><thead><tr><th>Recipient</th><th>Language</th><th>Channel</th><th>Destination</th><th>Attempts</th><th>Status</th><th>Action</th></tr></thead><tbody>{record.contactTasks.map((task) => <tr key={task.id}><td>{task.recipientType} · {task.recipientId}</td><td>{task.language}</td><td>{task.channel}</td><td>{task.destinationMasked}</td><td>{task.attempts}</td><td><Badge tone={task.status === 'confirmed' ? 'success' : 'warning'}>{task.status}</Badge></td><td><Button variant="secondary" disabled={task.status === 'confirmed'} onClick={() => confirmContact(task.id)}>Confirm notice</Button></td></tr>)}</tbody></table></div></Card>
    </div>
  )
}

function InvoiceSection() {
  const [invoice, setInvoice] = useState(initialInvoice)
  const match = useMemo(() => threeWayMatch(invoice, purchaseOrder, receipts, []), [invoice])
  const approvalIssues = validateInvoiceApproval(invoice, match)
  function approve() {
    if (match.matched) setInvoice((current) => ({ ...current, status: 'approved', approvedBy: 'Finance manager' }))
  }
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="PO total" value={`$${match.purchaseOrderTotal.toLocaleString()}`} icon={<PackageCheck />} /><Stat label="Received value" value={`$${match.receivedTotal.toLocaleString()}`} /><Stat label="Invoice total" value={`$${match.invoiceTotal.toLocaleString()}`} /><Stat label="Blocking variances" value={match.variances.filter((entry) => entry.severity === 'blocking').length} /></div>
      <div className="dashboard-grid">
        <Card><CardHeader title={`${invoice.invoiceNumber} review`} description={`${purchaseOrder.number} · ${invoice.status}`} /><div className="detail-list"><div><span>Vendor</span><strong>{invoice.vendorId}</strong></div><div><span>Entered by</span><strong>{invoice.enteredBy}</strong></div><div><span>Approved by</span><strong>{invoice.approvedBy ?? 'Pending'}</strong></div><div><span>Due</span><strong>{invoice.dueOn}</strong></div></div><Button onClick={approve} disabled={!match.matched || invoice.status === 'approved'}>Approve matched invoice</Button>{approvalIssues.length ? <InlineAlert tone="danger">{approvalIssues.map((issue) => issue.message).join(' ')}</InlineAlert> : <InlineAlert tone="success">Approval separation and dates pass.</InlineAlert>}</Card>
        <Card><CardHeader title="Three-way match" description="Order, accepted receipt, and invoice must reconcile." />{match.matched ? <InlineAlert tone="success">All invoice lines match accepted quantities and contracted prices.</InlineAlert> : <div className="ops-checklist">{match.variances.map((variance, index) => <div key={`${variance.kind}-${index}`}><AlertTriangle /><span><strong>{variance.kind}</strong> — {variance.message}</span></div>)}</div>}<Button variant="secondary" onClick={() => setInvoice((current) => ({ ...current, lines: current.lines.map((line) => line.purchaseOrderLineId === 'po-line-beans' ? { ...line, quantity: line.quantity + 1, amount: line.amount + line.unitPrice } : line), subtotal: current.subtotal + 22, total: current.total + 22 }))}>Simulate quantity variance</Button></Card>
      </div>
      <Card><CardHeader title="Line reconciliation" /><div className="responsive-table"><table><thead><tr><th>Item</th><th>Ordered</th><th>Accepted</th><th>Invoiced</th><th>PO price</th><th>Invoice price</th></tr></thead><tbody>{invoice.lines.map((line) => { const poLine = purchaseOrder.lines.find((entry) => entry.id === line.purchaseOrderLineId)!; const received = receipts.find((entry) => entry.purchaseOrderLineId === line.purchaseOrderLineId); return <tr key={line.id}><td>{line.description}</td><td>{poLine.orderedQuantity}</td><td>{received?.acceptedQuantity ?? 0}</td><td>{line.quantity}</td><td>${poLine.unitCost.toFixed(2)}</td><td>${line.unitPrice.toFixed(2)}</td></tr> })}</tbody></table></div></Card>
    </div>
  )
}

function MaintenanceSection() {
  const [completion, setCompletion] = useState(maintenanceCompletion)
  const due = preventiveMaintenanceDue(maintenancePlan, today)
  const issues = validateMaintenanceCompletion(completion, maintenancePlan)
  function failSeal() {
    setCompletion((current) => ({ ...current, responses: current.responses.map((response) => response.checklistItemId === 'check-seal' ? { ...response, value: false, notes: 'Seal is torn at lower corner.' } : response), failedItemIds: ['check-seal'], followUpWorkOrderIds: ['work-order-seal'], returnedToService: false, verifiedBy: undefined }))
  }
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Plan frequency" value={maintenancePlan.frequency} icon={<Wrench />} /><Stat label="Checklist items" value={maintenancePlan.checklist.length} /><Stat label="Safety critical" value={maintenancePlan.checklist.filter((entry) => entry.safetyCritical).length} /><Stat label="Return state" value={completion.returnedToService ? 'In service' : 'Locked out'} /></div>
      <div className="dashboard-grid">
        <Card><CardHeader title={maintenancePlan.title} description={`${maintenancePlan.assetId} · owner ${maintenancePlan.ownerRole}`} /><div className="detail-list"><div><span>Last completed</span><strong>{maintenancePlan.lastCompletedOn}</strong></div><div><span>Next due</span><strong>{maintenancePlan.nextDueOn}</strong></div><div><span>Due state</span><strong>{due.due ? 'Due now' : 'Current'}</strong></div><div><span>Completed by</span><strong>{completion.completedBy}</strong></div><div><span>Verified by</span><strong>{completion.verifiedBy ?? 'Not returned to service'}</strong></div></div><Button variant="secondary" onClick={failSeal}>Simulate seal failure</Button></Card>
        <Card><CardHeader title="Return-to-service control" description="Safety failures lock the asset until repair and independent verification." />{issues.length ? <InlineAlert tone="danger">{issues.map((issue) => issue.message).join(' ')}</InlineAlert> : <InlineAlert tone="success">Checklist is complete and independent return-to-service verification is recorded.</InlineAlert>}<div className="ops-checklist">{maintenancePlan.checklist.map((item) => { const response = completion.responses.find((entry) => entry.checklistItemId === item.id); const failed = completion.failedItemIds.includes(item.id); return <div key={item.id}>{failed ? <AlertTriangle /> : <CheckCircle2 />}<span><strong>{item.instruction}</strong> — {String(response?.value ?? 'missing')} {response?.notes}</span></div> })}</div></Card>
      </div>
    </div>
  )
}

function DrillSection() {
  const [drill, setDrill] = useState(continuityDrill)
  const score = drillScore(drill)
  const readiness = drillReadiness(drill)
  function completeAction(id: string) {
    setDrill((current) => ({ ...current, observations: current.observations.map((observation) => observation.id === id ? { ...observation, status: 'completed' } : observation) }))
  }
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Drill score" value={`${score.percent}%`} icon={<ClipboardCheck />} /><Stat label="Objectives met" value={score.met} /><Stat label="Partial" value={score.partial} /><Stat label="Open actions" value={score.openActions} /></div>
      <div className="dashboard-grid">
        <Card><CardHeader title={drill.name} description={`${drill.status} · ${drill.facilitator}`} /><p>{drill.scenario}</p><div className="detail-list"><div><span>Participants</span><strong>{drill.participants.join(', ')}</strong></div><div><span>Duration</span><strong>{drill.startedAt?.slice(11, 16)}–{drill.endedAt?.slice(11, 16)}</strong></div><div><span>After-action due</span><strong>{drill.afterActionDueOn}</strong></div></div>{readiness.length ? <InlineAlert tone="danger">{readiness.map((issue) => issue.message).join(' ')}</InlineAlert> : <InlineAlert tone="success">Exercise results and corrective actions meet documentation controls.</InlineAlert>}</Card>
        <Card><CardHeader title="Objective performance" />{drill.objectives.map((objective) => <div className="credential-row" key={objective.id}><Truck /><div><strong>{objective.description}</strong><span>Target {objective.targetMinutes} min · achieved {objective.achievedMinutes} min</span></div><Badge tone={objective.result === 'met' ? 'success' : objective.result === 'partially-met' ? 'warning' : 'danger'}>{objective.result}</Badge></div>)}</Card>
      </div>
      <Card><CardHeader title="After-action improvement register" /><div className="responsive-table"><table><thead><tr><th>Observation</th><th>Corrective action</th><th>Owner</th><th>Due</th><th>Status</th><th>Action</th></tr></thead><tbody>{drill.observations.map((observation) => <tr key={observation.id}><td>{observation.observation}</td><td>{observation.correctiveAction ?? 'Strength retained'}</td><td>{observation.owner ?? '—'}</td><td>{observation.dueOn ?? '—'}</td><td><Badge tone={observation.status === 'completed' ? 'success' : 'warning'}>{observation.status}</Badge></td><td><Button variant="secondary" disabled={!observation.correctiveAction || observation.status === 'completed'} onClick={() => completeAction(observation.id)}>Complete</Button></td></tr>)}</tbody></table></div></Card>
    </div>
  )
}
