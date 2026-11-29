import type { Donation, Donor, FoodItem, ID, ISODate, ValidationIssue } from './types'
import type { DonorContact, DonorPledge, PurchaseOrder, Vendor } from './supplyService'

export type ContractStatus = 'draft' | 'review' | 'approved' | 'active' | 'suspended' | 'expired' | 'terminated'
export type StewardshipTier = 'community' | 'sustainer' | 'partner' | 'leadership'
export type InteractionSentiment = 'positive' | 'neutral' | 'concern'

export interface VendorContract {
  id: ID
  vendorId: ID
  contractNumber: string
  title: string
  status: ContractStatus
  startsOn: ISODate
  endsOn: ISODate
  renewalNoticeDays: number
  owner: string
  approvedBy?: string
  approvedOn?: ISODate
  maximumValue: number
  committedValue: number
  paymentTermsDays: number
  deliveryTerms: string
  insuranceExpiresOn?: ISODate
  foodSafetyCertificationExpiresOn?: ISODate
  categories: FoodItem['category'][]
  serviceLevels: ContractServiceLevel[]
  priceLines: ContractPriceLine[]
  documents: ContractDocument[]
  notes: string
}

export interface ContractServiceLevel {
  id: ID
  name: string
  target: number
  unit: 'percent' | 'hours' | 'days' | 'count'
  direction: 'minimum' | 'maximum'
  measurement: string
  remedy: string
}

export interface ContractPriceLine {
  id: ID
  itemId?: ID
  category?: FoodItem['category']
  description: string
  unit: FoodItem['unit']
  unitPrice: number
  minimumQuantity?: number
  maximumQuantity?: number
  effectiveOn: ISODate
  endsOn?: ISODate
}

export interface ContractDocument {
  id: ID
  kind: 'agreement' | 'insurance' | 'food-safety' | 'tax-form' | 'amendment'
  metadataReference: string
  receivedOn: ISODate
  expiresOn?: ISODate
  verifiedBy: string
}

export interface VendorPerformancePeriod {
  id: ID
  vendorId: ID
  contractId: ID
  periodStartsOn: ISODate
  periodEndsOn: ISODate
  purchaseOrderCount: number
  orderedValue: number
  onTimeDeliveries: number
  totalDeliveries: number
  acceptedQuantity: number
  deliveredQuantity: number
  temperatureExceptions: number
  invoiceDisputes: number
  responsivenessHours: number
  notes: string
}

export interface VendorScorecard {
  vendorId: ID
  contractId: ID
  onTimePercent: number | null
  acceptancePercent: number | null
  temperatureCompliancePercent: number | null
  responsivenessScore: number
  overallScore: number
  status: 'excellent' | 'acceptable' | 'watch' | 'critical'
  findings: string[]
}

export interface ProcurementRequest {
  id: ID
  requestedBy: string
  requestedOn: ISODate
  neededBy: ISODate
  programId: ID
  grantId?: ID
  purpose: string
  lines: ProcurementRequestLine[]
  estimatedTotal: number
  status: 'draft' | 'submitted' | 'budget-review' | 'approved' | 'sourcing' | 'ordered' | 'cancelled'
  approvedBy?: string
}

export interface ProcurementRequestLine {
  id: ID
  itemId?: ID
  description: string
  quantity: number
  unit: FoodItem['unit']
  estimatedUnitCost: number
  priority: 'routine' | 'priority' | 'urgent'
  substitutionAllowed: boolean
  notes: string
}

export interface BidQuote {
  id: ID
  requestId: ID
  vendorId: ID
  contractId?: ID
  receivedOn: ISODate
  validThrough: ISODate
  linePrices: Array<{ requestLineId: ID; unitPrice: number; availableQuantity: number; deliveryOn: ISODate }>
  shippingCost: number
  paymentTermsDays: number
  exceptions: string[]
}

export interface BidEvaluation {
  quoteId: ID
  responsive: boolean
  total: number
  priceScore: number
  deliveryScore: number
  complianceScore: number
  performanceScore: number
  totalScore: number
  reasons: string[]
}

