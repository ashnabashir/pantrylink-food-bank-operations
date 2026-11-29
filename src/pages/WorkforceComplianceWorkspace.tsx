import { useState } from 'react'
import {
  AlertTriangle,
  Award,
  BadgeCheck,
  Banknote,
  BriefcaseBusiness,
  ClipboardCheck,
  Clock,
  FileWarning,
  GraduationCap,
  HardHat,
  ReceiptText,
  ShieldAlert,
  Sparkles,
  Thermometer,
  UserPlus,
  Users,
} from 'lucide-react'
import { useAdvanced } from '../data/AdvancedContext'
import { usePantry } from '../data/PantryContext'
import {
  assignVolunteer,
  canCloseIncident,
  earnedRecognitions,
  evaluateSanitationInspection,
  temperatureCompliance,
  temperatureException,
  trainingState,
  transitionIncident,
  transitionOnboarding,
  validateIncident,
  validateVolunteerApplication,
} from '../domain/workforceSafetyService'
import type {
  Certification,
  CorrectiveAction,
  RecognitionMilestone,
  SafetyIncident,
  SanitationChecklistItem,
  TemperatureLog,
  VolunteerApplication,
  VolunteerSkill,
} from '../domain/workforceSafetyService'
import {
  grantBalance,
  outcomeProgress,
  validateExpense,
} from '../domain/administrationService'
import type {
  Expense,
  Grant,
  OutcomeCommitment,
  ProgramBudget,
} from '../domain/advancedTypes'
import type {
  TrainingRecord,
} from '../domain/operations'
import { certificationRenewals } from '../domain/workforceSafetyService'
import { todayISO } from '../domain/rules'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Dialog,
  EmptyState,
  Field,
  formatDate,
  formatNumber,
  InlineAlert,
  PageHeader,
  Progress,
  Stat,
} from '../components/ui'

type WorkforceTab = 'recruiting' | 'skills' | 'training' | 'shifts' | 'time' | 'recognition' | 'grants' | 'expenses' | 'outcomes' | 'safety' | 'sanitation' | 'temperature'

const milestones: RecognitionMilestone[] = [
  {
    id: 'milestone-10',
    name: 'First ten hours',
    thresholdHours: 10,
    active: true,
    message: 'Thank you for completing your first ten approved hours.',
  },
  {
    id: 'milestone-50',
    name: 'Fifty-hour contributor',
    thresholdHours: 50,
    active: true,
    message: 'Thank you for fifty approved hours of community service.',
  },
  {
    id: 'milestone-100',
    name: 'Hundred-hour champion',
    thresholdHours: 100,
    active: true,
    message: 'Thank you for one hundred approved hours of community service.',
  },
]

const sanitationChecklist: SanitationChecklistItem[] = [
  {
    id: 'sanitation-floor',
    label: 'Floors and drains are clean and dry',
    required: true,
    frequency: 'daily',
  },
  {
    id: 'sanitation-contact',
    label: 'Food-contact surfaces are cleaned and sanitized',
    required: true,
    frequency: 'per-shift',
  },
  {
    id: 'sanitation-pests',
    label: 'No signs of pest activity',
    required: true,
    frequency: 'daily',
  },
  {
    id: 'sanitation-labels',
    label: 'Chemicals are labeled and stored separately',
    required: true,
    frequency: 'daily',
  },
  {
    id: 'sanitation-cosmetic',
    label: 'Public-facing shelves are presentation-ready',
    required: false,
    frequency: 'daily',
  },
]

