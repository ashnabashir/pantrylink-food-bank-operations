import { useState } from 'react'
import {
  Building2,
  CalendarPlus,
  CheckCircle2,
  CircleDollarSign,
  Gift,
  HandCoins,
  PackageCheck,
  Plus,
  ReceiptText,
  Scale,
  ShoppingCart,
  Truck,
} from 'lucide-react'
import { useAdvanced } from '../data/AdvancedContext'
import { usePantry } from '../data/PantryContext'
import {
  campaignProgress,
  calculateNetWeight,
  issueDonationReceipt,
  pledgeOccurrences,
  purchaseOrderTotal,
  transitionPurchaseOrder,
  validateDonationAppointment,
  validatePurchaseOrder,
  valueDonation,
} from '../domain/supplyService'
import type {
  DonationAppointment,
  DonorCampaign,
  DonorPledge,
  PurchaseOrder,
} from '../domain/supplyService'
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
  formatNumber,
  InlineAlert,
  PageHeader,
  Progress,
  Stat,
} from '../components/ui'

type SupplyTab = 'procurement' | 'receiving' | 'campaigns' | 'pledges' | 'receipts' | 'agencies'

function plusDays(date: string, days: number) {
  const result = new Date(`${date}T00:00:00Z`)
  result.setUTCDate(result.getUTCDate() + days)
  return result.toISOString().slice(0, 10)
}

