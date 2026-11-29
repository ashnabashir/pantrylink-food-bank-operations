import { useState } from 'react'
import { BadgeDollarSign, BellRing, CheckCircle2, FileSignature, Gift, Handshake, ShoppingCart, Star, Truck } from 'lucide-react'
import { Badge, Button, Card, CardHeader, EmptyState, Field, InlineAlert, PageHeader, Progress, Stat } from '../components/ui'
import { usePantry } from '../data/PantryContext'
import { useAdvanced } from '../data/AdvancedContext'
import type { BidQuote, DonorProfile, ProcurementRequest, StewardshipPlan, VendorContract, VendorPerformancePeriod } from '../domain/stewardshipService'
import {
  availableContractValue,
  buildStewardshipPlan,
  campaignGiftSummary,
  contractAlerts,
  donorTier,
  dueStewardship,
  evaluateBids,
  selectCampaignAudience,
  validateContract,
  validateDonorProfile,
  validateProcurementRequest,
  vendorScorecard,
} from '../domain/stewardshipService'

type Section = 'requests' | 'contracts' | 'vendors' | 'donors' | 'campaigns'
const today = new Date().toISOString().slice(0, 10)
function daysAfter(date: string, days: number) {
  const result = new Date(`${date}T12:00:00Z`)
  result.setUTCDate(result.getUTCDate() + days)
  return result.toISOString().slice(0, 10)
}

export function ProcurementStewardshipWorkspace() {
  const [section, setSection] = useState<Section>('requests')
  const tabs: Array<{ id: Section; label: string; icon: typeof ShoppingCart }> = [
    { id: 'requests', label: 'Procurement requests', icon: ShoppingCart },
    { id: 'contracts', label: 'Vendor contracts', icon: FileSignature },
    { id: 'vendors', label: 'Vendor scorecards', icon: Truck },
    { id: 'donors', label: 'Donor stewardship', icon: Handshake },
    { id: 'campaigns', label: 'Campaign audiences', icon: Gift },
  ]
  return (
    <>
      <PageHeader eyebrow="Supply & relationships" title="Procurement and stewardship" description="Source food transparently, monitor contract compliance, steward donors by preference, and measure campaign outcomes." />
      <div className="ops-tabs wrap" role="tablist" aria-label="Procurement and stewardship sections">{tabs.map(({ id, label, icon: Icon }) => <button key={id} role="tab" aria-selected={section === id} className={section === id ? 'active' : ''} onClick={() => setSection(id)}><Icon />{label}</button>)}</div>
      {section === 'requests' && <RequestsSection />}
      {section === 'contracts' && <ContractsSection />}
      {section === 'vendors' && <VendorsSection />}
      {section === 'donors' && <DonorsSection />}
      {section === 'campaigns' && <CampaignsSection />}
    </>
  )
}

function useProcurementData() {
  const { state } = usePantry()
  const { state: advanced } = useAdvanced()
  const vendor = advanced.vendors[0]
  const contract: VendorContract | undefined = vendor && state.items[0] ? {
    id: 'contract-demo',
    vendorId: vendor.id,
    contractNumber: 'CTR-1001',
    title: 'Staple food supply agreement',
    status: 'active',
    startsOn: '2026-01-01',
    endsOn: '2027-01-31',
    renewalNoticeDays: 60,
    owner: 'Procurement lead',
    approvedBy: 'Operations director',
    approvedOn: '2025-12-15',
    maximumValue: 75000,
    committedValue: 41250,
    paymentTermsDays: vendor.paymentTermsDays,
    deliveryTerms: 'Delivered to main pantry dock; appointment required.',
    insuranceExpiresOn: '2027-02-15',
    foodSafetyCertificationExpiresOn: '2027-03-01',
    categories: vendor.approvedCategories,
    serviceLevels: [
      { id: 'sla-delivery', name: 'On-time delivery', target: 95, unit: 'percent', direction: 'minimum', measurement: 'Arrival by confirmed date', remedy: 'Corrective action after two misses' },
      { id: 'sla-response', name: 'Issue response', target: 8, unit: 'hours', direction: 'maximum', measurement: 'Hours to acknowledge issue', remedy: 'Escalate to vendor manager' },
    ],
    priceLines: [{ id: 'price-demo', itemId: state.items[0].id, description: state.items[0].name, unit: state.items[0].unit, unitPrice: 18.5, minimumQuantity: 10, maximumQuantity: 500, effectiveOn: '2026-01-01' }],
    documents: [{ id: 'agreement', kind: 'agreement', metadataReference: 'DOC-DEMO-1', receivedOn: '2025-12-15', verifiedBy: 'Procurement lead' }],
    notes: '',
  } : undefined
  return { pantry: state, advanced, vendor, contract }
}

