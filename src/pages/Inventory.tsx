import { useMemo, useState } from 'react'
import { AlertTriangle, Filter, Plus, Search } from 'lucide-react'
import { usePantry } from '../data/PantryContext'
import { expiryState, inventoryTotals, todayISO, validateLot } from '../domain/rules'
import type { InventoryCategory, LotStatus } from '../domain/types'
import { Badge, Button, Card, Dialog, EmptyState, Field, formatDate, formatNumber, PageHeader, Stat } from '../components/ui'

const blankLot = {
  itemId: '',
  donorId: '',
  donationId: '',
  receivedOn: todayISO(),
  expiresOn: '',
  quantityReceived: 1,
  location: '',
  notes: '',
  temperatureC: undefined as number | undefined,
}

export function Inventory() {
  const { state, actions } = usePantry()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<InventoryCategory | 'all'>('all')
  const [status, setStatus] = useState<LotStatus | 'all'>('all')
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(blankLot)
  const [error, setError] = useState('')
  const totals = inventoryTotals(state)
  const itemMap = useMemo(() => new Map(state.items.map((item) => [item.id, item])), [state.items])
  const donorMap = new Map(state.donors.map((donor) => [donor.id, donor]))

  const lots = useMemo(() => state.lots.filter((lot) => {
    const item = itemMap.get(lot.itemId)
    const matchesText = `${item?.name} ${lot.id} ${lot.location}`.toLowerCase().includes(query.toLowerCase())
    return matchesText && (category === 'all' || item?.category === category) && (status === 'all' || lot.status === status)
  }).toSorted((a, b) => a.expiresOn.localeCompare(b.expiresOn)), [state.lots, itemMap, query, category, status])

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const issues = validateLot(form)
    if (issues.length) return setError(issues[0].message)
    try {
      actions.addLot(form)
      setForm(blankLot)
      setOpen(false)
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save this lot.')
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Food operations"
        title="Inventory"
        description="Track lot-level quantities, storage, and first-expire-first-out priorities."
        actions={<Button onClick={() => setOpen(true)}><Plus /> Receive inventory</Button>}
      />
      <div className="stats-grid compact">
        <Stat label="Available quantity" value={formatNumber(totals.totalUnits, 1)} />
        <Stat label="Expiring soon" value={totals.expiring} note={`Within ${state.settings.expiryWarningDays} days`} />
        <Stat label="Expired lots" value={totals.expired} />
        <Stat label="Low-stock items" value={totals.lowStock} />
      </div>
      <Card>
        <div className="toolbar">
          <label className="search"><Search /><span className="sr-only">Search inventory</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search item, lot, or location" /></label>
          <div className="filters">
            <Filter aria-hidden="true" />
            <select aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
              <option value="all">All categories</option>
              {['produce', 'protein', 'dairy', 'grains', 'canned', 'prepared', 'hygiene'].map((value) => <option key={value}>{value}</option>)}
            </select>
            <select aria-label="Filter by lot status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
              <option value="all">All statuses</option>
              {['available', 'hold', 'recalled', 'depleted'].map((value) => <option key={value}>{value}</option>)}
            </select>
          </div>
        </div>
        {lots.length === 0 ? <EmptyState title="No lots match" description="Change the filters or receive a new inventory lot." /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Item / lot</th><th>Available</th><th>Expiry</th><th>Location</th><th>Received from</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {lots.map((lot) => {
                  const item = itemMap.get(lot.itemId)
                  const expiry = expiryState(lot.expiresOn, state.settings.expiryWarningDays)
                  return (
                    <tr key={lot.id}>
                      <td><div className="table-primary"><strong>{item?.name}</strong><span>{lot.id.toUpperCase()} · {item?.category}</span></div></td>
                      <td><strong>{lot.quantityAvailable}</strong> <span className="muted">/ {lot.quantityReceived} {item?.unit}</span></td>
                      <td><div className="expiry-cell">{expiry !== 'fresh' && <AlertTriangle className={expiry} />}<div><strong>{formatDate(lot.expiresOn)}</strong><span>{expiry}</span></div></div></td>
                      <td>{lot.location}<span className="table-sub">{lot.temperatureC === undefined ? item?.storage : `${lot.temperatureC}°C`}</span></td>
                      <td>{donorMap.get(lot.donorId)?.organization ?? 'Unknown'}</td>
                      <td><Badge tone={lot.status === 'available' ? 'success' : lot.status === 'hold' ? 'warning' : 'danger'}>{lot.status}</Badge></td>
                      <td>
                        <select aria-label={`Update status for ${item?.name}`} value={lot.status} onChange={(e) => actions.updateLot(lot.id, { status: e.target.value as LotStatus })}>
                          {['available', 'hold', 'recalled', 'depleted'].map((value) => <option key={value}>{value}</option>)}
                        </select>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog open={open} onClose={() => setOpen(false)} title="Receive inventory" description="Create a traceable lot. Required fields are marked.">
        <form onSubmit={submit}>
          {error && <div className="form-error" role="alert">{error}</div>}
          <div className="form-grid">
            <Field label="Food item *"><select value={form.itemId} onChange={(e) => setForm({ ...form, itemId: e.target.value })} required><option value="">Select item</option>{state.items.map((item) => <option value={item.id} key={item.id}>{item.name} ({item.unit})</option>)}</select></Field>
            <Field label="Donor *"><select value={form.donorId} onChange={(e) => setForm({ ...form, donorId: e.target.value })} required><option value="">Select donor</option>{state.donors.filter((donor) => donor.active).map((donor) => <option value={donor.id} key={donor.id}>{donor.organization}</option>)}</select></Field>
            <Field label="Received date *"><input type="date" value={form.receivedOn} onChange={(e) => setForm({ ...form, receivedOn: e.target.value })} required /></Field>
            <Field label="Expiry date *"><input type="date" min={form.receivedOn} value={form.expiresOn} onChange={(e) => setForm({ ...form, expiresOn: e.target.value })} required /></Field>
            <Field label="Quantity *"><input type="number" min="0.01" step="0.01" value={form.quantityReceived} onChange={(e) => setForm({ ...form, quantityReceived: Number(e.target.value) })} required /></Field>
            <Field label="Storage location *"><input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Cooler A / 01" required /></Field>
            <Field label="Temperature °C" hint="Optional for dry goods"><input type="number" step="0.1" value={form.temperatureC ?? ''} onChange={(e) => setForm({ ...form, temperatureC: e.target.value ? Number(e.target.value) : undefined })} /></Field>
            <Field label="Donation reference"><select value={form.donationId} onChange={(e) => setForm({ ...form, donationId: e.target.value })}><option value="">None</option>{state.donations.map((donation) => <option value={donation.id} key={donation.id}>{donation.reference}</option>)}</select></Field>
          </div>
          <Field label="Notes"><textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          <div className="dialog-actions"><Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit">Receive lot</Button></div>
        </form>
      </Dialog>
    </>
  )
}
