import { useMemo, useState } from 'react'
import {
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  PackageCheck,
  Plus,
  Route,
  Send,
  Snowflake,
  Truck,
} from 'lucide-react'
import { useAdvanced } from '../data/AdvancedContext'
import { usePantry } from '../data/PantryContext'
import {
  evaluateColdChain,
  manifestCapacity,
  reconcileManifest,
  transitionRoute,
  validateProofOfDelivery,
  validateRoute,
  validateVehicle,
} from '../domain/caseLogisticsService'
import {
  allocateTransferFEFO,
  transitionTransfer,
  validateAgencyTransfer,
} from '../domain/supplyService'
import type {
  AgencyTransfer,
  PartnerAgency,
} from '../domain/supplyService'
import type {
  ChainOfCustodyReading,
  MobileRoute,
  MobileStop,
  ProofOfDelivery,
  RouteManifestLine,
  Vehicle,
} from '../domain/advancedTypes'
import { todayISO } from '../domain/rules'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Dialog,
  EmptyState,
  Field,
  formatDate,
  InlineAlert,
  PageHeader,
  Progress,
  Stat,
} from '../components/ui'

type FieldTab = 'fleet' | 'routes' | 'manifest' | 'cold-chain' | 'proof' | 'partners' | 'orders' | 'reporting'

