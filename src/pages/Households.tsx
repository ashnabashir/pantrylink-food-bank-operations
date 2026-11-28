import { useState } from 'react'
import { Clock, Plus, Search, ShieldCheck, Users } from 'lucide-react'
import { usePantry } from '../data/PantryContext'
import { householdEligibility, todayISO, validateHousehold } from '../domain/rules'
import { Badge, Button, Card, Dialog, EmptyState, Field, formatDate, PageHeader, Stat } from '../components/ui'

export function Households() {
  const { state, actions } = usePantry()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState(() => ({
    caseNumber: `HH-${Math.floor(10000 + Math.random() * 89999)}`,
    displayName: '',
    neighborhood: '',
    householdSize: 1,
    members: [],
    monthlyIncome: 0,
    incomeLimit: 1900,
    eligibilityExpiresOn: todayISO(),
    consentToText: false,
    phoneMasked: '(***) ***-____',
    lastVisitOn: undefined,
    notes: '',
  }))
  const renewalCutoff = new Date(`${todayISO()}T00:00:00Z`)
  renewalCutoff.setUTCDate(renewalCutoff.getUTCDate() + 30)
  const renewalCutoffISO = renewalCutoff.toISOString().slice(0, 10)
  const households = state.households.filter((entry) => {
    const status = householdEligibility(entry)
    return `${entry.caseNumber} ${entry.displayName} ${entry.neighborhood}`.toLowerCase().includes(query.toLowerCase())
      && (filter === 'all' || status === filter)
  })

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const issues = validateHousehold(form)
    if (issues.length) return setError(issues[0].message)
    actions.addHousehold(form)
    setOpen(false)
    setError('')
  }

  return (
    <>
      <PageHeader eyebrow="Client services" title="Households" description="Manage fictional household profiles, eligibility, needs, and visit history." actions={<Button onClick={() => setOpen(true)}><Plus /> Add household</Button>} />
      <div className="stats-grid compact">
        <Stat label="Households" value={state.households.length} icon={<Users />} />
        <Stat label="Currently eligible" value={state.households.filter((entry) => householdEligibility(entry) === 'eligible').length} icon={<ShieldCheck />} />
        <Stat label="Renewal due soon" value={state.households.filter((entry) => entry.eligibilityExpiresOn >= todayISO() && entry.eligibilityExpiresOn <= renewalCutoffISO).length} icon={<Clock />} />
        <Stat label="Total household members" value={state.households.reduce((sum, entry) => sum + entry.householdSize, 0)} />
      </div>
      <Card>
        <div className="toolbar">
          <label className="search"><Search /><span className="sr-only">Search households</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search case, name, or neighborhood" /></label>
          <select aria-label="Filter eligibility" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">All eligibility</option>{['eligible', 'pending', 'expired', 'ineligible'].map((value) => <option key={value}>{value}</option>)}</select>
        </div>
        {households.length === 0 ? <EmptyState title="No households match" description="Adjust your search or add a new household." /> : (
          <div className="table-wrap"><table><thead><tr><th>Household</th><th>Neighborhood</th><th>Size</th><th>Eligibility</th><th>Expires</th><th>Last visit</th><th>Needs</th></tr></thead><tbody>
            {households.map((entry) => {
              const status = householdEligibility(entry)
              const needs = [...new Set(entry.members.flatMap((member) => member.dietaryNeeds))]
              return <tr key={entry.id}>
                <td><div className="table-primary"><strong>{entry.displayName}</strong><span>{entry.caseNumber}</span></div></td>
                <td>{entry.neighborhood}</td><td>{entry.householdSize}</td>
                <td><Badge tone={status === 'eligible' ? 'success' : status === 'pending' ? 'warning' : 'danger'}>{status}</Badge></td>
                <td>{formatDate(entry.eligibilityExpiresOn)}</td><td>{entry.lastVisitOn ? formatDate(entry.lastVisitOn) : 'No visits'}</td>
                <td><div className="tag-list">{needs.length ? needs.slice(0, 2).map((need) => <span className="tag" key={need}>{need}</span>) : <span className="muted">None noted</span>}</div></td>
              </tr>
            })}
          </tbody></table></div>
        )}
      </Card>
      <Dialog open={open} onClose={() => setOpen(false)} title="Add household" description="Use a household alias and case number. Do not enter real client details in this demo.">
        <form onSubmit={submit}>{error && <div className="form-error" role="alert">{error}</div>}<div className="form-grid">
          <Field label="Case number *"><input required value={form.caseNumber} onChange={(e) => setForm({ ...form, caseNumber: e.target.value })} /></Field>
          <Field label="Household alias *"><input required value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} placeholder="Oak household" /></Field>
          <Field label="Neighborhood"><input value={form.neighborhood} onChange={(e) => setForm({ ...form, neighborhood: e.target.value })} /></Field>
          <Field label="Household size *"><input type="number" min="1" max="25" value={form.householdSize} onChange={(e) => setForm({ ...form, householdSize: Number(e.target.value) })} /></Field>
          <Field label="Monthly income"><input type="number" min="0" value={form.monthlyIncome} onChange={(e) => setForm({ ...form, monthlyIncome: Number(e.target.value) })} /></Field>
          <Field label="Income limit"><input type="number" min="1" value={form.incomeLimit} onChange={(e) => setForm({ ...form, incomeLimit: Number(e.target.value) })} /></Field>
          <Field label="Eligibility expiry"><input type="date" value={form.eligibilityExpiresOn} onChange={(e) => setForm({ ...form, eligibilityExpiresOn: e.target.value })} /></Field>
          <Field label="Masked phone" hint="Never enter a real number in demo data"><input value={form.phoneMasked} onChange={(e) => setForm({ ...form, phoneMasked: e.target.value })} /></Field>
        </div><Field label="Notes"><textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field><label className="check"><input type="checkbox" checked={form.consentToText} onChange={(e) => setForm({ ...form, consentToText: e.target.checked })} /> Household consented to text reminders</label><div className="dialog-actions"><Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit">Add household</Button></div></form>
      </Dialog>
    </>
  )
}
