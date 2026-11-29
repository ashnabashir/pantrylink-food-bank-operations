import { describe, expect, it } from 'vitest'
import type { Donation, Donor, FoodItem } from './types'
import type { DonorPledge, PurchaseOrder, Vendor } from './supplyService'
import type { BidQuote, DonorProfile, ProcurementRequest, VendorContract, VendorPerformancePeriod } from './stewardshipService'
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
  validateInteraction,
  validateProcurementRequest,
  vendorScorecard,
} from './stewardshipService'

const item: FoodItem = { id: 'item-rice', name: 'Brown rice', category: 'grains', unit: 'case', storage: 'ambient', allergens: [], lowStockThreshold: 10 }
const vendor: Vendor = { id: 'vendor-1', name: 'Community Supply Cooperative', accountReference: 'DEMO-1', contactRole: 'Sales desk', email: 'sales@supply.example', phone: '(555) 010-0300', paymentTermsDays: 30, active: true, approvedCategories: ['grains'], notes: '' }
const contract: VendorContract = {
  id: 'contract-1',
  vendorId: vendor.id,
  contractNumber: 'CTR-1001',
  title: 'Shelf-stable food agreement',
  status: 'active',
  startsOn: '2026-01-01',
  endsOn: '2026-12-31',
  renewalNoticeDays: 60,
  owner: 'Procurement lead',
  approvedBy: 'Operations director',
  approvedOn: '2025-12-15',
  maximumValue: 50000,
  committedValue: 20000,
  paymentTermsDays: 30,
  deliveryTerms: 'Delivered to main pantry dock',
  insuranceExpiresOn: '2027-01-31',
  foodSafetyCertificationExpiresOn: '2027-03-01',
  categories: ['grains'],
  serviceLevels: [{ id: 'sla-on-time', name: 'On-time delivery', target: 95, unit: 'percent', direction: 'minimum', measurement: 'Arrival by confirmed date', remedy: 'Corrective action after two misses' }],
  priceLines: [{ id: 'price-rice', itemId: item.id, description: item.name, unit: item.unit, unitPrice: 18.5, minimumQuantity: 10, maximumQuantity: 500, effectiveOn: '2026-01-01' }],
  documents: [{ id: 'document-agreement', kind: 'agreement', metadataReference: 'DOC-DEMO-1', receivedOn: '2025-12-15', verifiedBy: 'Procurement lead' }],
  notes: '',
}
const request: ProcurementRequest = {
  id: 'request-1',
  requestedBy: 'Inventory planner',
  requestedOn: '2026-11-01',
  neededBy: '2026-11-15',
  programId: 'program-pantry',
  purpose: 'Replenish staple inventory below par level.',
  lines: [{ id: 'line-rice', itemId: item.id, description: item.name, quantity: 100, unit: 'case', estimatedUnitCost: 20, priority: 'routine', substitutionAllowed: true, notes: '' }],
  estimatedTotal: 2000,
  status: 'submitted',
}
const donor: Donor = { id: 'donor-1', organization: 'Fictional Neighborhood Market', contactAlias: 'Community giving desk', email: 'giving@market.example', phone: '(555) 010-0400', donorType: 'grocery', active: true, totalPounds: 6000, lastDonationOn: '2026-09-01', notes: '' }
const profile: DonorProfile = {
  donorId: donor.id,
  tier: 'partner',
  preferredName: donor.organization,
  recognitionPreference: 'ask-each-time',
  communicationLanguage: 'English',
  preferredChannels: ['email', 'visit'],
  interests: ['produce', 'grains'],
  engagementTags: ['food-drive'],
  assignedSteward: 'Development coordinator',
  firstGiftOn: '2023-02-01',
  mostRecentGiftOn: '2026-09-01',
  lifetimePounds: 6000,
  lifetimeEstimatedValue: 7200,
  activePledgeCount: 1,
  nextStewardshipOn: '2026-12-15',
  privacyNotes: '',
}

