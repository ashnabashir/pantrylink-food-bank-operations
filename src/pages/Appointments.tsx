import { useState } from 'react'
import { CalendarPlus, Check, Clock3, UserCheck } from 'lucide-react'
import { usePantry } from '../data/PantryContext'
import { appointmentCapacity } from '../domain/rules'
import type { AppointmentStatus } from '../domain/types'
import { Badge, Button, Card, Dialog, Field, formatDate, InlineAlert, PageHeader, Stat } from '../components/ui'

function localInput(date = new Date(Date.now() + 86400000)) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

export function Appointments() {
  const { state, actions } = usePantry()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ householdId: '', startsAt: localInput(), status: 'scheduled' as AppointmentStatus, partySize: 1, channel: 'phone' as const, notes: '' })
  const sorted = state.appointments.toSorted((a, b) => a.startsAt.localeCompare(b.startsAt))
  const slot = new Date(form.startsAt).toISOString()
  const capacity = appointmentCapacity(state.appointments, slot, state.settings.appointmentCapacity)

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!capacity.available) return
    actions.addAppointment({ ...form, startsAt: slot })
    setOpen(false)
  }

  return (
    <>
      <PageHeader eyebrow="Visit coordination" title="Appointments" description="Coordinate pickup flow, enforce slot capacity, and manage check-ins." actions={<Button onClick={() => setOpen(true)}><CalendarPlus /> Schedule appointment</Button>} />
      <div className="stats-grid compact">
        <Stat label="Scheduled" value={state.appointments.filter((entry) => entry.status === 'scheduled').length} icon={<Clock3 />} />
        <Stat label="Checked in" value={state.appointments.filter((entry) => entry.status === 'checked-in').length} icon={<UserCheck />} />
        <Stat label="Completed" value={state.appointments.filter((entry) => entry.status === 'completed').length} icon={<Check />} />
        <Stat label="No-show / cancelled" value={state.appointments.filter((entry) => ['no-show', 'cancelled'].includes(entry.status)).length} />
      </div>
      <Card><div className="appointment-list">
        {sorted.map((entry) => {
          const household = state.households.find((record) => record.id === entry.householdId)
          return <article className="appointment-card" key={entry.id}>
            <div className="date-block"><strong>{new Date(entry.startsAt).getDate()}</strong><span>{new Date(entry.startsAt).toLocaleString('en-US', { month: 'short' })}</span></div>
            <div className="appointment-main"><div><h3>{household?.displayName}</h3><p>{household?.caseNumber} · {entry.channel} · party of {entry.partySize}</p></div><time>{formatDate(entry.startsAt, true)}</time></div>
            <Badge tone={entry.status === 'completed' ? 'success' : entry.status === 'checked-in' ? 'info' : entry.status === 'cancelled' ? 'danger' : 'neutral'}>{entry.status}</Badge>
            <select aria-label={`Update appointment for ${household?.displayName}`} value={entry.status} onChange={(e) => actions.updateAppointment(entry.id, { status: e.target.value as AppointmentStatus })}>{['scheduled', 'checked-in', 'completed', 'no-show', 'cancelled'].map((value) => <option key={value}>{value}</option>)}</select>
          </article>
        })}
      </div></Card>
      <Dialog open={open} onClose={() => setOpen(false)} title="Schedule appointment" description={`Slots allow ${state.settings.appointmentCapacity} active appointments.`}>
        <form onSubmit={submit}><div className="form-grid">
          <Field label="Household *"><select required value={form.householdId} onChange={(e) => setForm({ ...form, householdId: e.target.value })}><option value="">Select household</option>{state.households.map((entry) => <option value={entry.id} key={entry.id}>{entry.caseNumber} · {entry.displayName}</option>)}</select></Field>
          <Field label="Date and time *"><input required type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} /></Field>
          <Field label="Party size"><input type="number" min="1" max="10" value={form.partySize} onChange={(e) => setForm({ ...form, partySize: Number(e.target.value) })} /></Field>
          <Field label="Channel"><select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value as typeof form.channel })}>{['phone', 'online', 'walk-in'].map((value) => <option key={value}>{value}</option>)}</select></Field>
        </div><InlineAlert tone={capacity.available ? 'success' : 'danger'}>{capacity.available ? `${capacity.remaining} opening(s) remain in this exact slot.` : 'This slot is full. Choose another time.'}</InlineAlert><Field label="Notes"><textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field><div className="dialog-actions"><Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={!capacity.available} type="submit">Schedule</Button></div></form>
      </Dialog>
    </>
  )
}