export interface DonorProfile {
  donorId: ID
  tier: StewardshipTier
  preferredName: string
  recognitionPreference: 'public' | 'anonymous' | 'ask-each-time'
  communicationLanguage: string
  preferredChannels: Array<'email' | 'phone' | 'letter' | 'visit'>
  interests: FoodItem['category'][]
  engagementTags: string[]
  assignedSteward?: string
  firstGiftOn?: ISODate
  mostRecentGiftOn?: ISODate
  lifetimePounds: number
  lifetimeEstimatedValue: number
  activePledgeCount: number
  nextStewardshipOn?: ISODate
  privacyNotes: string
}

export interface DonorInteraction {
  id: ID
  donorId: ID
  occurredAt: string
  channel: DonorContact['channel']
  direction: DonorContact['direction']
  purpose: 'cultivation' | 'solicitation' | 'acknowledgment' | 'receipt' | 'impact-report' | 'issue-resolution' | 'general'
  subject: string
  summary: string
  sentiment: InteractionSentiment
  actor: string
  followUpOn?: ISODate
  followUpOwner?: string
  completed: boolean
}

export interface StewardshipPlan {
  id: ID
  donorId: ID
  fiscalYear: number
  tier: StewardshipTier
  goals: string[]
  touchpoints: StewardshipTouchpoint[]
  owner: string
  status: 'draft' | 'active' | 'completed' | 'cancelled'
}

export interface StewardshipTouchpoint {
  id: ID
  kind: 'thank-you' | 'receipt' | 'impact-update' | 'site-visit' | 'campaign-invitation' | 'pledge-check-in' | 'anniversary'
  dueOn: ISODate
  completedOn?: ISODate
  channel: DonorInteraction['channel']
  status: 'planned' | 'due' | 'completed' | 'skipped'
  notes: string
}

export interface CampaignAudienceMember {
  donorId: ID
  eligible: boolean
  reasons: string[]
  preferredChannel?: DonorProfile['preferredChannels'][number]
  askPounds?: number
  askValue?: number
}

export interface CampaignGiftSummary {
  donorCount: number
  giftCount: number
  pounds: number
  estimatedValue: number
  averagePounds: number
  pledgeFulfillmentPercent: number | null
  retainedDonors: number
  newDonors: number
}

export function validateContract(contract: VendorContract, vendors: Vendor[], items: FoodItem[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!vendors.some((vendor) => vendor.id === contract.vendorId && vendor.active)) issues.push({ field: 'vendorId', message: 'Contract requires an active vendor.' })
  if (!/^CTR-\d{4,}$/.test(contract.contractNumber)) issues.push({ field: 'contractNumber', message: 'Contract number must use CTR- followed by at least four digits.' })
  if (contract.title.trim().length < 5) issues.push({ field: 'title', message: 'Contract title must contain at least five characters.' })
  if (contract.endsOn <= contract.startsOn) issues.push({ field: 'endsOn', message: 'Contract end must follow start.' })
  if (contract.maximumValue <= 0) issues.push({ field: 'maximumValue', message: 'Maximum contract value must be positive.' })
  if (contract.committedValue < 0 || contract.committedValue > contract.maximumValue) issues.push({ field: 'committedValue', message: 'Committed value must stay within the contract maximum.' })
  if (contract.paymentTermsDays < 0 || contract.paymentTermsDays > 180) issues.push({ field: 'paymentTermsDays', message: 'Payment terms must be between 0 and 180 days.' })
  if (!contract.categories.length) issues.push({ field: 'categories', message: 'Contract requires at least one approved category.' })
  for (const price of contract.priceLines) {
    if (!price.itemId && !price.category) issues.push({ field: price.id, message: 'Price line requires an item or category.' })
    if (price.itemId && !items.some((item) => item.id === price.itemId)) issues.push({ field: price.id, message: 'Price line references an unknown item.' })
    if (price.unitPrice < 0) issues.push({ field: price.id, message: 'Unit price cannot be negative.' })
    if (price.endsOn && price.endsOn < price.effectiveOn) issues.push({ field: price.id, message: 'Price line end cannot precede effective date.' })
    if (price.maximumQuantity !== undefined && price.minimumQuantity !== undefined && price.maximumQuantity < price.minimumQuantity) issues.push({ field: price.id, message: 'Maximum quantity cannot be below minimum quantity.' })
  }
  if (['approved', 'active'].includes(contract.status) && (!contract.approvedBy || !contract.approvedOn)) issues.push({ field: 'status', message: 'Approved contract requires approver and date.' })
  return issues
}

