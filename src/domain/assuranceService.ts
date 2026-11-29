import type { ID, ISODate, InventoryLot, ValidationIssue } from './types'
import type { PurchaseOrder } from './supplyService'

export type DeliveryAttemptState = 'planned' | 'en-route' | 'arrived' | 'delivered' | 'failed' | 'rescheduled' | 'cancelled'
export type ExcursionDisposition = 'pending' | 'released' | 'quarantined' | 'destroyed' | 'returned'
export type RecallEffectiveness = 'not-started' | 'in-progress' | 'effective' | 'ineffective'

export interface DeliveryRoutePlan {
  id: ID
  routeCode: string
  serviceDate: ISODate
  vehicleId: ID
  driverId: ID
  dispatcher: string
  startsAt: string
  mustReturnAt: string
  maximumWeight: number
  maximumStops: number
  status: 'draft' | 'review' | 'approved' | 'loading' | 'dispatched' | 'completed' | 'cancelled'
  stops: DeliveryStopPlan[]
  notes: string
  approvedBy?: string
}

export interface DeliveryStopPlan {
  id: ID
  routeId: ID
  sequence: number
  householdId?: ID
  agencyId?: ID
  addressAlias: string
  serviceWindowStartsAt: string
  serviceWindowEndsAt: string
  estimatedServiceMinutes: number
  estimatedTravelMinutes: number
  packageCount: number
  estimatedWeight: number
  storageZones: Array<'ambient' | 'refrigerated' | 'frozen'>
  accessibilityInstructions: string[]
  contactInstruction: string
  state: DeliveryAttemptState
}

export interface DeliveryAttemptRecord {
  id: ID
  stopId: ID
  routeId: ID
  attemptNumber: number
  arrivedAt?: string
  completedAt?: string
  state: DeliveryAttemptState
  failureReason?: 'no-answer' | 'unsafe-location' | 'address-unavailable' | 'vehicle-failure' | 'temperature-risk' | 'refused' | 'other'
  failureDetail?: string
  contactAttempted: boolean
  contactChannel?: 'phone' | 'sms' | 'intercom' | 'none'
  proofId?: ID
  recordedBy: string
}

export interface DeliveryProof {
  id: ID
  attemptId: ID
  stopId: ID
  recordedAt: string
  recipientAlias: string
  recipientRole: string
  packageCount: number
  sealIntact: boolean
  temperatureConfirmed: boolean
  deliveryLocation: string
  signatureMethod: 'typed-alias' | 'staff-attestation' | 'partner-code'
  exceptions: string[]
  notes: string
}

export interface FailedDeliveryRecovery {
  id: ID
  attemptId: ID
  stopId: ID
  openedAt: string
  openedBy: string
  foodRecovered: boolean
  returnedAt?: string
  returnTemperatureC?: number
  stockDisposition: 'pending' | 'restock' | 'quarantine' | 'dispose'
  householdContactAllowed: boolean
  nextAction: 'reschedule' | 'alternate-site' | 'case-review' | 'close'
  rescheduledFor?: string
  assignedTo: string
  resolvedAt?: string
  resolution: string
}

export interface TemperatureExcursion {
  id: ID
  source: 'storage' | 'receiving' | 'route' | 'partner-transfer'
  sourceId: ID
  zone: 'refrigerated' | 'frozen'
  detectedAt: string
  detectedBy: string
  minimumObservedC: number
  maximumObservedC: number
  safeMinimumC: number
  safeMaximumC: number
  estimatedStartAt?: string
  endedAt?: string
  affectedLotIds: ID[]
  immediateActions: string[]
  disposition: ExcursionDisposition
  assessedBy?: string
  assessedAt?: string
  rationale?: string
}

export interface RecallCase {
  id: ID
  noticeReference: string
  title: string
  initiatedAt: string
  initiatedBy: string
  source: 'manufacturer' | 'vendor' | 'regulator' | 'internal'
  classification: 'class-i' | 'class-ii' | 'class-iii' | 'market-withdrawal'
  reason: string
  affectedItemIds: ID[]
  affectedLotIds: ID[]
  status: 'draft' | 'active' | 'monitoring' | 'closed'
  distributionCutoffAt: string
  quantityOnHand: number
  quantityQuarantined: number
  quantityDistributed: number
  quantityRecovered: number
  quantityDisposed: number
  contactTasks: RecallContactTask[]
  closedAt?: string
  closedBy?: string
  closureRationale?: string
}

