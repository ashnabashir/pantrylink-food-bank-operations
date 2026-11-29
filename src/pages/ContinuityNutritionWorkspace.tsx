import { useMemo, useState } from 'react'
import {
  Accessibility,
  AlertTriangle,
  Apple,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Languages,
  LifeBuoy,
  Plus,
  ShieldAlert,
  Siren,
  Wrench,
  Zap,
} from 'lucide-react'
import { Badge, Button, Card, CardHeader, EmptyState, Field, InlineAlert, PageHeader, Progress, Stat } from '../components/ui'
import { usePantry } from '../data/PantryContext'
import type {
  ComplaintCase,
  ContinuityPlan,
  EquipmentAsset,
  Facility,
  HouseholdFoodProfile,
  MaintenanceWorkOrder,
  NutrientProfile,
  NutritionPolicy,
  ServiceTranslation,
} from '../domain/continuityService'
import {
  accessibilityScore,
  activationReadiness,
  complaintEscalations,
  complaintSla,
  maintenanceDue,
  rankNutritionCandidates,
  summarizeNutritionBasket,
  triageWorkOrder,
  validateComplaint,
  validateContinuityPlan,
  validateFacility,
  validateTranslation,
  validateWorkOrderCompletion,
} from '../domain/continuityService'

type Section = 'nutrition' | 'facilities' | 'continuity' | 'complaints' | 'language'
const today = new Date().toISOString().slice(0, 10)
const now = new Date().toISOString()

const facility: Facility = {
  id: 'facility-main',
  name: 'Main community pantry',
  siteCode: 'MAIN-01',
  addressAlias: 'Central district site',
  timeZone: 'Local',
  active: true,
  publicService: true,
  maximumOccupancy: 125,
  loadingDockCount: 2,
  squareFeet: 12000,
  storageZones: ['ambient', 'refrigerated', 'frozen'],
  generatorCapacityKw: 80,
  generatorFuelHours: 36,
  lastFireInspectionOn: '2026-03-01',
  fireInspectionDueOn: '2027-03-01',
  lastPestInspectionOn: '2026-10-01',
  accessibilityFeatures: ['Step-free entrance', 'Accessible restroom', 'Hearing loop', 'Low service counter'],
  emergencyContacts: [
    { id: 'contact-facilities', role: 'Facilities lead', contactAlias: 'On-call facilities', phone: '(555) 010-0200', priority: 1, availableAfterHours: true },
    { id: 'contact-operations', role: 'Operations lead', contactAlias: 'On-call operations', phone: '(555) 010-0201', priority: 2, availableAfterHours: true },
  ],
}

const assets: EquipmentAsset[] = [
  { id: 'asset-cooler', facilityId: facility.id, assetTag: 'REF-001', name: 'Walk-in cooler compressor', category: 'refrigeration', manufacturer: 'Fictional Equipment Cooperative', modelAlias: 'COOL-DEMO', acquiredOn: '2024-01-15', warrantyEndsOn: '2029-01-15', status: 'available', criticality: 'high', serviceIntervalDays: 90, lastServicedOn: '2026-10-01', nextServiceOn: '2026-12-10', meterReading: 2400, meterUnit: 'hours', location: 'Cooler mechanical room', notes: '' },
  { id: 'asset-freezer', facilityId: facility.id, assetTag: 'FRZ-002', name: 'Walk-in freezer', category: 'freezer', manufacturer: 'Fictional Equipment Cooperative', modelAlias: 'FREEZE-DEMO', acquiredOn: '2023-08-01', status: 'maintenance', criticality: 'high', serviceIntervalDays: 90, lastServicedOn: '2026-08-01', nextServiceOn: '2026-11-01', location: 'Freezer mechanical room', notes: 'Awaiting fan motor.' },
  { id: 'asset-generator', facilityId: facility.id, assetTag: 'GEN-003', name: 'Emergency generator', category: 'generator', manufacturer: 'Community Power Works', modelAlias: 'GEN-DEMO', acquiredOn: '2022-04-10', status: 'available', criticality: 'life-safety', serviceIntervalDays: 180, lastServicedOn: '2026-09-01', nextServiceOn: '2027-03-01', meterReading: 480, meterUnit: 'hours', location: 'Exterior enclosure', notes: '' },
]

