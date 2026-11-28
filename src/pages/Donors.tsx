import { useState } from 'react'
import { Gift, Mail, Plus, Search, Truck } from 'lucide-react'
import { usePantry } from '../data/PantryContext'
import { todayISO } from '../domain/rules'
import { Badge, Button, Card, CardHeader, Dialog, EmptyState, Field, formatDate, formatNumber, PageHeader, Stat } from '../components/ui'

export function Donors() {
  const { state, actions } = usePantry()
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<'donors' | 'donations'>('donors')
  const [open, setOpen] = useState(false)
  const [donationOpen, setDonationOpen] = useState(false)
  const [donor, setDonor] = useState({ organization: '', contactAlias: '', email: '', phone: '', donorType: 'business' as const, active: true, lastDonationOn: undefined, notes: '' })
  const [donation, setDonation] = useState({ donorId: '', receivedOn: todayISO(), reference: '', totalPounds: 0, status: 'received' as const, acknowledged: false, notes: '' })
  const visibleDonors = state.donors.filter((entry) => `${entry.organization} ${entry.donorType}`.toLowerCase().includes(query.toLowerCase()))
  const totalPounds = state.donations.filter((entry) => entry.status === 'received').reduce((sum, entry) => sum + entry.totalPounds, 0)

  function saveDonor(event: React.FormEvent) {
    event.preventDefault()
    actions.addDonor(donor)
    setOpen(false)
  }
  function saveDonation(event: React.FormEvent) {
    event.preventDefault()
    actions.addDonation(donation)
    setDonationOpen(false)
  }

  return (
    <>
      <PageHeader eyebrow="Community support" title="Donors & donations" description="Build donor relationships and preserve a clear chain of receipt." actions={<><Button variant="secondary" onClick={() => setDonationOpen(true)}><Truck /> Record donation</Button><Button onClick={() => setOpen(true)}><Plus /> Add donor</Button></>} />
      <div className="stats-grid compact">
        <Stat label="Active donors" value={state.donors.filter((entry) => entry.active).length} icon={<Gift />} />
        <Stat label="Pounds received" value={formatNumber(totalPounds)} note="All recorded donations" />
        <Stat label="Expected deliveries" value={state.donations.filter((entry) => entry.status === 'expected').length} />
        <Stat label="Acknowledgments due" value={state.donations.filter((entry) => entry.status === 'received' && !entry.acknowledged).length} icon={<Mail />} />
      </div>
      <div className="tabs" role="tablist">
        <button className={tab === 'donors' ? 'active' : ''} onClick={() => setTab('donors')}>Donors</button>
        <button className={tab === 'donations' ? 'active' : ''} onClick={() => setTab('donations')}>Donation history</button>
      </div>
      <Card>
        {tab === 'donors' ? (
          <>
            <div className="toolbar"><label className="search"><Search /><span className="sr-only">Search donors</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search donors" /></label></div>
            {visibleDonors.length === 0 ? <EmptyState title="No donors found" description="Try a different search or add a donor." /> : (
              <div className="card-grid">
                {visibleDonors.map((entry) => (
                  <article className="entity-card" key={entry.id}>
                    <div className="entity-card-top"><span className="avatar">{entry.organization.slice(0, 2).toUpperCase()}</span><Badge tone={entry.active ? 'success' : 'neutral'}>{entry.active ? 'active' : 'inactive'}</Badge></div>
                    <h3>{entry.organization}</h3><p>{entry.donorType} · {entry.contactAlias}</p>
                    <dl><div><dt>Lifetime pounds</dt><dd>{formatNumber(entry.totalPounds)}</dd></div><div><dt>Last donation</dt><dd>{entry.lastDonationOn ? formatDate(entry.lastDonationOn) : 'None yet'}</dd></div></dl>
                    <a href={`mailto:${entry.email}`} className="text-link"><Mail /> {entry.email}</a>
                  </article>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <CardHeader title="Donation history" description="Expected and completed receipts" />
            <div className="table-wrap"><table><thead><tr><th>Reference</th><th>Donor</th><th>Date</th><th>Pounds</th><th>Status</th><th>Acknowledgment</th></tr></thead><tbody>
              {state.donations.toSorted((a, b) => b.receivedOn.localeCompare(a.receivedOn)).map((entry) => <tr key={entry.id}><td><strong>{entry.reference}</strong></td><td>{state.donors.find((donor) => donor.id === entry.donorId)?.organization}</td><td>{formatDate(entry.receivedOn)}</td><td>{entry.totalPounds}</td><td><Badge tone={entry.status === 'received' ? 'success' : entry.status === 'expected' ? 'info' : 'danger'}>{entry.status}</Badge></td><td>{entry.acknowledged ? 'Sent' : 'Due'}</td></tr>)}
            </tbody></table></div>
          </>
        )}
      </Card>
      <Dialog open={open} onClose={() => setOpen(false)} title="Add donor" description="Use organization contacts, not sensitive personal information.">
        <form onSubmit={saveDonor}><div className="form-grid">
          <Field label="Organization *"><input required value={donor.organization} onChange={(e) => setDonor({ ...donor, organization: e.target.value })} /></Field>
          <Field label="Contact role *"><input required value={donor.contactAlias} onChange={(e) => setDonor({ ...donor, contactAlias: e.target.value })} placeholder="Receiving desk" /></Field>
          <Field label="Email *"><input required type="email" value={donor.email} onChange={(e) => setDonor({ ...donor, email: e.target.value })} /></Field>
          <Field label="Phone"><input value={donor.phone} onChange={(e) => setDonor({ ...donor, phone: e.target.value })} /></Field>
          <Field label="Donor type"><select value={donor.donorType} onChange={(e) => setDonor({ ...donor, donorType: e.target.value as typeof donor.donorType })}>{['grocery', 'farm', 'business', 'community', 'individual'].map((value) => <option key={value}>{value}</option>)}</select></Field>
        </div><Field label="Notes"><textarea rows={3} value={donor.notes} onChange={(e) => setDonor({ ...donor, notes: e.target.value })} /></Field><div className="dialog-actions"><Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit">Add donor</Button></div></form>
      </Dialog>
      <Dialog open={donationOpen} onClose={() => setDonationOpen(false)} title="Record donation" description="Record the receipt before adding its individual lots.">
        <form onSubmit={saveDonation}><div className="form-grid">
          <Field label="Donor *"><select required value={donation.donorId} onChange={(e) => setDonation({ ...donation, donorId: e.target.value })}><option value="">Select donor</option>{state.donors.filter((entry) => entry.active).map((entry) => <option value={entry.id} key={entry.id}>{entry.organization}</option>)}</select></Field>
          <Field label="Reference *"><input required value={donation.reference} onChange={(e) => setDonation({ ...donation, reference: e.target.value })} /></Field>
          <Field label="Receipt date"><input type="date" value={donation.receivedOn} onChange={(e) => setDonation({ ...donation, receivedOn: e.target.value })} /></Field>
          <Field label="Total pounds"><input type="number" min="0" step="0.1" value={donation.totalPounds} onChange={(e) => setDonation({ ...donation, totalPounds: Number(e.target.value) })} /></Field>
        </div><Field label="Notes"><textarea rows={3} value={donation.notes} onChange={(e) => setDonation({ ...donation, notes: e.target.value })} /></Field><div className="dialog-actions"><Button type="button" variant="secondary" onClick={() => setDonationOpen(false)}>Cancel</Button><Button type="submit">Record donation</Button></div></form>
      </Dialog>
    </>
  )
}