export interface RecallContactTask {
  id: ID
  recallId: ID
  recipientType: 'household' | 'agency' | 'route' | 'donor' | 'vendor'
  recipientId: ID
  destinationMasked: string
  language: string
  channel: 'phone' | 'sms' | 'email' | 'letter' | 'in-person'
  status: 'pending' | 'attempted' | 'confirmed' | 'failed' | 'not-required'
  attempts: number
  lastAttemptAt?: string
  confirmedAt?: string
  outcome: string
}

export interface InvoiceRecord {
  id: ID
  invoiceNumber: string
  vendorId: ID
  purchaseOrderId: ID
  invoiceDate: ISODate
  dueOn: ISODate
  subtotal: number
  shipping: number
  tax: number
  total: number
  lines: InvoiceLine[]
  status: 'received' | 'review' | 'approved' | 'disputed' | 'paid' | 'void'
  enteredBy: string
  approvedBy?: string
}

export interface InvoiceLine {
  id: ID
  purchaseOrderLineId: ID
  description: string
  quantity: number
  unitPrice: number
  amount: number
}

export interface ReceiptSummaryLine {
  purchaseOrderLineId: ID
  acceptedQuantity: number
  rejectedQuantity: number
  lastReceivedAt: string
}

export interface MatchVariance {
  purchaseOrderLineId?: ID
  kind: 'missing-po' | 'missing-receipt' | 'quantity' | 'unit-price' | 'line-total' | 'invoice-total' | 'vendor' | 'duplicate-invoice'
  severity: 'warning' | 'blocking'
  expected?: number | string
  actual?: number | string
  message: string
}

export interface ThreeWayMatch {
  invoiceId: ID
  purchaseOrderId: ID
  matched: boolean
  purchaseOrderTotal: number
  receivedTotal: number
  invoiceTotal: number
  variances: MatchVariance[]
  approvalRequired: boolean
}

export interface PreventiveMaintenancePlan {
  id: ID
  assetId: ID
  title: string
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'semiannual' | 'annual' | 'meter'
  interval: number
  meterUnit?: 'hours' | 'miles' | 'cycles'
  lastCompletedOn?: ISODate
  lastMeterReading?: number
  nextDueOn?: ISODate
  nextMeterReading?: number
  checklist: MaintenanceChecklistItem[]
  ownerRole: string
  active: boolean
}

export interface MaintenanceChecklistItem {
  id: ID
  sequence: number
  instruction: string
  required: boolean
  responseType: 'pass-fail' | 'number' | 'text' | 'acknowledgment'
  minimum?: number
  maximum?: number
  safetyCritical: boolean
}

export interface MaintenanceCompletion {
  id: ID
  planId: ID
  assetId: ID
  completedAt: string
  completedBy: string
  meterReading?: number
  responses: Array<{ checklistItemId: ID; value: string | number | boolean; notes: string }>
  failedItemIds: ID[]
  followUpWorkOrderIds: ID[]
  returnedToService: boolean
  verifiedBy?: string
}

export interface ContinuityDrill {
  id: ID
  planId: ID
  name: string
  scenario: string
  scheduledAt: string
  startedAt?: string
  endedAt?: string
  facilitator: string
  participants: string[]
  objectives: DrillObjective[]
  observations: DrillObservation[]
  status: 'planned' | 'in-progress' | 'completed' | 'cancelled'
  afterActionDueOn: ISODate
}

export interface DrillObjective {
  id: ID
  description: string
  targetMinutes?: number
  achievedMinutes?: number
  result: 'not-tested' | 'met' | 'partially-met' | 'not-met'
}

export interface DrillObservation {
  id: ID
  category: 'strength' | 'gap' | 'safety' | 'communication' | 'technology' | 'logistics'
  observation: string
  correctiveAction?: string
  owner?: string
  dueOn?: ISODate
  status: 'recorded' | 'assigned' | 'completed' | 'accepted-risk'
}