const plan: ContinuityPlan = {
  id: 'plan-main',
  facilityId: facility.id,
  name: 'Main pantry continuity plan',
  version: 3,
  status: 'approved',
  approvedOn: '2026-06-01',
  approvedBy: 'Operations director',
  reviewDueOn: '2027-06-01',
  recoveryTimeObjectiveHours: 8,
  minimumServiceCapacityPercent: 50,
  criticalFunctions: [
    { id: 'function-cold', name: 'Cold-chain protection', ownerRole: 'Warehouse lead', maximumTolerableDowntimeHours: 2, minimumPeople: 2, minimumEquipment: ['Temperature probes', 'Refrigerated vehicle'], alternateProcedure: 'Move released stock to refrigerated vehicle or partner cold room.', recoverySteps: ['Confirm power stability', 'Inspect equipment', 'Verify temperature', 'Release or quarantine stock'] },
    { id: 'function-service', name: 'Emergency food distribution', ownerRole: 'Programs lead', maximumTolerableDowntimeHours: 24, minimumPeople: 4, minimumEquipment: ['Mobile tables', 'Paper intake kit'], alternateProcedure: 'Operate a reduced mobile distribution from the alternate site.', recoverySteps: ['Confirm alternate site', 'Notify partners', 'Stage shelf-stable inventory', 'Open reduced service'] },
    { id: 'function-communications', name: 'Service status communications', ownerRole: 'Communications lead', maximumTolerableDowntimeHours: 4, minimumPeople: 1, minimumEquipment: ['Approved message templates'], alternateProcedure: 'Use partner phone tree and printed site notices.', recoverySteps: ['Verify service status', 'Approve message', 'Send accessible updates', 'Record delivery status'] },
  ],
  dependencies: [
    { id: 'dependency-power', category: 'power', name: 'Utility power', criticality: 'required', alternate: 'Automatic generator', lastTestedOn: '2026-11-01', testDueOn: '2026-12-01' },
    { id: 'dependency-system', category: 'technology', name: 'Local application', criticality: 'degraded-service', alternate: 'Printed continuity forms', lastTestedOn: '2026-09-01', testDueOn: '2027-03-01' },
    { id: 'dependency-water', category: 'water', name: 'Potable water', criticality: 'required', alternate: 'Partner facility and bottled water reserve', lastTestedOn: '2026-06-01', testDueOn: '2026-12-15' },
  ],
  activationCriteria: ['Facility is inaccessible for more than two hours.', 'Cold storage loses safe power.', 'Local system outage exceeds four hours.'],
  communicationsChecklist: ['Notify staff and volunteers.', 'Notify scheduled households through approved channels.', 'Update partner agencies.', 'Post accessible service status.'],
}

const nutrientProfiles: NutrientProfile[] = [
  { itemId: 'item-beans', servingGrams: 130, calories: 120, proteinGrams: 7, fiberGrams: 6, sodiumMilligrams: 35, addedSugarGrams: 0, saturatedFatGrams: 0, fruitVegetableServings: 0, wholeGrain: false, source: 'label', reviewedOn: '2026-10-01' },
  { itemId: 'item-oats', servingGrams: 40, calories: 150, proteinGrams: 5, fiberGrams: 4, sodiumMilligrams: 0, addedSugarGrams: 0, saturatedFatGrams: 0.5, fruitVegetableServings: 0, wholeGrain: true, source: 'label', reviewedOn: '2026-10-01' },
  { itemId: 'item-produce', servingGrams: 100, calories: 60, proteinGrams: 1, fiberGrams: 3, sodiumMilligrams: 10, addedSugarGrams: 0, saturatedFatGrams: 0, fruitVegetableServings: 1, wholeGrain: false, source: 'reference-estimate', reviewedOn: '2026-10-01' },
]

const nutritionPolicy: NutritionPolicy = {
  id: 'policy-balanced',
  name: 'Balanced pantry basket',
  maximumSodiumMilligramsPerPerson: 2300,
  minimumProteinGramsPerPerson: 15,
  minimumFiberGramsPerPerson: 10,
  minimumFruitVegetableServingsPerPerson: 2,
  maximumAddedSugarGramsPerPerson: 30,
  prohibitedAllergenCrossContact: true,
  substitutionsRequireConsent: true,
  active: true,
}