export function SupplyWorkspace() {
  const { state, actions } = useAdvanced()
  const { state: pantry } = usePantry()
  const [tab, setTab] = useState<SupplyTab>('procurement')
  const [purchaseOpen, setPurchaseOpen] = useState(false)
  const [appointmentOpen, setAppointmentOpen] = useState(false)
  const [campaignOpen, setCampaignOpen] = useState(false)
  const [pledgeOpen, setPledgeOpen] = useState(false)
  const [message, setMessage] = useState('')
  const activeOrders = state.purchaseOrders.filter((order) => !['received', 'cancelled'].includes(order.status))
  const committedSpend = activeOrders.reduce((sum, order) => sum + purchaseOrderTotal(order), 0)
  const expectedPounds = state.donationAppointments
    .filter((appointment) => ['scheduled', 'arrived'].includes(appointment.status))
    .reduce((sum, appointment) => sum + appointment.expectedPounds, 0)
  const tabs: Array<{ id: SupplyTab; label: string; icon: typeof ShoppingCart }> = [
    { id: 'procurement', label: 'Purchase orders', icon: ShoppingCart },
    { id: 'receiving', label: 'Donation intake', icon: Scale },
    { id: 'campaigns', label: 'Campaigns', icon: Gift },
    { id: 'pledges', label: 'Pledges', icon: HandCoins },
    { id: 'receipts', label: 'Receipts', icon: ReceiptText },
    { id: 'agencies', label: 'Agency transfers', icon: Building2 },
  ]
  return (
    <>
      <PageHeader
        eyebrow="Supply development"
        title="Procurement & donor workspace"
        description="Coordinate purchases, in-kind intake, donor commitments, receipts, and partner supply."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => setAppointmentOpen(true)}
            >
              <CalendarPlus />
              Schedule intake
            </Button>
            <Button onClick={() => setPurchaseOpen(true)}>
              <Plus />
              New purchase order
            </Button>
          </>
        }
      />
      <div className="stats-grid compact">
        <Stat
          label="Open purchase orders"
          value={activeOrders.length}
          icon={<ShoppingCart />}
        />
        <Stat
          label="Committed purchasing"
          value={`$${formatNumber(committedSpend, 2)}`}
          icon={<CircleDollarSign />}
        />
        <Stat
          label="Expected donation pounds"
          value={formatNumber(expectedPounds)}
          icon={<Truck />}
        />
        <Stat
          label="Active pledges"
          value={state.pledges.filter((pledge) => pledge.active).length}
          icon={<HandCoins />}
        />
      </div>
      <div
        className="ops-tabs"
        role="tablist"
        aria-label="Supply workspace sections"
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
      {message && (
        <InlineAlert tone="success">
          {message}
        </InlineAlert>
      )}
      {tab === 'procurement' && (
        <PurchaseOrdersPanel
          orders={state.purchaseOrders}
          vendors={state.vendors}
          items={pantry.items}
          onTransition={(order, nextStatus) => {
            const updated = transitionPurchaseOrder(order, nextStatus, 'Local supervisor')
            actions.update('purchaseOrders', order.id, updated)
            setMessage(`${order.number} moved to ${nextStatus}.`)
          }}
          onCreate={() => setPurchaseOpen(true)}
        />
      )}
      {tab === 'receiving' && (
        <DonationIntakePanel
          appointments={state.donationAppointments}
          onSchedule={() => setAppointmentOpen(true)}
          onUpdate={(id, patch) => actions.update('donationAppointments', id, patch)}
        />
      )}
      {tab === 'campaigns' && (
        <CampaignPanel
          campaigns={state.donorCampaigns}
          donations={pantry.donations}
          onCreate={() => setCampaignOpen(true)}
        />
      )}
      {tab === 'pledges' && (
        <PledgePanel
          pledges={state.pledges}
          donorName={(id) => pantry.donors.find((donor) => donor.id === id)?.organization ?? 'Unknown donor'}
          onCreate={() => setPledgeOpen(true)}
          onToggle={(pledge) => actions.update('pledges', pledge.id, { active: !pledge.active })}
        />
      )}
      {tab === 'receipts' && (
        <ReceiptPanel
          donations={pantry.donations}
          donorName={(id) => pantry.donors.find((donor) => donor.id === id)?.organization ?? 'Unknown donor'}
          onIssue={(donationId) => {
            const donation = pantry.donations.find((entry) => entry.id === donationId)
            const donor = pantry.donors.find((entry) => entry.id === donation?.donorId)
            if (!donation || !donor) return
            const valuation = valueDonation(
              donation,
              pantry.lots,
              pantry.items,
              { produce: 1.2, protein: 3.5, dairy: 2, grains: 1.5, canned: 1.8, prepared: 3, hygiene: 2.5 },
              'Local operator',
            )
            const receipt = issueDonationReceipt(
              donation,
              donor,
              valuation,
              pantry.donations.indexOf(donation) + 1,
            )
            setMessage(`${receipt.receiptNumber} prepared locally with required disclaimer.`)
          }}
        />
      )}
      {tab === 'agencies' && (
        <AgencySupplyPanel
          agencies={state.agencies}
          transfers={state.transfers}
        />
      )}
      <PurchaseOrderDialog
        open={purchaseOpen}
        onClose={() => setPurchaseOpen(false)}
        vendors={state.vendors}
        items={pantry.items}
        onSave={(order) => {
          actions.add('purchaseOrders', order)
          setPurchaseOpen(false)
          setMessage(`${order.number} saved as a draft.`)
        }}
      />
      <DonationAppointmentDialog
        open={appointmentOpen}
        onClose={() => setAppointmentOpen(false)}
        donors={pantry.donors}
        existing={state.donationAppointments}
        onSave={(appointment) => {
          actions.add('donationAppointments', appointment)
          setAppointmentOpen(false)
          setMessage('Donation intake appointment scheduled.')
        }}
      />
      <CampaignDialog
        open={campaignOpen}
        onClose={() => setCampaignOpen(false)}
        donorIds={pantry.donors.filter((donor) => donor.active).map((donor) => donor.id)}
        onSave={(campaign) => {
          actions.add('donorCampaigns', campaign)
          setCampaignOpen(false)
          setMessage(`${campaign.name} campaign created.`)
        }}
      />
      <PledgeDialog
        open={pledgeOpen}
        onClose={() => setPledgeOpen(false)}
        donors={pantry.donors}
        campaigns={state.donorCampaigns}
        onSave={(pledge) => {
          actions.add('pledges', pledge)
          setPledgeOpen(false)
          setMessage('Donor pledge schedule saved.')
        }}
      />
    </>
  )
}