export function validateRoutePlan(plan: DeliveryRoutePlan): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!/^RT-\d{4,}$/.test(plan.routeCode)) issues.push({ field: 'routeCode', message: 'Route code must use RT- followed by at least four digits.' })
  if (!plan.vehicleId || !plan.driverId || !plan.dispatcher.trim()) issues.push({ field: 'assignment', message: 'Vehicle, driver, and dispatcher are required.' })
  if (plan.mustReturnAt <= plan.startsAt) issues.push({ field: 'mustReturnAt', message: 'Return time must follow departure.' })
  if (plan.serviceDate !== plan.startsAt.slice(0, 10)) issues.push({ field: 'startsAt', message: 'Departure must occur on service date.' })
  if (!plan.stops.length) issues.push({ field: 'stops', message: 'Route requires at least one stop.' })
  if (plan.stops.length > plan.maximumStops) issues.push({ field: 'stops', message: 'Route exceeds maximum stop count.' })
  const sequences = plan.stops.map((stop) => stop.sequence)
  if (new Set(sequences).size !== sequences.length) issues.push({ field: 'stops', message: 'Stop sequences must be unique.' })
  const weight = plan.stops.reduce((sum, stop) => sum + stop.estimatedWeight, 0)
  if (weight > plan.maximumWeight) issues.push({ field: 'maximumWeight', message: 'Route exceeds vehicle weight capacity.' })
  for (const stop of plan.stops) {
    if (stop.routeId !== plan.id) issues.push({ field: stop.id, message: 'Stop belongs to another route.' })
    if (stop.serviceWindowEndsAt <= stop.serviceWindowStartsAt) issues.push({ field: stop.id, message: 'Stop service window is invalid.' })
    if (!stop.householdId && !stop.agencyId) issues.push({ field: stop.id, message: 'Stop requires household or agency.' })
    if (stop.householdId && stop.agencyId) issues.push({ field: stop.id, message: 'Stop cannot target household and agency together.' })
    if (stop.packageCount < 1 || stop.estimatedWeight <= 0) issues.push({ field: stop.id, message: 'Stop packages and weight must be positive.' })
  }
  if (['approved', 'loading', 'dispatched', 'completed'].includes(plan.status) && !plan.approvedBy) issues.push({ field: 'approvedBy', message: 'Approved route requires approver.' })
  if (plan.approvedBy === plan.dispatcher) issues.push({ field: 'approvedBy', message: 'Dispatcher cannot approve their own route.' })
  return issues
}

export function routeTimeline(plan: DeliveryRoutePlan): Array<{ stopId: ID; arriveAt: string; departAt: string; late: boolean }> {
  let cursor = new Date(plan.startsAt)
  return plan.stops.toSorted((left, right) => left.sequence - right.sequence).map((stop) => {
    cursor = new Date(cursor.getTime() + stop.estimatedTravelMinutes * 60000)
    const windowStart = new Date(stop.serviceWindowStartsAt)
    if (cursor < windowStart) cursor = windowStart
    const arriveAt = cursor.toISOString()
    const late = cursor > new Date(stop.serviceWindowEndsAt)
    cursor = new Date(cursor.getTime() + stop.estimatedServiceMinutes * 60000)
    return { stopId: stop.id, arriveAt, departAt: cursor.toISOString(), late }
  })
}

export function validateDeliveryAttempt(attempt: DeliveryAttemptRecord, stop: DeliveryStopPlan): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (attempt.stopId !== stop.id || attempt.routeId !== stop.routeId) issues.push({ field: 'stopId', message: 'Attempt does not match route stop.' })
  if (!Number.isInteger(attempt.attemptNumber) || attempt.attemptNumber < 1) issues.push({ field: 'attemptNumber', message: 'Attempt number must be positive.' })
  if (['arrived', 'delivered', 'failed'].includes(attempt.state) && !attempt.arrivedAt) issues.push({ field: 'arrivedAt', message: 'Attempt state requires arrival time.' })
  if (['delivered', 'failed'].includes(attempt.state) && !attempt.completedAt) issues.push({ field: 'completedAt', message: 'Completed attempt requires completion time.' })
  if (attempt.state === 'failed' && !attempt.failureReason) issues.push({ field: 'failureReason', message: 'Failed delivery requires a reason.' })
  if (attempt.failureReason === 'other' && (attempt.failureDetail?.trim().length ?? 0) < 10) issues.push({ field: 'failureDetail', message: 'Other failure requires useful detail.' })
  if (attempt.state === 'delivered' && !attempt.proofId) issues.push({ field: 'proofId', message: 'Delivered attempt requires proof.' })
  if (!attempt.recordedBy.trim()) issues.push({ field: 'recordedBy', message: 'Recorder alias is required.' })
  return issues
}