function RequestsSection() {
  const { pantry, advanced, vendor, contract } = useProcurementData()
  const [description, setDescription] = useState(pantry.items[0]?.name ?? 'Shelf-stable food')
  const [quantity, setQuantity] = useState(100)
  const [unitCost, setUnitCost] = useState(20)
  const [approved, setApproved] = useState(false)
  const [message, setMessage] = useState('')
  const request: ProcurementRequest = {
    id: 'request-preview',
    requestedBy: 'Inventory planner',
    requestedOn: today,
    neededBy: daysAfter(today, 14),
    programId: 'general-pantry',
    purpose: 'Replenish staple inventory below the configured par level.',
    lines: [{ id: 'request-line', itemId: pantry.items[0]?.id, description, quantity, unit: pantry.items[0]?.unit ?? 'case', estimatedUnitCost: unitCost, priority: 'routine', substitutionAllowed: true, notes: '' }],
    estimatedTotal: quantity * unitCost,
    status: approved ? 'approved' : 'submitted',
    approvedBy: approved ? 'Operations supervisor' : undefined,
  }
  const quotes: BidQuote[] = vendor ? [
    { id: 'quote-contract', requestId: request.id, vendorId: vendor.id, contractId: contract?.id, receivedOn: today, validThrough: request.neededBy, linePrices: [{ requestLineId: 'request-line', unitPrice: contract?.priceLines[0].unitPrice ?? unitCost, availableQuantity: quantity, deliveryOn: request.neededBy }], shippingCost: 0, paymentTermsDays: vendor.paymentTermsDays, exceptions: [] },
    { id: 'quote-alternate', requestId: request.id, vendorId: vendor.id, receivedOn: today, validThrough: request.neededBy, linePrices: [{ requestLineId: 'request-line', unitPrice: unitCost + 2, availableQuantity: quantity, deliveryOn: request.neededBy }], shippingCost: 75, paymentTermsDays: vendor.paymentTermsDays, exceptions: ['Price is outside the active contract.'] },
  ] : []
  const evaluations = evaluateBids(request, quotes, advanced.vendors, [])
  function submit(event: React.FormEvent) {
    event.preventDefault()
    const issues = validateProcurementRequest(request)
    if (issues.length) setMessage(issues.map((issue) => issue.message).join(' '))
    else setMessage(approved ? 'Request approved locally with requester/approver separation.' : 'Request submitted for independent budget review.')
  }
  return (
    <div className="workspace-stack">
      <div className="dashboard-grid">
        <Card><CardHeader title="Procurement request" description="Operational need, budget, and sourcing stay traceable." /><form className="ops-form-body" onSubmit={submit}><Field label="Description"><input value={description} onChange={(event) => setDescription(event.target.value)} /></Field><div className="form-grid"><Field label="Quantity"><input type="number" min={1} value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} /></Field><Field label="Estimated unit cost"><input type="number" min={0} step=".01" value={unitCost} onChange={(event) => setUnitCost(Number(event.target.value))} /></Field></div><div className="request-total"><span>Estimated total</span><strong>${request.estimatedTotal.toLocaleString()}</strong></div><label className="check-row"><input type="checkbox" checked={approved} onChange={(event) => setApproved(event.target.checked)} /><span>Record independent supervisor approval</span></label><Button type="submit">{approved ? 'Approve request' : 'Submit request'}</Button>{message && <InlineAlert tone={message.includes('submitted') || message.includes('approved') ? 'success' : 'danger'}>{message}</InlineAlert>}</form></Card>
        <Card><CardHeader title="Sourcing controls" description="Responsive bids meet quantity, delivery, vendor, and quote-validity requirements." /><div className="ops-checklist">{['Requester cannot approve their own request', 'Restricted funding checked before order', 'Contract price compared with quote', 'Delivery date meets operational need', 'Exceptions remain visible in evaluation'].map((item) => <div key={item}><CheckCircle2 /><span>{item}</span></div>)}</div></Card>
      </div>
      <Card><CardHeader title="Bid evaluation" description="Price is weighted with delivery, compliance, and past performance." />{evaluations.length ? <div className="responsive-table"><table><thead><tr><th>Quote</th><th>Responsive</th><th>Total</th><th>Price</th><th>Delivery</th><th>Compliance</th><th>Performance</th><th>Score</th></tr></thead><tbody>{evaluations.map((evaluation) => <tr key={evaluation.quoteId}><td>{evaluation.quoteId}</td><td><Badge tone={evaluation.responsive ? 'success' : 'danger'}>{evaluation.responsive ? 'Yes' : 'No'}</Badge></td><td>${evaluation.total.toLocaleString()}</td><td>{evaluation.priceScore}</td><td>{evaluation.deliveryScore}</td><td>{evaluation.complianceScore}</td><td>{evaluation.performanceScore}</td><td><strong>{evaluation.totalScore}</strong></td></tr>)}</tbody></table></div> : <EmptyState title="No bids to compare" description="Add an active vendor before evaluating quotes." />}</Card>
    </div>
  )
}