export function MobilePartnerWorkspace() {
  const { state, actions } = useAdvanced()
  const { state: pantry } = usePantry()
  const [tab, setTab] = useState<FieldTab>('fleet')
  const [vehicleOpen, setVehicleOpen] = useState(false)
  const [routeOpen, setRouteOpen] = useState(false)
  const [stopOpen, setStopOpen] = useState(false)
  const [partnerOpen, setPartnerOpen] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)
  const [selectedRouteId, setSelectedRouteId] = useState(state.routes[0]?.id ?? '')
  const [selectedAgencyId, setSelectedAgencyId] = useState(state.agencies[0]?.id ?? '')
  const [message, setMessage] = useState('')
  const selectedRoute = state.routes.find((route) => route.id === selectedRouteId)
  const selectedVehicle = state.vehicles.find((vehicle) => vehicle.id === selectedRoute?.vehicleId)
  const selectedStops = state.stops.filter((stop) => stop.routeId === selectedRouteId)
  const selectedManifest = state.manifests.filter((line) => line.routeId === selectedRouteId)
  const capacity = selectedVehicle
    ? manifestCapacity(selectedManifest, pantry.lots, selectedVehicle)
    : undefined
  const readings = useMemo<ChainOfCustodyReading[]>(() => state.temperatureLogs
    .filter((reading) => reading.locationId === selectedRouteId)
    .map((reading) => ({
      id: reading.id,
      routeId: selectedRouteId,
      zone: reading.maximum <= -10 ? 'frozen' : 'refrigerated',
      celsius: reading.celsius,
      recordedAt: reading.recordedAt,
      recordedBy: reading.recordedBy,
      withinRange: reading.celsius >= reading.minimum && reading.celsius <= reading.maximum,
      correctiveAction: reading.correctiveAction,
    })), [state.temperatureLogs, selectedRouteId])
  const requiredZones = selectedManifest
    .map((line) => line.storageZone)
    .filter((zone): zone is 'refrigerated' | 'frozen' => zone !== 'ambient')
  const coldChain = evaluateColdChain(readings, selectedRouteId, [...new Set(requiredZones)])
  const tabs: Array<{ id: FieldTab; label: string; icon: typeof Truck }> = [
    { id: 'fleet', label: 'Fleet', icon: Truck },
    { id: 'routes', label: 'Routes & stops', icon: Route },
    { id: 'manifest', label: 'Load manifest', icon: PackageCheck },
    { id: 'cold-chain', label: 'Cold chain', icon: Snowflake },
    { id: 'proof', label: 'Proof & returns', icon: ClipboardCheck },
    { id: 'partners', label: 'Partners', icon: Building2 },
    { id: 'orders', label: 'Agency orders', icon: Send },
    { id: 'reporting', label: 'Monthly reporting', icon: FileCheck2 },
  ]
  return (
    <>
      <PageHeader
        eyebrow="Field logistics"
        title="Mobile pantry & partner portal"
        description="Plan safe routes, reconcile lot-level loads, and coordinate compliant partner allocations."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => setPartnerOpen(true)}
            >
              <Building2 />
              Add partner
            </Button>
            <Button onClick={() => setRouteOpen(true)}>
              <Plus />
              Plan route
            </Button>
          </>
        }
      />
      <div className="stats-grid compact">
        <Stat
          label="Active vehicles"
          value={state.vehicles.filter((vehicle) => vehicle.active).length}
          icon={<Truck />}
        />
        <Stat
          label="Open routes"
          value={state.routes.filter((route) => !['completed', 'cancelled'].includes(route.status)).length}
          icon={<Route />}
        />
        <Stat
          label="Active partners"
          value={state.agencies.filter((agency) => agency.active).length}
          icon={<Building2 />}
        />
        <Stat
          label="Transfers in progress"
          value={state.transfers.filter((transfer) => !['received', 'cancelled'].includes(transfer.status)).length}
          icon={<PackageCheck />}
        />
      </div>
      <div
        className="ops-tabs"
        role="tablist"
        aria-label="Mobile and partner sections"
      >
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'active' : ''}
            onClick={() => setTab(id)}
          >
            <Icon />
            {label}
          </button>
        ))}
      </div>
      {message && <InlineAlert tone="success">{message}</InlineAlert>}
      {tab === 'fleet' && (
        <FleetPanel
          vehicles={state.vehicles}
          onAdd={() => setVehicleOpen(true)}
          onToggle={(vehicle) => actions.update('vehicles', vehicle.id, { active: !vehicle.active })}
        />
      )}
      {tab === 'routes' && (
        <RoutesPanel
          routes={state.routes}
          vehicles={state.vehicles}
          stops={state.stops}
          selectedRouteId={selectedRouteId}
          onSelect={setSelectedRouteId}
          onAddRoute={() => setRouteOpen(true)}
          onAddStop={() => setStopOpen(true)}
          onTransition={(route, status) => {
            const updated = transitionRoute(
              route,
              status,
              state.manifests.filter((line) => line.routeId === route.id),
            )
            actions.update('routes', route.id, updated)
            setMessage(`${route.name} moved to ${status}.`)
          }}
        />
      )}
      {tab === 'manifest' && (
        <ManifestPanel
          route={selectedRoute}
          vehicle={selectedVehicle}
          manifest={selectedManifest}
          lots={pantry.lots}
          items={pantry.items}
          capacity={capacity}
          onAdd={(line) => actions.add('manifests', line)}
          onUpdate={(id, patch) => actions.update('manifests', id, patch)}
        />
      )}
      {tab === 'cold-chain' && (
        <ColdChainPanel
          route={selectedRoute}
          readings={readings}
          result={coldChain}
          onAdd={(zone, celsius, minimum, maximum, correctiveAction) => {
            actions.add('temperatureLogs', {
              id: `route-temp-${Date.now()}`,
              locationId: selectedRouteId,
              recordedAt: new Date().toISOString(),
              celsius,
              minimum,
              maximum,
              recordedBy: 'Route operator',
              correctiveAction,
            })
            setMessage(`${zone} route reading recorded.`)
          }}
        />
      )}
      {tab === 'proof' && (
        <ProofPanel
          route={selectedRoute}
          stops={selectedStops}
          manifest={selectedManifest}
          onReconcile={(line, distributed, returned) => actions.update('manifests', line.id, {
            quantityDistributed: distributed,
            quantityReturned: returned,
          })}
        />
      )}
      {tab === 'partners' && (
        <PartnersPanel
          agencies={state.agencies}
          selectedId={selectedAgencyId}
          onSelect={setSelectedAgencyId}
          onAdd={() => setPartnerOpen(true)}
          onToggle={(agency) => actions.update('agencies', agency.id, { active: !agency.active })}
        />
      )}
      {tab === 'orders' && (
        <AgencyOrdersPanel
          transfers={state.transfers}
          agencies={state.agencies}
          items={pantry.items}
          onAdd={() => setTransferOpen(true)}
          onAllocate={(transfer) => {
            const agency = state.agencies.find((entry) => entry.id === transfer.agencyId)
            if (!agency) return
            const allocated = allocateTransferFEFO(transfer, pantry.lots, pantry.items, agency)
            actions.update('transfers', transfer.id, allocated)
            setMessage(`${transfer.number} allocated by FEFO.`)
          }}
          onTransition={(transfer, status) => {
            const updated = transitionTransfer(transfer, status, 'Local supervisor')
            actions.update('transfers', transfer.id, updated)
          }}
        />
      )}
      {tab === 'reporting' && (
        <PartnerReportingPanel
          agencies={state.agencies}
          transfers={state.transfers}
        />
      )}
      <VehicleDialog
        open={vehicleOpen}
        onClose={() => setVehicleOpen(false)}
        onSave={(vehicle) => {
          actions.add('vehicles', vehicle)
          setVehicleOpen(false)
          setMessage(`${vehicle.name} added to fleet.`)
        }}
      />
      <RouteDialog
        open={routeOpen}
        onClose={() => setRouteOpen(false)}
        vehicles={state.vehicles}
        onSave={(route) => {
          actions.add('routes', route)
          setSelectedRouteId(route.id)
          setRouteOpen(false)
          setMessage(`${route.name} route created.`)
        }}
      />
      <StopDialog
        open={stopOpen}
        onClose={() => setStopOpen(false)}
        routeId={selectedRouteId}
        sequence={selectedStops.length + 1}
        onSave={(stop) => {
          actions.add('stops', stop)
          setStopOpen(false)
          setMessage(`${stop.name} added to route.`)
        }}
      />
      <PartnerDialog
        open={partnerOpen}
        onClose={() => setPartnerOpen(false)}
        onSave={(agency) => {
          actions.add('agencies', agency)
          setPartnerOpen(false)
          setMessage(`${agency.name} partner profile created.`)
        }}
      />
      <TransferDialog
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        agencies={state.agencies}
        items={pantry.items}
        onSave={(transfer) => {
          actions.add('transfers', transfer)
          setTransferOpen(false)
          setMessage(`${transfer.number} agency request created.`)
        }}
      />
    </>
  )
}

