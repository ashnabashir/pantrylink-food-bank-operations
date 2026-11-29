import type { Donation, Donor, FoodItem, ID, ISODate, InventoryLot, ValidationIssue } from './types'
import type { StorageLocation } from './operations'

export type ProcurementStatus = 'draft' | 'submitted' | 'approved' | 'ordered' | 'partially-received' | 'received' | 'cancelled'
export type TransferStatus = 'draft' | 'requested' | 'approved' | 'picking' | 'in-transit' | 'received' | 'cancelled'
export type CampaignStatus = 'draft' | 'scheduled' | 'active' | 'completed' | 'cancelled'
export type PledgeFrequency = 'one-time' | 'weekly' | 'monthly' | 'quarterly'
export type DonationIntakeStatus = 'scheduled' | 'arrived' | 'weighing' | 'inspection' | 'accepted' | 'partially-accepted' | 'rejected' | 'cancelled'

export interface Vendor {
  id: ID
  name: string
  accountReference: string
  contactRole: string
  email: string
  phone: string
  paymentTermsDays: number
  active: boolean
  approvedCategories: FoodItem['category'][]
  notes: string
}

export interface PurchaseOrderLine {
  id: ID
  itemId: ID
  description: string
  orderedQuantity: number
  receivedQuantity: number
  unitCost: number
  unit: FoodItem['unit']
  requestedDeliveryOn: ISODate
  grantId?: ID
  notes: string
}

export interface PurchaseOrder {
  id: ID
  number: string
  vendorId: ID
  status: ProcurementStatus
  requestedBy: string
  approvedBy?: string
  orderedOn?: ISODate
  expectedOn?: ISODate
  receivedOn?: ISODate
  shippingCost: number
  taxCost: number
  lines: PurchaseOrderLine[]
  notes: string
}

export interface ReceivingLine {
  id: ID
  purchaseOrderLineId: ID
  quantity: number
  acceptedQuantity: number
  rejectedQuantity: number
  rejectionReason?: string
  lotId?: ID
}

export interface PurchaseReceipt {
  id: ID
  purchaseOrderId: ID
  receivedAt: string
  receivedBy: string
  packingSlipReference: string
  lines: ReceivingLine[]
  notes: string
}

export interface PartnerAgency {
  id: ID
  name: string
  agencyCode: string
  serviceArea: string
  contactRole: string
  email: string
  phone: string
  active: boolean
  storageCapabilities: StorageLocation['zone'][]
  monthlyHouseholds: number
  complianceExpiresOn: ISODate
  notes: string
}

export interface TransferLine {
  id: ID
  itemId: ID
  requestedQuantity: number
  approvedQuantity: number
  allocations: Array<{ lotId: ID; quantity: number }>
}

export interface AgencyTransfer {
  id: ID
  number: string
  agencyId: ID
  status: TransferStatus
  requestedOn: ISODate
  neededBy: ISODate
  approvedBy?: string
  dispatchedAt?: string
  receivedAt?: string
  lines: TransferLine[]
  notes: string
}

export interface DonorContact {
  id: ID
  donorId: ID
  occurredAt: string
  channel: 'email' | 'phone' | 'visit' | 'event' | 'letter'
  direction: 'inbound' | 'outbound'
  subject: string
  summary: string
  followUpOn?: ISODate
  completed: boolean
  actor: string
}

export interface DonorCampaign {
  id: ID
  name: string
  code: string
  status: CampaignStatus
  startsOn: ISODate
  endsOn: ISODate
  goalPounds: number
  goalValue: number
  acceptedCategories: FoodItem['category'][]
  donorIds: ID[]
  notes: string
}

export interface DonorPledge {
  id: ID
  donorId: ID
  campaignId?: ID
  frequency: PledgeFrequency
  promisedPounds: number
  promisedValue: number
  startsOn: ISODate
  endsOn?: ISODate
  nextExpectedOn: ISODate
  active: boolean
  notes: string
}