describe('vendor contracts and scorecards', () => {
  it('accepts a coherent active contract', () => {
    expect(validateContract(contract, [vendor], [item])).toEqual([])
  })

  it('requires an active vendor', () => {
    expect(validateContract(contract, [{ ...vendor, active: false }], [item]).some((issue) => issue.field === 'vendorId')).toBe(true)
  })

  it('requires structured contract numbers', () => {
    expect(validateContract({ ...contract, contractNumber: 'bad' }, [vendor], [item]).some((issue) => issue.field === 'contractNumber')).toBe(true)
  })

  it('checks maximum committed value', () => {
    expect(validateContract({ ...contract, committedValue: 60000 }, [vendor], [item]).some((issue) => issue.field === 'committedValue')).toBe(true)
  })

  it('checks price line item references', () => {
    const changed = { ...contract, priceLines: [{ ...contract.priceLines[0], itemId: 'missing' }] }
    expect(validateContract(changed, [vendor], [item]).some((issue) => issue.message.includes('unknown'))).toBe(true)
  })

  it('opens renewal alerts inside the notice period', () => {
    const alerts = contractAlerts(contract, '2026-11-15')
    expect(alerts.some((alert) => alert.message.includes('Renewal'))).toBe(true)
  })

  it('flags expired insurance as critical', () => {
    const alerts = contractAlerts({ ...contract, insuranceExpiresOn: '2026-01-01' }, '2026-11-15')
    expect(alerts.some((alert) => alert.severity === 'critical' && alert.message.includes('insurance'))).toBe(true)
  })

  it('flags contracts at ninety percent committed', () => {
    expect(contractAlerts({ ...contract, committedValue: 45000 }, '2026-06-01').some((alert) => alert.message.includes('90%'))).toBe(true)
  })

  it('calculates remaining value from committed purchase orders', () => {
    const order: PurchaseOrder = { id: 'po', number: 'PO-1001', vendorId: vendor.id, status: 'ordered', requestedBy: 'Planner', orderedOn: '2026-01-01', shippingCost: 100, taxCost: 0, lines: [{ id: 'line', itemId: item.id, description: item.name, orderedQuantity: 1000, receivedQuantity: 0, unitCost: 30, unit: 'case', requestedDeliveryOn: '2026-02-01', notes: '' }], notes: '' }
    expect(availableContractValue(contract, [order])).toBe(19900)
  })

  it('scores excellent vendor performance', () => {
    const period: VendorPerformancePeriod = { id: 'period', vendorId: vendor.id, contractId: contract.id, periodStartsOn: '2026-01-01', periodEndsOn: '2026-03-31', purchaseOrderCount: 5, orderedValue: 10000, onTimeDeliveries: 10, totalDeliveries: 10, acceptedQuantity: 1000, deliveredQuantity: 1000, temperatureExceptions: 0, invoiceDisputes: 0, responsivenessHours: 2, notes: '' }
    const score = vendorScorecard(period)
    expect(score.status).toBe('excellent')
    expect(score.overallScore).toBe(100)
  })

  it('records performance findings for misses', () => {
    const period: VendorPerformancePeriod = { id: 'period', vendorId: vendor.id, contractId: contract.id, periodStartsOn: '2026-01-01', periodEndsOn: '2026-03-31', purchaseOrderCount: 5, orderedValue: 10000, onTimeDeliveries: 6, totalDeliveries: 10, acceptedQuantity: 800, deliveredQuantity: 1000, temperatureExceptions: 2, invoiceDisputes: 1, responsivenessHours: 24, notes: '' }
    const score = vendorScorecard(period)
    expect(score.status).toBe('critical')
    expect(score.findings).toHaveLength(4)
  })
})

describe('procurement requests and bids', () => {
  it('accepts a balanced request', () => {
    expect(validateProcurementRequest(request)).toEqual([])
  })

  it('checks estimated line totals', () => {
    expect(validateProcurementRequest({ ...request, estimatedTotal: 100 }).some((issue) => issue.field === 'estimatedTotal')).toBe(true)
  })

  it('enforces requester and approver separation', () => {
    const changed = { ...request, status: 'approved' as const, approvedBy: request.requestedBy }
    expect(validateProcurementRequest(changed).some((issue) => issue.message.includes('own'))).toBe(true)
  })

  it('ranks responsive bids by weighted score', () => {
    const secondVendor = { ...vendor, id: 'vendor-2', name: 'Second cooperative' }
    const quotes: BidQuote[] = [
      { id: 'quote-high', requestId: request.id, vendorId: vendor.id, receivedOn: '2026-11-02', validThrough: '2026-11-10', linePrices: [{ requestLineId: 'line-rice', unitPrice: 20, availableQuantity: 100, deliveryOn: '2026-11-10' }], shippingCost: 0, paymentTermsDays: 30, exceptions: [] },
      { id: 'quote-low', requestId: request.id, vendorId: secondVendor.id, receivedOn: '2026-11-02', validThrough: '2026-11-10', linePrices: [{ requestLineId: 'line-rice', unitPrice: 18, availableQuantity: 100, deliveryOn: '2026-11-10' }], shippingCost: 0, paymentTermsDays: 30, exceptions: [] },
    ]
    const evaluated = evaluateBids(request, quotes, [vendor, secondVendor], [])
    expect(evaluated[0].quoteId).toBe('quote-low')
    expect(evaluated.every((entry) => entry.responsive)).toBe(true)
  })

  it('rejects bids that cannot meet quantity', () => {
    const quote: BidQuote = { id: 'quote', requestId: request.id, vendorId: vendor.id, receivedOn: '2026-11-02', validThrough: '2026-11-10', linePrices: [{ requestLineId: 'line-rice', unitPrice: 18, availableQuantity: 50, deliveryOn: '2026-11-10' }], shippingCost: 0, paymentTermsDays: 30, exceptions: [] }
    expect(evaluateBids(request, [quote], [vendor], [])[0].responsive).toBe(false)
  })
})