export function WorkforceComplianceWorkspace() {
  const { state, actions } = useAdvanced()
  const { state: pantry, actions: pantryActions } = usePantry()
  const [tab, setTab] = useState<WorkforceTab>('recruiting')
  const [applicationOpen, setApplicationOpen] = useState(false)
  const [skillOpen, setSkillOpen] = useState(false)
  const [incidentOpen, setIncidentOpen] = useState(false)
  const [expenseOpen, setExpenseOpen] = useState(false)
  const [selectedVolunteerId, setSelectedVolunteerId] = useState(pantry.volunteers[0]?.id ?? '')
  const [message, setMessage] = useState('')
  const pendingHours = pantry.hours.filter((entry) => !entry.approved)
  const activeIncidents = state.incidents.filter((incident) => incident.status !== 'closed')
  const overdueTraining = state.training.filter((record) => {
    const course = state.courses.find((entry) => entry.id === record.courseId)
    return course && trainingState(record, course) === 'expired'
  })
  const grantUtilization = state.grants.reduce((sum, grant) => sum + grantBalance(grant, state.expenses).spent, 0)
  const tabs: Array<{ id: WorkforceTab; label: string; icon: typeof Users }> = [
    { id: 'recruiting', label: 'Recruiting', icon: UserPlus },
    { id: 'skills', label: 'Skills & certification', icon: BadgeCheck },
    { id: 'training', label: 'Training', icon: GraduationCap },
    { id: 'shifts', label: 'Shift readiness', icon: BriefcaseBusiness },
    { id: 'time', label: 'Time approval', icon: Clock },
    { id: 'recognition', label: 'Recognition', icon: Award },
    { id: 'grants', label: 'Grants & budgets', icon: Banknote },
    { id: 'expenses', label: 'Expenses', icon: ReceiptText },
    { id: 'outcomes', label: 'Outcomes', icon: Sparkles },
    { id: 'safety', label: 'Incidents', icon: ShieldAlert },
    { id: 'sanitation', label: 'Sanitation', icon: ClipboardCheck },
    { id: 'temperature', label: 'Temperature', icon: Thermometer },
  ]
  return (
    <>
      <PageHeader
        eyebrow="People, funding & risk"
        title="Workforce & compliance center"
        description="Coordinate qualified volunteers, restricted funding, and safety-critical follow-through."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => setIncidentOpen(true)}
            >
              <ShieldAlert />
              Report incident
            </Button>
            <Button onClick={() => setApplicationOpen(true)}>
              <UserPlus />
              Add applicant
            </Button>
          </>
        }
      />
      <div className="stats-grid compact">
        <Stat
          label="Active volunteers"
          value={pantry.volunteers.filter((volunteer) => volunteer.active).length}
          icon={<Users />}
        />
        <Stat
          label="Pending time approvals"
          value={pendingHours.length}
          icon={<Clock />}
        />
        <Stat
          label="Training expired"
          value={overdueTraining.length}
          icon={<GraduationCap />}
        />
        <Stat
          label="Active safety incidents"
          value={activeIncidents.length}
          icon={<AlertTriangle />}
        />
      </div>
      <div
        className="ops-tabs"
        role="tablist"
        aria-label="Workforce compliance sections"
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
      {message && <InlineAlert tone="success">{message}</InlineAlert>}
      {tab === 'recruiting' && (
        <RecruitingPanel
          applications={state.volunteerApplications}
          onAdd={() => setApplicationOpen(true)}
          onTransition={(application, status) => {
            try {
              const updated = transitionOnboarding(application, status)
              actions.update('volunteerApplications', application.id, updated)
              setMessage(`${application.displayName} moved to ${status}.`)
            } catch (reason) {
              setMessage(reason instanceof Error ? reason.message : 'Onboarding transition failed.')
            }
          }}
        />
      )}
      {tab === 'skills' && (
        <SkillsPanel
          volunteers={pantry.volunteers}
          selectedVolunteerId={selectedVolunteerId}
          onSelect={setSelectedVolunteerId}
          skills={state.volunteerSkills}
          certifications={[]}
          onAdd={() => setSkillOpen(true)}
        />
      )}
      {tab === 'training' && (
        <TrainingPanel
          volunteers={pantry.volunteers}
          courses={state.courses}
          records={state.training}
          onComplete={(volunteerId, courseId) => {
            const existing = state.training.find((record) => record.volunteerId === volunteerId && record.courseId === courseId)
            if (existing) {
              actions.update('training', existing.id, {
                state: 'completed',
                completedOn: todayISO(),
              })
            } else {
              actions.add('training', {
                id: `training-${Date.now()}`,
                volunteerId,
                courseId,
                state: 'completed',
                startedOn: todayISO(),
                completedOn: todayISO(),
                notes: '',
              })
            }
            setMessage('Training completion recorded.')
          }}
        />
      )}
      {tab === 'shifts' && (
        <ShiftReadinessPanel
          shifts={pantry.shifts}
          volunteers={pantry.volunteers}
          skills={state.volunteerSkills}
          courses={state.courses}
          training={state.training}
        />
      )}
      {tab === 'time' && (
        <TimeApprovalPanel
          hours={pantry.hours}
          volunteers={pantry.volunteers}
          onApprove={(id) => {
            pantryActions.approveHours(id)
            setMessage('Volunteer hours approved and included in reports.')
          }}
        />
      )}
      {tab === 'recognition' && (
        <RecognitionPanel
          volunteers={pantry.volunteers}
          hours={pantry.hours}
        />
      )}
      {tab === 'grants' && (
        <GrantPanel
          grants={state.grants}
          budgets={state.budgets}
          expenses={state.expenses}
          totalSpent={grantUtilization}
        />
      )}
      {tab === 'expenses' && (
        <ExpensePanel
          expenses={state.expenses}
          grants={state.grants}
          budgets={state.budgets}
          onAdd={() => setExpenseOpen(true)}
          onStatus={(expense, status) => {
            actions.update('expenses', expense.id, {
              status,
              approvedBy: status === 'approved' ? 'Local supervisor' : expense.approvedBy,
            })
          }}
        />
      )}
      {tab === 'outcomes' && (
        <OutcomePanel
          grants={state.grants}
        />
      )}
      {tab === 'safety' && (
        <IncidentPanel
          incidents={state.incidents}
          actions={state.correctiveActions}
          onAdd={() => setIncidentOpen(true)}
          onTransition={(incident, status) => {
            const updated = transitionIncident(incident, status)
            actions.update('incidents', incident.id, updated)
          }}
          onAction={(incidentId) => {
            actions.add('correctiveActions', {
              id: `action-${Date.now()}`,
              incidentId,
              description: 'Supervisor review and documented prevention follow-up.',
              owner: 'Safety coordinator',
              dueOn: todayISO(),
              status: 'open',
              evidence: '',
            })
          }}
        />
      )}
      {tab === 'sanitation' && (
        <SanitationPanel
          inspections={state.inspections}
          onSave={(responses) => {
            const inspection = {
              id: `inspection-${Date.now()}`,
              locationId: state.locations[0]?.id ?? 'warehouse',
              inspectedAt: new Date().toISOString(),
              inspector: 'Local operator',
              result: 'pass' as const,
              responses,
              correctiveActionIds: [],
              nextDueOn: todayISO(),
            }
            const result = evaluateSanitationInspection(inspection, sanitationChecklist)
            actions.add('inspections', { ...inspection, result })
            setMessage(`Sanitation inspection recorded as ${result}.`)
          }}
        />
      )}
      {tab === 'temperature' && (
        <TemperaturePanel
          logs={state.temperatureLogs}
          locations={state.locations}
          onAdd={(log) => {
            actions.add('temperatureLogs', log)
            setMessage('Temperature reading recorded.')
          }}
        />
      )}
      <ApplicationDialog
        open={applicationOpen}
        onClose={() => setApplicationOpen(false)}
        onSave={(application) => {
          actions.add('volunteerApplications', application)
          setApplicationOpen(false)
          setMessage('Volunteer application created.')
        }}
      />
      <SkillDialog
        open={skillOpen}
        onClose={() => setSkillOpen(false)}
        volunteerId={selectedVolunteerId}
        onSave={(skill) => {
          actions.add('volunteerSkills', skill)
          setSkillOpen(false)
          setMessage('Verified volunteer skill recorded.')
        }}
      />
      <IncidentDialog
        open={incidentOpen}
        onClose={() => setIncidentOpen(false)}
        locationId={state.locations[0]?.id ?? 'warehouse'}
        onSave={(incident) => {
          actions.add('incidents', incident)
          setIncidentOpen(false)
          setMessage(`${incident.reference} reported for triage.`)
        }}
      />
      <ExpenseDialog
        open={expenseOpen}
        onClose={() => setExpenseOpen(false)}
        grants={state.grants}
        budgets={state.budgets}
        onSave={(expense) => {
          actions.add('expenses', expense)
          setExpenseOpen(false)
          setMessage('Expense submitted for independent approval.')
        }}
      />
    </>
  )
}