export interface DonationAppointment {
  id: ID
  donorId: ID
  startsAt: string
  endsAt: string
  dockLocation: string
  expectedCategories: FoodItem['category'][]
  expectedPounds: number
  vehicleDescription: string
  status: DonationIntakeStatus
  notes: string
}

export interface DonationWeighing {
  id: ID
  appointmentId?: ID
  donationId?: ID
  grossWeight: number
  tareWeight: number
  netWeight: number
  unit: 'lb' | 'kg'
  scaleAlias: string
  weighedAt: string
  weighedBy: string
}

export interface DonationValuation {
  donationId: ID
  method: 'category-rate' | 'documented-cost' | 'market-comparison' | 'not-valued'
  categoryRates: Partial<Record<FoodItem['category'], number>>
  documentedCost?: number
  calculatedValue: number
  valuedAt: string
  valuedBy: string
  notes: string
}

export interface DonationReceipt {
  id: ID
  donationId: ID
  donorId: ID
  receiptNumber: string
  issuedAt: string
  description: string
  totalPounds: number
  estimatedValue?: number
  disclaimer: string
  voidedAt?: string
  voidReason?: string
}

export function purchaseOrderSubtotal(order: PurchaseOrder): number {
  return Number(order.lines.reduce((sum, line) => sum + line.orderedQuantity * line.unitCost, 0).toFixed(2))
}

export function purchaseOrderTotal(order: PurchaseOrder): number {
  return Number((purchaseOrderSubtotal(order) + order.shippingCost + order.taxCost).toFixed(2))
}