export function ContinuityNutritionWorkspace() {
  const [section, setSection] = useState<Section>('nutrition')
  const tabs: Array<{ id: Section; label: string; icon: typeof Apple }> = [
    { id: 'nutrition', label: 'Nutrition matching', icon: Apple },
    { id: 'facilities', label: 'Facilities & equipment', icon: Building2 },
    { id: 'continuity', label: 'Continuity', icon: Siren },
    { id: 'complaints', label: 'Complaints', icon: LifeBuoy },
    { id: 'language', label: 'Language & access', icon: Languages },
  ]
  return (
    <>
      <PageHeader eyebrow="Resilient service" title="Nutrition, facilities & continuity" description="Match safe food choices, maintain critical equipment, resolve complaints, and sustain accessible service through disruption." />
      <div className="ops-tabs wrap" role="tablist" aria-label="Continuity workspace sections">
        {tabs.map(({ id, label, icon: Icon }) => <button key={id} role="tab" aria-selected={section === id} className={section === id ? 'active' : ''} onClick={() => setSection(id)}><Icon />{label}</button>)}
      </div>
      {section === 'nutrition' && <NutritionSection />}
      {section === 'facilities' && <FacilitiesSection />}
      {section === 'continuity' && <ContinuitySection />}
      {section === 'complaints' && <ComplaintsSection />}
      {section === 'language' && <LanguageSection />}
    </>
  )
}

function NutritionSection() {
  const { state } = usePantry()
  const [householdId, setHouseholdId] = useState(state.households[0]?.id ?? '')
  const [allergens, setAllergens] = useState('peanut')
  const [lowSodium, setLowSodium] = useState(true)
  const [noRefrigeration, setNoRefrigeration] = useState(false)
  const household = state.households.find((entry) => entry.id === householdId)
  const profile: HouseholdFoodProfile = {
    householdId,
    allergens: allergens.split(',').map((entry) => entry.trim()).filter(Boolean),
    excludedIngredients: [],
    dietaryPatterns: lowSodium ? ['low-sodium'] : [],
    culturalPreferences: [],
    cookingEquipment: ['stovetop'],
    refrigerationAvailable: !noRefrigeration,
    memberAgeBands: household?.members.map((member) => member.ageBand === 'child' ? 'child' : member.ageBand) ?? ['adult'],
    preferredLanguages: ['English'],
    reviewedOn: today,
  }
  const candidates = state.lots.map((lot) => {
    const item = state.items.find((entry) => entry.id === lot.itemId)
    if (!item) return null
    return { lot, item, profile: nutrientProfiles.find((entry) => entry.itemId === item.id), quantity: Math.min(2, lot.quantityAvailable) }
  }).filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
  const ranked = rankNutritionCandidates(candidates, profile)
  const selectedIds = ranked.filter((entry) => entry.safe).slice(0, 4).map((entry) => entry.lotId)
  const basket = summarizeNutritionBasket(candidates.filter((entry) => selectedIds.includes(entry.lot.id)), profile, nutritionPolicy, household?.householdSize ?? 1)
  return (
    <div className="workspace-stack">
      <div className="dashboard-grid">
        <Card>
          <CardHeader title="Household food profile" description="Minimum necessary preferences guide choices; they never replace household consent." />
          <div className="ops-form-body">
            <Field label="Household"><select value={householdId} onChange={(event) => setHouseholdId(event.target.value)}>{state.households.map((entry) => <option key={entry.id} value={entry.id}>{entry.caseNumber} · {entry.displayName}</option>)}</select></Field>
            <Field label="Allergens" hint="Comma-separated"><input value={allergens} onChange={(event) => setAllergens(event.target.value)} /></Field>
            <label className="check-row"><input type="checkbox" checked={lowSodium} onChange={(event) => setLowSodium(event.target.checked)} /><span>Prefer lower-sodium choices</span></label>
            <label className="check-row"><input type="checkbox" checked={noRefrigeration} onChange={(event) => setNoRefrigeration(event.target.checked)} /><span>No reliable refrigeration</span></label>
            <InlineAlert tone="success">Allergen conflicts are blocking; preferences create cautions and require confirmation.</InlineAlert>
          </div>
        </Card>
        <Card>
          <CardHeader title="Basket nutrition review" description={`${selectedIds.length} FEFO-compatible selections · ${household?.householdSize ?? 0} people`} />
          <div className="nutrition-score"><strong>{basket.score}</strong><span>Basket score</span><Progress value={basket.score} max={100} label="Policy alignment" /></div>
          <div className="impact-grid"><div><strong>{basket.proteinGrams}g</strong><span>Protein</span></div><div><strong>{basket.fiberGrams}g</strong><span>Fiber</span></div><div><strong>{basket.sodiumMilligrams}mg</strong><span>Sodium</span></div><div><strong>{basket.fruitVegetableServings}</strong><span>Produce servings</span></div></div>
          {basket.unmetTargets.length > 0 && <InlineAlert tone="warning">{basket.unmetTargets.join(' ')}</InlineAlert>}
        </Card>
      </div>
      <Card>
        <CardHeader title="Ranked lot choices" description="Safety first, nutrition score second, FEFO expiry as the final tie-breaker." />
        {ranked.length ? <div className="responsive-table"><table><thead><tr><th>Item</th><th>Lot</th><th>Expiry</th><th>Safety</th><th>Score</th><th>Why</th></tr></thead><tbody>{ranked.map((match) => <tr key={match.lotId}><td>{state.items.find((item) => item.id === match.itemId)?.name}</td><td>{match.lotId}</td><td>{match.expiresOn}</td><td><Badge tone={match.safe ? 'success' : 'danger'}>{match.safe ? 'Safe' : 'Blocked'}</Badge></td><td>{match.score}</td><td>{[...match.reasons, ...match.cautions].join(' ') || 'Standard available choice.'}</td></tr>)}</tbody></table></div> : <EmptyState title="No available candidates" description="Receive and release inventory lots before building a nutrition-aware basket." />}
      </Card>
    </div>
  )
}