export function validateDeliveryProof(proof: DeliveryProof, attempt: DeliveryAttemptRecord, stop: DeliveryStopPlan): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (proof.attemptId !== attempt.id || proof.stopId !== stop.id) issues.push({ field: 'attemptId', message: 'Proof does not match delivery attempt.' })
  if (!proof.recipientAlias.trim() || !proof.recipientRole.trim()) issues.push({ field: 'recipient', message: 'Recipient alias and role are required.' })
  if (proof.packageCount !== stop.packageCount) issues.push({ field: 'packageCount', message: 'Delivered package count differs from stop plan.' })
  if (!proof.sealIntact) issues.push({ field: 'sealIntact', message: 'Broken seal requires an exception and supervisor review.' })
  if (stop.storageZones.some((zone) => zone !== 'ambient') && !proof.temperatureConfirmed) issues.push({ field: 'temperatureConfirmed', message: 'Cold-chain delivery requires temperature confirmation.' })
  if (!proof.deliveryLocation.trim()) issues.push({ field: 'deliveryLocation', message: 'Delivery location is required.' })
  if (proof.exceptions.length && !proof.notes.trim()) issues.push({ field: 'notes', message: 'Proof exceptions require notes.' })
  return issues
}

export function validateRecovery(recovery: FailedDeliveryRecovery, attempt: DeliveryAttemptRecord): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (attempt.state !== 'failed' || recovery.attemptId !== attempt.id) issues.push({ field: 'attemptId', message: 'Recovery requires matching failed attempt.' })
  if (recovery.foodRecovered && !recovery.returnedAt) issues.push({ field: 'returnedAt', message: 'Recovered food requires return time.' })
  if (recovery.stockDisposition === 'restock' && recovery.returnTemperatureC === undefined) issues.push({ field: 'returnTemperatureC', message: 'Restock requires return temperature.' })
  if (!recovery.householdContactAllowed && recovery.nextAction === 'reschedule') issues.push({ field: 'nextAction', message: 'Cannot reschedule by contact without contact permission.' })
  if (recovery.nextAction === 'reschedule' && !recovery.rescheduledFor) issues.push({ field: 'rescheduledFor', message: 'Reschedule action requires date and time.' })
  if (!recovery.assignedTo.trim()) issues.push({ field: 'assignedTo', message: 'Recovery requires an owner.' })
  if (recovery.resolvedAt && recovery.resolution.trim().length < 10) issues.push({ field: 'resolution', message: 'Resolved recovery requires useful resolution.' })
  return issues
}

export function evaluateExcursion(excursion: TemperatureExcursion): { safe: boolean; durationMinutes: number | null; actions: string[]; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = []
  const actions: string[] = []
  if (!excursion.affectedLotIds.length) issues.push({ field: 'affectedLotIds', message: 'Excursion requires affected lots.' })
  if (excursion.maximumObservedC < excursion.minimumObservedC) issues.push({ field: 'temperature', message: 'Maximum temperature cannot be below minimum.' })
  if (excursion.safeMaximumC <= excursion.safeMinimumC) issues.push({ field: 'safeRange', message: 'Safe maximum must exceed safe minimum.' })
  const outside = excursion.minimumObservedC < excursion.safeMinimumC || excursion.maximumObservedC > excursion.safeMaximumC
  let durationMinutes: number | null = null
  if (excursion.estimatedStartAt && excursion.endedAt) durationMinutes = Math.max(0, Math.round((new Date(excursion.endedAt).getTime() - new Date(excursion.estimatedStartAt).getTime()) / 60000))
  if (outside) {
    actions.push('Place every affected lot on quarantine hold.')
    actions.push('Prevent allocation, transfer, and distribution.')
    actions.push('Obtain authorized food-safety disposition.')
  }
  if (durationMinutes === null) actions.push('Determine the earliest credible excursion start.')
  if (excursion.disposition !== 'pending' && (!excursion.assessedBy || !excursion.assessedAt || !excursion.rationale?.trim())) issues.push({ field: 'disposition', message: 'Final disposition requires assessor, time, and rationale.' })
  const safe = !outside && issues.length === 0
  return { safe, durationMinutes, actions, issues }
}

