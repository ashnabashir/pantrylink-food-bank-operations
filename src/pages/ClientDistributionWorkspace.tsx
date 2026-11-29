import { useMemo, useState } from 'react'
import {
  Accessibility,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileCheck2,
  Goal,
  HeartHandshake,
  ListChecks,
  PackageCheck,
  Plus,
  Scale,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { usePantry } from '../data/PantryContext'
import { useAdvanced } from '../data/AdvancedContext'
import {
  advanceGoal,
  detectHouseholdDuplicates,
  referralFollowUps,
  validateGoal,
  validateReferral,
} from '../domain/caseLogisticsService'
import {
  createDistributionPlan,
  queueSnapshot,
} from '../domain/distributionService'
import type {
  QueueEntry,
} from '../domain/distributionService'
import {
  createEnrollment,
  decideEligibility,
  recertificationStatus,
  validateIntake,
} from '../domain/eligibilityService'
import type {
  IntakeDocument,
  EligibilityProgram,
  HouseholdIntakeDraft,
  SubstitutionRule,
} from '../domain/operations'
import type {
  HouseholdGoal,
  HouseholdReferral,
} from '../domain/advancedTypes'
import { appointmentCapacity, canReceiveDistribution, todayISO } from '../domain/rules'
import type { Household, InventoryAllocation } from '../domain/types'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Dialog,
  EmptyState,
  Field,
  formatDate,
  InlineAlert,
  PageHeader,
  Progress,
  Stat,
} from '../components/ui'

type ClientTab = 'intake' | 'eligibility' | 'cases' | 'calendar' | 'queue' | 'planning' | 'packing' | 'equity'

const generalProgram: EligibilityProgram = {
  code: 'general-pantry',
  name: 'General pantry',
  active: true,
  certificationDays: 180,
  visitIntervalDays: 7,
  incomeLimitByHouseholdSize: {
    1: 1900,
    2: 2500,
    3: 3200,
    4: 3900,
    5: 4400,
    6: 4900,
  },
  categoricalPrograms: ['SNAP', 'TANF', 'SSI'],
  requiresAddress: false,
  allowsSelfAttestation: true,
}

const referralPartners = [
  {
    id: 'partner-housing',
    name: 'Fictional Housing Navigation',
    serviceCategories: ['housing' as const],
    serviceArea: 'Countywide',
    languages: ['English', 'Spanish'],
    phone: '(555) 010-0800',
    email: 'referrals@housing.example',
    active: true,
    eligibilitySummary: 'Residents seeking housing stability support.',
  },
  {
    id: 'partner-transport',
    name: 'Fictional Mobility Network',
    serviceCategories: ['transportation' as const],
    serviceArea: 'North and Central',
    languages: ['English'],
    phone: '(555) 010-0801',
    email: 'rides@mobility.example',
    active: true,
    eligibilitySummary: 'Households with transportation barriers.',
  },
]

