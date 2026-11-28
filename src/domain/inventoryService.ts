import { daysBetween, expiryState, todayISO } from './rules'
import type { Donation, Distribution, FoodItem, ID, InventoryLot, ValidationIssue } from './types'
import type {
  DisposalRecord,
  ItemPolicy,
  RecallImpact,
  RecallNotice,
  StockAdjustment,
  StorageLocation,
  TemperatureDisposition,
  TemperatureReading,
} from './operations'

export interface InventorySnapshot {
  lot: InventoryLot
  item?: FoodItem
  onHand: number
  reserved: number
  availableToPromise: number
  ageDays: number
  shelfLifeRemainingDays: number
  expiry: ReturnType<typeof expiryState>
  recalled: boolean
  temperatureCompliant: boolean
  locationCompliant: boolean
  issues: ValidationIssue[]
}

export interface ReceivingInspection {
  accepted: boolean
  disposition: TemperatureDisposition
  issues: ValidationIssue[]
  warnings: string[]
  minimumExpiryDate: string
}

export interface CycleCountResult {
  lotId: ID
  expected: number
  counted: number
  variance: number
  variancePercent: number
  adjustment?: StockAdjustment
  requiresSupervisor: boolean
}

export function inspectReceiving(
  lot: Pick<InventoryLot, 'itemId' | 'receivedOn' | 'expiresOn' | 'quantityReceived' | 'location' | 'temperatureC'>,
  item: FoodItem | undefined,
  policy: ItemPolicy | undefined,
  locations: StorageLocation[],
  donation: Donation | undefined,
  asOf = todayISO(),
): ReceivingInspection {
  const issues: ValidationIssue[] = []
  const warnings: string[] = []
  if (!item) issues.push({ field: 'itemId', message: 'Item does not exist in the catalog.' })
  if (!donation) issues.push({ field: 'donationId', message: 'A valid donation receipt is required.' })
  if (donation?.status !== 'received') issues.push({ field: 'donationId', message: 'Donation must be marked received before lots are accepted.' })
  if (lot.receivedOn > asOf) issues.push({ field: 'receivedOn', message: 'Received date cannot be in the future.' })
  if (lot.expiresOn < lot.receivedOn) issues.push({ field: 'expiresOn', message: 'Expiry must be on or after receipt.' })
  if (!Number.isFinite(lot.quantityReceived) || lot.quantityReceived <= 0) {
    issues.push({ field: 'quantityReceived', message: 'Received quantity must be greater than zero.' })
  }
  const location = locations.find((entry) => entry.name === lot.location && entry.active)
  if (!location) issues.push({ field: 'location', message: 'Select an active storage location.' })
  if (item && location && item.storage !== location.zone) {
    issues.push({ field: 'location', message: `${item.name} requires ${item.storage} storage.` })
  }
  const minimumShelfLife = policy?.minimumShelfLifeDays ?? 0
  const minimumExpiry = new Date(`${lot.receivedOn}T00:00:00Z`)
  minimumExpiry.setUTCDate(minimumExpiry.getUTCDate() + minimumShelfLife)
  const minimumExpiryDate = minimumExpiry.toISOString().slice(0, 10)
  if (lot.expiresOn < minimumExpiryDate) {
    warnings.push(`Shelf life is below the ${minimumShelfLife}-day receiving policy.`)
  }
  let disposition: TemperatureDisposition = 'accepted'
  if (location?.temperatureMinimum !== undefined && lot.temperatureC === undefined) {
    issues.push({ field: 'temperatureC', message: 'A receiving temperature is required for this location.' })
    disposition = 'quarantine'
  }
  if (lot.temperatureC !== undefined && location?.temperatureMinimum !== undefined
    && (lot.temperatureC < location.temperatureMinimum || lot.temperatureC > (location.temperatureMaximum ?? Infinity))) {
    warnings.push('Temperature is outside the configured receiving range.')
    disposition = 'quarantine'
  }
  if (issues.some((issue) => ['itemId', 'donationId', 'quantityReceived'].includes(issue.field))) disposition = 'rejected'
  return { accepted: issues.length === 0 && disposition === 'accepted', disposition, issues, warnings, minimumExpiryDate }
}