export function applyExcursionHold(lots: InventoryLot[], excursion: TemperatureExcursion): InventoryLot[] {
  const affected = new Set(excursion.affectedLotIds)
  return lots.map((lot) => affected.has(lot.id) && lot.status === 'available' ? { ...lot, status: 'hold', notes: `${lot.notes}${lot.notes ? ' ' : ''}Temperature excursion ${excursion.id}.` } : lot)
}

export function validateRecall(recall: RecallCase, lots: InventoryLot[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!recall.noticeReference.trim() || recall.title.trim().length < 5) issues.push({ field: 'noticeReference', message: 'Recall reference and title are required.' })
  if (!recall.reason.trim()) issues.push({ field: 'reason', message: 'Recall reason is required.' })
  if (!recall.affectedItemIds.length && !recall.affectedLotIds.length) issues.push({ field: 'scope', message: 'Recall requires affected items or lots.' })
  const unknownLots = recall.affectedLotIds.filter((id) => !lots.some((lot) => lot.id === id))
  if (unknownLots.length) issues.push({ field: 'affectedLotIds', message: `Unknown affected lots: ${unknownLots.join(', ')}.` })
  const quantities = recall.quantityQuarantined + recall.quantityRecovered + recall.quantityDisposed
  if (quantities > recall.quantityOnHand + recall.quantityDistributed) issues.push({ field: 'quantities', message: 'Recall disposition quantities exceed affected quantity.' })
  if (recall.status === 'closed') {
    if (!recall.closedAt || !recall.closedBy || !recall.closureRationale?.trim()) issues.push({ field: 'status', message: 'Closed recall requires time, actor, and rationale.' })
    if (recall.contactTasks.some((task) => !['confirmed', 'not-required'].includes(task.status))) issues.push({ field: 'contactTasks', message: 'Every required contact must be confirmed before closure.' })
  }
  return issues
}

export function recallEffectiveness(recall: RecallCase): { state: RecallEffectiveness; percent: number; pending: RecallContactTask[]; unreachable: RecallContactTask[] } {
  const required = recall.contactTasks.filter((task) => task.status !== 'not-required')
  const confirmed = required.filter((task) => task.status === 'confirmed')
  const pending = required.filter((task) => ['pending', 'attempted'].includes(task.status))
  const unreachable = required.filter((task) => task.status === 'failed')
  const percent = required.length ? Number((confirmed.length / required.length * 100).toFixed(1)) : 100
  const state: RecallEffectiveness = !required.length ? 'effective' : !confirmed.length && pending.length === required.length ? 'not-started' : pending.length || unreachable.length ? 'in-progress' : percent === 100 ? 'effective' : 'ineffective'
  return { state, percent, pending, unreachable }
}

export function recalledLotStatuses(lots: InventoryLot[], recall: RecallCase): InventoryLot[] {
  const lotIds = new Set(recall.affectedLotIds)
  const itemIds = new Set(recall.affectedItemIds)
  return lots.map((lot) => lotIds.has(lot.id) || itemIds.has(lot.itemId) ? { ...lot, status: 'recalled', notes: `${lot.notes}${lot.notes ? ' ' : ''}Recall ${recall.noticeReference}.` } : lot)
}

export function invoiceTotal(invoice: InvoiceRecord): number {
  return Number((invoice.lines.reduce((sum, line) => sum + line.amount, 0) + invoice.shipping + invoice.tax).toFixed(2))
}