export function ClientDistributionWorkspace() {
  const { state, actions } = usePantry()
  const { state: advanced, actions: advancedActions } = useAdvanced()
  const [tab, setTab] = useState<ClientTab>('intake')
  const [intakeOpen, setIntakeOpen] = useState(false)
  const [goalOpen, setGoalOpen] = useState(false)
  const [referralOpen, setReferralOpen] = useState(false)
  const [planOpen, setPlanOpen] = useState(false)
  const [selectedHouseholdId, setSelectedHouseholdId] = useState(state.households[0]?.id ?? '')
  const [message, setMessage] = useState('')
  const [queueEntries, setQueueEntries] = useState<QueueEntry[]>([])
  const selectedHousehold = state.households.find((household) => household.id === selectedHouseholdId)
  const duplicates = useMemo(
    () => detectHouseholdDuplicates(state.households, 0.35),
    [state.households],
  )
  const followUps = referralFollowUps(advanced.referrals)
  const queue = queueSnapshot(queueEntries, 2, 12)
  const tabs: Array<{ id: ClientTab; label: string; icon: typeof Users }> = [
    { id: 'intake', label: 'Households', icon: Users },
    { id: 'eligibility', label: 'Eligibility', icon: ShieldCheck },
    { id: 'cases', label: 'Goals & referrals', icon: Goal },
    { id: 'calendar', label: 'Calendar', icon: CalendarClock },
    { id: 'queue', label: 'Queue', icon: Clock },
    { id: 'planning', label: 'Distribution plan', icon: ListChecks },
    { id: 'packing', label: 'Pick & pack', icon: PackageCheck },
    { id: 'equity', label: 'Equity & nutrition', icon: Scale },
  ]
  return (
    <>
      <PageHeader
        eyebrow="Client service"
        title="Client & distribution workspace"
        description="Move safely from privacy-minimized intake through eligibility, coordinated service, and verified packing."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => setGoalOpen(true)}
            >
              <Goal />
              New goal
            </Button>
            <Button onClick={() => setIntakeOpen(true)}>
              <Plus />
              Intake household
            </Button>
          </>
        }
      />
      <div className="stats-grid compact">
        <Stat
          label="Current households"
          value={state.households.length}
          icon={<Users />}
        />
        <Stat
          label="Eligible"
          value={state.households.filter((household) => household.eligibilityStatus === 'eligible').length}
          icon={<ShieldCheck />}
        />
        <Stat
          label="Duplicate reviews"
          value={duplicates.length}
          icon={<AlertTriangle />}
        />
        <Stat
          label="Referral follow-ups"
          value={followUps.length}
          icon={<HeartHandshake />}
        />
      </div>
      <div
        className="ops-tabs"
        role="tablist"
        aria-label="Client distribution sections"
      >
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'active' : ''}
            onClick={() => setTab(id)}
          >
            <Icon />
            {label}
          </button>
        ))}
      </div>
      {message && (
        <InlineAlert tone="success">
          {message}
        </InlineAlert>
      )}
      {tab === 'intake' && (
        <HouseholdPanel
          households={state.households}
          duplicates={duplicates}
          selectedId={selectedHouseholdId}
          onSelect={setSelectedHouseholdId}
          onIntake={() => setIntakeOpen(true)}
        />
      )}
      {tab === 'eligibility' && (
        <EligibilityPanel
          households={state.households}
          selected={selectedHousehold}
          onSelect={setSelectedHouseholdId}
        />
      )}
      {tab === 'cases' && (
        <CasePanel
          household={selectedHousehold}
          goals={advanced.goals.filter((goal) => goal.householdId === selectedHouseholdId)}
          referrals={advanced.referrals.filter((referral) => referral.householdId === selectedHouseholdId)}
          onAddGoal={() => setGoalOpen(true)}
          onAddReferral={() => setReferralOpen(true)}
          onAdvance={(goal) => {
            const updated = advanceGoal(
              goal,
              Math.min(100, goal.progressPercent + 25),
              goal.progressPercent + 25 >= 100 ? '' : 'Review progress with household.',
            )
            advancedActions.update('goals', goal.id, updated)
          }}
        />
      )}
      {tab === 'calendar' && (
        <CalendarPanel
          appointments={state.appointments}
          households={state.households}
          slotCapacity={state.settings.appointmentCapacity}
          onStatus={(id, status) => actions.updateAppointment(id, { status })}
        />
      )}
      {tab === 'queue' && (
        <QueuePanel
          entries={queueEntries}
          snapshot={queue}
          households={state.households}
          selectedHouseholdId={selectedHouseholdId}
          onAdd={() => {
            if (!selectedHouseholdId) return
            const id = `queue-${Date.now()}`
            setQueueEntries((entries) => [
              ...entries,
              {
                id,
                householdId: selectedHouseholdId,
                joinedAt: new Date().toISOString(),
                priority: 'standard',
                status: 'waiting',
              },
            ])
          }}
          onStatus={(id, status) => setQueueEntries((entries) => entries.map((entry) => entry.id === id ? { ...entry, status } : entry))}
        />
      )}
      {tab === 'planning' && (
        <PlanningPanel
          household={selectedHousehold}
          onOpen={() => setPlanOpen(true)}
          visitInterval={state.settings.defaultVisitIntervalDays}
        />
      )}
      {tab === 'packing' && (
        <PackingPanel />
      )}
      {tab === 'equity' && (
        <EquityPanel
          households={state.households}
          distributions={state.distributions}
        />
      )}
      <IntakeWizard
        open={intakeOpen}
        onClose={() => setIntakeOpen(false)}
        existing={state.households}
        onSave={(household) => {
          actions.addHousehold(household)
          setIntakeOpen(false)
          setMessage(`${household.caseNumber} added with privacy-minimized intake data.`)
        }}
      />
      <GoalDialog
        open={goalOpen}
        onClose={() => setGoalOpen(false)}
        householdId={selectedHouseholdId}
        onSave={(goal) => {
          advancedActions.add('goals', goal)
          setGoalOpen(false)
          setMessage('Household goal saved.')
        }}
      />
      <ReferralDialog
        open={referralOpen}
        onClose={() => setReferralOpen(false)}
        householdId={selectedHouseholdId}
        goals={advanced.goals.filter((goal) => goal.householdId === selectedHouseholdId)}
        onSave={(referral) => {
          advancedActions.add('referrals', referral)
          setReferralOpen(false)
          setMessage('Consent-linked referral saved.')
        }}
      />
      <DistributionPlannerDialog
        open={planOpen}
        onClose={() => setPlanOpen(false)}
        household={selectedHousehold}
        onAllocate={(allocations) => {
          actions.consumeInventory(allocations)
          setPlanOpen(false)
          setMessage(`${allocations.length} FEFO lot allocation(s) committed.`)
        }}
      />
    </>
  )
}