export function buildInventorySnapshot(
  lot: InventoryLot,
  items: FoodItem[],
  recalls: RecallNotice[],
  readings: TemperatureReading[],
  locations: StorageLocation[],
  reservedQuantity = 0,
  warningDays = 14,
  asOf = todayISO(),
): InventorySnapshot {
  const item = items.find((entry) => entry.id === lot.itemId)
  const issues: ValidationIssue[] = []
  const recalled = recalls.some((notice) =>
    notice.state === 'active' && (notice.lotIds.includes(lot.id) || notice.itemIds.includes(lot.itemId)))
  const lotReadings = readings.filter((reading) => reading.lotId === lot.id)
  const temperatureCompliant = !lotReadings.some((reading) => reading.disposition !== 'accepted')
  const location = locations.find((entry) => entry.name === lot.location)
  const locationCompliant = Boolean(item && location?.active && location.zone === item.storage)
  if (!item) issues.push({ field: 'itemId', message: 'Catalog item is missing.' })
  if (recalled) issues.push({ field: 'status', message: 'Lot is affected by an active recall.' })
  if (!temperatureCompliant) issues.push({ field: 'temperatureC', message: 'Lot has an unresolved temperature exception.' })
  if (!locationCompliant) issues.push({ field: 'location', message: 'Lot storage does not match item requirements.' })
  if (reservedQuantity < 0) issues.push({ field: 'reserved', message: 'Reserved quantity cannot be negative.' })
  if (reservedQuantity > lot.quantityAvailable) issues.push({ field: 'reserved', message: 'Reserved quantity exceeds on-hand quantity.' })
  const availableToPromise = Math.max(0, lot.quantityAvailable - Math.max(0, reservedQuantity))
  return {
    lot,
    item,
    onHand: lot.quantityAvailable,
    reserved: reservedQuantity,
    availableToPromise,
    ageDays: Math.max(0, daysBetween(lot.receivedOn, asOf)),
    shelfLifeRemainingDays: daysBetween(asOf, lot.expiresOn),
    expiry: expiryState(lot.expiresOn, warningDays, asOf),
    recalled,
    temperatureCompliant,
    locationCompliant,
    issues,
  }
}

export function calculateRecallImpact(
  notice: RecallNotice,
  lots: InventoryLot[],
  distributions: Distribution[],
): RecallImpact {
  const affectedLots = lots.filter((lot) => notice.lotIds.includes(lot.id) || notice.itemIds.includes(lot.itemId))
  const affectedLotIds = affectedLots.map((lot) => lot.id)
  const affectedDistributions = distributions.filter((record) =>
    record.lines.some((line) => affectedLotIds.includes(line.lotId)))
  const distributedQuantity = affectedDistributions.flatMap((record) => record.lines)
    .filter((line) => affectedLotIds.includes(line.lotId))
    .reduce((sum, line) => sum + line.quantity, 0)
  return {
    noticeId: notice.id,
    affectedLotIds,
    onHandQuantity: affectedLots.reduce((sum, lot) => sum + lot.quantityAvailable, 0),
    distributedQuantity,
    affectedDistributionIds: affectedDistributions.map((record) => record.id),
    affectedHouseholdIds: [...new Set(affectedDistributions.map((record) => record.householdId))],
    unresolvedLotIds: affectedLots.filter((lot) => lot.status !== 'recalled' && lot.status !== 'depleted').map((lot) => lot.id),
  }
}

export function activateRecall(notice: RecallNotice, lots: InventoryLot[]): {
  notice: RecallNotice
  lots: InventoryLot[]
  changedLotIds: ID[]
} {
  if (notice.state === 'closed') throw new Error('A closed recall cannot be reactivated.')
  const changedLotIds: ID[] = []
  const updatedLots = lots.map((lot) => {
    const affected = notice.lotIds.includes(lot.id) || notice.itemIds.includes(lot.itemId)
    if (!affected || lot.status === 'depleted' || lot.status === 'recalled') return lot
    changedLotIds.push(lot.id)
    return { ...lot, status: 'recalled' as const, notes: [lot.notes, `Recall ${notice.reference}: ${notice.reason}`].filter(Boolean).join('\n') }
  })
  return {
    notice: { ...notice, state: 'active' },
    lots: updatedLots,
    changedLotIds,
  }
}

export function closeRecall(notice: RecallNotice, impact: RecallImpact, closedAt = new Date().toISOString()): RecallNotice {
  if (notice.state !== 'active') throw new Error('Only active recalls can be closed.')
  if (impact.unresolvedLotIds.length) throw new Error('Resolve every affected on-hand lot before closing the recall.')
  return { ...notice, state: 'closed', closedAt }
}