function ContractsSection() {
  const { pantry, advanced, contract } = useProcurementData()
  if (!contract) return <EmptyState title="No active contract" description="Create a vendor and at least one inventory item to configure contract controls." />
  const issues = validateContract(contract, advanced.vendors, pantry.items)
  const alerts = contractAlerts(contract, today)
  const remaining = availableContractValue(contract, advanced.purchaseOrders)
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Maximum value" value={`$${contract.maximumValue.toLocaleString()}`} icon={<BadgeDollarSign />} /><Stat label="Committed" value={`$${contract.committedValue.toLocaleString()}`} /><Stat label="Available" value={`$${remaining.toLocaleString()}`} /><Stat label="Compliance alerts" value={alerts.length} icon={<BellRing />} /></div>
      <div className="dashboard-grid">
        <Card><CardHeader title={contract.title} description={`${contract.contractNumber} · ${contract.status}`} /><div className="detail-list"><div><span>Vendor</span><strong>{advanced.vendors.find((entry) => entry.id === contract.vendorId)?.name}</strong></div><div><span>Term</span><strong>{contract.startsOn} – {contract.endsOn}</strong></div><div><span>Payment terms</span><strong>{contract.paymentTermsDays} days</strong></div><div><span>Categories</span><strong>{contract.categories.join(', ')}</strong></div><div><span>Delivery terms</span><strong>{contract.deliveryTerms}</strong></div></div>{issues.length ? <InlineAlert tone="danger">{issues.map((issue) => issue.message).join(' ')}</InlineAlert> : <InlineAlert tone="success">Contract passes validation.</InlineAlert>}</Card>
        <Card><CardHeader title="Compliance monitoring" description="Renewal, insurance, food-safety, and commitment thresholds." />{alerts.length ? alerts.map((alert) => <InlineAlert key={alert.message} tone={alert.severity === 'critical' ? 'danger' : 'warning'}>{alert.message}</InlineAlert>) : <InlineAlert tone="success">No contract alerts.</InlineAlert>}<Progress value={contract.committedValue} max={contract.maximumValue} label="Contract commitment" /></Card>
      </div>
      <Card><CardHeader title="Price schedule" description="Effective-dated prices are checked during sourcing." /><div className="responsive-table"><table><thead><tr><th>Description</th><th>Unit</th><th>Unit price</th><th>Minimum</th><th>Maximum</th><th>Effective</th></tr></thead><tbody>{contract.priceLines.map((line) => <tr key={line.id}><td>{line.description}</td><td>{line.unit}</td><td>${line.unitPrice.toFixed(2)}</td><td>{line.minimumQuantity ?? '—'}</td><td>{line.maximumQuantity ?? '—'}</td><td>{line.effectiveOn}</td></tr>)}</tbody></table></div></Card>
    </div>
  )
}