function FleetPanel({
  vehicles,
  onAdd,
  onToggle,
}: {
  vehicles: Vehicle[]
  onAdd(): void
  onToggle(vehicle: Vehicle): void
}) {
  return (
    <Card>
      <CardHeader
        title="Mobile fleet"
        description="Vehicle inspection, total weight, and zone-specific load capacity"
        action={<Button onClick={onAdd}>Add vehicle</Button>}
      />
      {vehicles.length ? (
        <div className="fleet-grid">
          {vehicles.map((vehicle) => {
            const issues = validateVehicle(vehicle)
            return (
              <article
                className="entity-card"
                key={vehicle.id}
              >
                <div className="entity-card-top">
                  <span className="avatar"><Truck /></span>
                  <Badge tone={vehicle.active ? 'success' : 'neutral'}>
                    {vehicle.active ? 'active' : 'inactive'}
                  </Badge>
                </div>
                <h3>{vehicle.name}</h3>
                <p>{vehicle.vehicleType} · {vehicle.plateAlias}</p>
                <dl>
                  <div>
                    <dt>Maximum load</dt>
                    <dd>{vehicle.maximumWeight} lb</dd>
                  </div>
                  <div>
                    <dt>Inspection due</dt>
                    <dd>{formatDate(vehicle.inspectionDueOn)}</dd>
                  </div>
                </dl>
                <div className="capacity-chips">
                  <span>Ambient {vehicle.ambientCapacity}</span>
                  <span>Cooler {vehicle.refrigeratedCapacity}</span>
                  <span>Frozen {vehicle.frozenCapacity}</span>
                </div>
                {issues.length > 0 && <InlineAlert tone="danger">{issues[0].message}</InlineAlert>}
                <Button
                  variant="secondary"
                  onClick={() => onToggle(vehicle)}
                >
                  {vehicle.active ? 'Deactivate' : 'Activate'}
                </Button>
              </article>
            )
          })}
        </div>
      ) : (
        <EmptyState
          title="No vehicles"
          description="Add an inspected vehicle before planning a mobile route."
        />
      )}
    </Card>
  )
}

