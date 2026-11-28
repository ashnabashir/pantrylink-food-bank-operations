import { useMemo, useState } from 'react'
import { CheckCircle2, PackageCheck, Plus, Scale } from 'lucide-react'
import { usePantry } from '../data/PantryContext'
import { allocateFEFO, canReceiveDistribution, todayISO } from '../domain/rules'
import type { InventoryAllocation } from '../domain/types'
import { Badge, Button, Card, CardHeader, Dialog, Field, formatDate, InlineAlert, PageHeader, Stat } from '../components/ui'

export function Distributions() {
  const { state, actions } = usePantry()
  const [open, setOpen] = useState(false)
  const [householdId, setHouseholdId] = useState('')
  const [itemId, setItemId] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [allocations, setAllocations] = useState<InventoryAllocation[]>([])
  const [message, setMessage] = useState('')
  const household = state.households.find((entry) => entry.id === householdId)
  const decision = household ? canReceiveDistribution(household, household.lastVisitOn, state.settings.defaultVisitIntervalDays) : null
  const pounds = state.distributions.reduce((sum, record) => sum + record.pounds, 0)
  const recent = state.distributions.toSorted((a, b) => b.distributedOn.localeCompare(a.distributedOn))
  const householdMap = useMemo(() => new Map(state.households.map((entry) => [entry.id, entry])), [state.households])

  function plan() {
    if (!itemId) return setMessage('Select an item.')
    if (!decision?.allowed) return setMessage(decision?.reason ?? 'Select a household.')
    const result = allocateFEFO(state.lots, itemId, quantity)
    setAllocations(result.allocations)
    setMessage(result.unfilled > 0 ? `${result.unfilled} could not be filled from usable inventory.` : '')
  }
  function commit() {
    actions.consumeInventory(allocations)
    setMessage('Inventory allocation completed. In a production system this would be linked to the signed distribution record.')
    setAllocations([])
  }

  return (
    <>
      <PageHeader eyebrow="Service delivery" title="Distributions" description="Verify eligibility and allocate safe inventory using FEFO." actions={<Button onClick={() => setOpen(true)}><Plus /> New distribution</Button>} />
      <div className="stats-grid compact">
        <Stat label="Recorded distributions" value={state.distributions.length} icon={<PackageCheck />} />
        <Stat label="Total pounds" value={pounds} icon={<Scale />} />
        <Stat label="People served" value={state.distributions.reduce((sum, record) => sum + record.householdSize, 0)} />
        <Stat label="Today" value={state.distributions.filter((record) => record.distributedOn === todayISO()).length} />
      </div>
      <Card>
        <CardHeader title="Distribution history" description="Completed household visits" />
        <div className="table-wrap"><table><thead><tr><th>Date</th><th>Household</th><th>People</th><th>Pounds</th><th>Inventory lines</th><th>Notes</th></tr></thead><tbody>
          {recent.map((record) => <tr key={record.id}><td>{formatDate(record.distributedOn)}</td><td><strong>{householdMap.get(record.householdId)?.displayName}</strong><span className="table-sub">{householdMap.get(record.householdId)?.caseNumber}</span></td><td>{record.householdSize}</td><td>{record.pounds}</td><td>{record.lines.length}</td><td>{record.notes || '—'}</td></tr>)}
        </tbody></table></div>
      </Card>
      <Dialog open={open} onClose={() => setOpen(false)} title="Plan a distribution" description="This safe demo allocates inventory; distribution records are shown as immutable examples.">
        <div className="form-grid">
          <Field label="Household"><select value={householdId} onChange={(e) => { setHouseholdId(e.target.value); setAllocations([]) }}><option value="">Select household</option>{state.households.map((entry) => <option value={entry.id} key={entry.id}>{entry.caseNumber} · {entry.displayName}</option>)}</select></Field>
          <Field label="Food item"><select value={itemId} onChange={(e) => { setItemId(e.target.value); setAllocations([]) }}><option value="">Select item</option>{state.items.map((item) => <option value={item.id} key={item.id}>{item.name} ({item.unit})</option>)}</select></Field>
          <Field label="Quantity"><input type="number" min="0.01" step="0.01" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} /></Field>
        </div>
        {decision && <InlineAlert tone={decision.allowed ? 'success' : 'danger'}>{decision.allowed ? 'Household is eligible for a distribution today.' : `${decision.reason}${decision.nextEligibleOn ? ` Next eligible: ${formatDate(decision.nextEligibleOn)}.` : ''}`}</InlineAlert>}
        {message && <InlineAlert tone={message.startsWith('Inventory') ? 'success' : 'warning'}>{message}</InlineAlert>}
        {allocations.length > 0 && <div className="allocation-list"><h3>FEFO allocation</h3>{allocations.map((entry) => <div key={entry.lotId}><CheckCircle2 /><span><strong>{entry.quantity}</strong> from {entry.lotId.toUpperCase()}</span><Badge tone="info">expires {formatDate(entry.expiresOn)}</Badge></div>)}</div>}
        <div className="dialog-actions"><Button type="button" variant="secondary" onClick={() => setOpen(false)}>Close</Button>{allocations.length ? <Button onClick={commit}>Confirm allocation</Button> : <Button onClick={plan} disabled={!decision?.allowed}>Build FEFO plan</Button>}</div>
      </Dialog>
    </>
  )
}