function RecruitingPanel({
  applications,
  onAdd,
  onTransition,
}: {
  applications: VolunteerApplication[]
  onAdd(): void
  onTransition(application: VolunteerApplication, status: VolunteerApplication['status']): void
}) {
  const next: Partial<Record<VolunteerApplication['status'], VolunteerApplication['status']>> = {
    invited: 'application',
    application: 'screening',
    screening: 'orientation',
    orientation: 'active',
    paused: 'orientation',
  }
  return (
    <Card>
      <CardHeader
        title="Volunteer recruiting pipeline"
        description="Applications move through screening and orientation before activation"
        action={<Button onClick={onAdd}>Add applicant</Button>}
      />
      {applications.length ? (
        <div className="pipeline">
          {applications.map((application) => {
            const issues = validateVolunteerApplication(application)
            return (
              <article key={application.id}>
                <span className="avatar">{application.displayName.slice(0, 2)}</span>
                <div>
                  <strong>{application.displayName}</strong>
                  <span>{application.interests.join(', ')} · applied {formatDate(application.appliedOn)}</span>
                </div>
                <Badge tone={application.backgroundCheckState === 'clear' ? 'success' : 'warning'}>
                  screening: {application.backgroundCheckState}
                </Badge>
                <Badge>{application.status}</Badge>
                {next[application.status] && (
                  <Button
                    variant="secondary"
                    disabled={issues.length > 0}
                    onClick={() => onTransition(application, next[application.status]!)}
                  >
                    Move to {next[application.status]}
                  </Button>
                )}
              </article>
            )
          })}
        </div>
      ) : (
        <EmptyState
          title="No volunteer applications"
          description="Add an applicant and record only the information needed for safe placement."
        />
      )}
    </Card>
  )
}