function VendorsSection() {
  const { vendor, contract } = useProcurementData()
  const [period, setPeriod] = useState<VendorPerformancePeriod>({ id: 'period-demo', vendorId: vendor?.id ?? '', contractId: contract?.id ?? '', periodStartsOn: '2026-07-01', periodEndsOn: today, purchaseOrderCount: 8, orderedValue: 28400, onTimeDeliveries: 7, totalDeliveries: 8, acceptedQuantity: 955, deliveredQuantity: 1000, temperatureExceptions: 1, invoiceDisputes: 0, responsivenessHours: 6, notes: '' })
  if (!vendor || !contract) return <EmptyState title="No vendor scorecard" description="Configure a vendor contract before measuring performance." />
  const score = vendorScorecard(period)
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Overall score" value={score.overallScore} icon={<Star />} /><Stat label="On-time" value={`${score.onTimePercent ?? 0}%`} /><Stat label="Accepted" value={`${score.acceptancePercent ?? 0}%`} /><Stat label="Temperature compliance" value={`${score.temperatureCompliancePercent ?? 0}%`} /></div>
      <div className="dashboard-grid">
        <Card><CardHeader title="Performance inputs" description={vendor.name} /><div className="ops-form-body"><Field label="On-time deliveries"><input type="number" min={0} max={period.totalDeliveries} value={period.onTimeDeliveries} onChange={(event) => setPeriod({ ...period, onTimeDeliveries: Number(event.target.value) })} /></Field><Field label="Total deliveries"><input type="number" min={0} value={period.totalDeliveries} onChange={(event) => setPeriod({ ...period, totalDeliveries: Number(event.target.value) })} /></Field><Field label="Temperature exceptions"><input type="number" min={0} value={period.temperatureExceptions} onChange={(event) => setPeriod({ ...period, temperatureExceptions: Number(event.target.value) })} /></Field><Field label="Average response hours"><input type="number" min={0} value={period.responsivenessHours} onChange={(event) => setPeriod({ ...period, responsivenessHours: Number(event.target.value) })} /></Field></div></Card>
        <Card><CardHeader title="Corrective-action indicators" description={`Status: ${score.status}`} />{score.findings.length ? <div className="ops-checklist">{score.findings.map((finding) => <div key={finding}><BellRing /><span>{finding}</span></div>)}</div> : <InlineAlert tone="success">All monitored measures meet expectations.</InlineAlert>}<Progress value={score.overallScore} max={100} label="Weighted performance" /></Card>
      </div>
    </div>
  )
}

function DonorsSection() {
  const { state } = usePantry()
  const [plans, setPlans] = useState<StewardshipPlan[]>([])
  const profiles: DonorProfile[] = state.donors.map((donor, index) => {
    const draft = { lifetimePounds: donor.totalPounds, lifetimeEstimatedValue: donor.totalPounds * 1.4, activePledgeCount: index % 2 }
    return { donorId: donor.id, tier: donorTier(draft), preferredName: donor.organization, recognitionPreference: index % 3 === 0 ? 'anonymous' : 'ask-each-time', communicationLanguage: 'English', preferredChannels: ['email', 'letter'], interests: index % 2 ? ['produce'] : ['grains', 'canned'], engagementTags: ['community-supporter'], assignedSteward: 'Development coordinator', firstGiftOn: donor.lastDonationOn, mostRecentGiftOn: donor.lastDonationOn, ...draft, privacyNotes: '' }
  })
  const due = dueStewardship(plans, today, 60)
  function plan(profile: DonorProfile) {
    if (plans.some((entry) => entry.donorId === profile.donorId)) return
    setPlans((current) => [...current, buildStewardshipPlan(profile, Number(today.slice(0, 4)) + 1, 'Development coordinator')])
  }
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Donor profiles" value={profiles.length} icon={<Handshake />} /><Stat label="Active plans" value={plans.length} /><Stat label="Touchpoints due" value={due.length} /><Stat label="Anonymous recognition" value={profiles.filter((profile) => profile.recognitionPreference === 'anonymous').length} /></div>
      <Card><CardHeader title="Stewardship portfolio" description="Tier guides service level while preferences control recognition and channels." /><div className="responsive-table"><table><thead><tr><th>Donor</th><th>Tier</th><th>Lifetime pounds</th><th>Interests</th><th>Recognition</th><th>Plan</th></tr></thead><tbody>{profiles.map((profile) => { const issues = validateDonorProfile(profile, state.donors); return <tr key={profile.donorId}><td>{profile.preferredName}</td><td><Badge tone={profile.tier === 'leadership' ? 'info' : 'neutral'}>{profile.tier}</Badge></td><td>{profile.lifetimePounds.toLocaleString()}</td><td>{profile.interests.join(', ')}</td><td>{profile.recognitionPreference}</td><td><Button variant="secondary" disabled={issues.length > 0 || plans.some((entry) => entry.donorId === profile.donorId)} onClick={() => plan(profile)}>{plans.some((entry) => entry.donorId === profile.donorId) ? 'Planned' : 'Build plan'}</Button></td></tr> })}</tbody></table></div></Card>
      <Card><CardHeader title="Upcoming touchpoints" description="Thank-you, impact, visit, pledge, campaign, and anniversary work." />{due.length ? <div className="stewardship-list">{due.map((touchpoint) => <article key={touchpoint.id}><Gift /><div><strong>{touchpoint.kind}</strong><span>{touchpoint.channel} · due {touchpoint.dueOn}</span></div><Badge>{touchpoint.status}</Badge></article>)}</div> : <EmptyState title="No touchpoints due" description="Build a stewardship plan to schedule relationship-centered follow-up." />}</Card>
    </div>
  )
}