function PurchaseOrdersPanel({
  orders,
  vendors,
  items,
  onTransition,
  onCreate,
}: {
  orders: PurchaseOrder[]
  vendors: ReturnType<typeof useAdvanced>['state']['vendors']
  items: ReturnType<typeof usePantry>['state']['items']
  onTransition(order: PurchaseOrder, next: PurchaseOrder['status']): void
  onCreate(): void
}) {
  if (!orders.length) {
    return (
      <Card>
        <EmptyState
          title="No purchase orders"
          description="Create a purchase order when donated inventory cannot cover forecast demand."
          action={<Button onClick={onCreate}>Create purchase order</Button>}
        />
      </Card>
    )
  }
  return (
    <Card>
      <CardHeader
        title="Purchase orders"
        description="Approval, ordering, and receiving lifecycle"
      />
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Order</th>
              <th>Vendor</th>
              <th>Lines</th>
              <th>Total</th>
              <th>Validation</th>
              <th>Status</th>
              <th>Next action</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => {
              const issues = validatePurchaseOrder(order, vendors, items)
              const next: Partial<Record<PurchaseOrder['status'], PurchaseOrder['status']>> = {
                draft: 'submitted',
                submitted: 'approved',
                approved: 'ordered',
              }
              return (
                <tr key={order.id}>
                  <td>
                    <strong>{order.number}</strong>
                    <span className="table-sub">{order.requestedBy}</span>
                  </td>
                  <td>{vendors.find((vendor) => vendor.id === order.vendorId)?.name}</td>
                  <td>{order.lines.length}</td>
                  <td>${formatNumber(purchaseOrderTotal(order), 2)}</td>
                  <td>
                    <Badge tone={issues.length ? 'danger' : 'success'}>
                      {issues.length ? `${issues.length} issue(s)` : 'ready'}
                    </Badge>
                  </td>
                  <td>
                    <Badge tone={order.status === 'received' ? 'success' : 'info'}>
                      {order.status}
                    </Badge>
                  </td>
                  <td>
                    {next[order.status] ? (
                      <Button
                        variant="secondary"
                        disabled={issues.length > 0}
                        onClick={() => onTransition(order, next[order.status]!)}
                      >
                        Move to {next[order.status]}
                      </Button>
                    ) : (
                      <span className="muted">Receiving workflow</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function DonationIntakePanel({
  appointments,
  onSchedule,
  onUpdate,
}: {
  appointments: DonationAppointment[]
  onSchedule(): void
  onUpdate(id: string, patch: Partial<DonationAppointment>): void
}) {
  return (
    <div className="dashboard-grid">
      <Card>
        <CardHeader
          title="Donation dock schedule"
          description="Avoid conflicts and prepare storage capacity"
          action={<Button onClick={onSchedule}>Schedule intake</Button>}
        />
        {appointments.length ? (
          <div className="appointment-list">
            {appointments.map((appointment) => (
              <article
                className="appointment-card"
                key={appointment.id}
              >
                <div className="date-block">
                  <strong>{new Date(appointment.startsAt).getDate()}</strong>
                  <span>{new Date(appointment.startsAt).toLocaleString('en-US', { month: 'short' })}</span>
                </div>
                <div className="appointment-main">
                  <div>
                    <h3>{appointment.dockLocation}</h3>
                    <p>{appointment.expectedPounds} expected lb · {appointment.vehicleDescription}</p>
                  </div>
                  <time>{formatDate(appointment.startsAt, true)}</time>
                </div>
                <Badge tone={appointment.status === 'accepted' ? 'success' : 'info'}>
                  {appointment.status}
                </Badge>
                <select
                  aria-label="Update intake status"
                  value={appointment.status}
                  onChange={(event) => onUpdate(appointment.id, { status: event.target.value as DonationAppointment['status'] })}
                >
                  {['scheduled', 'arrived', 'weighing', 'inspection', 'accepted', 'partially-accepted', 'rejected', 'cancelled'].map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No scheduled intakes"
            description="Schedule a dock window for an expected in-kind delivery."
          />
        )}
      </Card>
      <Card>
        <CardHeader
          title="Weighing controls"
          description="Net weight equals gross less vehicle/container tare"
        />
        <div className="ops-checklist">
          {[
            'Confirm scale alias and calibration',
            'Record gross weight',
            'Record actual tare weight',
            'Inspect before accepting quantity',
            'Separate accepted and rejected pounds',
          ].map((text) => (
            <div key={text}>
              <CheckCircle2 />
              <span>{text}</span>
            </div>
          ))}
        </div>
        <div className="ops-callout">
          <strong>{calculateNetWeight({
            id: 'example',
            grossWeight: 125,
            tareWeight: 25,
            unit: 'lb',
            scaleAlias: 'Example scale',
            weighedAt: `${todayISO()}T00:00:00Z`,
            weighedBy: 'Example',
          }).netWeight}</strong>
          <span>example net pounds from 125 gross / 25 tare</span>
        </div>
      </Card>
    </div>
  )
}

function CampaignPanel({
  campaigns,
  donations,
  onCreate,
}: {
  campaigns: DonorCampaign[]
  donations: ReturnType<typeof usePantry>['state']['donations']
  onCreate(): void
}) {
  return (
    <Card>
      <CardHeader
        title="Food drive campaigns"
        description="Measure received gifts against pounds and internal-value goals"
        action={<Button onClick={onCreate}>New campaign</Button>}
      />
      {campaigns.length ? (
        <div className="campaign-grid">
          {campaigns.map((campaign) => {
            const progress = campaignProgress(campaign, donations, [])
            return (
              <article
                className="entity-card"
                key={campaign.id}
              >
                <div className="entity-card-top">
                  <span className="avatar"><Gift /></span>
                  <Badge tone={campaign.status === 'active' ? 'success' : 'neutral'}>
                    {campaign.status}
                  </Badge>
                </div>
                <h3>{campaign.name}</h3>
                <p>{formatDate(campaign.startsOn)}–{formatDate(campaign.endsOn)}</p>
                <Progress
                  value={progress.pounds}
                  max={campaign.goalPounds}
                  label="Pounds received"
                />
                <small>{progress.participatingDonors} participating donor(s)</small>
              </article>
            )
          })}
        </div>
      ) : (
        <EmptyState
          title="No donor campaigns"
          description="Create a time-bound drive with category and outcome goals."
        />
      )}
    </Card>
  )
}

function PledgePanel({
  pledges,
  donorName,
  onCreate,
  onToggle,
}: {
  pledges: DonorPledge[]
  donorName(id: string): string
  onCreate(): void
  onToggle(pledge: DonorPledge): void
}) {
  return (
    <Card>
      <CardHeader
        title="Donor pledge schedules"
        description="Expected in-kind commitments; never treated as received inventory"
        action={<Button onClick={onCreate}>Add pledge</Button>}
      />
      {pledges.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Donor</th>
                <th>Frequency</th>
                <th>Promised pounds</th>
                <th>Next expected</th>
                <th>Upcoming occurrences</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {pledges.map((pledge) => (
                <tr key={pledge.id}>
                  <td><strong>{donorName(pledge.donorId)}</strong></td>
                  <td>{pledge.frequency}</td>
                  <td>{pledge.promisedPounds}</td>
                  <td>{formatDate(pledge.nextExpectedOn)}</td>
                  <td>{pledgeOccurrences(pledge, plusDays(todayISO(), 90)).length}</td>
                  <td><Badge tone={pledge.active ? 'success' : 'neutral'}>{pledge.active ? 'active' : 'paused'}</Badge></td>
                  <td><Button variant="secondary" onClick={() => onToggle(pledge)}>{pledge.active ? 'Pause' : 'Resume'}</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          title="No pledges"
          description="Track recurring commitments and follow up on missed expected dates."
        />
      )}
    </Card>
  )
}

function ReceiptPanel({
  donations,
  donorName,
  onIssue,
}: {
  donations: ReturnType<typeof usePantry>['state']['donations']
  donorName(id: string): string
  onIssue(id: string): void
}) {
  return (
    <Card>
      <CardHeader
        title="In-kind donation receipts"
        description="Receipts describe gifts and preserve the no-tax-advice disclaimer"
      />
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Reference</th>
              <th>Donor</th>
              <th>Date</th>
              <th>Pounds</th>
              <th>Status</th>
              <th>Receipt</th>
            </tr>
          </thead>
          <tbody>
            {donations.map((donation) => (
              <tr key={donation.id}>
                <td><strong>{donation.reference}</strong></td>
                <td>{donorName(donation.donorId)}</td>
                <td>{formatDate(donation.receivedOn)}</td>
                <td>{donation.totalPounds}</td>
                <td><Badge tone={donation.status === 'received' ? 'success' : 'info'}>{donation.status}</Badge></td>
                <td>
                  <Button
                    variant="secondary"
                    disabled={donation.status !== 'received'}
                    onClick={() => onIssue(donation.id)}
                  >
                    <ReceiptText />
                    Prepare receipt
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function AgencySupplyPanel({
  agencies,
  transfers,
}: {
  agencies: ReturnType<typeof useAdvanced>['state']['agencies']
  transfers: ReturnType<typeof useAdvanced>['state']['transfers']
}) {
  return (
    <div className="dashboard-grid">
      <Card>
        <CardHeader title="Partner compliance" description="Storage capability and recertification readiness" />
        <div className="card-grid">
          {agencies.map((agency) => (
            <article className="entity-card" key={agency.id}>
              <div className="entity-card-top">
                <span className="avatar"><Building2 /></span>
                <Badge tone={agency.active ? 'success' : 'neutral'}>{agency.active ? 'active' : 'inactive'}</Badge>
              </div>
              <h3>{agency.name}</h3>
              <p>{agency.agencyCode} · {agency.serviceArea}</p>
              <div className="tag-list">
                {agency.storageCapabilities.map((capability) => <span className="tag" key={capability}>{capability}</span>)}
              </div>
              <small>Compliance expires {formatDate(agency.complianceExpiresOn)}</small>
            </article>
          ))}
        </div>
      </Card>
      <Card>
        <CardHeader title="Agency transfers" description="Approved lot-level outbound supply" />
        {transfers.length ? (
          <div className="hours-list">
            {transfers.map((transfer) => (
              <div key={transfer.id}>
                <span className="avatar small"><PackageCheck /></span>
                <div>
                  <strong>{transfer.number}</strong>
                  <span>{transfer.lines.length} line(s) · needed {formatDate(transfer.neededBy)}</span>
                </div>
                <Badge>{transfer.status}</Badge>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No agency transfers"
            description="Approved agency requests will move through picking, dispatch, and receipt."
          />
        )}
      </Card>
    </div>
  )
}

function PurchaseOrderDialog({
  open,
  onClose,
  vendors,
  items,
  onSave,
}: {
  open: boolean
  onClose(): void
  vendors: ReturnType<typeof useAdvanced>['state']['vendors']
  items: ReturnType<typeof usePantry>['state']['items']
  onSave(order: PurchaseOrder): void
}) {
  const [vendorId, setVendorId] = useState('')
  const [itemId, setItemId] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [unitCost, setUnitCost] = useState(0)
  const [draftId] = useState(() => Date.now().toString())
  const order: PurchaseOrder = {
    id: `po-${draftId}`,
    number: `PO-${draftId.slice(-6)}`,
    vendorId,
    status: 'draft',
    requestedBy: 'Local operator',
    shippingCost: 0,
    taxCost: 0,
    lines: itemId ? [{
      id: `po-line-${draftId}`,
      itemId,
      description: items.find((item) => item.id === itemId)?.name ?? '',
      orderedQuantity: quantity,
      receivedQuantity: 0,
      unitCost,
      unit: items.find((item) => item.id === itemId)?.unit ?? 'each',
      requestedDeliveryOn: todayISO(),
      notes: '',
    }] : [],
    notes: '',
  }
  const issues = validatePurchaseOrder(order, vendors, items)
  return (
    <Dialog open={open} onClose={onClose} title="Create purchase order" description="Draft orders require validation and independent approval before ordering.">
      <form onSubmit={(event) => { event.preventDefault(); if (!issues.length) onSave(order) }}>
        <div className="form-grid">
          <Field label="Vendor">
            <select required value={vendorId} onChange={(event) => setVendorId(event.target.value)}>
              <option value="">Select vendor</option>
              {vendors.filter((vendor) => vendor.active).map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}
            </select>
          </Field>
          <Field label="Item">
            <select required value={itemId} onChange={(event) => setItemId(event.target.value)}>
              <option value="">Select item</option>
              {items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </Field>
          <Field label="Quantity">
            <input type="number" min="0.01" step="0.01" value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} />
          </Field>
          <Field label="Unit cost">
            <input type="number" min="0" step="0.01" value={unitCost} onChange={(event) => setUnitCost(Number(event.target.value))} />
          </Field>
        </div>
        {vendorId && itemId && issues.length > 0 && <InlineAlert tone="danger">{issues[0].message}</InlineAlert>}
        <div className="dialog-actions">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={issues.length > 0}>Save draft · ${formatNumber(purchaseOrderTotal(order), 2)}</Button>
        </div>
      </form>
    </Dialog>
  )
}

function DonationAppointmentDialog({
  open,
  onClose,
  donors,
  existing,
  onSave,
}: {
  open: boolean
  onClose(): void
  donors: ReturnType<typeof usePantry>['state']['donors']
  existing: DonationAppointment[]
  onSave(value: DonationAppointment): void
}) {
  const initialStart = `${todayISO()}T10:00`
  const [form, setForm] = useState({
    donorId: '',
    startsAt: initialStart,
    endsAt: `${todayISO()}T11:00`,
    dockLocation: 'Dock A',
    expectedPounds: 0,
    vehicleDescription: '',
  })
  const [draftId] = useState(() => Date.now().toString(36))
  const appointment: DonationAppointment = {
    ...form,
    id: `intake-${draftId}`,
    startsAt: new Date(form.startsAt).toISOString(),
    endsAt: new Date(form.endsAt).toISOString(),
    expectedCategories: [],
    status: 'scheduled',
    notes: '',
  }
  const issues = validateDonationAppointment(appointment, donors, existing)
  return (
    <Dialog open={open} onClose={onClose} title="Schedule donation intake" description="Reserve dock capacity and record expected handling needs.">
      <form onSubmit={(event) => { event.preventDefault(); if (!issues.length) onSave(appointment) }}>
        <div className="form-grid">
          <Field label="Donor"><select required value={form.donorId} onChange={(event) => setForm({ ...form, donorId: event.target.value })}><option value="">Select donor</option>{donors.filter((donor) => donor.active).map((donor) => <option key={donor.id} value={donor.id}>{donor.organization}</option>)}</select></Field>
          <Field label="Dock"><select value={form.dockLocation} onChange={(event) => setForm({ ...form, dockLocation: event.target.value })}><option>Dock A</option><option>Dock B</option></select></Field>
          <Field label="Starts"><input type="datetime-local" value={form.startsAt} onChange={(event) => setForm({ ...form, startsAt: event.target.value })} /></Field>
          <Field label="Ends"><input type="datetime-local" value={form.endsAt} onChange={(event) => setForm({ ...form, endsAt: event.target.value })} /></Field>
          <Field label="Expected pounds"><input type="number" min="0" value={form.expectedPounds} onChange={(event) => setForm({ ...form, expectedPounds: Number(event.target.value) })} /></Field>
          <Field label="Vehicle description"><input value={form.vehicleDescription} onChange={(event) => setForm({ ...form, vehicleDescription: event.target.value })} /></Field>
        </div>
        {issues.length > 0 && form.donorId && <InlineAlert tone="danger">{issues[0].message}</InlineAlert>}
        <div className="dialog-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" disabled={issues.length > 0}>Schedule intake</Button></div>
      </form>
    </Dialog>
  )
}

function CampaignDialog({
  open,
  onClose,
  donorIds,
  onSave,
}: {
  open: boolean
  onClose(): void
  donorIds: string[]
  onSave(value: DonorCampaign): void
}) {
  const [name, setName] = useState('')
  const [goalPounds, setGoalPounds] = useState(1000)
  const [draftId] = useState(() => Date.now().toString(36))
  const campaign: DonorCampaign = {
    id: `campaign-${draftId}`,
    name,
    code: name.toUpperCase().replace(/[^A-Z0-9]+/g, '-').slice(0, 20),
    status: 'draft',
    startsOn: todayISO(),
    endsOn: todayISO(),
    goalPounds,
    goalValue: 0,
    acceptedCategories: [],
    donorIds,
    notes: '',
  }
  return (
    <Dialog open={open} onClose={onClose} title="Create donor campaign" description="Campaigns measure actual received gifts, never unfulfilled promises.">
      <form onSubmit={(event) => { event.preventDefault(); onSave(campaign) }}>
        <Field label="Campaign name"><input required minLength={3} value={name} onChange={(event) => setName(event.target.value)} /></Field>
        <Field label="Pounds goal"><input type="number" min="1" value={goalPounds} onChange={(event) => setGoalPounds(Number(event.target.value))} /></Field>
        <InlineAlert tone="success">{donorIds.length} active donor(s) are eligible for this draft audience.</InlineAlert>
        <div className="dialog-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit">Create campaign</Button></div>
      </form>
    </Dialog>
  )
}

function PledgeDialog({
  open,
  onClose,
  donors,
  campaigns,
  onSave,
}: {
  open: boolean
  onClose(): void
  donors: ReturnType<typeof usePantry>['state']['donors']
  campaigns: DonorCampaign[]
  onSave(value: DonorPledge): void
}) {
  const [donorId, setDonorId] = useState('')
  const [campaignId, setCampaignId] = useState('')
  const [frequency, setFrequency] = useState<DonorPledge['frequency']>('monthly')
  const [pounds, setPounds] = useState(25)
  const [draftId] = useState(() => Date.now().toString(36))
  const pledge: DonorPledge = {
    id: `pledge-${draftId}`,
    donorId,
    campaignId: campaignId || undefined,
    frequency,
    promisedPounds: pounds,
    promisedValue: 0,
    startsOn: todayISO(),
    nextExpectedOn: todayISO(),
    active: true,
    notes: '',
  }
  return (
    <Dialog open={open} onClose={onClose} title="Add donor pledge" description="Pledges forecast supply but never increase on-hand inventory.">
      <form onSubmit={(event) => { event.preventDefault(); onSave(pledge) }}>
        <div className="form-grid">
          <Field label="Donor"><select required value={donorId} onChange={(event) => setDonorId(event.target.value)}><option value="">Select donor</option>{donors.filter((donor) => donor.active).map((donor) => <option key={donor.id} value={donor.id}>{donor.organization}</option>)}</select></Field>
          <Field label="Campaign"><select value={campaignId} onChange={(event) => setCampaignId(event.target.value)}><option value="">No campaign</option>{campaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}</select></Field>
          <Field label="Frequency"><select value={frequency} onChange={(event) => setFrequency(event.target.value as DonorPledge['frequency'])}>{['one-time', 'weekly', 'monthly', 'quarterly'].map((value) => <option key={value}>{value}</option>)}</select></Field>
          <Field label="Promised pounds"><input type="number" min="0.01" step="0.01" value={pounds} onChange={(event) => setPounds(Number(event.target.value))} /></Field>
        </div>
        <div className="dialog-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" disabled={!donorId || pounds <= 0}>Save pledge</Button></div>
      </form>
    </Dialog>
  )
}