export function validatePurchaseOrder(order: PurchaseOrder, vendors: Vendor[], items: FoodItem[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const vendor = vendors.find((entry) => entry.id === order.vendorId && entry.active)
  if (!vendor) issues.push({ field: 'vendorId', message: 'Select an active approved vendor.' })
  if (!/^PO-\d{4,}$/.test(order.number)) issues.push({ field: 'number', message: 'Purchase order number must use PO- followed by at least four digits.' })
  if (!order.lines.length) issues.push({ field: 'lines', message: 'Purchase order requires at least one line.' })
  if (order.shippingCost < 0) issues.push({ field: 'shippingCost', message: 'Shipping cost cannot be negative.' })
  if (order.taxCost < 0) issues.push({ field: 'taxCost', message: 'Tax cost cannot be negative.' })
  const lineIds = new Set<ID>()
  for (const line of order.lines) {
    if (lineIds.has(line.id)) issues.push({ field: line.id, message: 'Duplicate purchase order line identifier.' })
    lineIds.add(line.id)
    const item = items.find((entry) => entry.id === line.itemId)
    if (!item) issues.push({ field: line.id, message: 'Line references an unknown item.' })
    if (vendor && item && !vendor.approvedCategories.includes(item.category)) {
      issues.push({ field: line.id, message: `Vendor is not approved for ${item.category}.` })
    }
    if (!Number.isFinite(line.orderedQuantity) || line.orderedQuantity <= 0) issues.push({ field: line.id, message: 'Ordered quantity must be positive.' })
    if (!Number.isFinite(line.unitCost) || line.unitCost < 0) issues.push({ field: line.id, message: 'Unit cost cannot be negative.' })
    if (line.receivedQuantity < 0 || line.receivedQuantity > line.orderedQuantity) issues.push({ field: line.id, message: 'Received quantity is outside the ordered range.' })
  }
  return issues
}

export function transitionPurchaseOrder(order: PurchaseOrder, status: ProcurementStatus, actor: string, on = new Date().toISOString()): PurchaseOrder {
  const allowed: Record<ProcurementStatus, ProcurementStatus[]> = {
    draft: ['submitted', 'cancelled'],
    submitted: ['approved', 'draft', 'cancelled'],
    approved: ['ordered', 'cancelled'],
    ordered: ['partially-received', 'received', 'cancelled'],
    'partially-received': ['partially-received', 'received', 'cancelled'],
    received: [],
    cancelled: [],
  }
  if (!allowed[order.status].includes(status)) throw new Error(`Cannot transition purchase order from ${order.status} to ${status}.`)
  const result = { ...order, status }
  if (status === 'approved') result.approvedBy = actor
  if (status === 'ordered') result.orderedOn = on.slice(0, 10)
  if (status === 'received') result.receivedOn = on.slice(0, 10)
  return result
}

export function applyPurchaseReceipt(order: PurchaseOrder, receipt: PurchaseReceipt): PurchaseOrder {
  if (receipt.purchaseOrderId !== order.id) throw new Error('Receipt does not belong to this purchase order.')
  const receivedByLine = new Map<ID, number>()
  for (const line of receipt.lines) {
    if (Math.abs(line.quantity - line.acceptedQuantity - line.rejectedQuantity) > 0.001) throw new Error('Receipt line accepted and rejected quantities must equal delivered quantity.')
    if (line.rejectedQuantity > 0 && !line.rejectionReason?.trim()) throw new Error('Rejected quantity requires a reason.')
    receivedByLine.set(line.purchaseOrderLineId, (receivedByLine.get(line.purchaseOrderLineId) ?? 0) + line.acceptedQuantity)
  }
  const lines = order.lines.map((line) => {
    const receivedQuantity = Number((line.receivedQuantity + (receivedByLine.get(line.id) ?? 0)).toFixed(3))
    if (receivedQuantity > line.orderedQuantity) throw new Error(`Receipt would over-receive line ${line.id}.`)
    return { ...line, receivedQuantity }
  })
  const complete = lines.every((line) => line.receivedQuantity === line.orderedQuantity)
  const anyReceived = lines.some((line) => line.receivedQuantity > 0)
  return { ...order, lines, status: complete ? 'received' : anyReceived ? 'partially-received' : order.status, receivedOn: complete ? receipt.receivedAt.slice(0, 10) : order.receivedOn }
}

export function validateAgencyTransfer(transfer: AgencyTransfer, agencies: PartnerAgency[], items: FoodItem[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const agency = agencies.find((entry) => entry.id === transfer.agencyId && entry.active)
  if (!agency) issues.push({ field: 'agencyId', message: 'Select an active partner agency.' })
  if (transfer.neededBy < transfer.requestedOn) issues.push({ field: 'neededBy', message: 'Needed-by date cannot precede request date.' })
  if (!transfer.lines.length) issues.push({ field: 'lines', message: 'Transfer requires at least one line.' })
  for (const line of transfer.lines) {
    const item = items.find((entry) => entry.id === line.itemId)
    if (!item) issues.push({ field: line.id, message: 'Transfer line references an unknown item.' })
    if (item && agency && !agency.storageCapabilities.includes(item.storage)) issues.push({ field: line.id, message: `Agency cannot safely store ${item.storage} products.` })
    if (line.requestedQuantity <= 0) issues.push({ field: line.id, message: 'Requested quantity must be positive.' })
    if (line.approvedQuantity < 0 || line.approvedQuantity > line.requestedQuantity) issues.push({ field: line.id, message: 'Approved quantity must be within requested quantity.' })
    const allocated = line.allocations.reduce((sum, allocation) => sum + allocation.quantity, 0)
    if (allocated > line.approvedQuantity) issues.push({ field: line.id, message: 'Lot allocations exceed approved quantity.' })
  }
  return issues
}

export function allocateTransferFEFO(transfer: AgencyTransfer, lots: InventoryLot[], items: FoodItem[], agency: PartnerAgency): AgencyTransfer {
  const remaining = new Map(lots.map((lot) => [lot.id, lot.quantityAvailable]))
  const lines = transfer.lines.map((line) => {
    const item = items.find((entry) => entry.id === line.itemId)
    if (!item) throw new Error(`Unknown transfer item ${line.itemId}.`)
    if (!agency.storageCapabilities.includes(item.storage)) throw new Error(`Agency cannot receive ${item.storage} item ${item.name}.`)
    let needed = line.approvedQuantity
    const allocations: TransferLine['allocations'] = []
    const candidates = lots.filter((lot) => lot.itemId === line.itemId && lot.status === 'available' && lot.expiresOn >= transfer.neededBy)
      .toSorted((a, b) => a.expiresOn.localeCompare(b.expiresOn) || a.receivedOn.localeCompare(b.receivedOn))
    for (const lot of candidates) {
      if (needed <= 0) break
      const available = remaining.get(lot.id) ?? 0
      const quantity = Math.min(available, needed)
      if (quantity <= 0) continue
      allocations.push({ lotId: lot.id, quantity })
      remaining.set(lot.id, Number((available - quantity).toFixed(3)))
      needed = Number((needed - quantity).toFixed(3))
    }
    return { ...line, allocations }
  })
  return { ...transfer, lines, status: lines.every((line) => line.allocations.reduce((sum, allocation) => sum + allocation.quantity, 0) >= line.approvedQuantity) ? 'picking' : transfer.status }
}

export function transitionTransfer(transfer: AgencyTransfer, status: TransferStatus, actor: string, at = new Date().toISOString()): AgencyTransfer {
  const allowed: Record<TransferStatus, TransferStatus[]> = {
    draft: ['requested', 'cancelled'],
    requested: ['approved', 'draft', 'cancelled'],
    approved: ['picking', 'cancelled'],
    picking: ['in-transit', 'cancelled'],
    'in-transit': ['received'],
    received: [],
    cancelled: [],
  }
  if (!allowed[transfer.status].includes(status)) throw new Error(`Cannot transition transfer from ${transfer.status} to ${status}.`)
  if (status === 'in-transit' && transfer.lines.some((line) => !line.allocations.length)) throw new Error('Every approved line requires a lot allocation before dispatch.')
  const result = { ...transfer, status }
  if (status === 'approved') result.approvedBy = actor
  if (status === 'in-transit') result.dispatchedAt = at
  if (status === 'received') result.receivedAt = at
  return result
}

export function campaignProgress(campaign: DonorCampaign, donations: Donation[], valuations: DonationValuation[]): {
  pounds: number
  value: number
  poundsPercent: number
  valuePercent: number
  participatingDonors: number
} {
  const eligible = donations.filter((donation) => campaign.donorIds.includes(donation.donorId)
    && donation.status === 'received'
    && donation.receivedOn >= campaign.startsOn
    && donation.receivedOn <= campaign.endsOn)
  const pounds = eligible.reduce((sum, donation) => sum + donation.totalPounds, 0)
  const eligibleIds = new Set(eligible.map((donation) => donation.id))
  const value = valuations.filter((valuation) => eligibleIds.has(valuation.donationId))
    .reduce((sum, valuation) => sum + valuation.calculatedValue, 0)
  return {
    pounds,
    value,
    poundsPercent: campaign.goalPounds > 0 ? Math.min(100, Number((pounds / campaign.goalPounds * 100).toFixed(1))) : 0,
    valuePercent: campaign.goalValue > 0 ? Math.min(100, Number((value / campaign.goalValue * 100).toFixed(1))) : 0,
    participatingDonors: new Set(eligible.map((donation) => donation.donorId)).size,
  }
}

export function pledgeOccurrences(pledge: DonorPledge, through: ISODate): ISODate[] {
  if (!pledge.active || pledge.nextExpectedOn > through) return []
  const dates: ISODate[] = []
  const cursor = new Date(`${pledge.nextExpectedOn}T00:00:00Z`)
  const end = pledge.endsOn && pledge.endsOn < through ? pledge.endsOn : through
  while (cursor.toISOString().slice(0, 10) <= end && dates.length < 520) {
    dates.push(cursor.toISOString().slice(0, 10))
    if (pledge.frequency === 'one-time') break
    if (pledge.frequency === 'weekly') cursor.setUTCDate(cursor.getUTCDate() + 7)
    if (pledge.frequency === 'monthly') cursor.setUTCMonth(cursor.getUTCMonth() + 1)
    if (pledge.frequency === 'quarterly') cursor.setUTCMonth(cursor.getUTCMonth() + 3)
  }
  return dates
}

export function overduePledges(pledges: DonorPledge[], donations: Donation[], asOf: ISODate): DonorPledge[] {
  return pledges.filter((pledge) => pledge.active && pledge.nextExpectedOn < asOf
    && !donations.some((donation) => donation.donorId === pledge.donorId
      && donation.status === 'received'
      && donation.receivedOn >= pledge.nextExpectedOn))
}

export function validateDonationAppointment(appointment: DonationAppointment, donors: Donor[], existing: DonationAppointment[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!donors.some((donor) => donor.id === appointment.donorId && donor.active)) issues.push({ field: 'donorId', message: 'Select an active donor.' })
  if (appointment.endsAt <= appointment.startsAt) issues.push({ field: 'endsAt', message: 'Appointment must end after it starts.' })
  if (appointment.expectedPounds < 0) issues.push({ field: 'expectedPounds', message: 'Expected pounds cannot be negative.' })
  const conflict = existing.some((entry) => entry.id !== appointment.id
    && entry.dockLocation === appointment.dockLocation
    && !['cancelled', 'rejected'].includes(entry.status)
    && entry.startsAt < appointment.endsAt
    && entry.endsAt > appointment.startsAt)
  if (conflict) issues.push({ field: 'startsAt', message: 'Dock is already reserved during this period.' })
  return issues
}

export function calculateNetWeight(input: Omit<DonationWeighing, 'netWeight'>): DonationWeighing {
  if (input.grossWeight <= 0) throw new Error('Gross weight must be positive.')
  if (input.tareWeight < 0) throw new Error('Tare weight cannot be negative.')
  if (input.tareWeight >= input.grossWeight) throw new Error('Tare weight must be less than gross weight.')
  return { ...input, netWeight: Number((input.grossWeight - input.tareWeight).toFixed(3)) }
}

export function valueDonation(
  donation: Donation,
  lots: InventoryLot[],
  items: FoodItem[],
  categoryRates: DonationValuation['categoryRates'],
  actor: string,
  at = new Date().toISOString(),
): DonationValuation {
  const donationLots = lots.filter((lot) => lot.donationId === donation.id)
  let calculatedValue = 0
  for (const lot of donationLots) {
    const category = items.find((item) => item.id === lot.itemId)?.category
    if (!category) continue
    calculatedValue += lot.quantityReceived * (categoryRates[category] ?? 0)
  }
  return {
    donationId: donation.id,
    method: 'category-rate',
    categoryRates,
    calculatedValue: Number(calculatedValue.toFixed(2)),
    valuedAt: at,
    valuedBy: actor,
    notes: 'Estimated using configured category rates; not a donor tax appraisal.',
  }
}

export function issueDonationReceipt(
  donation: Donation,
  donor: Donor,
  valuation: DonationValuation | undefined,
  sequence: number,
  at = new Date().toISOString(),
): DonationReceipt {
  if (donation.status !== 'received') throw new Error('Only received donations can be receipted.')
  if (donation.donorId !== donor.id) throw new Error('Donation and donor do not match.')
  return {
    id: `receipt-${donation.id}`,
    donationId: donation.id,
    donorId: donor.id,
    receiptNumber: `GIFT-${at.slice(0, 4)}-${String(sequence).padStart(6, '0')}`,
    issuedAt: at,
    description: `In-kind food donation weighing ${donation.totalPounds} pounds.`,
    totalPounds: donation.totalPounds,
    estimatedValue: valuation?.calculatedValue,
    disclaimer: 'No goods or services were provided in exchange. Value is an internal estimate; donors should consult their own tax adviser.',
  }
}

export function voidDonationReceipt(receipt: DonationReceipt, reason: string, at = new Date().toISOString()): DonationReceipt {
  if (receipt.voidedAt) throw new Error('Receipt is already voided.')
  if (reason.trim().length < 5) throw new Error('A meaningful void reason is required.')
  return { ...receipt, voidedAt: at, voidReason: reason.trim() }
}
