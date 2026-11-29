import { useMemo, useState } from 'react'
import { AlertTriangle, Boxes, ClipboardCheck, MapPin, Plus, Snowflake, Thermometer, Warehouse } from 'lucide-react'
import { usePantry } from '../data/PantryContext'
import { useAdvanced } from '../data/AdvancedContext'
import { buildInventorySnapshot, inventoryAgingBuckets, reconcileCycleCount } from '../domain/inventoryService'
import type { StorageLocation } from '../domain/operations'
import { Badge, Button, Card, CardHeader, Dialog, Field, formatDate, InlineAlert, PageHeader, Progress, Stat } from '../components/ui'

type View = 'locations' | 'counts' | 'recalls' | 'temperature'

export function WarehouseOperations() {
  const { state, actions } = usePantry()
  const { state: advanced, actions: advancedActions } = useAdvanced()
  const [view, setView] = useState<View>('locations')
  const [locationOpen, setLocationOpen] = useState(false)
  const [countLotId, setCountLotId] = useState('')
  const [counted, setCounted] = useState(0)
  const [countMessage, setCountMessage] = useState('')
  const [location, setLocation] = useState<Omit<StorageLocation, 'id'>>({ name: '', zone: 'ambient', capacity: 100, active: true })
  const snapshots = useMemo(() => state.lots.map((lot) => buildInventorySnapshot(
    lot,
    state.items,
    advanced.recalls,
    advanced.temperatureReadings,
    advanced.locations,
    0,
    state.settings.expiryWarningDays,
  )), [state.lots, state.items, state.settings.expiryWarningDays, advanced.recalls, advanced.temperatureReadings, advanced.locations])
  const aging = inventoryAgingBuckets(snapshots)
  const locationUsage = advanced.locations.map((entry) => ({
    location: entry,
    quantity: state.lots.filter((lot) => lot.location === entry.name && lot.status !== 'depleted').reduce((sum, lot) => sum + lot.quantityAvailable, 0),
    lots: state.lots.filter((lot) => lot.location === entry.name && lot.status !== 'depleted').length,
  }))
  const selectedLot = state.lots.find((lot) => lot.id === countLotId)

  function addLocation(event: React.FormEvent) {
    event.preventDefault()
    advancedActions.add('locations', { ...location, id: `location-${Date.now().toString(36)}` })
    setLocationOpen(false)
    setLocation({ name: '', zone: 'ambient', capacity: 100, active: true })
  }

  function recordCount() {
    if (!selectedLot) return
    const result = reconcileCycleCount(selectedLot, counted, 'Local operator')
    if (!result.adjustment) {
      setCountMessage('Count matches expected quantity; no adjustment required.')
      return
    }
    advancedActions.add('adjustments', result.adjustment)
    actions.updateLot(selectedLot.id, { quantityAvailable: counted, status: counted === 0 ? 'depleted' : selectedLot.status })
    setCountMessage(result.requiresSupervisor ? `Variance ${result.variance} recorded and flagged for supervisor review.` : `Variance ${result.variance} recorded.`)
  }

  return (
    <>
      <PageHeader eyebrow="Warehouse control" title="Warehouse & food safety" description="Manage locations, cycle counts, quarantine, recalls, and temperature compliance." actions={<Button onClick={() => setLocationOpen(true)}><Plus /> Add location</Button>} />
      <div className="stats-grid compact">
        <Stat label="Storage locations" value={advanced.locations.filter((entry) => entry.active).length} icon={<Warehouse />} />
        <Stat label="Quarantined / held" value={state.lots.filter((lot) => lot.status === 'hold').length} icon={<AlertTriangle />} />
        <Stat label="Active recalls" value={advanced.recalls.filter((recall) => recall.state === 'active').length} />
        <Stat label="Temperature exceptions" value={advanced.temperatureReadings.filter((reading) => reading.disposition !== 'accepted').length} icon={<Thermometer />} />
      </div>
      <div className="tabs" role="tablist" aria-label="Warehouse views">
        {(['locations', 'counts', 'recalls', 'temperature'] as View[]).map((entry) => <button key={entry} className={view === entry ? 'active' : ''} onClick={() => setView(entry)}>{entry}</button>)}
      </div>
      {view === 'locations' && <div className="warehouse-grid">{locationUsage.map(({ location: entry, quantity, lots }) => <Card key={entry.id} className="location-card"><div className="location-heading"><span className={`location-icon ${entry.zone}`}>{entry.zone === 'frozen' ? <Snowflake /> : entry.zone === 'refrigerated' ? <Thermometer /> : <Boxes />}</span><div><h2>{entry.name}</h2><p>{entry.zone} · {lots} lots</p></div><Badge tone={entry.active ? 'success' : 'neutral'}>{entry.active ? 'active' : 'inactive'}</Badge></div><Progress value={quantity} max={entry.capacity} label="Capacity usage" />{entry.temperatureMinimum !== undefined && <small className="location-range">{entry.temperatureMinimum}°C to {entry.temperatureMaximum}°C</small>}</Card>)}</div>}
      {view === 'counts' && <div className="dashboard-grid"><Card><CardHeader title="Record cycle count" description="Compare a physical count to current on-hand quantity" /><div className="ops-form-body"><Field label="Inventory lot"><select value={countLotId} onChange={(event) => { const lot = state.lots.find((entry) => entry.id === event.target.value); setCountLotId(event.target.value); setCounted(lot?.quantityAvailable ?? 0); setCountMessage('') }}><option value="">Select lot</option>{state.lots.filter((lot) => lot.status !== 'depleted').map((lot) => <option value={lot.id} key={lot.id}>{lot.id.toUpperCase()} · {state.items.find((item) => item.id === lot.itemId)?.name} · expected {lot.quantityAvailable}</option>)}</select></Field><Field label="Physical count"><input type="number" min="0" step="0.01" value={counted} onChange={(event) => setCounted(Number(event.target.value))} /></Field><Button disabled={!selectedLot} onClick={recordCount}><ClipboardCheck /> Record count</Button>{countMessage && <InlineAlert tone={countMessage.includes('flagged') ? 'warning' : 'success'}>{countMessage}</InlineAlert>}</div></Card><Card><CardHeader title="Expiry aging" description="On-hand quantity by remaining shelf life" /><div className="donut-legend">{Object.entries(aging).map(([bucket, quantity], index) => <div key={bucket}><span className={`legend-dot color-${index % 6}`} /><span>{bucket} days</span><strong>{quantity}</strong></div>)}</div></Card></div>}
      {view === 'recalls' && <Card><CardHeader title="Recall and quarantine board" description="Affected lots must be physically segregated before closure" />{advanced.recalls.length === 0 ? <div className="empty-state"><AlertTriangle /><h3>No recall notices</h3><p>Create recall notices through the safety workflow when authoritative notice is received.</p></div> : <div className="table-wrap"><table><thead><tr><th>Reference</th><th>Severity</th><th>Opened</th><th>Affected lots</th><th>Status</th></tr></thead><tbody>{advanced.recalls.map((recall) => <tr key={recall.id}><td><strong>{recall.reference}</strong><span className="table-sub">{recall.title}</span></td><td>{recall.severity}</td><td>{formatDate(recall.openedAt)}</td><td>{recall.lotIds.length}</td><td><Badge tone={recall.state === 'active' ? 'danger' : 'neutral'}>{recall.state}</Badge></td></tr>)}</tbody></table></div>}</Card>}
      {view === 'temperature' && <div className="dashboard-grid"><Card><CardHeader title="Cold-storage zones" description="Configured safe ranges" /><div className="ops-checklist">{advanced.locations.filter((entry) => entry.temperatureMinimum !== undefined).map((entry) => <div key={entry.id}><Thermometer /><span><strong>{entry.name}</strong> · {entry.temperatureMinimum}°C to {entry.temperatureMaximum}°C</span></div>)}</div></Card><Card><CardHeader title="Recent readings" description="Exceptions require disposition and corrective action" />{advanced.temperatureReadings.length ? <div className="hours-list">{advanced.temperatureReadings.slice(0, 8).map((reading) => <div key={reading.id}><span className="avatar small"><Thermometer /></span><div><strong>{reading.celsius}°C · {reading.deviceAlias}</strong><span>{formatDate(reading.measuredAt, true)}</span></div><Badge tone={reading.disposition === 'accepted' ? 'success' : 'danger'}>{reading.disposition}</Badge></div>)}</div> : <div className="empty-state"><Thermometer /><h3>No readings recorded</h3><p>Receiving and storage readings will appear here.</p></div>}</Card></div>}
      <Dialog open={locationOpen} onClose={() => setLocationOpen(false)} title="Add storage location" description="Location capacity and zone are used by receiving and load planning."><form onSubmit={addLocation}><div className="form-grid"><Field label="Location name"><input required value={location.name} onChange={(event) => setLocation({ ...location, name: event.target.value })} placeholder="Dry B / 02" /></Field><Field label="Storage zone"><select value={location.zone} onChange={(event) => setLocation({ ...location, zone: event.target.value as StorageLocation['zone'] })}><option value="ambient">Ambient</option><option value="refrigerated">Refrigerated</option><option value="frozen">Frozen</option></select></Field><Field label="Capacity"><input type="number" min="1" value={location.capacity} onChange={(event) => setLocation({ ...location, capacity: Number(event.target.value) })} /></Field>{location.zone !== 'ambient' && <><Field label="Minimum °C"><input type="number" value={location.temperatureMinimum ?? ''} onChange={(event) => setLocation({ ...location, temperatureMinimum: Number(event.target.value) })} /></Field><Field label="Maximum °C"><input type="number" value={location.temperatureMaximum ?? ''} onChange={(event) => setLocation({ ...location, temperatureMaximum: Number(event.target.value) })} /></Field></>}</div><div className="dialog-actions"><Button type="button" variant="secondary" onClick={() => setLocationOpen(false)}>Cancel</Button><Button type="submit"><MapPin /> Add location</Button></div></form></Dialog>
    </>
  )
}