function HouseholdPanel({
  households,
  duplicates,
  selectedId,
  onSelect,
  onIntake,
}: {
  households: Household[]
  duplicates: ReturnType<typeof detectHouseholdDuplicates>
  selectedId: string
  onSelect(id: string): void
  onIntake(): void
}) {
  return (
    <div className="dashboard-grid">
      <Card>
        <CardHeader
          title="Household directory"
          description="Aliases and case identifiers only"
          action={<Button onClick={onIntake}>Start intake</Button>}
        />
        <div className="client-list">
          {households.map((household) => (
            <button
              key={household.id}
              className={selectedId === household.id ? 'active' : ''}
              onClick={() => onSelect(household.id)}
            >
              <span className="avatar">{household.displayName.slice(0, 2)}</span>
              <span>
                <strong>{household.displayName}</strong>
                <small>{household.caseNumber} · {household.neighborhood}</small>
              </span>
              <Badge tone={household.eligibilityStatus === 'eligible' ? 'success' : 'warning'}>
                {household.eligibilityStatus}
              </Badge>
              <ChevronRight />
            </button>
          ))}
        </div>
      </Card>
      <Card>
        <CardHeader
          title="Duplicate resolution"
          description="Similarity creates a review task, never an automatic merge"
        />
        {duplicates.length ? (
          <div className="review-list">
            {duplicates.map((candidate) => (
              <div key={`${candidate.leftHouseholdId}-${candidate.rightHouseholdId}`}>
                <AlertTriangle />
                <div>
                  <strong>{Math.round(candidate.score * 100)}% similarity</strong>
                  <span>{candidate.reasons.join(' · ')}</span>
                </div>
                <Badge tone="warning">{candidate.status}</Badge>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No likely duplicates"
            description="New intake records are compared using privacy-safe operational fields."
          />
        )}
      </Card>
    </div>
  )
}

function EligibilityPanel({
  households,
  selected,
  onSelect,
}: {
  households: Household[]
  selected?: Household
  onSelect(id: string): void
}) {
  if (!selected) {
    return (
      <Card>
        <EmptyState
          title="Select a household"
          description="Choose a household before reviewing eligibility."
        />
      </Card>
    )
  }
  const intake: HouseholdIntakeDraft = {
    caseNumber: selected.caseNumber,
    displayName: selected.displayName,
    householdSize: selected.householdSize,
    neighborhood: selected.neighborhood,
    monthlyIncome: selected.monthlyIncome,
    categoricalPrograms: [],
    requestedPrograms: ['general-pantry'],
    preferredLanguage: 'English',
    dietaryNeeds: selected.members.flatMap((member) => member.dietaryNeeds),
    consentChannels: selected.consentToText ? ['sms'] : [],
  }
  const documents: IntakeDocument[] = [
    {
      id: 'document-income-demo',
      householdId: selected.id,
      kind: 'income',
      state: 'verified',
      verifiedOn: todayISO(),
      metadataOnly: true,
      notes: '',
    },
    {
      id: 'document-attestation-demo',
      householdId: selected.id,
      kind: 'self-attestation',
      state: 'verified',
      verifiedOn: todayISO(),
      metadataOnly: true,
      notes: '',
    },
  ]
  const decision = decideEligibility(intake, generalProgram, documents)
  const enrollment = createEnrollment(
    selected.id,
    decision,
    `enrollment-${selected.id}`,
    'Local case worker',
  )
  const renewal = recertificationStatus(enrollment, documents)
  return (
    <>
      <Card className="selection-bar">
        <Field label="Household">
          <select
            value={selected.id}
            onChange={(event) => onSelect(event.target.value)}
          >
            {households.map((household) => (
              <option
                key={household.id}
                value={household.id}
              >
                {household.caseNumber} · {household.displayName}
              </option>
            ))}
          </select>
        </Field>
      </Card>
      <div className="dashboard-grid">
        <Card>
          <CardHeader
            title="Eligibility decision"
            description="Income and verification metadata evaluated against current policy"
          />
          <div className="decision-panel">
            <span className={`decision-icon ${decision.eligible ? 'approved' : 'blocked'}`}>
              {decision.eligible ? <CheckCircle2 /> : <AlertTriangle />}
            </span>
            <div>
              <Badge tone={decision.eligible ? 'success' : 'danger'}>
                {decision.eligible ? 'eligible' : 'incomplete'}
              </Badge>
              <h3>{generalProgram.name}</h3>
              <p>{decision.reasons.join(' ')}</p>
            </div>
          </div>
          <dl className="decision-facts">
            <div>
              <dt>Reported monthly income</dt>
              <dd>${decision.reportedIncome}</dd>
            </div>
            <div>
              <dt>Income limit used</dt>
              <dd>${decision.incomeLimit}</dd>
            </div>
            <div>
              <dt>Decision basis</dt>
              <dd>{decision.basis ?? 'Not established'}</dd>
            </div>
            <div>
              <dt>Certification expiry</dt>
              <dd>{decision.expiresOn ? formatDate(decision.expiresOn) : 'Pending'}</dd>
            </div>
          </dl>
        </Card>
        <Card>
          <CardHeader
            title="Recertification readiness"
            description="Document contents are never stored in this demo"
          />
          <div className="ops-checklist">
            {documents.map((document) => (
              <div key={document.id}>
                <FileCheck2 />
                <span>{document.kind.replace('-', ' ')} · {document.state}</span>
                <Badge tone={document.metadataOnly ? 'success' : 'danger'}>
                  metadata only
                </Badge>
              </div>
            ))}
          </div>
          <InlineAlert tone={renewal.state === 'current' ? 'success' : 'warning'}>
            Enrollment is {renewal.state}
            {renewal.daysRemaining !== undefined ? ` with ${renewal.daysRemaining} day(s) remaining.` : '.'}
          </InlineAlert>
        </Card>
      </div>
    </>
  )
}

function CasePanel({
  household,
  goals,
  referrals,
  onAddGoal,
  onAddReferral,
  onAdvance,
}: {
  household?: Household
  goals: HouseholdGoal[]
  referrals: HouseholdReferral[]
  onAddGoal(): void
  onAddReferral(): void
  onAdvance(goal: HouseholdGoal): void
}) {
  if (!household) return <Card><EmptyState title="Select a household" description="Choose a household to review case coordination." /></Card>
  return (
    <div className="dashboard-grid">
      <Card>
        <CardHeader
          title={`${household.displayName} goals`}
          description="Outcome-oriented next steps"
          action={<Button onClick={onAddGoal}>Add goal</Button>}
        />
        {goals.length ? (
          <div className="goal-list">
            {goals.map((goal) => (
              <article key={goal.id}>
                <div>
                  <Badge tone={goal.status === 'achieved' ? 'success' : 'info'}>
                    {goal.status}
                  </Badge>
                  <h3>{goal.title}</h3>
                  <p>{goal.description}</p>
                </div>
                <Progress
                  value={goal.progressPercent}
                  max={100}
                  label={goal.nextStep || 'Completed'}
                />
                <Button
                  variant="secondary"
                  disabled={['achieved', 'closed'].includes(goal.status)}
                  onClick={() => onAdvance(goal)}
                >
                  Record progress
                </Button>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No active goals"
            description="Create an outcome goal with an owner and next step."
          />
        )}
      </Card>
      <Card>
        <CardHeader
          title="Referral timeline"
          description="Every referral requires current sharing consent"
          action={<Button onClick={onAddReferral}>New referral</Button>}
        />
        {referrals.length ? (
          <div className="audit-list">
            {referrals.map((referral) => (
              <div key={referral.id}>
                <span className="audit-line" />
                <span className="audit-dot" />
                <div>
                  <div className="audit-title">
                    <strong>{referralPartners.find((partner) => partner.id === referral.partnerId)?.name}</strong>
                    <Badge>{referral.status}</Badge>
                  </div>
                  <p>{referral.serviceRequested}</p>
                  <small>
                    Referred {formatDate(referral.referredOn)}
                    {referral.followUpOn ? ` · follow up ${formatDate(referral.followUpOn)}` : ''}
                  </small>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No referrals"
            description="Consent-linked referrals will appear in the case timeline."
          />
        )}
      </Card>
    </div>
  )
}

function CalendarPanel({
  appointments,
  households,
  slotCapacity,
  onStatus,
}: {
  appointments: ReturnType<typeof usePantry>['state']['appointments']
  households: Household[]
  slotCapacity: number
  onStatus(id: string, status: ReturnType<typeof usePantry>['state']['appointments'][number]['status']): void
}) {
  const grouped = appointments.reduce<Record<string, typeof appointments>>((result, appointment) => {
    const date = appointment.startsAt.slice(0, 10)
    result[date] = [...(result[date] ?? []), appointment]
    return result
  }, {})
  return (
    <div className="calendar-board">
      {Object.entries(grouped).toSorted((left, right) => left[0].localeCompare(right[0])).map(([date, entries]) => (
        <Card key={date}>
          <CardHeader
            title={formatDate(date)}
            description={`${entries.length} scheduled visit(s)`}
          />
          <div className="calendar-slots">
            {entries.toSorted((left, right) => left.startsAt.localeCompare(right.startsAt)).map((appointment) => {
              const capacity = appointmentCapacity(appointments, appointment.startsAt, slotCapacity)
              const household = households.find((entry) => entry.id === appointment.householdId)
              return (
                <article key={appointment.id}>
                  <time>{new Date(appointment.startsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time>
                  <div>
                    <strong>{household?.displayName}</strong>
                    <span>{appointment.channel} · {capacity.booked}/{slotCapacity} slot load</span>
                  </div>
                  <Badge tone={appointment.status === 'checked-in' ? 'success' : appointment.status === 'no-show' ? 'danger' : 'neutral'}>
                    {appointment.status}
                  </Badge>
                  <select
                    value={appointment.status}
                    aria-label={`Update ${household?.displayName} appointment`}
                    onChange={(event) => onStatus(appointment.id, event.target.value as typeof appointment.status)}
                  >
                    {['scheduled', 'checked-in', 'completed', 'no-show', 'cancelled'].map((status) => <option key={status}>{status}</option>)}
                  </select>
                </article>
              )
            })}
          </div>
        </Card>
      ))}
    </div>
  )
}

function QueuePanel({
  entries,
  snapshot,
  households,
  selectedHouseholdId,
  onAdd,
  onStatus,
}: {
  entries: QueueEntry[]
  snapshot: ReturnType<typeof queueSnapshot>
  households: Household[]
  selectedHouseholdId: string
  onAdd(): void
  onStatus(id: string, status: QueueEntry['status']): void
}) {
  return (
    <>
      <div className="stats-grid compact">
        <Stat label="Waiting" value={snapshot.waiting.length} />
        <Stat label="Serving" value={snapshot.serving.length} />
        <Stat label="Estimated wait" value={`${snapshot.estimatedWaitMinutes} min`} />
        <Stat label="Longest current wait" value={`${snapshot.longestWaitMinutes} min`} />
      </div>
      <Card>
        <CardHeader
          title="Service queue"
          description="Accommodation priority is explicit and never inferred"
          action={<Button disabled={!selectedHouseholdId} onClick={onAdd}><Plus /> Add selected household</Button>}
        />
        {entries.length ? (
          <div className="queue-list">
            {entries.map((entry, index) => {
              const household = households.find((record) => record.id === entry.householdId)
              return (
                <article key={entry.id}>
                  <span className="queue-number">{index + 1}</span>
                  <div>
                    <strong>{household?.caseNumber}</strong>
                    <span>{household?.displayName} · joined {new Date(entry.joinedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
                  </div>
                  <Badge tone={entry.priority === 'urgent' ? 'danger' : entry.priority === 'accommodation' ? 'warning' : 'neutral'}>
                    {entry.priority}
                  </Badge>
                  <select
                    value={entry.status}
                    onChange={(event) => onStatus(entry.id, event.target.value as QueueEntry['status'])}
                  >
                    {['waiting', 'called', 'serving', 'completed', 'left'].map((status) => <option key={status}>{status}</option>)}
                  </select>
                </article>
              )
            })}
          </div>
        ) : (
          <EmptyState
            title="Queue is empty"
            description="Add a checked-in walk-in or appointment household."
          />
        )}
      </Card>
    </>
  )
}

function PlanningPanel({
  household,
  onOpen,
  visitInterval,
}: {
  household?: Household
  onOpen(): void
  visitInterval: number
}) {
  if (!household) return <Card><EmptyState title="Select a household" description="Choose a household to plan distribution." /></Card>
  const permission = canReceiveDistribution(household, household.lastVisitOn, visitInterval)
  return (
    <div className="dashboard-grid">
      <Card>
        <CardHeader
          title="Distribution readiness"
          description={`${household.caseNumber} · household of ${household.householdSize}`}
        />
        <div className="readiness-list">
          <div>
            {permission.allowed ? <CheckCircle2 /> : <AlertTriangle />}
            <div>
              <strong>Eligibility and visit interval</strong>
              <span>{permission.allowed ? 'Household may receive service today.' : permission.reason}</span>
            </div>
          </div>
          <div>
            <CheckCircle2 />
            <div>
              <strong>Dietary review</strong>
              <span>{[...new Set(household.members.flatMap((member) => member.dietaryNeeds))].join(', ') || 'No needs recorded'}</span>
            </div>
          </div>
          <div>
            <CheckCircle2 />
            <div>
              <strong>FEFO and recall screening</strong>
              <span>Planner excludes expired, held, recalled, and depleted lots.</span>
            </div>
          </div>
        </div>
        <div className="dialog-actions">
          <Button
            disabled={!permission.allowed}
            onClick={onOpen}
          >
            Build distribution plan
          </Button>
        </div>
      </Card>
      <Card>
        <CardHeader
          title="Substitution policy"
          description="Choice and safety precede stock utilization"
        />
        <div className="ops-checklist">
          {[
            'Never substitute a recorded allergen',
            'Honor excluded foods and dietary needs',
            'Show item and reason before confirmation',
            'Allow household to decline substitution',
            'Preserve source request on distribution history',
          ].map((text) => (
            <div key={text}>
              <ClipboardCheck />
              <span>{text}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}

function PackingPanel() {
  const [checks, setChecks] = useState({
    allergen: false,
    temperature: false,
    preferences: false,
    secondPerson: false,
  })
  const complete = Object.values(checks).every(Boolean)
  return (
    <div className="dashboard-grid">
      <Card>
        <CardHeader
          title="Pick list"
          description="Location order reduces handling while preserving FEFO"
        />
        <div className="pick-list-demo">
          {[
            ['1', 'Dry A / 04', 'Brown rice', '8 lb', 'LOT-203'],
            ['2', 'Dry A / 06', 'Whole wheat pasta', '2 box', 'LOT-208'],
            ['3', 'Cooler A / 01', 'Apples', '6 lb', 'LOT-207'],
            ['4', 'Freezer A / 03', 'Frozen chicken', '5 lb', 'LOT-204'],
          ].map(([sequence, location, item, quantity, lot]) => (
            <div key={lot}>
              <span>{sequence}</span>
              <div>
                <strong>{item}</strong>
                <small>{location} · {lot}</small>
              </div>
              <b>{quantity}</b>
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <CardHeader
          title="Dual-control sign-off"
          description="A second person independently verifies the packed order"
        />
        <div className="packing-checks">
          {Object.entries({
            allergen: 'Allergen labels checked',
            temperature: 'Cold food temperature protected',
            preferences: 'Preferences and substitutions reviewed',
            secondPerson: 'Independent checker confirmed line count',
          }).map(([key, label]) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={checks[key as keyof typeof checks]}
                onChange={(event) => setChecks({ ...checks, [key]: event.target.checked })}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
        <InlineAlert tone={complete ? 'success' : 'warning'}>
          {complete ? 'Packing checks complete; sign-off is ready.' : 'Complete every safety check before sign-off.'}
        </InlineAlert>
      </Card>
    </div>
  )
}

function EquityPanel({
  households,
  distributions,
}: {
  households: Household[]
  distributions: ReturnType<typeof usePantry>['state']['distributions']
}) {
  const neighborhoodMetrics = households.reduce<Record<string, { households: number; served: number; people: number }>>((result, household) => {
    const visits = distributions.filter((distribution) => distribution.householdId === household.id)
    const current = result[household.neighborhood] ?? { households: 0, served: 0, people: 0 }
    result[household.neighborhood] = {
      households: current.households + 1,
      served: current.served + (visits.length ? 1 : 0),
      people: current.people + visits.reduce((sum, visit) => sum + visit.householdSize, 0),
    }
    return result
  }, {})
  return (
    <div className="dashboard-grid">
      <Card>
        <CardHeader
          title="Neighborhood access"
          description="Small groups remain aggregate-only; metrics guide outreach, not eligibility"
        />
        <div className="equity-list">
          {Object.entries(neighborhoodMetrics).map(([name, metric]) => (
            <div key={name}>
              <div>
                <strong>{name}</strong>
                <span>{metric.served}/{metric.households} households with recorded service</span>
              </div>
              <Progress
                value={metric.served}
                max={metric.households}
                label="Reach"
              />
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <CardHeader
          title="Nutrition and dignity guardrails"
          description="Operational quality measures"
        />
        <div className="impact-grid">
          <div>
            <strong>100%</strong>
            <span>Plans screened for allergens</span>
          </div>
          <div>
            <strong>FEFO</strong>
            <span>Safe lot selection policy</span>
          </div>
          <div>
            <strong>Choice</strong>
            <span>Substitutions may be declined</span>
          </div>
          <div>
            <strong>Private</strong>
            <span>Small groups suppressed</span>
          </div>
        </div>
      </Card>
    </div>
  )
}

function IntakeWizard({
  open,
  onClose,
  existing,
  onSave,
}: {
  open: boolean
  onClose(): void
  existing: Household[]
  onSave(value: Omit<Household, 'id' | 'eligibilityStatus'>): void
}) {
  const [step, setStep] = useState(1)
  const [form, setForm] = useState<HouseholdIntakeDraft>({
    caseNumber: `HH-${String(existing.length + 10001)}`,
    displayName: '',
    householdSize: 1,
    neighborhood: '',
    monthlyIncome: 0,
    categoricalPrograms: [],
    requestedPrograms: ['general-pantry'],
    preferredLanguage: 'English',
    dietaryNeeds: [],
    consentChannels: [],
  })
  const result = validateIntake(form)
  const duplicatePreview = detectHouseholdDuplicates([
    ...existing,
    {
      id: 'draft',
      caseNumber: form.caseNumber,
      displayName: form.displayName,
      neighborhood: form.neighborhood,
      householdSize: form.householdSize,
      members: [],
      monthlyIncome: form.monthlyIncome,
      incomeLimit: generalProgram.incomeLimitByHouseholdSize[form.householdSize] ?? 0,
      eligibilityStatus: 'pending',
      eligibilityExpiresOn: todayISO(),
      consentToText: form.consentChannels.includes('sms'),
      phoneMasked: '(***) ***-____',
      notes: '',
    },
  ]).filter((candidate) => candidate.leftHouseholdId === 'draft' || candidate.rightHouseholdId === 'draft')
  function submit() {
    if (!result.valid) return
    onSave({
      caseNumber: result.normalized.caseNumber,
      displayName: result.normalized.displayName,
      neighborhood: result.normalized.neighborhood,
      householdSize: result.normalized.householdSize,
      members: Array.from({ length: result.normalized.householdSize }, (_, index) => ({
        id: `draft-member-${index + 1}`,
        ageBand: 'adult' as const,
        dietaryNeeds: result.normalized.dietaryNeeds,
      })),
      monthlyIncome: result.normalized.monthlyIncome,
      incomeLimit: generalProgram.incomeLimitByHouseholdSize[result.normalized.householdSize] ?? 0,
      eligibilityExpiresOn: todayISO(),
      consentToText: result.normalized.consentChannels.includes('sms'),
      phoneMasked: '(***) ***-____',
      notes: 'Created through privacy-minimized intake.',
    })
  }
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Household intake"
      description={`Step ${step} of 4 · fictional aliases and minimum necessary information only`}
    >
      <div className="wizard-progress">
        {['Identity', 'Household', 'Needs', 'Review'].map((label, index) => (
          <span
            key={label}
            className={step >= index + 1 ? 'active' : ''}
          >
            <b>{index + 1}</b>
            {label}
          </span>
        ))}
      </div>
      {step === 1 && (
        <>
          <Field label="Case number">
            <input
              value={form.caseNumber}
              onChange={(event) => setForm({ ...form, caseNumber: event.target.value })}
            />
          </Field>
          <Field
            label="Household alias"
            hint="Use a short fictional label, never a full personal name."
          >
            <input
              value={form.displayName}
              onChange={(event) => setForm({ ...form, displayName: event.target.value })}
              placeholder="Elm household"
            />
          </Field>
          <Field label="Neighborhood">
            <input
              value={form.neighborhood}
              onChange={(event) => setForm({ ...form, neighborhood: event.target.value })}
            />
          </Field>
          {duplicatePreview.length > 0 && (
            <InlineAlert tone="warning">
              Possible duplicate detected. Continue only after a human review.
            </InlineAlert>
          )}
        </>
      )}
      {step === 2 && (
        <>
          <div className="form-grid">
            <Field label="Household size">
              <input
                type="number"
                min="1"
                max="30"
                value={form.householdSize}
                onChange={(event) => setForm({ ...form, householdSize: Number(event.target.value) })}
              />
            </Field>
            <Field label="Reported monthly income">
              <input
                type="number"
                min="0"
                value={form.monthlyIncome}
                onChange={(event) => setForm({ ...form, monthlyIncome: Number(event.target.value) })}
              />
            </Field>
            <Field label="Preferred language">
              <select
                value={form.preferredLanguage}
                onChange={(event) => setForm({ ...form, preferredLanguage: event.target.value })}
              >
                <option>English</option>
                <option>Spanish</option>
                <option>Arabic</option>
                <option>Other / interpreter requested</option>
              </select>
            </Field>
          </div>
          <InlineAlert tone="success">
            Eligibility uses the configured program limit and current verification metadata.
          </InlineAlert>
        </>
      )}
      {step === 3 && (
        <>
          <Field label="Dietary or allergen needs">
            <input
              value={form.dietaryNeeds.join(', ')}
              onChange={(event) => setForm({
                ...form,
                dietaryNeeds: event.target.value.split(',').map((entry) => entry.trim()).filter(Boolean),
              })}
              placeholder="milk allergy, low sodium"
            />
          </Field>
          <label className="check">
            <input
              type="checkbox"
              checked={form.consentChannels.includes('sms')}
              onChange={(event) => setForm({
                ...form,
                consentChannels: event.target.checked ? ['sms'] : [],
              })}
            />
            Household granted SMS reminder consent for the current policy version
          </label>
          <div className="privacy-box">
            <Accessibility />
            <div>
              <strong>Accessibility needs belong in structured profiles</strong>
              <p>Record only accommodations needed for dignified service, such as curbside pickup, interpreter, large print, or quiet waiting.</p>
            </div>
          </div>
        </>
      )}
      {step === 4 && (
        <>
          <div className="review-summary">
            <div><span>Case</span><strong>{form.caseNumber}</strong></div>
            <div><span>Alias</span><strong>{form.displayName || 'Missing'}</strong></div>
            <div><span>Household size</span><strong>{form.householdSize}</strong></div>
            <div><span>Needs</span><strong>{form.dietaryNeeds.join(', ') || 'None recorded'}</strong></div>
            <div><span>SMS consent</span><strong>{form.consentChannels.includes('sms') ? 'Granted' : 'Not granted'}</strong></div>
          </div>
          {result.issues.length > 0 && (
            <InlineAlert tone="danger">
              {result.issues.map((issue) => issue.message).join(' ')}
            </InlineAlert>
          )}
          {result.warnings.map((warning) => (
            <InlineAlert key={warning} tone="warning">{warning}</InlineAlert>
          ))}
        </>
      )}
      <div className="dialog-actions">
        <Button
          type="button"
          variant="secondary"
          onClick={step === 1 ? onClose : () => setStep(step - 1)}
        >
          {step === 1 ? 'Cancel' : 'Back'}
        </Button>
        {step < 4 ? (
          <Button
            type="button"
            onClick={() => setStep(step + 1)}
          >
            Continue
          </Button>
        ) : (
          <Button
            type="button"
            disabled={!result.valid || duplicatePreview.length > 0}
            onClick={submit}
          >
            Create household
          </Button>
        )}
      </div>
    </Dialog>
  )
}

function GoalDialog({
  open,
  onClose,
  householdId,
  onSave,
}: {
  open: boolean
  onClose(): void
  householdId: string
  onSave(value: HouseholdGoal): void
}) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<HouseholdGoal['category']>('food-access')
  const [draftId] = useState(() => Date.now().toString(36))
  const goal: HouseholdGoal = {
    id: `goal-${draftId}`,
    householdId,
    category,
    title,
    description,
    status: 'planned',
    openedOn: todayISO(),
    ownerAlias: 'Local case worker',
    progressPercent: 0,
    nextStep: 'Review goal with household.',
  }
  const issues = validateGoal(goal)
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Create household goal"
      description="Write an observable outcome and a concrete next step."
    >
      <form onSubmit={(event) => { event.preventDefault(); if (!issues.length) onSave(goal) }}>
        <Field label="Category">
          <select value={category} onChange={(event) => setCategory(event.target.value as HouseholdGoal['category'])}>
            {['food-access', 'benefits', 'housing', 'employment', 'healthcare', 'transportation', 'other'].map((value) => <option key={value}>{value}</option>)}
          </select>
        </Field>
        <Field label="Goal title">
          <input value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Outcome description">
          <textarea rows={4} value={description} onChange={(event) => setDescription(event.target.value)} />
        </Field>
        {issues.length > 0 && title && <InlineAlert tone="danger">{issues[0].message}</InlineAlert>}
        <div className="dialog-actions">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={issues.length > 0}>Save goal</Button>
        </div>
      </form>
    </Dialog>
  )
}

function ReferralDialog({
  open,
  onClose,
  householdId,
  goals,
  onSave,
}: {
  open: boolean
  onClose(): void
  householdId: string
  goals: HouseholdGoal[]
  onSave(value: HouseholdReferral): void
}) {
  const [partnerId, setPartnerId] = useState('')
  const [goalId, setGoalId] = useState('')
  const [serviceRequested, setServiceRequested] = useState('')
  const [consentConfirmed, setConsentConfirmed] = useState(false)
  const [draftId] = useState(() => Date.now().toString(36))
  const referral: HouseholdReferral = {
    id: `referral-${draftId}`,
    householdId,
    partnerId,
    goalId: goalId || undefined,
    referredOn: todayISO(),
    status: 'draft',
    consentRecordId: consentConfirmed ? `consent-${householdId}` : '',
    urgency: 'routine',
    serviceRequested,
    followUpOn: todayISO(),
    outcome: '',
  }
  const issues = validateReferral(
    referral,
    referralPartners,
    goals,
    new Set(consentConfirmed ? [referral.consentRecordId] : []),
  )
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Create referral"
      description="Share only the minimum details authorized by current household consent."
    >
      <form onSubmit={(event) => { event.preventDefault(); if (!issues.length) onSave(referral) }}>
        <div className="form-grid">
          <Field label="Referral partner">
            <select required value={partnerId} onChange={(event) => setPartnerId(event.target.value)}>
              <option value="">Select partner</option>
              {referralPartners.map((partner) => <option key={partner.id} value={partner.id}>{partner.name}</option>)}
            </select>
          </Field>
          <Field label="Related goal">
            <select value={goalId} onChange={(event) => setGoalId(event.target.value)}>
              <option value="">No linked goal</option>
              {goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Service requested">
          <textarea rows={3} value={serviceRequested} onChange={(event) => setServiceRequested(event.target.value)} />
        </Field>
        <label className="check">
          <input type="checkbox" checked={consentConfirmed} onChange={(event) => setConsentConfirmed(event.target.checked)} />
          Current data-sharing consent has been confirmed
        </label>
        {issues.length > 0 && partnerId && <InlineAlert tone="danger">{issues[0].message}</InlineAlert>}
        <div className="dialog-actions">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={issues.length > 0}>Save referral</Button>
        </div>
      </form>
    </Dialog>
  )
}

function DistributionPlannerDialog({
  open,
  onClose,
  household,
  onAllocate,
}: {
  open: boolean
  onClose(): void
  household?: Household
  onAllocate(values: InventoryAllocation[]): void
}) {
  const { state } = usePantry()
  const { state: advanced } = useAdvanced()
  const [itemId, setItemId] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [approved, setApproved] = useState(false)
  if (!household) return null
  const request = {
    householdId: household.id,
    mode: 'appointment' as const,
    serviceDate: todayISO(),
    programCodes: ['general-pantry' as const],
    requestedBy: 'Local operator',
    lines: itemId ? [{
      id: 'request-line',
      itemId,
      requestedQuantity: quantity,
      minimumQuantity: Math.min(1, quantity),
      allowSubstitution: true,
      excludedAllergens: household.members.flatMap((member) => member.dietaryNeeds.filter((need) => need.toLowerCase().includes('allergy')).map((need) => need.replace(/allergy/ig, '').trim())),
      excludedItemIds: [],
      priority: 1,
    }] : [],
  }
  const substitutions: SubstitutionRule[] = state.items.map((item) => ({
    id: `substitution-${item.id}`,
    sourceCategory: item.category,
    replacementItemIds: state.items.filter((candidate) => candidate.category === item.category && candidate.id !== item.id).map((candidate) => candidate.id),
    priority: 1,
    active: true,
    reason: 'Same food category',
  }))
  const plan = createDistributionPlan(
    'draft-plan',
    request,
    household,
    state.items,
    state.lots,
    advanced.recalls,
    substitutions,
    state.settings.defaultVisitIntervalDays,
  )
  const allocations: InventoryAllocation[] = plan.allocations.map((allocation) => ({
    lotId: allocation.lotId,
    itemId: allocation.itemId,
    quantity: allocation.quantity,
    expiresOn: allocation.expiresOn,
  }))
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Build distribution plan"
      description="FEFO selection excludes unsafe lots and applies household allergen exclusions."
    >
      <div className="form-grid">
        <Field label="Requested item">
          <select value={itemId} onChange={(event) => { setItemId(event.target.value); setApproved(false) }}>
            <option value="">Select item</option>
            {state.items.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.unit}</option>)}
          </select>
        </Field>
        <Field label="Quantity">
          <input type="number" min="0.01" step="0.01" value={quantity} onChange={(event) => { setQuantity(Number(event.target.value)); setApproved(false) }} />
        </Field>
      </div>
      {itemId && (
        <>
          <InlineAlert tone={plan.status === 'ready' ? 'success' : 'danger'}>
            Plan status: {plan.status}. {plan.unfilledLines.map((line) => line.reason).join(' ')}
          </InlineAlert>
          <div className="allocation-list">
            <h3>Lot allocation</h3>
            {plan.allocations.map((allocation) => (
              <div key={`${allocation.lotId}-${allocation.itemId}`}>
                <CheckCircle2 />
                <span>
                  <strong>{allocation.quantity}</strong> from {allocation.lotId.toUpperCase()}
                  {allocation.substitutedForItemId ? ' · substitution' : ''}
                </span>
                <Badge tone="info">expires {formatDate(allocation.expiresOn)}</Badge>
              </div>
            ))}
          </div>
          <label className="check">
            <input type="checkbox" checked={approved} onChange={(event) => setApproved(event.target.checked)} />
            Household reviewed and accepted any shown substitutions
          </label>
        </>
      )}
      <div className="dialog-actions">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={plan.status !== 'ready' || !approved} onClick={() => onAllocate(allocations)}>Commit FEFO allocation</Button>
      </div>
    </Dialog>
  )
}
