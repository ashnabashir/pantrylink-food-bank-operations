import { availableLots, canReceiveDistribution } from './rules'
import type { Appointment, FoodItem, Household, ID, InventoryLot, Shift, ValidationIssue } from './types'
import type {
  CapacityDecision,
  CapacityWindow,
  DistributionPlan,
  DistributionPlanRequest,
  DistributionRequestLine,
  PlannedAllocation,
  RecallNotice,
  SubstitutionRule,
} from './operations'

export interface PickListLine {
  sequence: number
  zone: string
  location: string
  lotId: ID
  itemName: string
  quantity: number
  unit: string
  expiresOn: string
  householdLabel: string
  warnings: string[]
}

export interface PackingSignoff {
  planId: ID
  packedBy: string
  checkedBy: string
  packedAt: string
  lineCount: number
  totalQuantity: number
  allergenCheck: boolean
  temperatureCheck: boolean
  clientPreferenceCheck: boolean
}

export interface QueueEntry {
  id: ID
  householdId: ID
  appointmentId?: ID
  joinedAt: string
  priority: 'standard' | 'accommodation' | 'urgent'
  status: 'waiting' | 'called' | 'serving' | 'completed' | 'left'
  stationId?: ID
}

export interface QueueSnapshot {
  waiting: QueueEntry[]
  serving: QueueEntry[]
  completed: QueueEntry[]
  estimatedWaitMinutes: number
  longestWaitMinutes: number
  stationsBusy: number
}

function eligibleLotsForLine(
  line: DistributionRequestLine,
  lots: InventoryLot[],
  items: FoodItem[],
  recalls: RecallNotice[],
  serviceDate: string,
): Array<{ lot: InventoryLot; item: FoodItem }> {
  const activeRecallLotIds = new Set(recalls.filter((recall) => recall.state === 'active').flatMap((recall) => recall.lotIds))
  const activeRecallItemIds = new Set(recalls.filter((recall) => recall.state === 'active').flatMap((recall) => recall.itemIds))
  return availableLots(lots, undefined, serviceDate)
    .map((lot) => ({ lot, item: items.find((item) => item.id === lot.itemId) }))
    .filter((entry): entry is { lot: InventoryLot; item: FoodItem } => Boolean(entry.item))
    .filter(({ lot, item }) => !activeRecallLotIds.has(lot.id)
      && !activeRecallItemIds.has(item.id)
      && !line.excludedItemIds.includes(item.id)
      && !item.allergens.some((allergen) => line.excludedAllergens.includes(allergen))
      && (line.itemId ? item.id === line.itemId : item.category === line.category))
}

function substitutionCandidates(
  line: DistributionRequestLine,
  rules: SubstitutionRule[],
  items: FoodItem[],
): ID[] {
  if (!line.allowSubstitution) return []
  const matchingRules = rules.filter((rule) => rule.active
    && (rule.sourceItemId === line.itemId || rule.sourceCategory === line.category))
    .toSorted((a, b) => a.priority - b.priority || a.id.localeCompare(b.id))
  const candidates = matchingRules.flatMap((rule) => rule.replacementItemIds)
  return [...new Set(candidates)].filter((id) => {
    const item = items.find((entry) => entry.id === id)
    return item && !line.excludedItemIds.includes(id)
      && !item.allergens.some((allergen) => line.excludedAllergens.includes(allergen))
  })
}

export function validatePlanRequest(request: DistributionPlanRequest): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!request.householdId) issues.push({ field: 'householdId', message: 'Household is required.' })
  if (!request.serviceDate) issues.push({ field: 'serviceDate', message: 'Service date is required.' })
  if (!request.programCodes.length) issues.push({ field: 'programCodes', message: 'At least one program is required.' })
  if (!request.lines.length) issues.push({ field: 'lines', message: 'At least one requested item or category is required.' })
  const lineIds = new Set<ID>()
  for (const line of request.lines) {
    if (lineIds.has(line.id)) issues.push({ field: line.id, message: 'Request line identifier is duplicated.' })
    lineIds.add(line.id)
    if (!line.itemId && !line.category) issues.push({ field: line.id, message: 'Line requires an item or category.' })
    if (line.itemId && line.category) issues.push({ field: line.id, message: 'Line cannot request both an item and category.' })
    if (!Number.isFinite(line.requestedQuantity) || line.requestedQuantity <= 0) {
      issues.push({ field: line.id, message: 'Requested quantity must be positive.' })
    }
    if (line.minimumQuantity < 0 || line.minimumQuantity > line.requestedQuantity) {
      issues.push({ field: line.id, message: 'Minimum quantity must be within the requested quantity.' })
    }
  }
  return issues
}

