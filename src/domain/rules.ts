import type {
  Appointment,
  Household,
  InventoryAllocation,
  InventoryLot,
  PantryState,
  Shift,
  ValidationIssue,
  VolunteerHours,
} from './types'

const DAY_MS = 86_400_000

export function todayISO(now = new Date()): string {
  return now.toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string): number {
  const start = new Date(`${from.slice(0, 10)}T00:00:00Z`).getTime()
  const end = new Date(`${to.slice(0, 10)}T00:00:00Z`).getTime()
  return Math.round((end - start) / DAY_MS)
}

export function expiryState(
  expiresOn: string,
  warningDays: number,
  asOf = todayISO(),
): 'expired' | 'urgent' | 'soon' | 'fresh' {
  const remaining = daysBetween(asOf, expiresOn)
  if (remaining < 0) return 'expired'
  if (remaining <= 2) return 'urgent'
  if (remaining <= warningDays) return 'soon'
  return 'fresh'
}

export function availableLots(lots: InventoryLot[], itemId?: string, asOf = todayISO()): InventoryLot[] {
  return lots
    .filter((lot) => (!itemId || lot.itemId === itemId)
      && lot.status === 'available'
      && lot.quantityAvailable > 0
      && daysBetween(asOf, lot.expiresOn) >= 0)
    .toSorted((a, b) => a.expiresOn.localeCompare(b.expiresOn)
      || a.receivedOn.localeCompare(b.receivedOn)
      || a.id.localeCompare(b.id))
}

export function allocateFEFO(
  lots: InventoryLot[],
  itemId: string,
  requestedQuantity: number,
  asOf = todayISO(),
): { allocations: InventoryAllocation[]; unfilled: number } {
  if (!Number.isFinite(requestedQuantity) || requestedQuantity <= 0) {
    return { allocations: [], unfilled: Math.max(0, requestedQuantity || 0) }
  }
  let remaining = requestedQuantity
  const allocations: InventoryAllocation[] = []
  for (const lot of availableLots(lots, itemId, asOf)) {
    if (remaining <= 0) break
    const quantity = Math.min(remaining, lot.quantityAvailable)
    allocations.push({ lotId: lot.id, itemId, quantity, expiresOn: lot.expiresOn })
    remaining = Number((remaining - quantity).toFixed(3))
  }
  return { allocations, unfilled: remaining }
}

export function applyAllocations(lots: InventoryLot[], allocations: InventoryAllocation[]): InventoryLot[] {
  const quantities = new Map<string, number>()
  for (const allocation of allocations) {
    quantities.set(allocation.lotId, (quantities.get(allocation.lotId) ?? 0) + allocation.quantity)
  }
  return lots.map((lot) => {
    const used = quantities.get(lot.id) ?? 0
    if (!used) return lot
    if (used > lot.quantityAvailable) throw new Error(`Lot ${lot.id} has insufficient quantity`)
    const quantityAvailable = Number((lot.quantityAvailable - used).toFixed(3))
    return { ...lot, quantityAvailable, status: quantityAvailable === 0 ? 'depleted' : lot.status }
  })
}

export function householdEligibility(
  household: Pick<Household, 'monthlyIncome' | 'incomeLimit' | 'eligibilityExpiresOn'>,
  asOf = todayISO(),
): Household['eligibilityStatus'] {
  if (household.monthlyIncome > household.incomeLimit) return 'ineligible'
  if (!household.eligibilityExpiresOn) return 'pending'
  if (daysBetween(asOf, household.eligibilityExpiresOn) < 0) return 'expired'
  return 'eligible'
}