function SkillsPanel({
  volunteers,
  selectedVolunteerId,
  onSelect,
  skills,
  certifications,
  onAdd,
}: {
  volunteers: ReturnType<typeof usePantry>['state']['volunteers']
  selectedVolunteerId: string
  onSelect(id: string): void
  skills: VolunteerSkill[]
  certifications: Certification[]
  onAdd(): void
}) {
  const selectedSkills = skills.filter((skill) => skill.volunteerId === selectedVolunteerId)
  const renewals = certificationRenewals(certifications, 60)
  return (
    <div className="dashboard-grid">
      <Card>
        <CardHeader
          title="Verified skills"
          description="Proficiency requires a verifier and may expire"
          action={<Button onClick={onAdd}>Add verified skill</Button>}
        />
        <div className="ops-form-body">
          <Field label="Volunteer">
            <select
              value={selectedVolunteerId}
              onChange={(event) => onSelect(event.target.value)}
            >
              {volunteers.map((volunteer) => (
                <option key={volunteer.id} value={volunteer.id}>
                  {volunteer.displayName}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {selectedSkills.length ? (
          <div className="skill-list">
            {selectedSkills.map((skill) => (
              <div key={skill.id}>
                <span className="avatar small"><BadgeCheck /></span>
                <div>
                  <strong>{skill.skill}</strong>
                  <span>{skill.proficiency} · verified by {skill.verifiedBy}</span>
                </div>
                <Badge tone={skill.expiresOn && skill.expiresOn < todayISO() ? 'danger' : 'success'}>
                  {skill.expiresOn ? `expires ${formatDate(skill.expiresOn)}` : 'no expiry'}
                </Badge>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No verified skills" description="Training interests are not treated as independently verified skills." />
        )}
      </Card>
      <Card>
        <CardHeader title="Certification renewals" description="Upcoming credential expiry" />
        {renewals.length ? (
          <div className="hours-list">
            {renewals.map((certification) => (
              <div key={certification.id}>
                <span className="avatar small"><FileWarning /></span>
                <div>
                  <strong>{certification.name}</strong>
                  <span>{certification.issuer} · expires {formatDate(certification.expiresOn!)}</span>
                </div>
                <Badge tone="warning">renew</Badge>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No renewals due" description="Credentials expiring within 60 days will appear here." />
        )}
      </Card>
    </div>
  )
}

function TrainingPanel({
  volunteers,
  courses,
  records,
  onComplete,
}: {
  volunteers: ReturnType<typeof usePantry>['state']['volunteers']
  courses: ReturnType<typeof useAdvanced>['state']['courses']
  records: TrainingRecord[]
  onComplete(volunteerId: string, courseId: string): void
}) {
  return (
    <div className="training-matrix">
      <Card>
        <CardHeader
          title="Training matrix"
          description="Current completion is evaluated against each course validity policy"
        />
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Volunteer</th>
                {courses.map((course) => <th key={course.id}>{course.title}</th>)}
              </tr>
            </thead>
            <tbody>
              {volunteers.filter((volunteer) => volunteer.active).map((volunteer) => (
                <tr key={volunteer.id}>
                  <td><strong>{volunteer.displayName}</strong></td>
                  {courses.map((course) => {
                    const record = records.find((entry) => entry.volunteerId === volunteer.id && entry.courseId === course.id)
                    const status = record ? trainingState(record, course) : 'not-started'
                    return (
                      <td key={course.id}>
                        <div className="training-cell">
                          <Badge tone={status === 'completed' ? 'success' : status === 'expired' ? 'danger' : 'warning'}>
                            {status}
                          </Badge>
                          {status !== 'completed' && (
                            <Button variant="secondary" onClick={() => onComplete(volunteer.id, course.id)}>
                              Mark complete
                            </Button>
                          )}
                        </div>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

function ShiftReadinessPanel({
  shifts,
  volunteers,
  skills,
  courses,
  training,
}: {
  shifts: ReturnType<typeof usePantry>['state']['shifts']
  volunteers: ReturnType<typeof usePantry>['state']['volunteers']
  skills: VolunteerSkill[]
  courses: ReturnType<typeof useAdvanced>['state']['courses']
  training: TrainingRecord[]
}) {
  return (
    <Card>
      <CardHeader
        title="Shift readiness"
        description="Capacity alone is insufficient; every assignment is checked for skill, training, and overlap"
      />
      <div className="readiness-board">
        {shifts.map((shift) => (
          <article key={shift.id}>
            <div className="shift-heading">
              <div>
                <h3>{shift.title}</h3>
                <p>{formatDate(shift.startsAt, true)} · {shift.volunteerIds.length}/{shift.capacity} assigned</p>
              </div>
              <Badge tone={shift.volunteerIds.length >= shift.capacity ? 'success' : 'warning'}>
                {shift.volunteerIds.length >= shift.capacity ? 'covered' : 'needs coverage'}
              </Badge>
            </div>
            <div className="assignment-list">
              {shift.volunteerIds.map((volunteerId) => {
                const volunteer = volunteers.find((entry) => entry.id === volunteerId)
                if (!volunteer) return null
                const requirements = shift.requiredSkills.map((skill) => ({
                  skill,
                  minimumPeople: 1,
                  trainingCourseIds: courses.filter((course) => course.requiredForSkills.includes(skill)).map((course) => course.id),
                }))
                const decision = assignVolunteer(
                  volunteer,
                  shift,
                  shifts,
                  requirements,
                  skills,
                  courses,
                  training,
                )
                return (
                  <div key={volunteerId}>
                    <span className="avatar small">{volunteer.displayName.slice(0, 2)}</span>
                    <div>
                      <strong>{volunteer.displayName}</strong>
                      <span>{decision.allowed ? 'Qualified and conflict-free' : decision.reasons.join(' ')}</span>
                    </div>
                    <Badge tone={decision.allowed ? 'success' : 'danger'}>
                      {decision.allowed ? 'ready' : 'review'}
                    </Badge>
                  </div>
                )
              })}
            </div>
          </article>
        ))}
      </div>
    </Card>
  )
}

function TimeApprovalPanel({
  hours,
  volunteers,
  onApprove,
}: {
  hours: ReturnType<typeof usePantry>['state']['hours']
  volunteers: ReturnType<typeof usePantry>['state']['volunteers']
  onApprove(id: string): void
}) {
  return (
    <Card>
      <CardHeader
        title="Volunteer time approval"
        description="Only independently approved time appears in impact reports"
      />
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Volunteer</th>
              <th>Date</th>
              <th>Hours</th>
              <th>Notes</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {hours.map((entry) => (
              <tr key={entry.id}>
                <td><strong>{volunteers.find((volunteer) => volunteer.id === entry.volunteerId)?.displayName}</strong></td>
                <td>{formatDate(entry.date)}</td>
                <td>{entry.hours}</td>
                <td>{entry.notes || '—'}</td>
                <td><Badge tone={entry.approved ? 'success' : 'warning'}>{entry.approved ? 'approved' : 'pending'}</Badge></td>
                <td><Button variant="secondary" disabled={entry.approved} onClick={() => onApprove(entry.id)}>Approve</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function RecognitionPanel({
  volunteers,
  hours,
}: {
  volunteers: ReturnType<typeof usePantry>['state']['volunteers']
  hours: ReturnType<typeof usePantry>['state']['hours']
}) {
  return (
    <Card>
      <CardHeader
        title="Volunteer recognition"
        description="Milestones use approved hours and reveal no private volunteer information"
      />
      <div className="recognition-grid">
        {volunteers.filter((volunteer) => volunteer.active).map((volunteer) => {
          const total = hours.filter((entry) => entry.volunteerId === volunteer.id && entry.approved)
            .reduce((sum, entry) => sum + entry.hours, 0)
          const earned = earnedRecognitions(volunteer.id, hours, milestones, [])
          const next = milestones.find((milestone) => milestone.thresholdHours > total)
          return (
            <article className="entity-card" key={volunteer.id}>
              <div className="entity-card-top">
                <span className="avatar">{volunteer.displayName.slice(0, 2)}</span>
                <Badge tone={earned.length ? 'success' : 'neutral'}>{earned.length} milestone(s)</Badge>
              </div>
              <h3>{volunteer.displayName}</h3>
              <p>{total} approved hours</p>
              {next ? (
                <Progress value={total} max={next.thresholdHours} label={`Toward ${next.name}`} />
              ) : (
                <InlineAlert tone="success">All configured milestones earned.</InlineAlert>
              )}
            </article>
          )
        })}
      </div>
    </Card>
  )
}

function GrantPanel({
  grants,
  budgets,
  expenses,
  totalSpent,
}: {
  grants: Grant[]
  budgets: ProgramBudget[]
  expenses: Expense[]
  totalSpent: number
}) {
  return (
    <>
      <div className="stats-grid compact">
        <Stat label="Active awards" value={grants.filter((grant) => grant.status === 'active').length} icon={<Banknote />} />
        <Stat label="Awarded total" value={`$${formatNumber(grants.reduce((sum, grant) => sum + grant.awardAmount, 0), 2)}`} />
        <Stat label="Approved spend" value={`$${formatNumber(totalSpent, 2)}`} />
        <Stat label="Approved budgets" value={budgets.length} />
      </div>
      <div className="grant-grid">
        {grants.map((grant) => {
          const balance = grantBalance(grant, expenses)
          return (
            <Card key={grant.id}>
              <CardHeader title={grant.name} description={`${grant.funder} · ${grant.reference}`} />
              <div className="grant-body">
                <div className="entity-card-top">
                  <Badge tone={grant.status === 'active' ? 'success' : 'neutral'}>{grant.status}</Badge>
                  <Badge tone={grant.restricted ? 'warning' : 'info'}>{grant.restricted ? 'restricted' : 'unrestricted'}</Badge>
                </div>
                <Progress value={balance.spent} max={grant.awardAmount} label="Approved utilization" />
                <dl className="decision-facts">
                  <div><dt>Award</dt><dd>${formatNumber(balance.award, 2)}</dd></div>
                  <div><dt>Available</dt><dd>${formatNumber(balance.available, 2)}</dd></div>
                  <div><dt>Committed</dt><dd>${formatNumber(balance.committed, 2)}</dd></div>
                  <div><dt>Reporting</dt><dd>{grant.reportingFrequency}</dd></div>
                </dl>
                <div className="tag-list">{grant.allowedCategories.map((category) => <span className="tag" key={category}>{category}</span>)}</div>
              </div>
            </Card>
          )
        })}
      </div>
    </>
  )
}

function ExpensePanel({
  expenses,
  grants,
  budgets,
  onAdd,
  onStatus,
}: {
  expenses: Expense[]
  grants: Grant[]
  budgets: ProgramBudget[]
  onAdd(): void
  onStatus(expense: Expense, status: Expense['status']): void
}) {
  return (
    <Card>
      <CardHeader
        title="Restricted expense allocation"
        description="Every allocation must balance and satisfy grant program/category restrictions"
        action={<Button onClick={onAdd}>Submit expense</Button>}
      />
      {expenses.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Category</th>
                <th>Amount</th>
                <th>Validation</th>
                <th>Status</th>
                <th>Decision</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((expense) => {
                const issues = validateExpense(expense, grants, budgets)
                return (
                  <tr key={expense.id}>
                    <td>{formatDate(expense.occurredOn)}</td>
                    <td><strong>{expense.description}</strong><span className="table-sub">{expense.vendorAlias}</span></td>
                    <td>{expense.category}</td>
                    <td>${formatNumber(expense.amount, 2)}</td>
                    <td><Badge tone={issues.length ? 'danger' : 'success'}>{issues.length ? `${issues.length} issue(s)` : 'balanced'}</Badge></td>
                    <td><Badge>{expense.status}</Badge></td>
                    <td>
                      {expense.status === 'submitted' && (
                        <div className="button-row">
                          <Button variant="secondary" disabled={issues.length > 0} onClick={() => onStatus(expense, 'approved')}>Approve</Button>
                          <Button variant="danger" onClick={() => onStatus(expense, 'rejected')}>Reject</Button>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No expenses" description="Submit an expense with balanced program and grant allocations." />
      )}
    </Card>
  )
}

function OutcomePanel({ grants }: { grants: Grant[] }) {
  const commitments: OutcomeCommitment[] = grants.flatMap((grant, index) => [
    {
      id: `outcome-households-${grant.id}`,
      grantId: grant.id,
      metric: 'Unique households served',
      target: 500,
      actual: 310 + index * 25,
      periodStartsOn: grant.startsOn,
      periodEndsOn: grant.endsOn,
      narrative: 'Distinct household aliases served during the award period.',
    },
    {
      id: `outcome-pounds-${grant.id}`,
      grantId: grant.id,
      metric: 'Pounds distributed',
      target: 25000,
      actual: 18200 + index * 1000,
      periodStartsOn: grant.startsOn,
      periodEndsOn: grant.endsOn,
      narrative: 'Traceable pounds on completed distribution records.',
    },
  ])
  return (
    <Card>
      <CardHeader
        title="Grant outcome commitments"
        description="Targets remain linked to award periods and documented metric definitions"
      />
      <div className="outcome-grid">
        {commitments.map((commitment) => {
          const progress = outcomeProgress(commitment)
          return (
            <article key={commitment.id}>
              <div>
                <Badge tone={progress.state === 'met' ? 'success' : progress.state === 'on-track' ? 'info' : 'warning'}>
                  {progress.state}
                </Badge>
                <h3>{commitment.metric}</h3>
                <p>{commitment.narrative}</p>
              </div>
              <Progress value={commitment.actual} max={commitment.target} label={`${commitment.actual} of ${commitment.target}`} />
            </article>
          )
        })}
      </div>
    </Card>
  )
}

function IncidentPanel({
  incidents,
  actions,
  onAdd,
  onTransition,
  onAction,
}: {
  incidents: SafetyIncident[]
  actions: CorrectiveAction[]
  onAdd(): void
  onTransition(incident: SafetyIncident, status: SafetyIncident['status']): void
  onAction(incidentId: string): void
}) {
  return (
    <Card>
      <CardHeader
        title="Safety incident center"
        description="Near misses and serious incidents remain open through corrective follow-through"
        action={<Button onClick={onAdd}>Report incident</Button>}
      />
      {incidents.length ? (
        <div className="incident-list">
          {incidents.map((incident) => {
            const related = actions.filter((action) => action.incidentId === incident.id)
            const validation = validateIncident(incident)
            const closure = canCloseIncident(incident, related)
            return (
              <article key={incident.id}>
                <span className={`incident-severity ${incident.severity}`}><HardHat /></span>
                <div>
                  <div className="incident-title">
                    <strong>{incident.reference}</strong>
                    <Badge tone={incident.severity === 'critical' || incident.severity === 'serious' ? 'danger' : 'warning'}>{incident.severity}</Badge>
                    <Badge>{incident.status}</Badge>
                  </div>
                  <p>{incident.description}</p>
                  <small>{formatDate(incident.occurredAt, true)} · {incident.category} · {related.length} corrective action(s)</small>
                  {validation.length > 0 && <InlineAlert tone="danger">{validation[0].message}</InlineAlert>}
                </div>
                <div className="incident-actions">
                  {!related.length && <Button variant="secondary" onClick={() => onAction(incident.id)}>Add corrective action</Button>}
                  {incident.status === 'reported' && <Button variant="secondary" onClick={() => onTransition(incident, 'triaged')}>Triage</Button>}
                  {incident.status === 'triaged' && <Button variant="secondary" onClick={() => onTransition(incident, 'investigating')}>Investigate</Button>}
                  {incident.status === 'investigating' && <Button variant="secondary" onClick={() => onTransition(incident, 'corrective-action')}>Corrective action</Button>}
                  {incident.status === 'corrective-action' && <Button variant="secondary" disabled={!closure.allowed} onClick={() => onTransition(incident, 'closed')}>Close</Button>}
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <EmptyState title="No safety incidents" description="Report near misses as well as injuries, food-safety, privacy, vehicle, and equipment events." />
      )}
    </Card>
  )
}

function SanitationPanel({
  inspections,
  onSave,
}: {
  inspections: ReturnType<typeof useAdvanced>['state']['inspections']
  onSave(responses: Array<{ itemId: string; passed: boolean; note: string }>): void
}) {
  const [responses, setResponses] = useState<Record<string, boolean>>({})
  return (
    <div className="dashboard-grid">
      <Card>
        <CardHeader
          title="Sanitation inspection"
          description="Any missing or failed required item produces a failed result"
        />
        <div className="sanitation-list">
          {sanitationChecklist.map((item) => (
            <label key={item.id}>
              <input
                type="checkbox"
                checked={responses[item.id] ?? false}
                onChange={(event) => setResponses({ ...responses, [item.id]: event.target.checked })}
              />
              <span>
                <strong>{item.label}</strong>
                <small>{item.frequency} · {item.required ? 'required' : 'optional'}</small>
              </span>
            </label>
          ))}
        </div>
        <div className="dialog-actions">
          <Button
            onClick={() => onSave(sanitationChecklist.map((item) => ({
              itemId: item.id,
              passed: responses[item.id] ?? false,
              note: '',
            })))}
          >
            Record inspection
          </Button>
        </div>
      </Card>
      <Card>
        <CardHeader title="Inspection history" description="Newest local inspection first" />
        <div className="hours-list">
          {inspections.map((inspection) => (
            <div key={inspection.id}>
              <span className="avatar small"><ClipboardCheck /></span>
              <div>
                <strong>{inspection.locationId}</strong>
                <span>{formatDate(inspection.inspectedAt, true)} · {inspection.inspector}</span>
              </div>
              <Badge tone={inspection.result === 'pass' ? 'success' : inspection.result === 'conditional' ? 'warning' : 'danger'}>
                {inspection.result}
              </Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}

function TemperaturePanel({
  logs,
  locations,
  onAdd,
}: {
  logs: TemperatureLog[]
  locations: ReturnType<typeof useAdvanced>['state']['locations']
  onAdd(value: TemperatureLog): void
}) {
  const [locationId, setLocationId] = useState(locations.find((location) => location.temperatureMinimum !== undefined)?.id ?? '')
  const [celsius, setCelsius] = useState(3)
  const [correctiveAction, setCorrectiveAction] = useState('')
  const location = locations.find((entry) => entry.id === locationId)
  const draft: TemperatureLog = {
    id: `temperature-${locationId}-${todayISO()}`,
    locationId,
    recordedAt: `${todayISO()}T12:00:00Z`,
    celsius,
    minimum: location?.temperatureMinimum ?? 0,
    maximum: location?.temperatureMaximum ?? 5,
    recordedBy: 'Local operator',
    correctiveAction,
  }
  const exception = temperatureException(draft)
  const compliance = temperatureCompliance(logs, todayISO(), todayISO())
  return (
    <div className="dashboard-grid">
      <Card>
        <CardHeader title="Record storage temperature" description="Exceptions require corrective action before saving" />
        <div className="ops-form-body">
          <Field label="Controlled location"><select value={locationId} onChange={(event) => setLocationId(event.target.value)}>{locations.filter((entry) => entry.temperatureMinimum !== undefined).map((entry) => <option key={entry.id} value={entry.id}>{entry.name} · {entry.temperatureMinimum} to {entry.temperatureMaximum}°C</option>)}</select></Field>
          <Field label="Measured °C"><input type="number" step="0.1" value={celsius} onChange={(event) => setCelsius(Number(event.target.value))} /></Field>
          {exception.exception && <Field label="Corrective action"><textarea rows={3} value={correctiveAction} onChange={(event) => setCorrectiveAction(event.target.value)} /></Field>}
          <InlineAlert tone={!exception.exception ? 'success' : correctiveAction.trim().length >= 5 ? 'warning' : 'danger'}>{exception.message}</InlineAlert>
          <Button disabled={!locationId || (exception.exception && correctiveAction.trim().length < 5)} onClick={() => onAdd(draft)}>Save reading</Button>
        </div>
      </Card>
      <Card>
        <CardHeader title="Today's compliance" description="In-range readings divided by total readings" />
        <div className="impact-grid">
          <div><strong>{compliance.readings}</strong><span>Readings</span></div>
          <div><strong>{compliance.exceptions}</strong><span>Exceptions</span></div>
          <div><strong>{compliance.unresolved}</strong><span>Unresolved</span></div>
          <div><strong>{compliance.compliancePercent}%</strong><span>Compliance</span></div>
        </div>
        <div className="hours-list">
          {logs.slice(0, 8).map((log) => (
            <div key={log.id}>
              <span className="avatar small"><Thermometer /></span>
              <div><strong>{log.celsius}°C · {locations.find((entry) => entry.id === log.locationId)?.name}</strong><span>{formatDate(log.recordedAt, true)}</span></div>
              <Badge tone={temperatureException(log).exception ? 'danger' : 'success'}>{temperatureException(log).exception ? 'exception' : 'in range'}</Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}

function ApplicationDialog({ open, onClose, onSave }: { open: boolean; onClose(): void; onSave(value: VolunteerApplication): void }) {
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [interest, setInterest] = useState('inventory')
  const [screeningRequired, setScreeningRequired] = useState(false)
  const [draftId] = useState(() => Date.now().toString(36))
  const application: VolunteerApplication = { id: `application-${draftId}`, displayName, email, phone: '(555) 010-0900', status: 'application', availability: ['weekday morning'], interests: [interest], accessibilityNeeds: [], emergencyContactRecorded: false, backgroundCheckRequired: screeningRequired, backgroundCheckState: screeningRequired ? 'pending' : 'not-required', appliedOn: todayISO(), notes: '' }
  const issues = validateVolunteerApplication(application)
  return (
    <Dialog open={open} onClose={onClose} title="Add volunteer applicant" description="Use a display name and fictional-safe reserved-domain contact.">
      <form onSubmit={(event) => { event.preventDefault(); if (!issues.length) onSave(application) }}>
        <Field label="Display name"><input required value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Jordan P." /></Field>
        <Field label="Fictional email"><input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="jordan@volunteer.example" /></Field>
        <Field label="Primary interest"><select value={interest} onChange={(event) => setInterest(event.target.value)}><option>inventory</option><option>distribution</option><option>driver</option><option>intake</option></select></Field>
        <label className="check"><input type="checkbox" checked={screeningRequired} onChange={(event) => setScreeningRequired(event.target.checked)} /> Role requires background screening</label>
        {issues.length > 0 && displayName && <InlineAlert tone="danger">{issues[0].message}</InlineAlert>}
        <div className="dialog-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" disabled={issues.length > 0}>Add applicant</Button></div>
      </form>
    </Dialog>
  )
}

function SkillDialog({ open, onClose, volunteerId, onSave }: { open: boolean; onClose(): void; volunteerId: string; onSave(value: VolunteerSkill): void }) {
  const [skill, setSkill] = useState('inventory')
  const [proficiency, setProficiency] = useState<VolunteerSkill['proficiency']>('independent')
  const [draftId] = useState(() => Date.now().toString(36))
  const value: VolunteerSkill = { id: `skill-${draftId}`, volunteerId, skill, proficiency, verifiedOn: todayISO(), verifiedBy: 'Local trainer' }
  return (
    <Dialog open={open} onClose={onClose} title="Verify volunteer skill" description="A trainer verifies current independent ability.">
      <form onSubmit={(event) => { event.preventDefault(); onSave(value) }}>
        <Field label="Skill"><select value={skill} onChange={(event) => setSkill(event.target.value)}><option>inventory</option><option>distribution</option><option>driver</option><option>intake</option><option>food safety</option></select></Field>
        <Field label="Proficiency"><select value={proficiency} onChange={(event) => setProficiency(event.target.value as VolunteerSkill['proficiency'])}><option value="learning">Learning</option><option value="independent">Independent</option><option value="trainer">Trainer</option></select></Field>
        <div className="dialog-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" disabled={!volunteerId}>Record skill</Button></div>
      </form>
    </Dialog>
  )
}

function IncidentDialog({ open, onClose, locationId, onSave }: { open: boolean; onClose(): void; locationId: string; onSave(value: SafetyIncident): void }) {
  const [severity, setSeverity] = useState<SafetyIncident['severity']>('near-miss')
  const [category, setCategory] = useState<SafetyIncident['category']>('near-miss')
  const [description, setDescription] = useState('')
  const [immediateActions, setImmediateActions] = useState('')
  const [draftId] = useState(() => Date.now().toString())
  const incident: SafetyIncident = { id: `incident-${draftId}`, reference: `INC-${todayISO().slice(0, 4)}-${draftId.slice(-4)}`, occurredAt: `${todayISO()}T12:00:00Z`, reportedAt: `${todayISO()}T12:05:00Z`, locationId, severity, status: 'reported', category, reporterAlias: 'Local operator', description, immediateActions, peopleAffectedCount: 0, lotIds: [], confidential: category === 'privacy', supervisorNotifiedAt: ['serious', 'critical'].includes(severity) ? `${todayISO()}T12:10:00Z` : undefined }
  const issues = validateIncident(incident)
  return (
    <Dialog open={open} onClose={onClose} title="Report safety incident" description="Report near misses promptly and avoid unnecessary personal detail.">
      <form onSubmit={(event) => { event.preventDefault(); if (!issues.length) onSave(incident) }}>
        <div className="form-grid"><Field label="Severity"><select value={severity} onChange={(event) => setSeverity(event.target.value as SafetyIncident['severity'])}>{['near-miss', 'minor', 'moderate', 'serious', 'critical'].map((value) => <option key={value}>{value}</option>)}</select></Field><Field label="Category"><select value={category} onChange={(event) => setCategory(event.target.value as SafetyIncident['category'])}>{['injury', 'food-safety', 'vehicle', 'security', 'privacy', 'equipment', 'near-miss'].map((value) => <option key={value}>{value}</option>)}</select></Field></div>
        <Field label="What happened"><textarea rows={4} value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
        <Field label="Immediate actions"><textarea rows={3} value={immediateActions} onChange={(event) => setImmediateActions(event.target.value)} /></Field>
        {issues.length > 0 && description && <InlineAlert tone="danger">{issues[0].message}</InlineAlert>}
        <div className="dialog-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" disabled={issues.length > 0}>Submit incident</Button></div>
      </form>
    </Dialog>
  )
}

function ExpenseDialog({ open, onClose, grants, budgets, onSave }: { open: boolean; onClose(): void; grants: Grant[]; budgets: ProgramBudget[]; onSave(value: Expense): void }) {
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState(0)
  const [category, setCategory] = useState<Expense['category']>('food')
  const [grantId, setGrantId] = useState(grants[0]?.id ?? '')
  const [programId, setProgramId] = useState(grants[0]?.programIds[0] ?? 'general-pantry')
  const [draftId] = useState(() => Date.now().toString(36))
  const expense: Expense = { id: `expense-${draftId}`, occurredOn: todayISO(), vendorAlias: 'Fictional vendor', description, category, amount, allocations: [{ grantId, programId, amount }], receiptReference: `LOCAL-${draftId}`, status: 'submitted', submittedBy: 'Local operator' }
  const issues = validateExpense(expense, grants, budgets)
  return (
    <Dialog open={open} onClose={onClose} title="Submit restricted expense" description="Allocation must equal total and comply with grant program/category restrictions.">
      <form onSubmit={(event) => { event.preventDefault(); if (!issues.length) onSave(expense) }}>
        <Field label="Description"><input required value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
        <div className="form-grid"><Field label="Amount"><input type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(Number(event.target.value))} /></Field><Field label="Category"><select value={category} onChange={(event) => setCategory(event.target.value as Expense['category'])}>{['food', 'transportation', 'personnel', 'facility', 'equipment', 'outreach', 'technology', 'other'].map((value) => <option key={value}>{value}</option>)}</select></Field><Field label="Grant"><select value={grantId} onChange={(event) => { setGrantId(event.target.value); setProgramId(grants.find((grant) => grant.id === event.target.value)?.programIds[0] ?? '') }}>{grants.filter((grant) => grant.status === 'active').map((grant) => <option key={grant.id} value={grant.id}>{grant.name}</option>)}</select></Field><Field label="Program"><input value={programId} readOnly /></Field></div>
        {issues.length > 0 && description && <InlineAlert tone="danger">{issues[0].message}</InlineAlert>}
        <div className="dialog-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" disabled={issues.length > 0}>Submit for approval</Button></div>
      </form>
    </Dialog>
  )
}
