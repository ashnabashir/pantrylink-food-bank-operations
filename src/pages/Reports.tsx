import { useMemo, useState } from 'react'
import { BarChart3, Download, HeartHandshake, PackageOpen, Users } from 'lucide-react'
import { usePantry } from '../data/PantryContext'
import { reportMetrics, todayISO } from '../domain/rules'
import { Button, Card, CardHeader, Field, formatNumber, PageHeader, Stat } from '../components/ui'

function monthStart() {
  return `${todayISO().slice(0, 7)}-01`
}

export function Reports() {
  const { state } = usePantry()
  const [from, setFrom] = useState(monthStart)
  const [to, setTo] = useState(todayISO)
  const metrics = useMemo(() => reportMetrics(state, from, to), [state, from, to])
  const max = Math.max(metrics.poundsDistributed, metrics.poundsDonated, 1)
  const categories = state.items.map((item) => ({
    name: item.category,
    quantity: state.lots.filter((lot) => lot.itemId === item.id && lot.status === 'available').reduce((sum, lot) => sum + lot.quantityAvailable, 0),
  })).reduce<Record<string, number>>((result, entry) => ({ ...result, [entry.name]: (result[entry.name] ?? 0) + entry.quantity }), {})

  function exportCsv() {
    const rows = [['Metric', 'Value'], ...Object.entries(metrics)]
    const blob = new Blob([rows.map((row) => row.join(',')).join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `pantrylink-report-${from}-${to}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <PageHeader eyebrow="Outcome measurement" title="Reports" description="Review service, food, and volunteer outcomes without exposing client details." actions={<Button variant="secondary" onClick={exportCsv}><Download /> Export CSV</Button>} />
      <Card className="report-filter"><Field label="From"><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field><Field label="To"><input type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} /></Field><p>All totals include records dated within this inclusive range.</p></Card>
      <div className="stats-grid compact">
        <Stat label="People served" value={formatNumber(metrics.peopleServed)} icon={<Users />} />
        <Stat label="Unique households" value={formatNumber(metrics.uniqueHouseholds)} icon={<HeartHandshake />} />
        <Stat label="Pounds distributed" value={formatNumber(metrics.poundsDistributed)} icon={<PackageOpen />} />
        <Stat label="Volunteer hours" value={formatNumber(metrics.volunteerHours, 1)} icon={<BarChart3 />} />
      </div>
      <div className="dashboard-grid">
        <Card><CardHeader title="Food movement" description="Pounds received and distributed" /><div className="bar-chart">
          <div><span>Pounds received</span><div><i style={{ width: `${metrics.poundsDonated / max * 100}%` }} /></div><strong>{metrics.poundsDonated}</strong></div>
          <div><span>Pounds distributed</span><div><i style={{ width: `${metrics.poundsDistributed / max * 100}%` }} /></div><strong>{metrics.poundsDistributed}</strong></div>
        </div><div className="ratio-callout"><strong>{metrics.poundsDonated ? Math.round(metrics.poundsDistributed / metrics.poundsDonated * 100) : 0}%</strong><span>Distribution-to-receipt ratio for selected period</span></div></Card>
        <Card><CardHeader title="Inventory by category" description="Current available quantity" /><div className="donut-legend">
          {Object.entries(categories).toSorted((a, b) => b[1] - a[1]).map(([name, value], index) => <div key={name}><span className={`legend-dot color-${index % 6}`} /><span>{name}</span><strong>{formatNumber(value, 1)}</strong></div>)}
        </div></Card>
      </div>
      <Card><CardHeader title="Reporting notes" description="How these metrics should be interpreted" /><div className="notes-grid">
        <div><h3>People served</h3><p>Sum of household size at each distribution. A person may be counted more than once across visits.</p></div>
        <div><h3>Unique households</h3><p>Distinct fictional household IDs receiving at least one distribution in the period.</p></div>
        <div><h3>Volunteer hours</h3><p>Only approved entries are included. Pending entries remain visible in volunteer operations.</p></div>
      </div></Card>
    </>
  )
}
