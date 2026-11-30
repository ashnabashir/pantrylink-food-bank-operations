import { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CalendarClock,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock3,
  Download,
  Edit3,
  ListFilter,
  Plus,
  RotateCcw,
  Search,
  UserPlus,
  UsersRound,
  X,
} from 'lucide-react'
import { Badge, Button, Card, CardHeader, Dialog, EmptyState, Field, formatDate, InlineAlert, PageHeader, Progress, Stat } from '../components/ui'
import { usePantry } from '../data/PantryContext'
import {
  addDays,
  buildShiftRosterCsv,
  buildStaffingReadinessCsv,
  dayGroups,
  filterShifts,
  recommendVolunteers,
  shiftCoverage,
  shiftPhase,
  shiftStaffingReadiness,
  summarizeStaffingReadiness,
  shiftSummary,
  shiftTimeRange,
  shiftWaitlistPosition,
  shiftWeekRange,
  shiftWeekStart,
  validateShiftDraft,
  type ShiftDraft,
  type ShiftPhase,
} from '../domain/shiftScheduling'
import { validateVolunteerAvailability } from '../domain/shiftScheduling'
import type { ID, Shift, VolunteerAvailability, VolunteerAvailabilityWindow } from '../domain/types'
import './ShiftSchedulingWorkspace.css'

type PhaseFilter = ShiftPhase | 'all'
type DialogMode = 'create' | 'edit' | 'roster' | null

const skillSuggestions = [
  'Food safety',
  'Cold-chain handling',
  'Inventory',
  'Forklift',
  'Driver',
  'Client service',
  'Bilingual',
  'Accessibility support',
  'Data entry',
  'Team lead',
]

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function localDateInput(date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

function initialShiftDraft(): ShiftDraft {
  const start = new Date()
  start.setDate(start.getDate() + 1)
  start.setHours(9, 0, 0, 0)
  const end = new Date(start)
  end.setHours(end.getHours() + 3)
  return {
    title: '',
    startsAt: localDateInput(start),
    endsAt: localDateInput(end),
    capacity: 4,
    requiredSkills: [],
    notes: '',
  }
}

function draftFromShift(shift: Shift): ShiftDraft {
  return {
    title: shift.title,
    startsAt: localDateInput(new Date(shift.startsAt)),
    endsAt: localDateInput(new Date(shift.endsAt)),
    capacity: shift.capacity,
    requiredSkills: [...shift.requiredSkills],
    notes: shift.notes,
  }
}

function toIsoDateTime(value: string): string {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return value
  return date.toISOString()
}

function phaseLabel(phase: ShiftPhase): string {
  return phase === 'in-progress' ? 'In progress' : phase
}

function phaseTone(phase: ShiftPhase): 'neutral' | 'success' | 'warning' | 'danger' | 'info' {
  if (phase === 'open') return 'info'
  if (phase === 'full' || phase === 'completed') return 'success'
  if (phase === 'in-progress') return 'warning'
  return 'neutral'
}

function displayShiftTime(value: string): string {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return 'Time unavailable'
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date)
}