describe('donor stewardship', () => {
  it('assigns donor tiers from lifetime engagement', () => {
    expect(donorTier({ lifetimePounds: 100, lifetimeEstimatedValue: 100, activePledgeCount: 0 })).toBe('community')
    expect(donorTier({ lifetimePounds: 100, lifetimeEstimatedValue: 100, activePledgeCount: 1 })).toBe('sustainer')
    expect(donorTier({ lifetimePounds: 6000, lifetimeEstimatedValue: 100, activePledgeCount: 0 })).toBe('partner')
    expect(donorTier({ lifetimePounds: 26000, lifetimeEstimatedValue: 100, activePledgeCount: 0 })).toBe('leadership')
  })

  it('accepts a coherent donor profile', () => {
    expect(validateDonorProfile(profile, [donor])).toEqual([])
  })

  it('detects a stale donor tier', () => {
    expect(validateDonorProfile({ ...profile, tier: 'community' }, [donor]).some((issue) => issue.field === 'tier')).toBe(true)
  })

  it('builds touchpoints appropriate to donor tier and pledge', () => {
    const plan = buildStewardshipPlan(profile, 2027, 'Development coordinator')
    expect(plan.touchpoints.some((touchpoint) => touchpoint.kind === 'site-visit')).toBe(true)
    expect(plan.touchpoints.some((touchpoint) => touchpoint.kind === 'pledge-check-in')).toBe(true)
  })

  it('selects due stewardship touchpoints', () => {
    const plan = buildStewardshipPlan(profile, 2027, 'Development coordinator')
    expect(dueStewardship([plan], '2027-01-01', 20)[0].kind).toBe('thank-you')
  })

  it('respects solicitation quiet periods', () => {
    const members = selectCampaignAudience([donor], [profile], { categories: ['grains'], tiers: ['partner'], excludeRecentDays: 90, asOf: '2026-11-01' })
    expect(members[0].eligible).toBe(false)
    expect(members[0].reasons[0]).toContain('Recent')
  })

  it('selects matching donors outside quiet periods', () => {
    const members = selectCampaignAudience([donor], [profile], { categories: ['grains'], tiers: ['partner'], excludeRecentDays: 30, asOf: '2026-11-01' })
    expect(members[0].eligible).toBe(true)
    expect(members[0].preferredChannel).toBe('email')
  })

  it('validates follow-up ownership and safe summaries', () => {
    const interaction = { id: 'interaction', donorId: donor.id, occurredAt: '', channel: 'email' as const, direction: 'outbound' as const, purpose: 'impact-report' as const, subject: 'Impact update', summary: 'Shared quarterly service outcomes.', sentiment: 'positive' as const, actor: 'Steward', followUpOn: '2026-12-01', completed: false }
    expect(validateInteraction(interaction, [donor]).some((issue) => issue.field === 'followUpOwner')).toBe(true)
    expect(validateInteraction({ ...interaction, followUpOn: undefined, summary: 'Store bank account details here.' }, [donor]).some((issue) => issue.field === 'summary')).toBe(true)
  })

  it('summarizes campaign gifts and pledge fulfillment', () => {
    const donations: Donation[] = [{ id: 'gift-1', donorId: donor.id, receivedOn: '2026-10-01', reference: 'GIFT-1', totalPounds: 500, status: 'received', acknowledged: true, notes: '' }]
    const pledges: DonorPledge[] = [{ id: 'pledge', donorId: donor.id, frequency: 'one-time', promisedPounds: 400, promisedValue: 0, startsOn: '2026-01-01', nextExpectedOn: '2026-10-01', active: true, notes: '' }]
    const summary = campaignGiftSummary(donations, [profile], pledges, '2026-09-01', '2026-11-01')
    expect(summary.giftCount).toBe(1)
    expect(summary.pledgeFulfillmentPercent).toBe(125)
    expect(summary.retainedDonors).toBe(1)
  })
})