function RoutesPanel({
  routes,
  vehicles,
  stops,
  selectedRouteId,
  onSelect,
  onAddRoute,
  onAddStop,
  onTransition,
}: {
  routes: MobileRoute[]
  vehicles: Vehicle[]
  stops: MobileStop[]
  selectedRouteId: string
  onSelect(id: string): void
  onAddRoute(): void
  onAddStop(): void
  onTransition(route: MobileRoute, status: MobileRoute['status']): void
}) {
  const route = routes.find((entry) => entry.id === selectedRouteId)
  const routeStops = stops.filter((stop) => stop.routeId === selectedRouteId)
  const issues = route
    ? validateRoute(route, vehicles.find((vehicle) => vehicle.id === route.vehicleId), routeStops)
    : []
  const next: Partial<Record<MobileRoute['status'], MobileRoute['status']>> = {
    draft: 'loading',
    loading: 'dispatched',
    dispatched: 'completed',
  }
  return (
    <div className="field-split">
      <Card>
        <CardHeader
          title="Route plans"
          description="Select a route to manage ordered stops"
          action={<Button onClick={onAddRoute}>New route</Button>}
        />
        <div className="route-selector">
          {routes.map((entry) => (
            <button
              key={entry.id}
              className={entry.id === selectedRouteId ? 'active' : ''}
              onClick={() => onSelect(entry.id)}
            >
              <span className="avatar small"><Route /></span>
              <span>
                <strong>{entry.name}</strong>
                <small>{formatDate(entry.serviceDate)} · {entry.status}</small>
              </span>
              <Badge>{stops.filter((stop) => stop.routeId === entry.id).length} stops</Badge>
            </button>
          ))}
          {!routes.length && (
            <EmptyState
              title="No routes"
              description="Create a route, assign an active vehicle, then add ordered stops."
            />
          )}
        </div>
      </Card>
      <Card>
        <CardHeader
          title={route?.name ?? 'Route stops'}
          description={route ? `${vehicles.find((vehicle) => vehicle.id === route.vehicleId)?.name ?? 'No vehicle'} · ${route.status}` : 'Select a route'}
          action={route && <Button variant="secondary" onClick={onAddStop}><Plus /> Add stop</Button>}
        />
        {route && (
          <>
            {issues.length > 0 && <InlineAlert tone="danger">{issues[0].message}</InlineAlert>}
            <div className="route-line">
              {routeStops.toSorted((left, right) => left.sequence - right.sequence).map((stop) => (
                <div key={stop.id}>
                  <span>{stop.sequence}</span>
                  <div>
                    <strong>{stop.name}</strong>
                    <small>{formatDate(stop.serviceStartsAt, true)} · capacity {stop.appointmentCapacity + stop.walkInCapacity}</small>
                  </div>
                  <Badge>{stop.status}</Badge>
                </div>
              ))}
            </div>
            {next[route.status] && (
              <div className="dialog-actions">
                <Button
                  disabled={issues.length > 0}
                  onClick={() => onTransition(route, next[route.status]!)}
                >
                  Move to {next[route.status]}
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  )
}

function ManifestPanel({
  route,
  vehicle,
  manifest,
  lots,
  items,
  capacity,
  onAdd,
  onUpdate,
}: {
  route?: MobileRoute
  vehicle?: Vehicle
  manifest: RouteManifestLine[]
  lots: ReturnType<typeof usePantry>['state']['lots']
  items: ReturnType<typeof usePantry>['state']['items']
  capacity?: ReturnType<typeof manifestCapacity>
  onAdd(value: RouteManifestLine): void
  onUpdate(id: string, patch: Partial<RouteManifestLine>): void
}) {
  const [lotId, setLotId] = useState('')
  const [quantity, setQuantity] = useState(1)
  const lot = lots.find((entry) => entry.id === lotId)
  const item = items.find((entry) => entry.id === lot?.itemId)
  if (!route || !vehicle) {
    return <Card><EmptyState title="Select a route" description="Choose a route before building its load manifest." /></Card>
  }
  return (
    <div className="dashboard-grid">
      <Card>
        <CardHeader
          title="Load manifest"
          description="Every line preserves item and lot traceability"
        />
        <div className="ops-form-body">
          <div className="form-grid">
            <Field label="Inventory lot">
              <select value={lotId} onChange={(event) => setLotId(event.target.value)}>
                <option value="">Select available lot</option>
                {lots.filter((entry) => entry.status === 'available' && entry.quantityAvailable > 0).map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.id.toUpperCase()} · {items.find((candidate) => candidate.id === entry.itemId)?.name} · {entry.quantityAvailable} available
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Load quantity">
              <input
                type="number"
                min="0.01"
                max={lot?.quantityAvailable}
                step="0.01"
                value={quantity}
                onChange={(event) => setQuantity(Number(event.target.value))}
              />
            </Field>
          </div>
          <Button
            disabled={!lot || !item || quantity <= 0 || quantity > (lot?.quantityAvailable ?? 0)}
            onClick={() => {
              if (!lot || !item) return
              onAdd({
                id: `manifest-${Date.now()}`,
                routeId: route.id,
                lotId: lot.id,
                itemId: item.id,
                quantityLoaded: quantity,
                quantityDistributed: 0,
                quantityReturned: 0,
                storageZone: item.storage,
              })
              setLotId('')
              setQuantity(1)
            }}
          >
            Add manifest line
          </Button>
        </div>
        {manifest.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Item / lot</th>
                  <th>Zone</th>
                  <th>Loaded</th>
                  <th>Distributed</th>
                  <th>Returned</th>
                  <th>Balance</th>
                </tr>
              </thead>
              <tbody>
                {manifest.map((line) => {
                  const issues = reconcileManifest(line)
                  return (
                    <tr key={line.id}>
                      <td><strong>{items.find((entry) => entry.id === line.itemId)?.name}</strong><span className="table-sub">{line.lotId.toUpperCase()}</span></td>
                      <td><Badge>{line.storageZone}</Badge></td>
                      <td>{line.quantityLoaded}</td>
                      <td><input aria-label="Distributed quantity" type="number" min="0" max={line.quantityLoaded} value={line.quantityDistributed} onChange={(event) => onUpdate(line.id, { quantityDistributed: Number(event.target.value) })} /></td>
                      <td><input aria-label="Returned quantity" type="number" min="0" max={line.quantityLoaded} value={line.quantityReturned} onChange={(event) => onUpdate(line.id, { quantityReturned: Number(event.target.value) })} /></td>
                      <td><Badge tone={issues.length ? 'warning' : 'success'}>{issues.length ? 'unbalanced' : 'balanced'}</Badge></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="Manifest is empty" description="Add traceable lots before dispatching the route." />
        )}
      </Card>
      <Card>
        <CardHeader
          title="Vehicle capacity"
          description={`${vehicle.name} zone limits`}
        />
        {capacity && (
          <div className="capacity-panel">
            <Progress value={capacity.totalWeight} max={vehicle.maximumWeight} label="Total weight" />
            <Progress value={capacity.zoneUsage.ambient} max={vehicle.ambientCapacity} label="Ambient" />
            <Progress value={capacity.zoneUsage.refrigerated} max={vehicle.refrigeratedCapacity} label="Refrigerated" />
            <Progress value={capacity.zoneUsage.frozen} max={vehicle.frozenCapacity} label="Frozen" />
            <InlineAlert tone={capacity.allowed ? 'success' : 'danger'}>
              {capacity.allowed ? 'Load is within vehicle capacity.' : capacity.violations.join(' ')}
            </InlineAlert>
          </div>
        )}
      </Card>
    </div>
  )
}

function ColdChainPanel({
  route,
  readings,
  result,
  onAdd,
}: {
  route?: MobileRoute
  readings: ChainOfCustodyReading[]
  result: ReturnType<typeof evaluateColdChain>
  onAdd(zone: 'refrigerated' | 'frozen', celsius: number, minimum: number, maximum: number, action: string): void
}) {
  const [zone, setZone] = useState<'refrigerated' | 'frozen'>('refrigerated')
  const [celsius, setCelsius] = useState(3)
  const [action, setAction] = useState('')
  if (!route) return <Card><EmptyState title="Select a route" description="Choose a route before recording cold-chain readings." /></Card>
  const range = zone === 'frozen' ? { minimum: -24, maximum: -18 } : { minimum: 0, maximum: 5 }
  const inRange = celsius >= range.minimum && celsius <= range.maximum
  return (
    <div className="dashboard-grid">
      <Card>
        <CardHeader title="Record route temperature" description="Record at departure, after exceptions, and at return" />
        <div className="ops-form-body">
          <div className="form-grid">
            <Field label="Zone"><select value={zone} onChange={(event) => setZone(event.target.value as typeof zone)}><option value="refrigerated">Refrigerated</option><option value="frozen">Frozen</option></select></Field>
            <Field label="Measured °C"><input type="number" step="0.1" value={celsius} onChange={(event) => setCelsius(Number(event.target.value))} /></Field>
          </div>
          {!inRange && <Field label="Corrective action"><textarea rows={3} value={action} onChange={(event) => setAction(event.target.value)} placeholder="Moved product, verified alternate unit, contacted supervisor…" /></Field>}
          <InlineAlert tone={inRange ? 'success' : action.trim() ? 'warning' : 'danger'}>
            {inRange ? 'Reading is within the configured range.' : action.trim() ? 'Exception has a documented corrective action.' : 'Out-of-range reading requires corrective action.'}
          </InlineAlert>
          <Button disabled={!inRange && action.trim().length < 5} onClick={() => onAdd(zone, celsius, range.minimum, range.maximum, action)}>Record reading</Button>
        </div>
      </Card>
      <Card>
        <CardHeader title="Chain-of-custody status" description="Required zones need readings; unresolved exceptions block compliance" />
        <div className="cold-status">
          <span className={result.compliant ? 'good' : 'bad'}>{result.compliant ? <CheckCircle2 /> : <Snowflake />}</span>
          <div><strong>{result.compliant ? 'Cold chain complete' : 'Cold chain incomplete'}</strong><p>{result.missingZones.length ? `Missing readings: ${result.missingZones.join(', ')}.` : `${result.exceptions.length} unresolved exception(s).`}</p></div>
        </div>
        <div className="hours-list">
          {readings.map((reading) => (
            <div key={reading.id}>
              <span className="avatar small"><Snowflake /></span>
              <div><strong>{reading.celsius}°C · {reading.zone}</strong><span>{formatDate(reading.recordedAt, true)}</span></div>
              <Badge tone={reading.withinRange ? 'success' : reading.correctiveAction ? 'warning' : 'danger'}>{reading.withinRange ? 'in range' : 'exception'}</Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}

function ProofPanel({
  route,
  stops,
  manifest,
  onReconcile,
}: {
  route?: MobileRoute
  stops: MobileStop[]
  manifest: RouteManifestLine[]
  onReconcile(line: RouteManifestLine, distributed: number, returned: number): void
}) {
  const [stopId, setStopId] = useState('')
  const [recipientRole, setRecipientRole] = useState('')
  const [signatureAlias, setSignatureAlias] = useState('')
  if (!route) return <Card><EmptyState title="Select a route" description="Choose a route before recording delivery proof." /></Card>
  const stop = stops.find((entry) => entry.id === stopId)
  const proof: ProofOfDelivery = {
    id: 'proof-draft',
    routeId: route.id,
    stopId,
    recordedAt: `${todayISO()}T12:00:00Z`,
    recipientRole,
    signatureAlias,
    manifestLineCount: manifest.length,
    exceptions: [],
    notes: '',
  }
  const issues = stop ? validateProofOfDelivery(proof, stop, manifest) : [{ field: 'stopId', message: 'Select a stop.' }]
  return (
    <div className="dashboard-grid">
      <Card>
        <CardHeader title="Proof of delivery" description="Use a recipient role and signature alias, not a full personal name" />
        <div className="ops-form-body">
          <Field label="Stop"><select value={stopId} onChange={(event) => setStopId(event.target.value)}><option value="">Select stop</option>{stops.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></Field>
          <div className="form-grid">
            <Field label="Recipient role"><input value={recipientRole} onChange={(event) => setRecipientRole(event.target.value)} placeholder="Site coordinator" /></Field>
            <Field label="Signature alias"><input value={signatureAlias} onChange={(event) => setSignatureAlias(event.target.value)} placeholder="Coordinator initials" /></Field>
          </div>
          {issues.length ? <InlineAlert tone="warning">{issues[0].message}</InlineAlert> : <InlineAlert tone="success">Proof metadata is complete.</InlineAlert>}
        </div>
      </Card>
      <Card>
        <CardHeader title="Return reconciliation" description="Distributed plus returned must equal loaded for every line" />
        <div className="reconcile-list">
          {manifest.map((line) => {
            const issues = reconcileManifest(line)
            return (
              <div key={line.id}>
                <div><strong>{line.lotId.toUpperCase()}</strong><span>{line.quantityLoaded} loaded</span></div>
                <Field label="Distributed"><input type="number" min="0" max={line.quantityLoaded} value={line.quantityDistributed} onChange={(event) => onReconcile(line, Number(event.target.value), line.quantityReturned)} /></Field>
                <Field label="Returned"><input type="number" min="0" max={line.quantityLoaded} value={line.quantityReturned} onChange={(event) => onReconcile(line, line.quantityDistributed, Number(event.target.value))} /></Field>
                <Badge tone={issues.length ? 'warning' : 'success'}>{issues.length ? 'open' : 'balanced'}</Badge>
              </div>
            )
          })}
        </div>
      </Card>
    </div>
  )
}

function PartnersPanel({
  agencies,
  selectedId,
  onSelect,
  onAdd,
  onToggle,
}: {
  agencies: PartnerAgency[]
  selectedId: string
  onSelect(id: string): void
  onAdd(): void
  onToggle(agency: PartnerAgency): void
}) {
  return (
    <Card>
      <CardHeader title="Partner agency directory" description="Compliance and storage capability gate order eligibility" action={<Button onClick={onAdd}>Add partner</Button>} />
      <div className="partner-grid">
        {agencies.map((agency) => (
          <article className={`entity-card ${selectedId === agency.id ? 'selected' : ''}`} key={agency.id} onClick={() => onSelect(agency.id)}>
            <div className="entity-card-top"><span className="avatar"><Building2 /></span><Badge tone={agency.active ? 'success' : 'neutral'}>{agency.active ? 'active' : 'inactive'}</Badge></div>
            <h3>{agency.name}</h3>
            <p>{agency.agencyCode} · {agency.serviceArea}</p>
            <div className="tag-list">{agency.storageCapabilities.map((capability) => <span className="tag" key={capability}>{capability}</span>)}</div>
            <dl><div><dt>Monthly households</dt><dd>{agency.monthlyHouseholds}</dd></div><div><dt>Compliance expiry</dt><dd>{formatDate(agency.complianceExpiresOn)}</dd></div></dl>
            <Button variant="secondary" onClick={(event) => { event.stopPropagation(); onToggle(agency) }}>{agency.active ? 'Suspend ordering' : 'Reactivate'}</Button>
          </article>
        ))}
      </div>
    </Card>
  )
}

function AgencyOrdersPanel({
  transfers,
  agencies,
  items,
  onAdd,
  onAllocate,
  onTransition,
}: {
  transfers: AgencyTransfer[]
  agencies: PartnerAgency[]
  items: ReturnType<typeof usePantry>['state']['items']
  onAdd(): void
  onAllocate(transfer: AgencyTransfer): void
  onTransition(transfer: AgencyTransfer, status: AgencyTransfer['status']): void
}) {
  return (
    <Card>
      <CardHeader title="Agency ordering & allocation" description="Approved quantities are allocated by FEFO within partner storage capability" action={<Button onClick={onAdd}>New agency order</Button>} />
      {transfers.length ? (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Order</th><th>Agency</th><th>Needed</th><th>Lines</th><th>Validation</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {transfers.map((transfer) => {
                const issues = validateAgencyTransfer(transfer, agencies, items)
                return (
                  <tr key={transfer.id}>
                    <td><strong>{transfer.number}</strong></td>
                    <td>{agencies.find((agency) => agency.id === transfer.agencyId)?.name}</td>
                    <td>{formatDate(transfer.neededBy)}</td>
                    <td>{transfer.lines.length}</td>
                    <td><Badge tone={issues.length ? 'danger' : 'success'}>{issues.length ? `${issues.length} issue(s)` : 'ready'}</Badge></td>
                    <td><Badge>{transfer.status}</Badge></td>
                    <td>
                      {transfer.status === 'approved' && <Button variant="secondary" onClick={() => onAllocate(transfer)}>Allocate FEFO</Button>}
                      {transfer.status === 'picking' && <Button variant="secondary" onClick={() => onTransition(transfer, 'in-transit')}>Dispatch</Button>}
                      {transfer.status === 'in-transit' && <Button variant="secondary" onClick={() => onTransition(transfer, 'received')}>Confirm receipt</Button>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : <EmptyState title="No agency orders" description="Create an approved request, allocate traceable lots, then dispatch and confirm receipt." />}
    </Card>
  )
}

function PartnerReportingPanel({
  agencies,
  transfers,
}: {
  agencies: PartnerAgency[]
  transfers: AgencyTransfer[]
}) {
  return (
    <div className="dashboard-grid">
      <Card>
        <CardHeader title="Partner supply summary" description="Operational transfer metrics by agency" />
        <div className="donut-legend">
          {agencies.map((agency) => {
            const agencyTransfers = transfers.filter((transfer) => transfer.agencyId === agency.id)
            const quantity = agencyTransfers.flatMap((transfer) => transfer.lines).reduce((sum, line) => sum + line.approvedQuantity, 0)
            return <div key={agency.id}><span className="legend-dot" /><span>{agency.name}</span><strong>{quantity} units</strong></div>
          })}
        </div>
      </Card>
      <Card>
        <CardHeader title="Monthly certification" description="Partner-reported outcomes remain aggregate and reviewable" />
        <div className="ops-checklist">
          {['Households served', 'People served', 'Pounds distributed', 'Inventory remaining', 'Loss and disposal', 'Compliance attestation'].map((item) => <div key={item}><FileCheck2 /><span>{item}</span></div>)}
        </div>
        <InlineAlert tone="warning">Monthly reports are simulated locally; no external partner portal receives data.</InlineAlert>
      </Card>
    </div>
  )
}

function VehicleDialog({ open, onClose, onSave }: { open: boolean; onClose(): void; onSave(value: Vehicle): void }) {
  const [name, setName] = useState('')
  const [maximumWeight, setMaximumWeight] = useState(1000)
  const [ambientCapacity, setAmbientCapacity] = useState(500)
  const [refrigeratedCapacity, setRefrigeratedCapacity] = useState(0)
  const [frozenCapacity, setFrozenCapacity] = useState(0)
  const [draftId] = useState(() => Date.now().toString(36))
  const vehicle: Vehicle = { id: `vehicle-${draftId}`, name, vehicleType: refrigeratedCapacity > 0 ? 'refrigerated-truck' : 'van', plateAlias: `DEMO-${draftId.slice(-4)}`, maximumWeight, ambientCapacity, refrigeratedCapacity, frozenCapacity, active: true, inspectionDueOn: todayISO(), mileage: 0 }
  const issues = validateVehicle(vehicle)
  return (
    <Dialog open={open} onClose={onClose} title="Add fleet vehicle" description="Configure total and independent storage-zone capacities.">
      <form onSubmit={(event) => { event.preventDefault(); if (!issues.length) onSave(vehicle) }}>
        <Field label="Vehicle name"><input value={name} onChange={(event) => setName(event.target.value)} /></Field>
        <div className="form-grid">
          <Field label="Maximum weight"><input type="number" min="1" value={maximumWeight} onChange={(event) => setMaximumWeight(Number(event.target.value))} /></Field>
          <Field label="Ambient capacity"><input type="number" min="0" value={ambientCapacity} onChange={(event) => setAmbientCapacity(Number(event.target.value))} /></Field>
          <Field label="Refrigerated capacity"><input type="number" min="0" value={refrigeratedCapacity} onChange={(event) => setRefrigeratedCapacity(Number(event.target.value))} /></Field>
          <Field label="Frozen capacity"><input type="number" min="0" value={frozenCapacity} onChange={(event) => setFrozenCapacity(Number(event.target.value))} /></Field>
        </div>
        {issues.length > 0 && name && <InlineAlert tone="danger">{issues[0].message}</InlineAlert>}
        <div className="dialog-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" disabled={issues.length > 0}>Add vehicle</Button></div>
      </form>
    </Dialog>
  )
}

function RouteDialog({ open, onClose, vehicles, onSave }: { open: boolean; onClose(): void; vehicles: Vehicle[]; onSave(value: MobileRoute): void }) {
  const [name, setName] = useState('')
  const [vehicleId, setVehicleId] = useState('')
  const [draftId] = useState(() => Date.now().toString(36))
  const route: MobileRoute = { id: `route-${draftId}`, name, serviceDate: todayISO(), vehicleId, status: 'draft', startsAt: `${todayISO()}T09:00:00Z`, expectedReturnAt: `${todayISO()}T15:00:00Z`, notes: '' }
  return (
    <Dialog open={open} onClose={onClose} title="Plan mobile route" description="Choose an active inspected vehicle, then add ordered service stops.">
      <form onSubmit={(event) => { event.preventDefault(); onSave(route) }}>
        <Field label="Route name"><input required minLength={3} value={name} onChange={(event) => setName(event.target.value)} /></Field>
        <Field label="Vehicle"><select required value={vehicleId} onChange={(event) => setVehicleId(event.target.value)}><option value="">Select active vehicle</option>{vehicles.filter((vehicle) => vehicle.active).map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.name}</option>)}</select></Field>
        <div className="dialog-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" disabled={!name || !vehicleId}>Create route</Button></div>
      </form>
    </Dialog>
  )
}

function StopDialog({ open, onClose, routeId, sequence, onSave }: { open: boolean; onClose(): void; routeId: string; sequence: number; onSave(value: MobileStop): void }) {
  const [name, setName] = useState('')
  const [appointmentCapacity, setAppointmentCapacity] = useState(20)
  const [walkInCapacity, setWalkInCapacity] = useState(10)
  const [draftId] = useState(() => Date.now().toString(36))
  const stop: MobileStop = { id: `stop-${draftId}`, routeId, sequence, name, addressAlias: 'Fictional service site', appointmentCapacity, walkInCapacity, serviceStartsAt: `${todayISO()}T10:00:00Z`, serviceEndsAt: `${todayISO()}T12:00:00Z`, status: 'planned', householdsServed: 0, peopleServed: 0 }
  return (
    <Dialog open={open} onClose={onClose} title="Add route stop" description="Set explicit appointment and walk-in capacity.">
      <form onSubmit={(event) => { event.preventDefault(); onSave(stop) }}>
        <Field label="Stop name"><input required value={name} onChange={(event) => setName(event.target.value)} /></Field>
        <div className="form-grid"><Field label="Appointment capacity"><input type="number" min="0" value={appointmentCapacity} onChange={(event) => setAppointmentCapacity(Number(event.target.value))} /></Field><Field label="Walk-in capacity"><input type="number" min="0" value={walkInCapacity} onChange={(event) => setWalkInCapacity(Number(event.target.value))} /></Field></div>
        <div className="dialog-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" disabled={!routeId || !name}>Add stop</Button></div>
      </form>
    </Dialog>
  )
}

function PartnerDialog({ open, onClose, onSave }: { open: boolean; onClose(): void; onSave(value: PartnerAgency): void }) {
  const [name, setName] = useState('')
  const [serviceArea, setServiceArea] = useState('')
  const [refrigerated, setRefrigerated] = useState(false)
  const [draftId] = useState(() => Date.now().toString(36))
  const agency: PartnerAgency = { id: `agency-${draftId}`, name, agencyCode: `AG-${draftId.slice(-5).toUpperCase()}`, serviceArea, contactRole: 'Program desk', email: 'programs@partner.example', phone: '(555) 010-0899', active: true, storageCapabilities: refrigerated ? ['ambient', 'refrigerated'] : ['ambient'], monthlyHouseholds: 0, complianceExpiresOn: todayISO(), notes: '' }
  return (
    <Dialog open={open} onClose={onClose} title="Onboard partner agency" description="Use organization contacts and verify storage capability before ordering.">
      <form onSubmit={(event) => { event.preventDefault(); onSave(agency) }}>
        <Field label="Agency name"><input required minLength={3} value={name} onChange={(event) => setName(event.target.value)} /></Field>
        <Field label="Service area"><input required value={serviceArea} onChange={(event) => setServiceArea(event.target.value)} /></Field>
        <label className="check"><input type="checkbox" checked={refrigerated} onChange={(event) => setRefrigerated(event.target.checked)} /> Verified refrigerated storage</label>
        <div className="dialog-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" disabled={!name || !serviceArea}>Create partner</Button></div>
      </form>
    </Dialog>
  )
}

function TransferDialog({ open, onClose, agencies, items, onSave }: { open: boolean; onClose(): void; agencies: PartnerAgency[]; items: ReturnType<typeof usePantry>['state']['items']; onSave(value: AgencyTransfer): void }) {
  const [agencyId, setAgencyId] = useState('')
  const [itemId, setItemId] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [draftId] = useState(() => Date.now().toString(36))
  const transfer: AgencyTransfer = { id: `transfer-${draftId}`, number: `TR-${draftId.slice(-6).toUpperCase()}`, agencyId, status: 'approved', requestedOn: todayISO(), neededBy: todayISO(), approvedBy: 'Local supervisor', lines: itemId ? [{ id: `transfer-line-${draftId}`, itemId, requestedQuantity: quantity, approvedQuantity: quantity, allocations: [] }] : [], notes: '' }
  const issues = validateAgencyTransfer(transfer, agencies, items)
  return (
    <Dialog open={open} onClose={onClose} title="Create agency order" description="Approved supply is allocated from safe lots using FEFO.">
      <form onSubmit={(event) => { event.preventDefault(); if (!issues.length) onSave(transfer) }}>
        <div className="form-grid"><Field label="Agency"><select required value={agencyId} onChange={(event) => setAgencyId(event.target.value)}><option value="">Select active agency</option>{agencies.filter((agency) => agency.active).map((agency) => <option key={agency.id} value={agency.id}>{agency.name}</option>)}</select></Field><Field label="Item"><select required value={itemId} onChange={(event) => setItemId(event.target.value)}><option value="">Select item</option>{items.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.storage}</option>)}</select></Field><Field label="Approved quantity"><input type="number" min="0.01" step="0.01" value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} /></Field></div>
        {issues.length > 0 && agencyId && itemId && <InlineAlert tone="danger">{issues[0].message}</InlineAlert>}
        <div className="dialog-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" disabled={issues.length > 0}>Create approved order</Button></div>
      </form>
    </Dialog>
  )
}