function FacilitiesSection() {
  const [workOrders, setWorkOrders] = useState<MaintenanceWorkOrder[]>([
    { id: 'order-freezer', facilityId: facility.id, assetId: 'asset-freezer', title: 'Freezer fan vibration', description: 'Fan vibration increased during morning inspection.', priority: 'priority', status: 'waiting-parts', reportedAt: '2026-11-28T08:00:00Z', reportedBy: 'Warehouse lead', assignedTo: 'Service contractor', dueAt: '2026-11-30T08:00:00Z', estimatedCost: 850, affectsFoodSafety: false, affectsPublicAccess: false, lockoutTagoutRequired: true, resolution: '' },
  ])
  const [title, setTitle] = useState('')
  const [assetId, setAssetId] = useState(assets[0].id)
  const [foodSafety, setFoodSafety] = useState(false)
  const due = maintenanceDue(assets, today)
  function addOrder(event: React.FormEvent) {
    event.preventDefault()
    const draft: MaintenanceWorkOrder = { id: `order-${Date.now()}`, facilityId: facility.id, assetId, title, description: title, priority: 'routine', status: 'new', reportedAt: now, reportedBy: 'Local operator', affectsFoodSafety: foodSafety, affectsPublicAccess: false, lockoutTagoutRequired: false, resolution: '' }
    setWorkOrders((current) => [triageWorkOrder(draft, assets.find((entry) => entry.id === assetId)), ...current])
    setTitle('')
  }
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Active facility" value={facility.name} icon={<Building2 />} /><Stat label="Tracked assets" value={assets.length} /><Stat label="Maintenance due" value={due.length} icon={<Wrench />} /><Stat label="Generator reserve" value={`${facility.generatorFuelHours}h`} icon={<Zap />} /></div>
      <div className="dashboard-grid">
        <Card>
          <CardHeader title="Report equipment issue" description="Food-safety impact automatically escalates the response." />
          <form className="ops-form-body" onSubmit={addOrder}><Field label="Asset"><select value={assetId} onChange={(event) => setAssetId(event.target.value)}>{assets.map((entry) => <option key={entry.id} value={entry.id}>{entry.assetTag} · {entry.name}</option>)}</select></Field><Field label="Issue summary"><input required minLength={8} value={title} onChange={(event) => setTitle(event.target.value)} /></Field><label className="check-row"><input type="checkbox" checked={foodSafety} onChange={(event) => setFoodSafety(event.target.checked)} /><span>May affect food safety</span></label><Button type="submit"><Plus /> Triage work order</Button></form>
        </Card>
        <Card>
          <CardHeader title="Facility readiness" description={`${facility.siteCode} · ${facility.squareFeet.toLocaleString()} sq ft`} />
          <div className="ops-checklist">{facility.accessibilityFeatures.map((feature) => <div key={feature}><Accessibility /><span>{feature}</span></div>)}</div>
          {validateFacility(facility).length ? <InlineAlert tone="danger">Facility record needs review.</InlineAlert> : <InlineAlert tone="success">Facility record passes operational checks.</InlineAlert>}
        </Card>
      </div>
      <Card>
        <CardHeader title="Equipment register" description="Criticality, service status, and due dates guide maintenance." />
        <div className="responsive-table"><table><thead><tr><th>Asset</th><th>Location</th><th>Criticality</th><th>Status</th><th>Next service</th></tr></thead><tbody>{assets.map((entry) => <tr key={entry.id}><td><strong>{entry.assetTag}</strong><br />{entry.name}</td><td>{entry.location}</td><td>{entry.criticality}</td><td><Badge tone={entry.status === 'available' ? 'success' : 'warning'}>{entry.status}</Badge></td><td>{entry.nextServiceOn}</td></tr>)}</tbody></table></div>
      </Card>
      <Card>
        <CardHeader title="Open work orders" description="Completion requires resolution and safety clearance documentation." />
        {workOrders.map((entry) => <div className="work-order-row" key={entry.id}><div><Badge tone={entry.priority === 'emergency' ? 'danger' : 'warning'}>{entry.priority}</Badge><strong>{entry.title}</strong><span>{entry.status} · due {entry.dueAt ? new Date(entry.dueAt).toLocaleString() : 'not set'}</span></div><Button variant="secondary" onClick={() => setWorkOrders((current) => current.map((order) => order.id === entry.id ? { ...order, status: 'completed', completedAt: now, resolution: 'Lockout cleared after inspection, repair, and safe operation verification.' } : order))} disabled={entry.status === 'completed'}>Complete</Button>{entry.status === 'completed' && validateWorkOrderCompletion(entry).length === 0 && <CheckCircle2 />}</div>)}
      </Card>
    </div>
  )
}