export function createDistributionPlan(
  id: ID,
  request: DistributionPlanRequest,
  household: Household,
  items: FoodItem[],
  lots: InventoryLot[],
  recalls: RecallNotice[],
  substitutionRules: SubstitutionRule[],
  visitIntervalDays: number,
  createdAt = new Date().toISOString(),
): DistributionPlan {
  const issues = validatePlanRequest(request)
  const permission = canReceiveDistribution(household, household.lastVisitOn, visitIntervalDays, request.serviceDate)
  const warnings: string[] = []
  if (issues.length) warnings.push(...issues.map((issue) => issue.message))
  if (!permission.allowed) warnings.push(permission.reason ?? 'Household is not eligible for service.')
  const allocations: PlannedAllocation[] = []
  const unfilledLines: DistributionPlan['unfilledLines'] = []
  const remainingByLot = new Map(lots.map((lot) => [lot.id, lot.quantityAvailable]))
  const orderedLines = request.lines.toSorted((a, b) => a.priority - b.priority || a.id.localeCompare(b.id))
  if (!issues.length && permission.allowed) {
    for (const line of orderedLines) {
      let remaining = line.requestedQuantity
      const directCandidates = eligibleLotsForLine(line, lots, items, recalls, request.serviceDate)
      for (const { lot } of directCandidates) {
        if (remaining <= 0) break
        const available = remainingByLot.get(lot.id) ?? 0
        const quantity = Math.min(available, remaining)
        if (quantity <= 0) continue
        allocations.push({ requestLineId: line.id, itemId: lot.itemId, lotId: lot.id, quantity, expiresOn: lot.expiresOn })
        remainingByLot.set(lot.id, Number((available - quantity).toFixed(3)))
        remaining = Number((remaining - quantity).toFixed(3))
      }
      if (remaining > 0) {
        for (const substituteId of substitutionCandidates(line, substitutionRules, items)) {
          if (remaining <= 0) break
          const substituteLine: DistributionRequestLine = { ...line, itemId: substituteId, category: undefined, excludedItemIds: [] }
          for (const { lot } of eligibleLotsForLine(substituteLine, lots, items, recalls, request.serviceDate)) {
            if (remaining <= 0) break
            const available = remainingByLot.get(lot.id) ?? 0
            const quantity = Math.min(available, remaining)
            if (quantity <= 0) continue
            allocations.push({
              requestLineId: line.id,
              itemId: lot.itemId,
              lotId: lot.id,
              quantity,
              expiresOn: lot.expiresOn,
              substitutedForItemId: line.itemId,
              substitutionReason: 'out-of-stock',
            })
            remainingByLot.set(lot.id, Number((available - quantity).toFixed(3)))
            remaining = Number((remaining - quantity).toFixed(3))
          }
        }
      }
      const fulfilled = line.requestedQuantity - remaining
      if (remaining > 0) unfilledLines.push({
        requestLineId: line.id,
        quantity: remaining,
        reason: fulfilled < line.minimumQuantity ? 'Minimum quantity cannot be met.' : 'Requested quantity is not fully available.',
      })
    }
  }
  const belowMinimum = request.lines.some((line) => {
    const fulfilled = allocations.filter((allocation) => allocation.requestLineId === line.id)
      .reduce((sum, allocation) => sum + allocation.quantity, 0)
    return fulfilled < line.minimumQuantity
  })
  return {
    id,
    request,
    allocations,
    unfilledLines,
    warnings,
    status: !permission.allowed || issues.length || belowMinimum ? 'blocked' : 'ready',
    totalQuantity: allocations.reduce((sum, allocation) => sum + allocation.quantity, 0),
    createdAt,
  }
}

export function calculateCapacity(
  window: CapacityWindow,
  appointments: Appointment[],
  queue: QueueEntry[],
): CapacityDecision {
  const totalCapacity = Math.max(0, window.stations * window.appointmentsPerStation)
  const walkInCapacity = Math.min(totalCapacity, Math.max(0, window.reservedWalkInSlots))
  const appointmentCapacity = totalCapacity - walkInCapacity
  const inWindow = (timestamp: string) => timestamp >= window.startsAt && timestamp < window.endsAt
  const bookedAppointments = appointments.filter((appointment) =>
    inWindow(appointment.startsAt) && !['cancelled', 'no-show'].includes(appointment.status)).length
  const bookedWalkIns = queue.filter((entry) =>
    inWindow(entry.joinedAt) && !entry.appointmentId && !['left', 'completed'].includes(entry.status)).length
  const reasons: string[] = []
  if (bookedAppointments >= appointmentCapacity) reasons.push('Appointment allocation is full.')
  if (bookedWalkIns >= walkInCapacity) reasons.push('Reserved walk-in allocation is full.')
  const remaining = Math.max(0, totalCapacity - bookedAppointments - bookedWalkIns)
  return {
    allowed: remaining > 0,
    totalCapacity,
    appointmentCapacity,
    walkInCapacity,
    bookedAppointments,
    bookedWalkIns,
    remaining,
    reasons,
  }
}