export function contractAlerts(contract: VendorContract, asOf: ISODate): Array<{ severity: 'info' | 'warning' | 'critical'; message: string }> {
  const alerts: Array<{ severity: 'info' | 'warning' | 'critical'; message: string }> = []
  const days = (date: ISODate) => Math.ceil((new Date(`${date}T12:00:00Z`).getTime() - new Date(`${asOf}T12:00:00Z`).getTime()) / 86400000)
  const contractDays = days(contract.endsOn)
  if (contractDays < 0) alerts.push({ severity: 'critical', message: 'Contract has expired.' })
  else if (contractDays <= contract.renewalNoticeDays) alerts.push({ severity: 'warning', message: `Renewal notice window is open; ${contractDays} days remain.` })
  if (contract.insuranceExpiresOn) {
    const remaining = days(contract.insuranceExpiresOn)
    if (remaining < 0) alerts.push({ severity: 'critical', message: 'Vendor insurance metadata is expired.' })
    else if (remaining <= 30) alerts.push({ severity: 'warning', message: `Vendor insurance expires in ${remaining} days.` })
  }
  if (contract.foodSafetyCertificationExpiresOn) {
    const remaining = days(contract.foodSafetyCertificationExpiresOn)
    if (remaining < 0) alerts.push({ severity: 'critical', message: 'Food-safety certification metadata is expired.' })
    else if (remaining <= 30) alerts.push({ severity: 'warning', message: `Food-safety certification expires in ${remaining} days.` })
  }
  if (contract.maximumValue > 0 && contract.committedValue / contract.maximumValue >= .9) alerts.push({ severity: 'warning', message: 'Contract is at least 90% committed.' })
  return alerts
}

export function availableContractValue(contract: VendorContract, purchaseOrders: PurchaseOrder[]): number {
  const committedOrders = purchaseOrders.filter((order) => order.vendorId === contract.vendorId && !['draft', 'cancelled'].includes(order.status))
    .reduce((sum, order) => sum + order.lines.reduce((lineSum, line) => lineSum + line.orderedQuantity * line.unitCost, 0) + order.shippingCost + order.taxCost, 0)
  return Number(Math.max(0, contract.maximumValue - Math.max(contract.committedValue, committedOrders)).toFixed(2))
}

export function vendorScorecard(period: VendorPerformancePeriod): VendorScorecard {
  const findings: string[] = []
  const onTimePercent = period.totalDeliveries ? Number((period.onTimeDeliveries / period.totalDeliveries * 100).toFixed(1)) : null
  const acceptancePercent = period.deliveredQuantity ? Number((period.acceptedQuantity / period.deliveredQuantity * 100).toFixed(1)) : null
  const temperatureCompliancePercent = period.totalDeliveries ? Number(((period.totalDeliveries - period.temperatureExceptions) / period.totalDeliveries * 100).toFixed(1)) : null
  const responsivenessScore = Math.max(0, Math.min(100, 100 - Math.max(0, period.responsivenessHours - 4) * 3))
  if (onTimePercent !== null && onTimePercent < 90) findings.push('On-time delivery is below 90%.')
  if (acceptancePercent !== null && acceptancePercent < 95) findings.push('Accepted quantity is below 95% of delivered quantity.')
  if (period.temperatureExceptions > 0) findings.push(`${period.temperatureExceptions} temperature exception(s) require review.`)
  if (period.invoiceDisputes > 0) findings.push(`${period.invoiceDisputes} invoice dispute(s) remain in the period.`)
  const components = [onTimePercent, acceptancePercent, temperatureCompliancePercent, responsivenessScore].filter((value): value is number => value !== null)
  const overallScore = components.length ? Number((components.reduce((sum, value) => sum + value, 0) / components.length).toFixed(1)) : 0
  const status = overallScore >= 95 ? 'excellent' : overallScore >= 85 ? 'acceptable' : overallScore >= 70 ? 'watch' : 'critical'
  return { vendorId: period.vendorId, contractId: period.contractId, onTimePercent, acceptancePercent, temperatureCompliancePercent, responsivenessScore, overallScore, status, findings }
}