export function recordDisposal(
  lot: InventoryLot,
  input: Omit<DisposalRecord, 'id' | 'lotId'>,
  id: ID,
): { lot: InventoryLot; disposal: DisposalRecord } {
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) throw new Error('Disposal quantity must be positive.')
  if (input.quantity > lot.quantityAvailable) throw new Error('Disposal quantity exceeds lot on-hand quantity.')
  if (!input.recordedOn) throw new Error('Disposal date is required.')
  if (input.reason === 'recalled' && lot.status !== 'recalled') throw new Error('Recall disposal requires a recalled lot.')
  const quantityAvailable = Number((lot.quantityAvailable - input.quantity).toFixed(3))
  return {
    lot: { ...lot, quantityAvailable, status: quantityAvailable === 0 ? 'depleted' : lot.status },
    disposal: { ...input, id, lotId: lot.id },
  }
}

export function reconcileCycleCount(
  lot: InventoryLot,
  counted: number,
  actor: string,
  occurredAt = new Date().toISOString(),
  supervisorVariancePercent = 10,
): CycleCountResult {
  if (!Number.isFinite(counted) || counted < 0) throw new Error('Counted quantity must be zero or greater.')
  const variance = Number((counted - lot.quantityAvailable).toFixed(3))
  const variancePercent = lot.quantityAvailable === 0
    ? (counted === 0 ? 0 : 100)
    : Number((Math.abs(variance) / lot.quantityAvailable * 100).toFixed(2))
  return {
    lotId: lot.id,
    expected: lot.quantityAvailable,
    counted,
    variance,
    variancePercent,
    adjustment: variance === 0 ? undefined : {
      id: `adjust-${lot.id}-${occurredAt}`,
      lotId: lot.id,
      quantityDelta: variance,
      reason: 'cycle-count',
      occurredAt,
      actor,
      notes: `Cycle count changed quantity from ${lot.quantityAvailable} to ${counted}.`,
    },
    requiresSupervisor: variancePercent >= supervisorVariancePercent,
  }
}

export function applyStockAdjustment(lot: InventoryLot, adjustment: StockAdjustment): InventoryLot {
  if (adjustment.lotId !== lot.id) throw new Error('Adjustment does not belong to this lot.')
  const quantityAvailable = Number((lot.quantityAvailable + adjustment.quantityDelta).toFixed(3))
  if (quantityAvailable < 0) throw new Error('Adjustment would create negative inventory.')
  if (quantityAvailable > lot.quantityReceived && !['return', 'correction'].includes(adjustment.reason)) {
    throw new Error('Adjustment exceeds originally received quantity.')
  }
  return {
    ...lot,
    quantityAvailable,
    status: quantityAvailable === 0 ? 'depleted' : lot.status === 'depleted' ? 'available' : lot.status,
  }
}

export function inventoryAgingBuckets(snapshots: InventorySnapshot[]): Record<'expired' | '0-2' | '3-7' | '8-14' | '15-30' | '31+', number> {
  const buckets = { expired: 0, '0-2': 0, '3-7': 0, '8-14': 0, '15-30': 0, '31+': 0 }
  for (const snapshot of snapshots) {
    const days = snapshot.shelfLifeRemainingDays
    if (days < 0) buckets.expired += snapshot.onHand
    else if (days <= 2) buckets['0-2'] += snapshot.onHand
    else if (days <= 7) buckets['3-7'] += snapshot.onHand
    else if (days <= 14) buckets['8-14'] += snapshot.onHand
    else if (days <= 30) buckets['15-30'] += snapshot.onHand
    else buckets['31+'] += snapshot.onHand
  }
  return buckets
}

export function verifyLotTraceability(lots: InventoryLot[], donations: Donation[], items: FoodItem[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const ids = new Set<ID>()
  for (const lot of lots) {
    if (ids.has(lot.id)) issues.push({ field: lot.id, message: 'Duplicate lot identifier.' })
    ids.add(lot.id)
    if (!items.some((item) => item.id === lot.itemId)) issues.push({ field: lot.id, message: 'Lot references a missing item.' })
    if (!donations.some((donation) => donation.id === lot.donationId)) issues.push({ field: lot.id, message: 'Lot references a missing donation.' })
    if (lot.quantityAvailable > lot.quantityReceived) issues.push({ field: lot.id, message: 'Available quantity exceeds received quantity.' })
    if (lot.status === 'depleted' && lot.quantityAvailable !== 0) issues.push({ field: lot.id, message: 'Depleted lot retains quantity.' })
  }
  return issues
}