function downloadCsv(content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `pantrylink-shifts-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function ShiftSchedulingWorkspace() {
  const { state, actions } = usePantry()
  const [dialog, setDialog] = useState<DialogMode>(null)
  const [selectedShiftId, setSelectedShiftId] = useState<ID | null>(null)
  const [draft, setDraft] = useState<ShiftDraft>(initialShiftDraft)
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [phase, setPhase] = useState<PhaseFilter>('all')
  const [volunteerFilter, setVolunteerFilter] = useState('')
  const [weekStart, setWeekStart] = useState(shiftWeekStart())
  const [showPast, setShowPast] = useState(false)
  const [selectedVolunteerId, setSelectedVolunteerId] = useState('')
  const [recurrenceWeeks, setRecurrenceWeeks] = useState<0 | 1 | 2>(0)
  const [seriesOccurrences, setSeriesOccurrences] = useState(4)
  const [availabilityOpen, setAvailabilityOpen] = useState(false)

  const selectedShift = state.shifts.find((shift) => shift.id === selectedShiftId)
  const summary = shiftSummary(state.shifts, state.volunteers)
  const week = shiftWeekRange(weekStart)
  const volunteersById = useMemo(
    () => new Map(state.volunteers.map((volunteer) => [volunteer.id, volunteer])),
    [state.volunteers],
  )
  const filteredShifts = useMemo(() => filterShifts(state.shifts, {
    query,
    phase,
    from: showPast ? undefined : week.from,
    through: week.through,
    volunteerId: volunteerFilter || undefined,
  }), [state.shifts, query, phase, week.from, week.through, volunteerFilter, showPast])
  const groupedShifts = useMemo(() => dayGroups(filteredShifts), [filteredShifts])

  function openCreate(): void {
    setDraft(initialShiftDraft())
    setRecurrenceWeeks(0)
    setSeriesOccurrences(4)
    setSelectedShiftId(null)
    setFormError('')
    setDialog('create')
  }

  function openEdit(shift: Shift): void {
    setDraft(draftFromShift(shift))
    setRecurrenceWeeks(0)
    setSelectedShiftId(shift.id)
    setFormError('')
    setDialog('edit')
  }

  function openRoster(shift: Shift): void {
    setSelectedShiftId(shift.id)
    setSelectedVolunteerId('')
    setFormError('')
    setDialog('roster')
  }

  function saveShift(event: React.FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    const submission = { ...draft, startsAt: toIsoDateTime(draft.startsAt), endsAt: toIsoDateTime(draft.endsAt) }
    const issues = validateShiftDraft(submission, { allowStarted: dialog === 'edit' })
    if (issues.length) {
      setFormError(issues[0].message)
      return
    }
    try {
      if (dialog === 'edit' && selectedShiftId) actions.updateShift(selectedShiftId, submission)
      else if (recurrenceWeeks) actions.addShiftSeries(submission, {
        intervalWeeks: recurrenceWeeks,
        occurrences: seriesOccurrences,
      })
      else actions.addShift(submission)
      setDialog(null)
      setNotice(dialog === 'edit'
        ? 'Shift details saved.'
        : recurrenceWeeks
          ? `${seriesOccurrences} recurring shifts added to the schedule.`
          : 'Shift added to the schedule.')
      setFormError('')
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Shift could not be saved.')
    }
  }

  function assignVolunteer(): void {
    if (!selectedShift || !selectedVolunteerId) {
      setFormError('Choose an active volunteer first.')
      return
    }
    try {
      actions.joinShift(selectedShift.id, selectedVolunteerId)
      const wasFull = selectedShift.volunteerIds.length >= selectedShift.capacity
      setNotice(wasFull
        ? `${volunteersById.get(selectedVolunteerId)?.displayName ?? 'Volunteer'} added to the waitlist.`
        : `${volunteersById.get(selectedVolunteerId)?.displayName ?? 'Volunteer'} added to the roster.`)
      setSelectedVolunteerId('')
      setFormError('')
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Volunteer could not be assigned.')
    }
  }

  function removeVolunteer(shift: Shift, volunteerId: ID): void {
    const name = volunteersById.get(volunteerId)?.displayName ?? 'This volunteer'
    if (!window.confirm(`Remove ${name} from this shift? An eligible waitlisted volunteer may be promoted.`)) return
    try {
      actions.withdrawFromShift(shift.id, volunteerId)
      setFormError('')
      setNotice(`${name} was removed. The waitlist was checked for an eligible replacement.`)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Volunteer could not be removed.')
    }
  }

  function cancelShift(shift: Shift): void {
    if (!window.confirm(`Cancel “${shift.title}” and release its roster?`)) return
    try {
      actions.cancelShift(shift.id)
      setDialog(null)
      setNotice('Shift cancelled; assigned and waitlisted volunteers were released.')
      setFormError('')
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Shift could not be cancelled.')
    }
  }

  function reopenShift(shift: Shift): void {
    try {
      actions.reopenShift(shift.id)
      setNotice('Shift reopened with an empty roster. Volunteers can be assigned again.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Shift could not be reopened.')
    }
  }

  function completeShift(shift: Shift): void {
    if (!window.confirm('Complete this shift? Only volunteers marked attended will receive pending hour entries.')) return
    try {
      actions.completeShift(shift.id)
      setNotice('Shift completed. Attendance-based hours were added for approval.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Shift could not be completed.')
    }
  }

  function recordAttendance(shift: Shift, volunteerId: ID, status: 'attended' | 'no-show'): void {
    try {
      actions.recordShiftAttendance(shift.id, volunteerId, status)
      setFormError('')
      setNotice(`Attendance marked ${status}. Hours are created only after shift completion and remain unapproved.`)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Attendance could not be saved.')
    }
  }

  function exportSchedule(): void {
    downloadCsv(buildShiftRosterCsv(filteredShifts, state.volunteers))
    setNotice('The visible schedule and roster were exported as CSV.')
  }

  function exportStaffingPlan(): void {
    downloadCsv(buildStaffingReadinessCsv(state.shifts, state.volunteers))
    setNotice('The staffing-readiness report was exported with current eligible candidates and uncovered seats.')
  }

  function shiftByDays(days: number): void {
    setWeekStart(addDays(weekStart, days * 7))
  }

  function setRequiredSkill(skill: string, enabled: boolean): void {
    setDraft((current) => ({
      ...current,
      requiredSkills: enabled
        ? [...new Set([...current.requiredSkills, skill])]
        : current.requiredSkills.filter((entry) => entry !== skill),
    }))
  }

  const activeVolunteers = state.volunteers.filter((volunteer) => volunteer.active)
  const skillOptions = [...new Set([
    ...skillSuggestions,
    ...state.volunteers.flatMap((volunteer) => volunteer.skills),
    ...state.shifts.flatMap((shift) => shift.requiredSkills),
  ])].toSorted((left, right) => left.localeCompare(right))
  const selectedShiftCoverage = selectedShift ? shiftCoverage(selectedShift, state.volunteers) : undefined
  const selectedShiftCandidates = selectedShift
    ? recommendVolunteers(
      { ...selectedShift, startsAt: selectedShift.startsAt, endsAt: selectedShift.endsAt },
      state.shifts,
      activeVolunteers,
      { excludeShiftId: selectedShift.id },
    )
    : []

  return (
    <div className="shift-planner">
      <PageHeader
        eyebrow="People power"
        title="Shift scheduling"
        description="Build a reliable volunteer roster, cover required skills, record attendance, and send verified hours to approval."
        actions={(
          <>
            <Button variant="secondary" onClick={() => setAvailabilityOpen(true)}><CalendarClock /> Volunteer availability</Button>
            <Button variant="secondary" onClick={exportSchedule}><Download /> Export roster</Button>
            <Button variant="secondary" onClick={exportStaffingPlan}><Download /> Export staffing plan</Button>
            <Button onClick={openCreate}><CalendarPlus /> Schedule a shift</Button>
          </>
        )}
      />

      {notice && <div className="shift-planner-notice"><InlineAlert tone="success">{notice}</InlineAlert><Button variant="ghost" aria-label="Dismiss message" onClick={() => setNotice('')}><X /></Button></div>}

      <section className="stats-grid compact shift-planner-stats" aria-label="Shift schedule summary">
        <Stat label="Upcoming shifts" value={summary.upcoming} note="Open or fully staffed" icon={<CalendarDays />} />
        <Stat label="Open seats" value={summary.openSeats} note="Capacity still available" icon={<UserPlus />} />
        <Stat label="Waitlisted" value={summary.waiting} note="Volunteers waiting for a seat" icon={<UsersRound />} />
        <Stat label="Skill gaps" value={summary.skillGaps} note="Requirements not yet represented" icon={<CircleAlert />} />
      </section>

      <div className="shift-planner-toolbar">
        <div className="shift-week-control" aria-label="Schedule week">
          <Button variant="secondary" aria-label="Previous week" onClick={() => shiftByDays(-1)}><ChevronLeft /></Button>
          <div><strong>{formatDate(week.from)} – {formatDate(week.through)}</strong><small>{summary.hoursThisWeek.toFixed(1)} scheduled volunteer hours this week</small></div>
          <Button variant="secondary" aria-label="Next week" onClick={() => shiftByDays(1)}><ChevronRight /></Button>
          <Button variant="ghost" onClick={() => setWeekStart(shiftWeekStart())}>This week</Button>
        </div>
        <label className="shift-search">
          <Search aria-hidden="true" />
          <span className="sr-only">Search shifts</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search shifts, skills, volunteers…" />
        </label>
      </div>

      <div className="shift-filter-row">
        <div className="shift-phase-filters" role="group" aria-label="Filter shifts by status">
          {(['all', 'open', 'full', 'in-progress', 'completed', 'cancelled'] as const).map((value) => (
            <button key={value} type="button" className={phase === value ? 'active' : ''} aria-pressed={phase === value} onClick={() => setPhase(value)}>
              {value === 'all' ? 'All shifts' : phaseLabel(value)}
            </button>
          ))}
        </div>
        <div className="shift-filter-controls">
          <label className="shift-volunteer-filter">
            <ListFilter aria-hidden="true" />
            <span className="sr-only">Filter by volunteer</span>
            <select value={volunteerFilter} onChange={(event) => setVolunteerFilter(event.target.value)}>
              <option value="">All volunteers</option>
              {state.volunteers.map((volunteer) => <option value={volunteer.id} key={volunteer.id}>{volunteer.displayName}</option>)}
            </select>
          </label>
          <label className="shift-checkbox-filter"><input type="checkbox" checked={showPast} onChange={(event) => setShowPast(event.target.checked)} /> Include earlier shifts</label>
        </div>
      </div>

      <ShiftCoverageInsights
        shifts={state.shifts}
        volunteers={state.volunteers}
        onManageRoster={(shiftId) => {
          const shift = state.shifts.find((entry) => entry.id === shiftId)
          if (shift) openRoster(shift)
        }}
      />

      <section className="shift-calendar" aria-label="Volunteer shifts">
        {groupedShifts.length === 0 ? (
          <Card><EmptyState
            title={query || phase !== 'all' ? 'No shifts match these filters' : 'No shifts scheduled this week'}
            description={query || phase !== 'all'
              ? 'Try another week, search term, or status filter.'
              : 'Schedule the first shift to start building a skills-aware volunteer roster.'}
            action={query || phase !== 'all'
              ? <Button variant="secondary" onClick={() => { setQuery(''); setPhase('all'); setShowPast(false); setVolunteerFilter('') }}><RotateCcw /> Clear filters</Button>
              : <Button onClick={openCreate}><Plus /> Schedule a shift</Button>}
          /></Card>
        ) : groupedShifts.map((group) => (
          <div className="shift-day-group" key={group.date}>
            <div className="shift-day-heading">
              <span className="shift-day-date">{new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(`${group.date}T12:00:00`))}</span>
              <span>{group.shifts.length} {group.shifts.length === 1 ? 'shift' : 'shifts'}</span>
            </div>
            <div className="shift-day-list">
              {group.shifts.map((shift) => (
                <ShiftCard
                  key={shift.id}
                  shift={shift}
                  volunteers={state.volunteers}
                  hours={state.hours}
                  onEdit={() => openEdit(shift)}
                  onRoster={() => openRoster(shift)}
                  onCancel={() => cancelShift(shift)}
                  onReopen={() => reopenShift(shift)}
                  onComplete={() => completeShift(shift)}
                  onAttendance={(volunteerId, status) => recordAttendance(shift, volunteerId, status)}
                />
              ))}
            </div>
          </div>
        ))}
      </section>

      <Dialog
        open={dialog === 'create' || dialog === 'edit'}
        onClose={() => setDialog(null)}
        title={dialog === 'edit' ? 'Edit shift' : 'Schedule a volunteer shift'}
        description="Set the time, capacity, and skills that determine who can join the roster."
      >
        <form className="shift-form" onSubmit={saveShift}>
          {formError && <InlineAlert tone="danger">{formError}</InlineAlert>}
          <Field label="Shift title *"><input required maxLength={100} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="e.g. Produce receiving and sorting" /></Field>
          <div className="form-grid">
            <Field label="Starts *"><input required type="datetime-local" value={draft.startsAt} onChange={(event) => setDraft({ ...draft, startsAt: event.target.value })} /></Field>
            <Field label="Ends *"><input required type="datetime-local" value={draft.endsAt} onChange={(event) => setDraft({ ...draft, endsAt: event.target.value })} /></Field>
            <Field label="Volunteer capacity *" hint="Whole number from 1 to 100.">
              <input required type="number" min="1" max="100" step="1" value={draft.capacity} onChange={(event) => setDraft({ ...draft, capacity: Number(event.target.value) })} />
            </Field>
          </div>
          {dialog === 'create' && (
            <div className="shift-series-fields">
              <Field label="Repeat schedule">
                <select
                  value={recurrenceWeeks}
                  onChange={(event) => {
                    const value = Number(event.target.value)
                    if (value === 0 || value === 1 || value === 2) setRecurrenceWeeks(value)
                  }}
                >
                  <option value={0}>One-time shift</option>
                  <option value={1}>Every week</option>
                  <option value={2}>Every other week</option>
                </select>
              </Field>
              {recurrenceWeeks > 0 && (
                <Field label="Number of shifts" hint="Create between 2 and 12 occurrences.">
                  <input
                    type="number"
                    min="2"
                    max="12"
                    step="1"
                    value={seriesOccurrences}
                    onChange={(event) => setSeriesOccurrences(Number(event.target.value))}
                  />
                </Field>
              )}
              {recurrenceWeeks > 0 && (
                <p className="shift-series-hint">
                  Creates {seriesOccurrences} separate shifts, {recurrenceWeeks === 1 ? 'one week' : 'two weeks'} apart.
                  Each occurrence has its own roster and attendance record.
                </p>
              )}
            </div>
          )}
          <fieldset className="shift-skill-picker">
            <legend>Required skills</legend>
            <p>Select only skills needed to safely complete the shift.</p>
            <div>{skillOptions.map((skill) => (
              <label key={skill}>
                <input type="checkbox" checked={draft.requiredSkills.includes(skill)} onChange={(event) => setRequiredSkill(skill, event.target.checked)} />
                <span>{skill}</span>
              </label>
            ))}</div>
          </fieldset>
          <Field label="Shift notes" hint="Avoid entering confidential household or volunteer information.">
            <textarea maxLength={600} rows={3} value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} />
          </Field>
          <div className="dialog-actions">
            <Button type="button" variant="secondary" onClick={() => setDialog(null)}>Cancel</Button>
            <Button type="submit"><Check /> {dialog === 'edit' ? 'Save changes' : recurrenceWeeks ? `Add ${seriesOccurrences} shifts` : 'Add shift'}</Button>
          </div>
        </form>
      </Dialog>

      {availabilityOpen && (
        <VolunteerAvailabilityDialog
          volunteers={state.volunteers}
          onClose={() => setAvailabilityOpen(false)}
          onSave={(volunteerId, availability) => {
            try {
              actions.updateVolunteerAvailability(volunteerId, availability)
              setAvailabilityOpen(false)
              setNotice('Volunteer availability saved. Scheduling suggestions now use these windows and date exceptions.')
              return undefined
            } catch (error) {
              return error instanceof Error ? error.message : 'Availability could not be saved.'
            }
          }}
        />
      )}

      <Dialog
        open={dialog === 'roster' && Boolean(selectedShift)}
        onClose={() => { setDialog(null); setFormError('') }}
        title={selectedShift?.title ?? 'Manage roster'}
        description={selectedShift ? `${formatDate(selectedShift.startsAt, true)} – ${displayShiftTime(selectedShift.endsAt)}` : undefined}
      >
        {selectedShift && (
          <div className="shift-roster-dialog">
            {formError && <InlineAlert tone="danger">{formError}</InlineAlert>}
            {selectedShiftCoverage && <div className="shift-roster-progress"><Progress value={selectedShiftCoverage.assigned} max={selectedShiftCoverage.capacity} label="Assigned seats" /><p>{selectedShiftCoverage.openSeats ? `${selectedShiftCoverage.openSeats} open seat${selectedShiftCoverage.openSeats === 1 ? '' : 's'}` : 'At capacity; eligible volunteers can join the waitlist.'}</p></div>}
            <div className="shift-roster-assignment">
              <Field label="Add volunteer">
                <select value={selectedVolunteerId} onChange={(event) => setSelectedVolunteerId(event.target.value)}>
                  <option value="">Select a volunteer</option>
                  {selectedShiftCandidates.map((fit) => {
                    const volunteer = volunteersById.get(fit.volunteerId)
                    if (!volunteer) return null
                    return <option key={volunteer.id} value={volunteer.id} disabled={!fit.eligible}>{volunteer.displayName}{fit.eligible ? '' : ` — ${fit.reasons[0]}`}</option>
                  })}
                </select>
              </Field>
              <Button onClick={assignVolunteer} disabled={!selectedVolunteerId}><UserPlus /> Add to roster</Button>
            </div>
            {selectedVolunteerId && (() => {
              const selectedFit = selectedShiftCandidates.find((fit) => fit.volunteerId === selectedVolunteerId)
              return selectedFit?.eligible
                ? <InlineAlert tone="success">Meets required skills and has no overlapping assigned shift.</InlineAlert>
                : <InlineAlert tone="warning">{selectedFit?.reasons.join(' ') ?? 'Volunteer is not eligible.'}</InlineAlert>
            })()}
            <RosterList shift={selectedShift} volunteers={volunteersById} onRemove={(id) => removeVolunteer(selectedShift, id)} />
            {selectedShift.waitlistVolunteerIds?.length ? (
              <div className="shift-waitlist-note"><Clock3 /><span>Waitlist order is preserved. When a seat opens, the first currently eligible volunteer is promoted automatically.</span></div>
            ) : null}
          </div>
        )}
      </Dialog>
    </div>
  )
}

function VolunteerAvailabilityDialog({ volunteers, onClose, onSave }: {
  volunteers: ReturnType<typeof usePantry>['state']['volunteers']
  onClose(): void
  onSave(volunteerId: ID, availability: VolunteerAvailability): string | undefined
}) {
  const [volunteerId, setVolunteerId] = useState(volunteers[0]?.id ?? '')
  const volunteer = volunteers.find((entry) => entry.id === volunteerId)
  const [mode, setMode] = useState<VolunteerAvailability['mode']>(volunteer?.availability?.mode ?? 'weekly')
  const [windows, setWindows] = useState<VolunteerAvailabilityWindow[]>(volunteer?.availability?.weeklyWindows ?? [])
  const [unavailableDatesText, setUnavailableDatesText] = useState(volunteer?.availability?.unavailableDates.join(', ') ?? '')
  const [error, setError] = useState('')

  function selectVolunteer(id: string): void {
    const selected = volunteers.find((entry) => entry.id === id)
    const availability = selected?.availability
    setVolunteerId(id)
    setMode(availability?.mode ?? 'weekly')
    setWindows(availability?.weeklyWindows ?? [])
    setUnavailableDatesText(availability?.unavailableDates.join(', ') ?? '')
    setError('')
  }

  function toggleWeekday(weekday: number, enabled: boolean): void {
    setWindows((current) => enabled
      ? [...current, { weekday, startsAt: '09:00', endsAt: '17:00' }].toSorted((left, right) => left.weekday - right.weekday)
      : current.filter((window) => window.weekday !== weekday))
  }

  function updateWindow(weekday: number, patch: Partial<VolunteerAvailabilityWindow>): void {
    setWindows((current) => current.map((window) => window.weekday === weekday ? { ...window, ...patch } : window))
  }

  function save(event: React.FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    if (!volunteerId) {
      setError('Select a volunteer before saving availability.')
      return
    }
    const availability: VolunteerAvailability = {
      mode,
      weeklyWindows: windows,
      unavailableDates: [...new Set(unavailableDatesText.split(',').map((date) => date.trim()).filter(Boolean))],
    }
    const issues = validateVolunteerAvailability(availability)
    if (issues.length) {
      setError(issues[0].message)
      return
    }
    const saveError = onSave(volunteerId, availability)
    if (saveError) setError(saveError)
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Volunteer availability"
      description="Weekly windows and date exceptions are used when suggesting roster candidates and promoting waitlisted volunteers."
    >
      <form className="shift-form" onSubmit={save}>
        {error && <InlineAlert tone="danger">{error}</InlineAlert>}
        {!volunteers.length ? (
          <EmptyState title="No volunteers to update" description="Add a volunteer before configuring availability." />
        ) : (
          <>
            <Field label="Volunteer">
              <select value={volunteerId} onChange={(event) => selectVolunteer(event.target.value)}>
                {volunteers.map((entry) => <option value={entry.id} key={entry.id}>{entry.displayName}</option>)}
              </select>
            </Field>
            <Field label="Availability rule">
              <select value={mode} onChange={(event) => {
                if (event.target.value === 'weekly' || event.target.value === 'unrestricted') setMode(event.target.value)
              }}>
                <option value="weekly">Use weekly availability windows</option>
                <option value="unrestricted">Available any day and time</option>
              </select>
            </Field>
            {mode === 'weekly' && (
              <fieldset className="shift-availability-picker">
                <legend>Weekly windows</legend>
                <p>Each selected window must cover the full shift duration.</p>
                {weekdays.map((label, weekday) => {
                  const window = windows.find((entry) => entry.weekday === weekday)
                  return (
                    <div className="shift-availability-day" key={label}>
                      <label><input type="checkbox" checked={Boolean(window)} onChange={(event) => toggleWeekday(weekday, event.target.checked)} /> {label}</label>
                      {window && (
                        <>
                          <input aria-label={`${label} available from`} type="time" value={window.startsAt} onChange={(event) => updateWindow(weekday, { startsAt: event.target.value })} />
                          <span>to</span>
                          <input aria-label={`${label} available until`} type="time" value={window.endsAt} onChange={(event) => updateWindow(weekday, { endsAt: event.target.value })} />
                        </>
                      )}
                    </div>
                  )
                })}
              </fieldset>
            )}
            <Field label="Unavailable dates" hint="Optional comma-separated dates in YYYY-MM-DD format; these override weekly availability.">
              <input value={unavailableDatesText} onChange={(event) => setUnavailableDatesText(event.target.value)} placeholder="2026-12-24, 2026-12-31" />
            </Field>
            <div className="dialog-actions">
              <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
              <Button type="submit"><Check /> Save availability</Button>
            </div>
          </>
        )}
      </form>
    </Dialog>
  )
}

function ShiftCoverageInsights({ shifts, volunteers, onManageRoster }: {
  shifts: Shift[]
  volunteers: ReturnType<typeof usePantry>['state']['volunteers']
  onManageRoster(shiftId: ID): void
}) {
  const requirements = useMemo(() => {
    const counts = new Map<string, { label: string; required: number; covered: number }>()
    for (const shift of shifts.filter((entry) => ['open', 'full', 'in-progress'].includes(shiftPhase(entry)))) {
      const covered = new Set(shift.volunteerIds.flatMap((id) => volunteers.find((person) => person.id === id)?.skills.map((skill) => skill.toLocaleLowerCase()) ?? []))
      for (const requirement of shift.requiredSkills) {
        const key = requirement.toLocaleLowerCase()
        const existing = counts.get(key) ?? { label: requirement, required: 0, covered: 0 }
        existing.required += 1
        if (covered.has(key)) existing.covered += 1
        counts.set(key, existing)
      }
    }
    return [...counts.values()]
      .map((entry) => ({ ...entry, gap: entry.required - entry.covered }))
      .toSorted((left, right) => right.gap - left.gap || left.label.localeCompare(right.label))
  }, [shifts, volunteers])
  const active = shifts.filter((shift) => ['open', 'full', 'in-progress'].includes(shiftPhase(shift)))
  const matchedShifts = active.filter((shift) => shiftCoverage(shift, volunteers).missingSkills.length === 0).length
  const staffingReadiness = shiftStaffingReadiness(shifts, volunteers)
  const staffingSummary = summarizeStaffingReadiness(staffingReadiness)
  const averageCoverage = active.length
    ? Math.round(active.reduce((sum, shift) => sum + shiftCoverage(shift, volunteers).coveragePercent, 0) / active.length)
    : 0

  return (
    <Card className="shift-insights">
      <CardHeader title="Coverage and skill readiness" description="Spot staffing gaps before the pantry opens." />
      <div className="shift-insight-body">
        <div className="shift-insight-meter">
          <div className="shift-ring" style={{ '--coverage': `${averageCoverage}%` } as React.CSSProperties}><strong>{averageCoverage}%</strong><span>average seats filled</span></div>
          <div className="shift-insight-metrics">
            <span><strong>{matchedShifts}</strong> shifts with every required skill</span>
            <span><strong>{active.length - matchedShifts}</strong> shifts needing skill coverage</span>
          </div>
        </div>
        <div className="shift-skill-gap-list">
          <strong>Skill coverage</strong>
          {requirements.length ? requirements.slice(0, 6).map((entry) => (
            <div key={entry.label}>
              <span>{entry.label}</span>
              <span className={entry.gap ? 'gap-count' : 'covered-count'}>{entry.covered}/{entry.required}{entry.gap ? ` · ${entry.gap} gap` : ' · covered'}</span>
            </div>
          )) : <p>No active shift skill requirements. Add skills when scheduling a shift.</p>}
        </div>
        <div className="shift-staffing-readiness">
          <strong>Eligible candidates</strong>
          <p>Recommendations respect skill, availability, existing rosters, and time conflicts.</p>
          <div className="shift-readiness-summary">
            <span>{staffingSummary.eligibleAssignments} seats can be filled from the current pool</span>
            <span>{staffingSummary.seatsWithoutCandidates} seats need additional recruitment</span>
          </div>
          {staffingReadiness.length ? staffingReadiness.slice(0, 5).map((entry) => (
            <div className="shift-readiness-row" key={entry.shiftId}>
              <div>
                <strong>{entry.title}</strong>
                <span>{formatDate(entry.startsAt, true)} · {entry.openSeats} open · {entry.eligibleCandidateIds.length} eligible</span>
                {entry.missingSkills.length > 0 && <span className="shift-readiness-gap">Needs: {entry.missingSkills.join(', ')}</span>}
              </div>
              <Button variant="ghost" aria-label={`Manage roster for ${entry.title}`} onClick={() => onManageRoster(entry.shiftId)}>
                <UsersRound /> Assign
              </Button>
            </div>
          )) : <p>No upcoming shifts need staffing. New shifts will appear here with eligible candidates.</p>}
        </div>
      </div>
    </Card>
  )
}

function ShiftCard({ shift, volunteers, hours, onEdit, onRoster, onCancel, onReopen, onComplete, onAttendance }: {
  shift: Shift
  volunteers: ReturnType<typeof usePantry>['state']['volunteers']
  hours: ReturnType<typeof usePantry>['state']['hours']
  onEdit(): void
  onRoster(): void
  onCancel(): void
  onReopen(): void
  onComplete(): void
  onAttendance(volunteerId: ID, status: 'attended' | 'no-show'): void
}) {
  const [showRoster, setShowRoster] = useState(true)
  const [now] = useState(() => Date.now())
  const phase = shiftPhase(shift, now)
  const coverage = shiftCoverage(shift, volunteers, now)
  const volunteerById = new Map(volunteers.map((volunteer) => [volunteer.id, volunteer]))
  const start = new Date(shift.startsAt)
  const end = new Date(shift.endsAt)
  const canEdit = shift.status !== 'cancelled' && shift.status !== 'completed' && start.getTime() > now
  const canRecord = phase === 'in-progress' || (phase === 'completed' && shift.status !== 'completed')
  const hasLoggedHours = hours.some((entry) => entry.shiftId === shift.id)
  const dateAndTime = `${displayShiftTime(shift.startsAt)} – ${displayShiftTime(shift.endsAt)}`
  const hoursLength = shiftTimeRange(shift)

  return (
    <article className={`shift-card shift-card-${phase}`}>
      <div className="shift-card-time"><Clock3 /><strong>{dateAndTime}</strong><span>{hoursLength.toFixed(1)} hr</span></div>
      <div className="shift-card-main">
        <div className="shift-card-heading">
          <div>
            <span className="shift-card-eyebrow">{coverage.openSeats} open · {coverage.waiting} waiting</span>
            <h3>{shift.title}</h3>
            {shift.seriesOccurrence && shift.seriesLength && (
              <span className="shift-series-tag">Recurring series · {shift.seriesOccurrence} of {shift.seriesLength}</span>
            )}
          </div>
          <Badge tone={phaseTone(phase)}>{phaseLabel(phase)}</Badge>
        </div>
        {shift.notes && <p className="shift-card-notes">{shift.notes}</p>}
        <div className="shift-card-progress"><Progress value={coverage.assigned} max={coverage.capacity} label="Volunteer coverage" /></div>
        <div className="shift-card-skills">
          <span>Skills:</span>
          {shift.requiredSkills.length
            ? shift.requiredSkills.map((skill) => <Badge key={skill} tone={coverage.missingSkills.some((missing) => missing.toLocaleLowerCase() === skill.toLocaleLowerCase()) ? 'warning' : 'success'}>{skill}</Badge>)
            : <span className="shift-no-skills">No specific skills required</span>}
        </div>
        {coverage.missingSkills.length > 0 && <p className="shift-skill-warning"><CircleAlert /> Missing coverage: {coverage.missingSkills.join(', ')}</p>}
        {shift.waitlistVolunteerIds?.length ? (
          <p className="shift-waitlist-summary"><Clock3 /> {shift.waitlistVolunteerIds.length} waitlisted: {shift.waitlistVolunteerIds.map((id) => volunteerById.get(id)?.displayName ?? 'Unknown').join(', ')}</p>
        ) : null}
        <div className="shift-card-roster-toggle">
          <Button variant="ghost" onClick={() => setShowRoster((value) => !value)}>{showRoster ? <ArrowUp /> : <ArrowDown />} {showRoster ? 'Hide roster' : `Show roster (${coverage.assigned})`}</Button>
          {phase === 'completed' && shift.status !== 'completed' && <Button onClick={onComplete} disabled={hasLoggedHours}><Check /> Complete and submit hours</Button>}
          {shift.status === 'completed' && <Badge tone="success">{hasLoggedHours ? 'Hours sent for approval' : 'Completed'}</Badge>}
        </div>
        {showRoster && <div className="shift-attendance-list">
          {shift.volunteerIds.length ? shift.volunteerIds.map((volunteerId) => {
            const volunteer = volunteerById.get(volunteerId)
            const attendance = shift.attendance?.[volunteerId] ?? 'expected'
            return (
              <div key={volunteerId} className="shift-attendance-row">
                <span className="shift-volunteer-avatar">{volunteer?.displayName.slice(0, 2) ?? '?'}</span>
                <div className="shift-attendance-person"><strong>{volunteer?.displayName ?? 'Unknown volunteer'}</strong><span>{volunteer?.skills.join(' · ') || 'No skills listed'}</span></div>
                {canRecord ? (
                  <div className="shift-attendance-actions" aria-label={`Attendance for ${volunteer?.displayName ?? 'volunteer'}`}>
                    <Button variant={attendance === 'attended' ? 'primary' : 'secondary'} onClick={() => onAttendance(volunteerId, 'attended')} aria-pressed={attendance === 'attended'}><Check /> Attended</Button>
                    <Button variant={attendance === 'no-show' ? 'danger' : 'secondary'} onClick={() => onAttendance(volunteerId, 'no-show')} aria-pressed={attendance === 'no-show'}>No-show</Button>
                  </div>
                ) : <Badge tone={attendance === 'attended' ? 'success' : attendance === 'no-show' ? 'danger' : 'neutral'}>{attendance}</Badge>}
              </div>
            )
          }) : <p className="shift-roster-empty">No volunteers assigned yet.</p>}
        </div>}
      </div>
      <div className="shift-card-actions">
        <Button variant="secondary" onClick={onRoster}><UsersRound /> Manage roster</Button>
        {canEdit && <Button variant="ghost" onClick={onEdit} aria-label={`Edit ${shift.title}`}><Edit3 /> Edit</Button>}
        {canEdit && <Button variant="danger" onClick={onCancel} aria-label={`Cancel ${shift.title}`}><X /> Cancel</Button>}
        {shift.status === 'cancelled' && end.getTime() > now && <Button variant="secondary" onClick={onReopen}><RotateCcw /> Reopen</Button>}
      </div>
    </article>
  )
}

function RosterList({ shift, volunteers, onRemove }: {
  shift: Shift
  volunteers: Map<ID, ReturnType<typeof usePantry>['state']['volunteers'][number]>
  onRemove(volunteerId: ID): void
}) {
  const assigned = shift.volunteerIds.map((id) => volunteers.get(id)).filter((entry) => entry !== undefined)
  const waiting = (shift.waitlistVolunteerIds ?? []).map((id) => volunteers.get(id)).filter((entry) => entry !== undefined)
  return (
    <div className="shift-roster-lists">
      <section>
        <h3>Assigned volunteers <span>{assigned.length}/{shift.capacity}</span></h3>
        {assigned.length ? assigned.map((volunteer) => (
          <div className="shift-roster-person" key={volunteer.id}>
            <span className="shift-volunteer-avatar">{volunteer.displayName.slice(0, 2)}</span>
            <div><strong>{volunteer.displayName}</strong><span>{volunteer.skills.join(' · ') || 'No skills listed'}</span></div>
            {shift.attendance?.[volunteer.id] && <Badge tone={shift.attendance[volunteer.id] === 'attended' ? 'success' : 'neutral'}>{shift.attendance[volunteer.id]}</Badge>}
            {shift.status !== 'completed' && shift.status !== 'cancelled' && <Button variant="ghost" aria-label={`Remove ${volunteer.displayName}`} onClick={() => onRemove(volunteer.id)}><X /></Button>}
          </div>
        )) : <p className="shift-roster-empty">No assignments yet.</p>}
      </section>
      <section>
        <h3>Waitlist <span>{waiting.length}</span></h3>
        {waiting.length ? waiting.map((volunteer) => (
          <div className="shift-roster-person" key={volunteer.id}>
            <span className="shift-waitlist-position">{shiftWaitlistPosition(shift, volunteer.id)}</span>
            <div><strong>{volunteer.displayName}</strong><span>{volunteer.skills.join(' · ') || 'No skills listed'}</span></div>
            {shift.status !== 'completed' && shift.status !== 'cancelled' && <Button variant="ghost" aria-label={`Remove ${volunteer.displayName} from waitlist`} onClick={() => onRemove(volunteer.id)}><X /></Button>}
          </div>
        )) : <p className="shift-roster-empty">No one is waiting for a seat.</p>}
      </section>
    </div>
  )
}