export function validateProcurementRequest(request: ProcurementRequest): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!request.requestedBy.trim()) issues.push({ field: 'requestedBy', message: 'Requester alias is required.' })
  if (request.neededBy < request.requestedOn) issues.push({ field: 'neededBy', message: 'Needed-by date cannot precede request date.' })
  if (request.purpose.trim().length < 10) issues.push({ field: 'purpose', message: 'Request requires a useful operational purpose.' })
  if (!request.lines.length) issues.push({ field: 'lines', message: 'Request requires at least one line.' })
  const estimated = request.lines.reduce((sum, line) => sum + line.quantity * line.estimatedUnitCost, 0)
  if (Math.abs(estimated - request.estimatedTotal) > .01) issues.push({ field: 'estimatedTotal', message: 'Estimated total does not match request lines.' })
  for (const line of request.lines) {
    if (line.quantity <= 0) issues.push({ field: line.id, message: 'Requested quantity must be positive.' })
    if (line.estimatedUnitCost < 0) issues.push({ field: line.id, message: 'Estimated unit cost cannot be negative.' })
    if (!line.description.trim()) issues.push({ field: line.id, message: 'Request line description is required.' })
  }
  if (request.status === 'approved' && !request.approvedBy) issues.push({ field: 'approvedBy', message: 'Approved request requires an approver.' })
  if (request.approvedBy === request.requestedBy) issues.push({ field: 'approvedBy', message: 'Requester cannot approve their own procurement request.' })
  return issues
}

export function evaluateBids(request: ProcurementRequest, quotes: BidQuote[], vendors: Vendor[], scorecards: VendorScorecard[]): BidEvaluation[] {
  const totals = quotes.map((quote) => ({
    quote,
    total: quote.linePrices.reduce((sum, line) => sum + line.unitPrice * Math.min(line.availableQuantity, request.lines.find((requestLine) => requestLine.id === line.requestLineId)?.quantity ?? 0), 0) + quote.shippingCost,
  }))
  const lowest = Math.min(...totals.map((entry) => entry.total))
  return totals.map(({ quote, total }) => {
    const reasons: string[] = []
    const vendor = vendors.find((entry) => entry.id === quote.vendorId && entry.active)
    const everyLine = request.lines.every((line) => quote.linePrices.some((price) => price.requestLineId === line.id && price.availableQuantity >= line.quantity && price.deliveryOn <= request.neededBy))
    const responsive = Boolean(vendor && everyLine && quote.validThrough >= request.requestedOn)
    if (!vendor) reasons.push('Vendor is missing or inactive.')
    if (!everyLine) reasons.push('Quote does not meet all quantity and delivery requirements.')
    if (quote.validThrough < request.requestedOn) reasons.push('Quote expired before the request date.')
    if (quote.exceptions.length) reasons.push(...quote.exceptions.map((exception) => `Exception: ${exception}`))
    const priceScore = lowest > 0 && total > 0 ? Number((lowest / total * 40).toFixed(1)) : 0
    const deliveryScore = everyLine ? 20 : 0
    const complianceScore = vendor ? 20 : 0
    const performance = scorecards.find((scorecard) => scorecard.vendorId === quote.vendorId)?.overallScore ?? 70
    const performanceScore = Number((performance * .2).toFixed(1))
    const totalScore = responsive ? Number((priceScore + deliveryScore + complianceScore + performanceScore).toFixed(1)) : 0
    return { quoteId: quote.id, responsive, total: Number(total.toFixed(2)), priceScore, deliveryScore, complianceScore, performanceScore, totalScore, reasons }
  }).toSorted((left, right) => right.totalScore - left.totalScore || left.total - right.total)
}