function ContinuitySection() {
  const [activated, setActivated] = useState(false)
  const [level, setLevel] = useState<'advisory' | 'partial-activation' | 'full-activation'>('advisory')
  const readiness = activationReadiness(plan, [facility], today)
  const issues = validateContinuityPlan(plan, [facility])
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Plan version" value={`v${plan.version}`} icon={<Siren />} /><Stat label="Readiness score" value={`${readiness.score}%`} /><Stat label="Recovery objective" value={`${plan.recoveryTimeObjectiveHours}h`} /><Stat label="Minimum service" value={`${plan.minimumServiceCapacityPercent}%`} /></div>
      {activated && <InlineAlert tone="warning">{level} is active in this local exercise. No external notifications were sent.</InlineAlert>}
      <div className="dashboard-grid">
        <Card>
          <CardHeader title="Activation control" description="Confirm scope and start a local continuity exercise." />
          <div className="ops-form-body"><Field label="Activation level"><select value={level} onChange={(event) => setLevel(event.target.value as typeof level)}><option value="advisory">Advisory</option><option value="partial-activation">Partial activation</option><option value="full-activation">Full activation</option></select></Field><Field label="Exercise summary"><textarea rows={3} defaultValue="Simulated utility outage affecting cold storage and public service." /></Field><Button variant={activated ? 'danger' : 'primary'} onClick={() => setActivated((value) => !value)}>{activated ? 'End exercise' : 'Start local exercise'}</Button></div>
        </Card>
        <Card>
          <CardHeader title="Readiness review" description="Required dependencies need tested alternatives." />
          <Progress value={readiness.score} max={100} label="Plan readiness" />
          <div className="ops-checklist">{plan.dependencies.map((dependency) => <div key={dependency.id}>{dependency.alternate ? <CheckCircle2 /> : <AlertTriangle />}<span>{dependency.name}: {dependency.alternate || 'No alternate documented'}</span></div>)}</div>
          {issues.length ? <InlineAlert tone="danger">{issues.map((issue) => issue.message).join(' ')}</InlineAlert> : <InlineAlert tone="success">Plan definition passes activation checks.</InlineAlert>}
        </Card>
      </div>
      <Card><CardHeader title="Critical functions" description="Each function has a downtime limit, alternate procedure, and ordered recovery." /><div className="continuity-functions">{plan.criticalFunctions.map((entry) => <article key={entry.id}><div><ShieldAlert /><strong>{entry.name}</strong><Badge>{entry.maximumTolerableDowntimeHours}h maximum</Badge></div><p>{entry.alternateProcedure}</p><ol>{entry.recoverySteps.map((step) => <li key={step}>{step}</li>)}</ol><small>{entry.minimumPeople} people · {entry.minimumEquipment.join(', ')}</small></article>)}</div></Card>
    </div>
  )
}