export function threeWayMatch(
  invoice: InvoiceRecord,
  order: PurchaseOrder | undefined,
  receipts: ReceiptSummaryLine[],
  existingInvoices: InvoiceRecord[],
  priceTolerancePercent = 1,
): ThreeWayMatch {
  const variances: MatchVariance[] = []
  if (!order) {
    variances.push({ kind: 'missing-po', severity: 'blocking', message: 'Invoice references an unknown purchase order.' })
    return { invoiceId: invoice.id, purchaseOrderId: invoice.purchaseOrderId, matched: false, purchaseOrderTotal: 0, receivedTotal: 0, invoiceTotal: invoice.total, variances, approvalRequired: true }
  }
  if (order.vendorId !== invoice.vendorId) variances.push({ kind: 'vendor', severity: 'blocking', expected: order.vendorId, actual: invoice.vendorId, message: 'Invoice vendor does not match purchase order.' })
  if (existingInvoices.some((entry) => entry.id !== invoice.id && entry.vendorId === invoice.vendorId && entry.invoiceNumber === invoice.invoiceNumber && entry.status !== 'void')) variances.push({ kind: 'duplicate-invoice', severity: 'blocking', message: 'Invoice number already exists for this vendor.' })
  for (const line of invoice.lines) {
    const poLine = order.lines.find((entry) => entry.id === line.purchaseOrderLineId)
    if (!poLine) { variances.push({ purchaseOrderLineId: line.purchaseOrderLineId, kind: 'missing-po', severity: 'blocking', message: 'Invoice line has no purchase order line.' }); continue }
    const receipt = receipts.find((entry) => entry.purchaseOrderLineId === poLine.id)
    if (!receipt) variances.push({ purchaseOrderLineId: poLine.id, kind: 'missing-receipt', severity: 'blocking', message: 'No accepted receipt quantity exists.' })
    else if (line.quantity > receipt.acceptedQuantity) variances.push({ purchaseOrderLineId: poLine.id, kind: 'quantity', severity: 'blocking', expected: receipt.acceptedQuantity, actual: line.quantity, message: 'Invoice quantity exceeds accepted receipt quantity.' })
    const priceVariance = poLine.unitCost ? Math.abs(line.unitPrice - poLine.unitCost) / poLine.unitCost * 100 : line.unitPrice ? Infinity : 0
    if (priceVariance > priceTolerancePercent) variances.push({ purchaseOrderLineId: poLine.id, kind: 'unit-price', severity: 'blocking', expected: poLine.unitCost, actual: line.unitPrice, message: 'Invoice unit price exceeds tolerance.' })
    if (Math.abs(line.amount - line.quantity * line.unitPrice) > .01) variances.push({ purchaseOrderLineId: poLine.id, kind: 'line-total', severity: 'blocking', expected: Number((line.quantity * line.unitPrice).toFixed(2)), actual: line.amount, message: 'Invoice line amount does not equal quantity times price.' })
  }
  const calculated = invoiceTotal(invoice)
  if (Math.abs(calculated - invoice.total) > .01) variances.push({ kind: 'invoice-total', severity: 'blocking', expected: calculated, actual: invoice.total, message: 'Invoice total does not match lines, shipping, and tax.' })
  const purchaseOrderTotal = Number((order.lines.reduce((sum, line) => sum + line.orderedQuantity * line.unitCost, 0) + order.shippingCost + order.taxCost).toFixed(2))
  const receivedTotal = Number(order.lines.reduce((sum, line) => sum + (receipts.find((receipt) => receipt.purchaseOrderLineId === line.id)?.acceptedQuantity ?? 0) * line.unitCost, 0).toFixed(2))
  return { invoiceId: invoice.id, purchaseOrderId: order.id, matched: variances.every((variance) => variance.severity !== 'blocking'), purchaseOrderTotal, receivedTotal, invoiceTotal: invoice.total, variances, approvalRequired: invoice.total > 0 }
}

export function validateInvoiceApproval(invoice: InvoiceRecord, match: ThreeWayMatch): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (invoice.status === 'approved' && !invoice.approvedBy) issues.push({ field: 'approvedBy', message: 'Approved invoice requires approver.' })
  if (invoice.approvedBy === invoice.enteredBy) issues.push({ field: 'approvedBy', message: 'Invoice enterer cannot approve the same invoice.' })
  if (invoice.status === 'approved' && !match.matched) issues.push({ field: 'match', message: 'Invoice with blocking match variances cannot be approved.' })
  if (invoice.dueOn < invoice.invoiceDate) issues.push({ field: 'dueOn', message: 'Invoice due date cannot precede invoice date.' })
  return issues
}