export function donorTier(profile: Pick<DonorProfile, 'lifetimePounds' | 'lifetimeEstimatedValue' | 'activePledgeCount'>): StewardshipTier {
  if (profile.lifetimeEstimatedValue >= 25000 || profile.lifetimePounds >= 25000) return 'leadership'
  if (profile.lifetimeEstimatedValue >= 5000 || profile.lifetimePounds >= 5000) return 'partner'
  if (profile.activePledgeCount > 0 || profile.lifetimeEstimatedValue >= 1000 || profile.lifetimePounds >= 1000) return 'sustainer'
  return 'community'
}

export function validateDonorProfile(profile: DonorProfile, donors: Donor[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!donors.some((donor) => donor.id === profile.donorId)) issues.push({ field: 'donorId', message: 'Profile requires a known donor.' })
  if (!profile.preferredName.trim()) issues.push({ field: 'preferredName', message: 'Preferred donor name is required.' })
  if (!profile.communicationLanguage.trim()) issues.push({ field: 'communicationLanguage', message: 'Communication language is required.' })
  if (!profile.preferredChannels.length) issues.push({ field: 'preferredChannels', message: 'Select at least one stewardship channel.' })
  if (profile.lifetimePounds < 0 || profile.lifetimeEstimatedValue < 0) issues.push({ field: 'lifetime', message: 'Lifetime totals cannot be negative.' })
  if (profile.tier !== donorTier(profile)) issues.push({ field: 'tier', message: 'Stewardship tier does not match configured lifetime rules.' })
  if (profile.privacyNotes.length > 500) issues.push({ field: 'privacyNotes', message: 'Privacy notes cannot exceed 500 characters.' })
  return issues
}

export function buildStewardshipPlan(profile: DonorProfile, fiscalYear: number, owner: string): StewardshipPlan {
  const touchpoints: StewardshipTouchpoint[] = []
  const add = (kind: StewardshipTouchpoint['kind'], month: number, channel: StewardshipTouchpoint['channel']) => {
    touchpoints.push({ id: `${profile.donorId}-${kind}-${month}`, kind, dueOn: `${fiscalYear}-${String(month).padStart(2, '0')}-15`, channel, status: 'planned', notes: '' })
  }
  add('thank-you', 1, profile.preferredChannels[0] ?? 'letter')
  add('impact-update', 4, profile.preferredChannels[0] ?? 'letter')
  if (['partner', 'leadership'].includes(profile.tier)) add('site-visit', 6, 'visit')
  if (profile.activePledgeCount) add('pledge-check-in', 8, profile.preferredChannels[0] ?? 'phone')
  add('campaign-invitation', 10, profile.preferredChannels[0] ?? 'letter')
  add('anniversary', 12, profile.preferredChannels[0] ?? 'letter')
  return { id: `plan-${profile.donorId}-${fiscalYear}`, donorId: profile.donorId, fiscalYear, tier: profile.tier, goals: ['Thank promptly', 'Share measurable impact', 'Honor recognition and communication preferences'], touchpoints, owner, status: 'active' }
}

export function dueStewardship(plans: StewardshipPlan[], asOf: ISODate, warningDays = 14): StewardshipTouchpoint[] {
  const warning = new Date(`${asOf}T12:00:00Z`)
  warning.setUTCDate(warning.getUTCDate() + warningDays)
  const through = warning.toISOString().slice(0, 10)
  return plans.flatMap((plan) => plan.status === 'active' ? plan.touchpoints : [])
    .filter((touchpoint) => touchpoint.status !== 'completed' && touchpoint.status !== 'skipped' && touchpoint.dueOn <= through)
    .toSorted((left, right) => left.dueOn.localeCompare(right.dueOn))
}

