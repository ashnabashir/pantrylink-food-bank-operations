import { AlertTriangle, ArrowRight, Boxes, CalendarCheck, PackageOpen, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { usePantry } from '../data/PantryContext'
import { expiryState, inventoryTotals, reportMetrics, todayISO } from '../domain/rules'
import { Badge, Card, CardHeader, formatDate, formatNumber, PageHeader, Progress, Stat } from '../components/ui'

export function Dashboard() {
  const { state } = usePantry()
  const totals = inventoryTotals(state)
  const today = todayISO()
  const monthStart = `${today.slice(0, 7)}-01`
  const metrics = reportMetrics(state, monthStart, today)
  const itemName = (id: string) => state.items.find((item) => item.id === id)?.name ?? 'Unknown item'
  const householdName = (id: string) => state.households.find((household) => household.id === id)?.displayName ?? 'Unknown household'
  const alerts = state.lots
    .filter((lot) => lot.status === 'available' && expiryState(lot.expiresOn, state.settings.expiryWarningDays) !== 'fresh')
    .toSorted((a, b) => a.expiresOn.localeCompare(b.expiresOn))
  const todayAppointments = state.appointments
    .filter((appointment) => appointment.startsAt.slice(0, 10) === today)
    .toSorted((a, b) => a.startsAt.localeCompare(b.startsAt))

  return (
    <>
      <PageHeader
        eyebrow="Sunday operations"
        title="Good morning, pantry team"
        description="Here is the daily picture across food, visits, and volunteer coverage."
        actions={<Link className="button button-primary" to="/distributions">Start distribution <ArrowRight /></Link>}
      />
      <div className="stats-grid">
        <Stat label="Available inventory" value={formatNumber(totals.totalUnits, 1)} note={`${totals.lowStock} items need attention`} icon={<Boxes />} />
        <Stat label="People served this month" value={formatNumber(metrics.peopleServed)} note={`${metrics.uniqueHouseholds} unique households`} icon={<Users />} />
        <Stat label="Appointments today" value={todayAppointments.length} note={`${todayAppointments.filter((a) => a.status === 'checked-in').length} checked in`} icon={<CalendarCheck />} />
        <Stat label="Pounds distributed" value={formatNumber(metrics.poundsDistributed)} note="This month" icon={<PackageOpen />} />
      </div>

      <div className="dashboard-grid">
        <Card>
          <CardHeader
            title="Expiry & stock alerts"
            description="FEFO priorities requiring action"
            action={<Link to="/inventory" className="text-link">View inventory <ArrowRight /></Link>}
          />
          <div className="alert-list">
            {alerts.slice(0, 5).map((lot) => {
              const status = expiryState(lot.expiresOn, state.settings.expiryWarningDays)
              return (
                <div className="alert-row" key={lot.id}>
                  <span className={`alert-icon ${status}`}><AlertTriangle /></span>
                  <div>
                    <strong>{itemName(lot.itemId)}</strong>
                    <span>{lot.quantityAvailable} available · {lot.location}</span>
                  </div>
                  <div className="align-right">
                    <Badge tone={status === 'expired' ? 'danger' : status === 'urgent' ? 'warning' : 'info'}>
                      {status === 'expired' ? 'Expired' : `Expires ${formatDate(lot.expiresOn)}`}
                    </Badge>
                    <small>{lot.id.toUpperCase()}</small>
                  </div>
                </div>
              )
            })}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Today's appointments"
            description="Pickup queue and check-ins"
            action={<Link to="/appointments" className="text-link">Manage <ArrowRight /></Link>}
          />
          <div className="timeline">
            {todayAppointments.map((appointment) => (
              <div className="timeline-row" key={appointment.id}>
                <time>{formatDate(appointment.startsAt, true).split(', ').at(-1)}</time>
                <span className={`timeline-dot ${appointment.status}`} />
                <div>
                  <strong>{householdName(appointment.householdId)}</strong>
                  <span>{appointment.channel} · party of {appointment.partySize}</span>
                </div>
                <Badge tone={appointment.status === 'checked-in' ? 'success' : 'neutral'}>
                  {appointment.status}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="dashboard-grid lower">
        <Card>
          <CardHeader title="This month's impact" description="Operational outcomes at a glance" />
          <div className="impact-grid">
            <div><strong>{metrics.distributions}</strong><span>Distributions</span></div>
            <div><strong>{metrics.peopleServed}</strong><span>People served</span></div>
            <div><strong>{metrics.poundsDonated}</strong><span>Pounds received</span></div>
            <div><strong>{metrics.volunteerHours}</strong><span>Volunteer hours</span></div>
          </div>
        </Card>
        <Card>
          <CardHeader title="Shift coverage" description="Today's volunteer staffing" />
          <div className="coverage-list">
            {state.shifts.filter((shift) => shift.startsAt.slice(0, 10) === today).map((shift) => (
              <Progress key={shift.id} value={shift.volunteerIds.length} max={shift.capacity} label={shift.title} />
            ))}
          </div>
          <Link to="/volunteers" className="text-link footer-link">Open volunteer schedule <ArrowRight /></Link>
        </Card>
      </div>
    </>
  )
}