export function preventiveMaintenanceDue(plan: PreventiveMaintenancePlan, asOf: ISODate, meterReading?: number): { due: boolean; reasons: string[] } {
  const reasons: string[] = []
  if (!plan.active) return { due: false, reasons: ['Plan is inactive.'] }
  if (plan.nextDueOn && plan.nextDueOn <= asOf) reasons.push(`Calendar maintenance was due ${plan.nextDueOn}.`)
  if (plan.frequency === 'meter' && plan.nextMeterReading !== undefined && meterReading !== undefined && meterReading >= plan.nextMeterReading) reasons.push(`${plan.meterUnit ?? 'Meter'} threshold ${plan.nextMeterReading} reached.`)
  if (!plan.nextDueOn && plan.frequency !== 'meter') reasons.push('Next calendar due date is missing.')
  return { due: reasons.length > 0, reasons }
}

export function validateMaintenanceCompletion(completion: MaintenanceCompletion, plan: PreventiveMaintenancePlan): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (completion.planId !== plan.id || completion.assetId !== plan.assetId) issues.push({ field: 'planId', message: 'Completion does not match plan and asset.' })
  if (!completion.completedBy.trim()) issues.push({ field: 'completedBy', message: 'Completer alias is required.' })
  for (const item of plan.checklist.filter((entry) => entry.required)) {
    const response = completion.responses.find((entry) => entry.checklistItemId === item.id)
    if (!response || response.value === '') issues.push({ field: item.id, message: `${item.instruction} requires a response.` })
    if (item.responseType === 'number' && response) {
      const value = Number(response.value)
      if (!Number.isFinite(value)) issues.push({ field: item.id, message: 'Numeric checklist response is invalid.' })
      if (item.minimum !== undefined && value < item.minimum) issues.push({ field: item.id, message: 'Checklist response is below minimum.' })
      if (item.maximum !== undefined && value > item.maximum) issues.push({ field: item.id, message: 'Checklist response exceeds maximum.' })
    }
  }
  const safetyFailures = plan.checklist.filter((item) => item.safetyCritical && completion.failedItemIds.includes(item.id))
  if (safetyFailures.length && completion.returnedToService) issues.push({ field: 'returnedToService', message: 'Asset cannot return to service with safety-critical failures.' })
  if (completion.failedItemIds.length && !completion.followUpWorkOrderIds.length) issues.push({ field: 'followUpWorkOrderIds', message: 'Failed checklist items require follow-up work order.' })
  if (completion.returnedToService && !completion.verifiedBy) issues.push({ field: 'verifiedBy', message: 'Return to service requires independent verification.' })
  return issues
}

export function drillReadiness(drill: ContinuityDrill): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (drill.name.trim().length < 5 || drill.scenario.trim().length < 20) issues.push({ field: 'scenario', message: 'Drill requires a clear name and scenario.' })
  if (!drill.facilitator.trim()) issues.push({ field: 'facilitator', message: 'Drill facilitator is required.' })
  if (drill.participants.length < 2) issues.push({ field: 'participants', message: 'Drill requires at least two participants.' })
  if (!drill.objectives.length) issues.push({ field: 'objectives', message: 'Drill requires measurable objectives.' })
  if (drill.afterActionDueOn < drill.scheduledAt.slice(0, 10)) issues.push({ field: 'afterActionDueOn', message: 'After-action due date cannot precede drill.' })
  if (drill.status === 'completed') {
    if (!drill.endedAt) issues.push({ field: 'endedAt', message: 'Completed drill requires end time.' })
    if (drill.objectives.some((objective) => objective.result === 'not-tested')) issues.push({ field: 'objectives', message: 'Every objective needs a result.' })
    for (const observation of drill.observations.filter((entry) => entry.category !== 'strength')) {
      if (!observation.correctiveAction?.trim() || !observation.owner?.trim() || !observation.dueOn) issues.push({ field: observation.id, message: 'Gap observations require action, owner, and due date.' })
    }
  }
  return issues
}

export function drillScore(drill: ContinuityDrill): { percent: number; met: number; partial: number; missed: number; openActions: number } {
  const tested = drill.objectives.filter((objective) => objective.result !== 'not-tested')
  const met = tested.filter((objective) => objective.result === 'met').length
  const partial = tested.filter((objective) => objective.result === 'partially-met').length
  const missed = tested.filter((objective) => objective.result === 'not-met').length
  const percent = tested.length ? Number(((met + partial * .5) / tested.length * 100).toFixed(1)) : 0
  const openActions = drill.observations.filter((observation) => observation.correctiveAction && !['completed', 'accepted-risk'].includes(observation.status)).length
  return { percent, met, partial, missed, openActions }
}