export function selectCampaignAudience(
  donors: Donor[],
  profiles: DonorProfile[],
  options: { categories: FoodItem['category'][]; tiers: StewardshipTier[]; excludeRecentDays: number; asOf: ISODate },
): CampaignAudienceMember[] {
  const cutoff = new Date(`${options.asOf}T12:00:00Z`)
  cutoff.setUTCDate(cutoff.getUTCDate() - options.excludeRecentDays)
  const cutoffDate = cutoff.toISOString().slice(0, 10)
  return donors.map((donor) => {
    const profile = profiles.find((entry) => entry.donorId === donor.id)
    const reasons: string[] = []
    if (!donor.active) reasons.push('Donor is inactive.')
    if (!profile) reasons.push('Stewardship profile is missing.')
    if (profile && !options.tiers.includes(profile.tier)) reasons.push('Donor tier is outside the audience.')
    if (profile && options.categories.length && !options.categories.some((category) => profile.interests.includes(category))) reasons.push('Donor interests do not match campaign categories.')
    if (donor.lastDonationOn && donor.lastDonationOn >= cutoffDate) reasons.push('Recent gift is inside the solicitation quiet period.')
    if (profile && !profile.preferredChannels.length) reasons.push('No approved stewardship channel.')
    const eligible = reasons.length === 0
    const baselinePounds = Math.max(25, Math.round((profile?.lifetimePounds ?? donor.totalPounds) / 10))
    const baselineValue = Math.max(50, Math.round((profile?.lifetimeEstimatedValue ?? 0) / 10))
    return { donorId: donor.id, eligible, reasons, preferredChannel: eligible ? profile?.preferredChannels[0] : undefined, askPounds: eligible ? baselinePounds : undefined, askValue: eligible ? baselineValue : undefined }
  })
}

export function validateInteraction(interaction: DonorInteraction, donors: Donor[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!donors.some((donor) => donor.id === interaction.donorId)) issues.push({ field: 'donorId', message: 'Interaction requires a known donor.' })
  if (interaction.subject.trim().length < 3) issues.push({ field: 'subject', message: 'Interaction subject is required.' })
  if (interaction.summary.trim().length < 10) issues.push({ field: 'summary', message: 'Interaction summary requires useful detail.' })
  if (!interaction.actor.trim()) issues.push({ field: 'actor', message: 'Actor alias is required.' })
  if (interaction.followUpOn && !interaction.followUpOwner?.trim()) issues.push({ field: 'followUpOwner', message: 'Scheduled follow-up requires an owner.' })
  if (/\b(?:password|token|credit card|bank account)\b/i.test(interaction.summary)) issues.push({ field: 'summary', message: 'Do not store credentials or financial account information.' })
  return issues
}

export function campaignGiftSummary(
  donations: Donation[],
  profiles: DonorProfile[],
  pledges: DonorPledge[],
  startsOn: ISODate,
  endsOn: ISODate,
): CampaignGiftSummary {
  const gifts = donations.filter((donation) => donation.status === 'received' && donation.receivedOn >= startsOn && donation.receivedOn <= endsOn)
  const donorIds = new Set(gifts.map((gift) => gift.donorId))
  const pounds = gifts.reduce((sum, gift) => sum + gift.totalPounds, 0)
  const estimatedValue = profiles.filter((profile) => donorIds.has(profile.donorId)).reduce((sum, profile) => sum + profile.lifetimeEstimatedValue, 0)
  const expectedPounds = pledges.filter((pledge) => pledge.active && donorIds.has(pledge.donorId)).reduce((sum, pledge) => sum + pledge.promisedPounds, 0)
  const retainedDonors = profiles.filter((profile) => donorIds.has(profile.donorId) && profile.firstGiftOn && profile.firstGiftOn < startsOn).length
  const newDonors = profiles.filter((profile) => donorIds.has(profile.donorId) && profile.firstGiftOn && profile.firstGiftOn >= startsOn).length
  return {
    donorCount: donorIds.size,
    giftCount: gifts.length,
    pounds,
    estimatedValue,
    averagePounds: gifts.length ? Number((pounds / gifts.length).toFixed(1)) : 0,
    pledgeFulfillmentPercent: expectedPounds ? Number((pounds / expectedPounds * 100).toFixed(1)) : null,
    retainedDonors,
    newDonors,
  }
}
