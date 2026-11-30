import type { FoodItem, ID, ValidationIssue } from './types'
import type { AgencyAllocation, AgencyAllocationPolicy, AgencyMonthlyReport, AgencyProfile } from './networkImpactService'
import { allocateAgencySupply, validateMonthlyReport } from './networkImpactService'

export interface PartnerRequest {
  id: ID
  agencyId: ID
  itemId: ID
  requested: number
  onHand: number
  householdsForecast: number
  priorityScore: number
  submittedAt: string
}

export interface PartnerShipment {
  id: ID
  agencyId: ID
  itemId: ID
  allocationId: ID
  shipped: number
  received?: number
  damaged?: number
  shippedAt: string
  receivedAt?: string
  receiver?: string
}

export interface AllocationReconciliation {
  agencyId: ID
  itemId: ID
  requested: number
  recommended: number
  shipped: number
  received: number
  distributed: number
  endingOnHand: number
  unexplained: number
  status: 'balanced' | 'pending-receipt' | 'variance'
  issues: ValidationIssue[]
}

export function validatePartnerRequest(request: PartnerRequest, agency: AgencyProfile | undefined, item: FoodItem | undefined): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!agency?.active) issues.push({ field: 'agencyId', message: 'Partner agency is not active.' })
  if (!item) issues.push({ field: 'itemId', message: 'Requested item does not exist.' })
  else if (item.id !== request.itemId) issues.push({ field: 'itemId', message: 'Requested item does not match the supplied catalog item.' })
  if (!Number.isInteger(request.requested) || request.requested < 1) issues.push({ field: 'requested', message: 'Requested quantity must be a positive integer.' })
  if (request.onHand < 0 || request.householdsForecast < 0) issues.push({ field: 'forecast', message: 'On-hand and forecast values cannot be negative.' })
  if (request.priorityScore < 0 || request.priorityScore > 10) issues.push({ field: 'priorityScore', message: 'Priority score must be between zero and ten.' })
  return issues
}

export function recommendPartnerAllocations(
  available: number,
  requests: PartnerRequest[],
  agencies: AgencyProfile[],
  policy: AgencyAllocationPolicy,
): AgencyAllocation[] {
  if (!Number.isFinite(available) || available < 0) throw new Error('Available quantity cannot be negative.')
  const grouped = new Map<ID, PartnerRequest[]>()
  requests.forEach((request) => grouped.set(request.agencyId, [...(grouped.get(request.agencyId) ?? []), request]))
  const inputs = [...grouped.entries()].map(([agencyId, agencyRequests]) => {
    const agency = agencies.find((entry) => entry.id === agencyId)
    if (!agency) throw new Error(`Unknown agency ${agencyId}.`)
    return {
      agency,
      requested: agencyRequests.reduce((sum, entry) => sum + entry.requested, 0),
      priorityScore: Math.max(...agencyRequests.map((entry) => entry.priorityScore)),
    }
  })
  return allocateAgencySupply(available, inputs, policy)
}

export function reconcilePartnerAllocation(
  request: PartnerRequest,
  allocation: AgencyAllocation,
  shipments: PartnerShipment[],
  report: AgencyMonthlyReport,
): AllocationReconciliation {
  const issues = [...validateMonthlyReport(report)]
  if (allocation.agencyId !== request.agencyId || report.agencyId !== request.agencyId) issues.push({ field: 'agencyId', message: 'Request, allocation, and report agencies do not align.' })
  const scoped = shipments.filter((shipment) => shipment.agencyId === request.agencyId && shipment.itemId === request.itemId)
  const shipped = scoped.reduce((sum, shipment) => sum + shipment.shipped, 0)
  const received = scoped.reduce((sum, shipment) => sum + (shipment.received ?? 0), 0)
  const pending = scoped.some((shipment) => shipment.received === undefined)
  if (shipped > allocation.recommended) issues.push({ field: 'shipped', message: 'Shipped quantity exceeds recommended allocation.' })
  if (received > shipped) issues.push({ field: 'received', message: 'Received quantity exceeds shipped quantity.' })
  const distributed = Math.max(0, Math.round(report.poundsDistributed))
  const endingOnHand = Math.max(0, Math.round(report.inventoryOnHand))
  const unexplained = Math.round((request.onHand + received - distributed - endingOnHand) * 100) / 100
  if (Math.abs(unexplained) > 1) issues.push({ field: 'inventory', message: `Partner inventory has an unexplained variance of ${unexplained}.` })
  return {
    agencyId: request.agencyId,
    itemId: request.itemId,
    requested: request.requested,
    recommended: allocation.recommended,
    shipped,
    received,
    distributed,
    endingOnHand,
    unexplained,
    status: pending ? 'pending-receipt' : issues.length ? 'variance' : 'balanced',
    issues,
  }
}

export function partnerFillRate(reconciliations: AllocationReconciliation[]): number {
  const recommended = reconciliations.reduce((sum, entry) => sum + entry.recommended, 0)
  const received = reconciliations.reduce((sum, entry) => sum + entry.received, 0)
  return recommended ? Math.round(received / recommended * 1000) / 10 : 0
}

export function varianceQueue(reconciliations: AllocationReconciliation[]): AllocationReconciliation[] {
  return reconciliations.filter((entry) => entry.status === 'variance')
    .toSorted((a, b) => Math.abs(b.unexplained) - Math.abs(a.unexplained))
}

export function confirmPartnerReceipt(shipment: PartnerShipment, quantity: number, receiver: string): PartnerShipment {
  if (shipment.received !== undefined) throw new Error('Partner shipment is already confirmed.')
  if (!Number.isFinite(quantity) || quantity < 0 || quantity > shipment.shipped) throw new Error('Received quantity must be between zero and shipped quantity.')
  if (!receiver.trim()) throw new Error('Partner receiver is required.')
  return { ...shipment, received: quantity, damaged: shipment.shipped - quantity, receivedAt: new Date().toISOString(), receiver }
}