function ComplaintsSection() {
  const [cases, setCases] = useState<ComplaintCase[]>([])
  const [category, setCategory] = useState<ComplaintCase['category']>('accessibility')
  const [summary, setSummary] = useState('')
  const [language, setLanguage] = useState('English')
  const [interpreter, setInterpreter] = useState(false)
  const [message, setMessage] = useState('')
  function addCase(event: React.FormEvent) {
    event.preventDefault()
    const received = new Date()
    const complaint: ComplaintCase = {
      id: `complaint-${Date.now()}`,
      reference: `CMP-${String(Date.now()).slice(-6)}`,
      receivedAt: received.toISOString(),
      receivedBy: 'Local operator',
      channel: 'in-person',
      category,
      severity: category === 'safety' || category === 'privacy' ? 'high' : 'moderate',
      anonymous: true,
      language,
      interpreterNeeded: interpreter,
      summary,
      immediateSafetyConcern: category === 'safety',
      privacyConcern: category === 'privacy',
      desiredResolution: 'Review concern, document findings, and prevent recurrence.',
      status: 'new',
      acknowledgmentDueAt: new Date(received.getTime() + 4 * 3600000).toISOString(),
      resolutionDueAt: new Date(received.getTime() + 5 * 86400000).toISOString(),
      consentToContact: false,
      findings: [],
      actions: [],
    }
    const issues = validateComplaint(complaint)
    if (issues.length) { setMessage(issues.map((issue) => issue.message).join(' ')); return }
    setCases((current) => [complaint, ...current])
    setSummary('')
    setMessage('')
  }
  return (
    <div className="workspace-stack">
      <div className="dashboard-grid">
        <Card>
          <CardHeader title="Record a concern" description="Use minimum necessary facts; do not promise an outcome before investigation." />
          <form className="ops-form-body" onSubmit={addCase}><Field label="Category"><select value={category} onChange={(event) => setCategory(event.target.value as ComplaintCase['category'])}>{['accessibility', 'food-quality', 'staff-conduct', 'privacy', 'wait-time', 'eligibility', 'safety', 'other'].map((value) => <option key={value}>{value}</option>)}</select></Field><Field label="Language"><input value={language} onChange={(event) => setLanguage(event.target.value)} /></Field><label className="check-row"><input type="checkbox" checked={interpreter} onChange={(event) => setInterpreter(event.target.checked)} /><span>Qualified interpreter needed</span></label><Field label="Concern summary" hint="At least 15 characters"><textarea required minLength={15} rows={4} value={summary} onChange={(event) => setSummary(event.target.value)} /></Field><Button type="submit"><Plus /> Create complaint case</Button>{message && <InlineAlert tone="danger">{message}</InlineAlert>}</form>
        </Card>
        <Card><CardHeader title="Case safeguards" /><div className="ops-checklist">{['Offer an accessible intake channel', 'Separate allegation from verified finding', 'Limit access for privacy concerns', 'Avoid retaliation and preserve evidence', 'Record corrective-action effectiveness'].map((item) => <div key={item}><ClipboardCheck /><span>{item}</span></div>)}</div></Card>
      </div>
      <Card>
        <CardHeader title="Complaint queue" description="Acknowledgment and resolution service levels are calculated separately." />
        {cases.length ? <div className="complaint-list">{cases.map((entry) => { const sla = complaintSla(entry); const escalations = complaintEscalations(entry); return <article key={entry.id}><div><Badge tone={entry.severity === 'critical' ? 'danger' : 'warning'}>{entry.reference}</Badge><strong>{entry.category}</strong><p>{entry.summary}</p></div><div><span>Acknowledgment: {sla.acknowledgment}</span><span>Resolution: {sla.resolution}</span>{escalations.map((escalation) => <small key={escalation}>{escalation}</small>)}</div></article> })}</div> : <EmptyState title="No complaint cases" description="New concerns appear here with service-level and escalation guidance." />}
      </Card>
    </div>
  )
}