export function canReceiveDistribution(
  household: Household,
  lastVisitOn: string | undefined,
  intervalDays: number,
  asOf = todayISO(),
): { allowed: boolean; reason?: string; nextEligibleOn?: string } {
  const eligibility = householdEligibility(household, asOf)
  if (eligibility !== 'eligible') {
    return { allowed: false, reason: `Household eligibility is ${eligibility}.` }
  }
  if (!lastVisitOn) return { allowed: true }
  const elapsed = daysBetween(lastVisitOn, asOf)
  if (elapsed >= intervalDays) return { allowed: true }
  const next = new Date(`${lastVisitOn}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + intervalDays)
  return {
    allowed: false,
    reason: `Visit interval requires ${intervalDays} days between distributions.`,
    nextEligibleOn: todayISO(next),
  }
}

export function appointmentCapacity(
  appointments: Appointment[],
  startsAt: string,
  capacity: number,
  excludeId?: string,
): { booked: number; remaining: number; available: boolean } {
  const booked = appointments.filter((appointment) =>
    appointment.startsAt === startsAt
    && appointment.id !== excludeId
    && !['cancelled', 'no-show'].includes(appointment.status)).length
  return { booked, remaining: Math.max(0, capacity - booked), available: booked < capacity }
}

export function shiftDuration(shift: Pick<Shift, 'startsAt' | 'endsAt'>): number {
  const start = new Date(shift.startsAt).getTime()
  const end = new Date(shift.endsAt).getTime()
  return Number(((end - start) / 3_600_000).toFixed(2))
}

export function shiftConflicts(shifts: Shift[], volunteerId: string, candidate: Shift): Shift[] {
  const candidateStart = new Date(candidate.startsAt).getTime()
  const candidateEnd = new Date(candidate.endsAt).getTime()
  return shifts.filter((shift) => {
    if (shift.id === candidate.id || !shift.volunteerIds.includes(volunteerId)) return false
    return new Date(shift.startsAt).getTime() < candidateEnd
      && new Date(shift.endsAt).getTime() > candidateStart
  })
}

export function validateLot(input: Partial<InventoryLot>): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!input.itemId) issues.push({ field: 'itemId', message: 'Select an item.' })
  if (!input.donorId) issues.push({ field: 'donorId', message: 'Select a donor.' })
  if (!input.receivedOn) issues.push({ field: 'receivedOn', message: 'Received date is required.' })
  if (!input.expiresOn) issues.push({ field: 'expiresOn', message: 'Expiry date is required.' })
  if (input.receivedOn && input.expiresOn && input.expiresOn < input.receivedOn) {
    issues.push({ field: 'expiresOn', message: 'Expiry cannot precede receipt.' })
  }
  if (!Number.isFinite(input.quantityReceived) || (input.quantityReceived ?? 0) <= 0) {
    issues.push({ field: 'quantityReceived', message: 'Quantity must be greater than zero.' })
  }
  if (!input.location?.trim()) issues.push({ field: 'location', message: 'Storage location is required.' })
  return issues
}

export function validateHousehold(input: Partial<Household>): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!input.displayName?.trim()) issues.push({ field: 'displayName', message: 'Display name is required.' })
  if (!input.caseNumber?.trim()) issues.push({ field: 'caseNumber', message: 'Case number is required.' })
  if (!Number.isInteger(input.householdSize) || (input.householdSize ?? 0) < 1) {
    issues.push({ field: 'householdSize', message: 'Household size must be at least one.' })
  }
  if ((input.monthlyIncome ?? -1) < 0) issues.push({ field: 'monthlyIncome', message: 'Income cannot be negative.' })
  if ((input.incomeLimit ?? 0) <= 0) issues.push({ field: 'incomeLimit', message: 'Income limit must be positive.' })
  return issues
}

export function validateHours(input: Partial<VolunteerHours>): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!input.volunteerId) issues.push({ field: 'volunteerId', message: 'Select a volunteer.' })
  if (!input.date) issues.push({ field: 'date', message: 'Date is required.' })
  if (!Number.isFinite(input.hours) || (input.hours ?? 0) <= 0 || (input.hours ?? 0) > 24) {
    issues.push({ field: 'hours', message: 'Hours must be between 0 and 24.' })
  }
  return issues
}

export function inventoryTotals(state: PantryState) {
  const available = state.lots.filter((lot) => lot.status === 'available')
  const totalUnits = available.reduce((sum, lot) => sum + lot.quantityAvailable, 0)
  const expiring = available.filter((lot) =>
    ['urgent', 'soon'].includes(expiryState(lot.expiresOn, state.settings.expiryWarningDays))).length
  const expired = available.filter((lot) =>
    expiryState(lot.expiresOn, state.settings.expiryWarningDays) === 'expired').length
  const lowStock = state.items.filter((item) => {
    const quantity = available.filter((lot) => lot.itemId === item.id)
      .reduce((sum, lot) => sum + lot.quantityAvailable, 0)
    return quantity <= item.lowStockThreshold
  }).length
  return { totalUnits, expiring, expired, lowStock }
}

export function reportMetrics(state: PantryState, from: string, to: string) {
  const distributions = state.distributions.filter((record) =>
    record.distributedOn >= from && record.distributedOn <= to)
  const donations = state.donations.filter((record) =>
    record.receivedOn >= from && record.receivedOn <= to && record.status === 'received')
  const hours = state.hours.filter((record) => record.date >= from && record.date <= to && record.approved)
  const uniqueHouseholds = new Set(distributions.map((record) => record.householdId)).size
  return {
    distributions: distributions.length,
    peopleServed: distributions.reduce((sum, record) => sum + record.householdSize, 0),
    uniqueHouseholds,
    poundsDistributed: distributions.reduce((sum, record) => sum + record.pounds, 0),
    poundsDonated: donations.reduce((sum, record) => sum + record.totalPounds, 0),
    volunteerHours: hours.reduce((sum, record) => sum + record.hours, 0),
  }
}
