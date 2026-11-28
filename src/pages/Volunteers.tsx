import { useState } from 'react'
import { CheckCircle, Clock, Plus, UserRoundCheck } from 'lucide-react'
import { usePantry } from '../data/PantryContext'
import { todayISO, validateHours } from '../domain/rules'
import type { VolunteerHours } from '../domain/types'
import { Badge, Button, Card, Dialog, Field, formatDate, PageHeader, Progress, Stat } from '../components/ui'

export function Volunteers() {
  const { state, actions } = usePantry()
  const [hoursOpen, setHoursOpen] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState<Omit<VolunteerHours, 'id'>>({ volunteerId: '', shiftId: undefined, date: todayISO(), hours: 1, approved: false, notes: '' })
  const approvedHours = state.hours.filter((entry) => entry.approved).reduce((sum, entry) => sum + entry.hours, 0)
  const volunteerMap = new Map(state.volunteers.map((entry) => [entry.id, entry]))

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const issues = validateHours(form)
    if (issues.length) return setError(issues[0].message)
    actions.addHours(form)
    setHoursOpen(false)
  }

  return (
    <>
      <PageHeader eyebrow="People power" title="Volunteers" description="Coordinate shifts, track skills, and approve service hours." actions={<Button onClick={() => setHoursOpen(true)}><Plus /> Log hours</Button>} />
      <div className="stats-grid compact">
        <Stat label="Active volunteers" value={state.volunteers.filter((entry) => entry.active).length} icon={<UserRoundCheck />} />
        <Stat label="Approved hours" value={approvedHours} icon={<Clock />} />
        <Stat label="Pending approval" value={state.hours.filter((entry) => !entry.approved).length} />
        <Stat label="Upcoming shifts" value={state.shifts.filter((entry) => entry.startsAt >= new Date().toISOString()).length} />
      </div>
      <div className="dashboard-grid">
        <Card><div className="card-header"><div><h2>Shift schedule</h2><p>Coverage and required skills</p></div></div><div className="shift-list">
          {state.shifts.toSorted((a, b) => a.startsAt.localeCompare(b.startsAt)).map((shift) => <article key={shift.id}>
            <div className="shift-heading"><div><h3>{shift.title}</h3><p>{formatDate(shift.startsAt, true)}–{new Date(shift.endsAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</p></div><Badge tone={shift.volunteerIds.length >= shift.capacity ? 'success' : 'warning'}>{shift.volunteerIds.length}/{shift.capacity} filled</Badge></div>
            <Progress value={shift.volunteerIds.length} max={shift.capacity} label="Coverage" />
            <div className="tag-list">{shift.requiredSkills.map((skill) => <span className="tag" key={skill}>{skill}</span>)}</div>
            <div className="avatar-stack">{shift.volunteerIds.map((id) => <span title={volunteerMap.get(id)?.displayName} key={id}>{volunteerMap.get(id)?.displayName.slice(0, 2)}</span>)}</div>
          </article>)}
        </div></Card>
        <Card><div className="card-header"><div><h2>Hours review</h2><p>Recent service entries</p></div></div><div className="hours-list">
          {state.hours.map((entry) => <div key={entry.id}><span className="avatar small">{volunteerMap.get(entry.volunteerId)?.displayName.slice(0, 2)}</span><div><strong>{volunteerMap.get(entry.volunteerId)?.displayName}</strong><span>{formatDate(entry.date)} · {entry.hours} hours</span></div>{entry.approved ? <Badge tone="success"><CheckCircle /> Approved</Badge> : <Button variant="secondary" onClick={() => actions.approveHours(entry.id)}>Approve</Button>}</div>)}
        </div></Card>
      </div>
      <Card><div className="card-header"><div><h2>Volunteer directory</h2><p>Fictional volunteer profiles</p></div></div><div className="card-grid">
        {state.volunteers.map((entry) => <article className="entity-card" key={entry.id}><div className="entity-card-top"><span className="avatar">{entry.displayName.slice(0, 2)}</span><Badge tone={entry.active ? 'success' : 'neutral'}>{entry.active ? 'active' : 'inactive'}</Badge></div><h3>{entry.displayName}</h3><p>Joined {formatDate(entry.joinedOn)}</p><div className="tag-list">{entry.skills.map((skill) => <span className="tag" key={skill}>{skill}</span>)}</div></article>)}
      </div></Card>
      <Dialog open={hoursOpen} onClose={() => setHoursOpen(false)} title="Log volunteer hours" description="Entries require approval before appearing in reports.">
        <form onSubmit={submit}>{error && <div className="form-error" role="alert">{error}</div>}<div className="form-grid">
          <Field label="Volunteer *"><select required value={form.volunteerId} onChange={(e) => setForm({ ...form, volunteerId: e.target.value })}><option value="">Select volunteer</option>{state.volunteers.filter((entry) => entry.active).map((entry) => <option value={entry.id} key={entry.id}>{entry.displayName}</option>)}</select></Field>
          <Field label="Date *"><input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
          <Field label="Hours *"><input type="number" min="0.25" max="24" step="0.25" value={form.hours} onChange={(e) => setForm({ ...form, hours: Number(e.target.value) })} /></Field>
          <Field label="Related shift"><select value={form.shiftId ?? ''} onChange={(e) => setForm({ ...form, shiftId: e.target.value || undefined })}><option value="">No shift</option>{state.shifts.map((entry) => <option value={entry.id} key={entry.id}>{entry.title} · {formatDate(entry.startsAt, true)}</option>)}</select></Field>
        </div><Field label="Notes"><textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field><div className="dialog-actions"><Button type="button" variant="secondary" onClick={() => setHoursOpen(false)}>Cancel</Button><Button type="submit">Log hours</Button></div></form>
      </Dialog>
    </>
  )
}