function LanguageSection() {
  const source: ServiceTranslation = { id: 'source-reminder', key: 'appointment.reminder', language: 'English', text: 'Your appointment is {{time}} at {{site}}.', status: 'approved', reviewedBy: 'Language reviewer', reviewedAt: now, readingLevel: 'Plain language', notes: '' }
  const [translation, setTranslation] = useState<ServiceTranslation>({ ...source, id: 'spanish-reminder', language: 'Spanish', text: 'Su cita es a las {{time}} en {{site}}.', status: 'draft', reviewedBy: undefined, reviewedAt: undefined })
  const issues = validateTranslation(translation, source)
  const review = useMemo(() => accessibilityScore({
    id: 'review-workspace',
    page: '/continuity',
    reviewedOn: today,
    reviewer: 'Accessibility reviewer',
    keyboardComplete: true,
    screenReaderComplete: true,
    zoomComplete: true,
    reducedMotionComplete: true,
    colorIndependent: true,
    languageComplete: translation.status === 'approved',
    findings: translation.status === 'approved' ? [] : [{ id: 'finding-language', criterion: '3.1.2', severity: 'moderate', description: 'Spanish reminder awaits review.', remediation: 'Complete qualified review and approve the version.', owner: 'Communications', dueOn: today, status: 'open' }],
  }), [translation.status])
  function approve() {
    const candidate = { ...translation, status: 'approved' as const, reviewedBy: 'Qualified language reviewer', reviewedAt: now }
    if (!validateTranslation(candidate, source).length) setTranslation(candidate)
  }
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Accessibility score" value={`${review.score}%`} icon={<Accessibility />} /><Stat label="Open findings" value={review.openFindings} /><Stat label="Language status" value={translation.status} icon={<Languages />} /><Stat label="Variable parity" value={issues.some((issue) => issue.message.includes('variables')) ? 'Failed' : 'Passed'} /></div>
      <div className="dashboard-grid">
        <Card><CardHeader title="Source message" description="Approved English · variables must remain unchanged" /><div className="message-preview"><p>{source.text}</p><small>{source.key} · {source.readingLevel}</small></div></Card>
        <Card><CardHeader title="Translation review" description="Local multilingual content workflow" /><div className="ops-form-body"><Field label="Language"><input value={translation.language} onChange={(event) => setTranslation({ ...translation, language: event.target.value })} /></Field><Field label="Translated text" error={issues.find((issue) => issue.field === 'text')?.message}><textarea rows={4} value={translation.text} onChange={(event) => setTranslation({ ...translation, text: event.target.value })} /></Field><Button onClick={approve} disabled={issues.some((issue) => issue.field === 'text')}>Approve reviewed version</Button></div></Card>
      </div>
      <Card><CardHeader title="Accessible service checklist" description="Complete before publishing a translated workflow." /><div className="ops-checklist">{['Keyboard path covers every action and dialog', 'Visible focus remains clear at 200% zoom', 'Status never relies on color alone', 'Headings and landmarks describe page structure', 'Form errors identify field and correction', 'Translation preserves variables and action meaning', 'Plain-language alternatives explain technical terms', 'Interpreter requests do not expose case details'].map((item) => <div key={item}><CheckCircle2 /><span>{item}</span></div>)}</div></Card>
    </div>
  )
}