export function queueSnapshot(
  entries: QueueEntry[],
  stations: number,
  averageServiceMinutes: number,
  now = new Date(),
): QueueSnapshot {
  const priority = { urgent: 0, accommodation: 1, standard: 2 }
  const waiting = entries.filter((entry) => entry.status === 'waiting' || entry.status === 'called')
    .toSorted((a, b) => priority[a.priority] - priority[b.priority] || a.joinedAt.localeCompare(b.joinedAt))
  const serving = entries.filter((entry) => entry.status === 'serving')
  const completed = entries.filter((entry) => entry.status === 'completed')
  const effectiveStations = Math.max(1, stations)
  const estimatedWaitMinutes = Math.ceil(waiting.length / effectiveStations) * Math.max(0, averageServiceMinutes)
  const longestWaitMinutes = waiting.length
    ? Math.max(...waiting.map((entry) => Math.max(0, Math.floor((now.getTime() - new Date(entry.joinedAt).getTime()) / 60000))))
    : 0
  return { waiting, serving, completed, estimatedWaitMinutes, longestWaitMinutes, stationsBusy: new Set(serving.map((entry) => entry.stationId).filter(Boolean)).size }
}

export function nextQueueEntry(entries: QueueEntry[]): QueueEntry | undefined {
  return queueSnapshot(entries, 1, 0).waiting[0]
}

export function buildPickList(
  plan: DistributionPlan,
  household: Household,
  lots: InventoryLot[],
  items: FoodItem[],
): PickListLine[] {
  if (plan.status !== 'ready' && plan.status !== 'committed') throw new Error('Pick list requires a ready or committed plan.')
  return plan.allocations.map((allocation) => {
    const lot = lots.find((entry) => entry.id === allocation.lotId)
    const item = items.find((entry) => entry.id === allocation.itemId)
    if (!lot || !item) throw new Error(`Allocation ${allocation.lotId} cannot be traced.`)
    const warnings: string[] = []
    if (allocation.substitutedForItemId) warnings.push('Approved substitution')
    if (item.allergens.length) warnings.push(`Contains ${item.allergens.join(', ')}`)
    return {
      sequence: 0,
      zone: item.storage,
      location: lot.location,
      lotId: lot.id,
      itemName: item.name,
      quantity: allocation.quantity,
      unit: item.unit,
      expiresOn: lot.expiresOn,
      householdLabel: household.caseNumber,
      warnings,
    }
  }).toSorted((a, b) => a.zone.localeCompare(b.zone) || a.location.localeCompare(b.location) || a.expiresOn.localeCompare(b.expiresOn))
    .map((line, index) => ({ ...line, sequence: index + 1 }))
}

export function validatePackingSignoff(signoff: PackingSignoff, plan: DistributionPlan): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (signoff.planId !== plan.id) issues.push({ field: 'planId', message: 'Sign-off does not match the plan.' })
  if (!signoff.packedBy.trim()) issues.push({ field: 'packedBy', message: 'Packer is required.' })
  if (!signoff.checkedBy.trim()) issues.push({ field: 'checkedBy', message: 'Checker is required.' })
  if (signoff.packedBy === signoff.checkedBy) issues.push({ field: 'checkedBy', message: 'Safety check requires a second person.' })
  if (signoff.lineCount !== plan.allocations.length) issues.push({ field: 'lineCount', message: 'Packed line count does not match the plan.' })
  if (Math.abs(signoff.totalQuantity - plan.totalQuantity) > 0.001) issues.push({ field: 'totalQuantity', message: 'Packed quantity does not match the plan.' })
  if (!signoff.allergenCheck) issues.push({ field: 'allergenCheck', message: 'Allergen check is required.' })
  if (!signoff.temperatureCheck) issues.push({ field: 'temperatureCheck', message: 'Temperature check is required.' })
  if (!signoff.clientPreferenceCheck) issues.push({ field: 'clientPreferenceCheck', message: 'Preference check is required.' })
  return issues
}

export function shiftSupportsDistribution(shift: Shift, requiredSkills: string[]): boolean {
  return requiredSkills.every((skill) => shift.requiredSkills.includes(skill)) && shift.volunteerIds.length > 0
}