function CampaignsSection() {
  const { state } = usePantry()
  const [quietDays, setQuietDays] = useState(30)
  const [category, setCategory] = useState<'produce' | 'grains' | 'canned'>('produce')
  const profiles: DonorProfile[] = state.donors.map((donor) => {
    const base = { lifetimePounds: donor.totalPounds, lifetimeEstimatedValue: donor.totalPounds * 1.4, activePledgeCount: 0 }
    return { donorId: donor.id, tier: donorTier(base), preferredName: donor.organization, recognitionPreference: 'ask-each-time', communicationLanguage: 'English', preferredChannels: ['email'], interests: ['produce', 'grains'], engagementTags: [], firstGiftOn: donor.lastDonationOn, mostRecentGiftOn: donor.lastDonationOn, ...base, privacyNotes: '' }
  })
  const audience = selectCampaignAudience(state.donors, profiles, { categories: [category], tiers: ['community', 'sustainer', 'partner', 'leadership'], excludeRecentDays: quietDays, asOf: today })
  const summary = campaignGiftSummary(state.donations, profiles, [], daysAfter(today, -90), today)
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Eligible audience" value={audience.filter((member) => member.eligible).length} icon={<Gift />} /><Stat label="Suppressed" value={audience.filter((member) => !member.eligible).length} /><Stat label="Recent campaign gifts" value={summary.giftCount} /><Stat label="Recent pounds" value={summary.pounds.toLocaleString()} /></div>
      <div className="dashboard-grid">
        <Card><CardHeader title="Audience controls" description="Interest, tier, active status, channel, and recent-gift quiet period." /><div className="ops-form-body"><Field label="Campaign category"><select value={category} onChange={(event) => setCategory(event.target.value as typeof category)}><option value="produce">Produce</option><option value="grains">Grains</option><option value="canned">Canned goods</option></select></Field><Field label="Recent-gift quiet period"><select value={quietDays} onChange={(event) => setQuietDays(Number(event.target.value))}><option value={30}>30 days</option><option value={60}>60 days</option><option value={90}>90 days</option></select></Field><InlineAlert tone="success">This local audience preview sends no messages.</InlineAlert></div></Card>
        <Card><CardHeader title="Campaign outcome" description="Recent received donations across the selected reporting period." /><div className="impact-grid"><div><strong>{summary.donorCount}</strong><span>Donors</span></div><div><strong>{summary.giftCount}</strong><span>Gifts</span></div><div><strong>{summary.averagePounds}</strong><span>Avg pounds</span></div><div><strong>{summary.newDonors}</strong><span>New donors</span></div></div></Card>
      </div>
      <Card><CardHeader title="Audience preview" description="Ineligible records show the exact suppression reason." /><div className="responsive-table"><table><thead><tr><th>Donor</th><th>Eligible</th><th>Channel</th><th>Suggested pounds</th><th>Reason</th></tr></thead><tbody>{audience.map((member) => <tr key={member.donorId}><td>{state.donors.find((donor) => donor.id === member.donorId)?.organization}</td><td><Badge tone={member.eligible ? 'success' : 'warning'}>{member.eligible ? 'Yes' : 'No'}</Badge></td><td>{member.preferredChannel ?? '—'}</td><td>{member.askPounds ?? '—'}</td><td>{member.reasons.join(' ') || 'Matches campaign audience rules.'}</td></tr>)}</tbody></table></div></Card>
    </div>
  )
}
