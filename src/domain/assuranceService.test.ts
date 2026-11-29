import { describe, expect, it } from 'vitest'
import type { InventoryLot } from './types'
import type { PurchaseOrder } from './supplyService'
import type {
  ContinuityDrill,
  DeliveryAttemptRecord,
  DeliveryProof,
  DeliveryRoutePlan,
  FailedDeliveryRecovery,
  InvoiceRecord,
  MaintenanceCompletion,
  PreventiveMaintenancePlan,
  RecallCase,
  TemperatureExcursion,
} from './assuranceService'
import {
  applyExcursionHold,
  drillReadiness,
  drillScore,
  evaluateExcursion,
  invoiceTotal,
  preventiveMaintenanceDue,
  recallEffectiveness,
  recalledLotStatuses,
  routeTimeline,
  threeWayMatch,
  validateDeliveryAttempt,
  validateDeliveryProof,
  validateInvoiceApproval,
  validateMaintenanceCompletion,
  validateRecall,
  validateRecovery,
  validateRoutePlan,
} from './assuranceService'

const route: DeliveryRoutePlan = {
  id: 'route-1',
  routeCode: 'RT-1001',
  serviceDate: '2026-11-30',
  vehicleId: 'vehicle-1',
  driverId: 'volunteer-driver',
  dispatcher: 'Dispatch operator',
  startsAt: '2026-11-30T09:00:00Z',
  mustReturnAt: '2026-11-30T15:00:00Z',
  maximumWeight: 1000,
  maximumStops: 10,
  status: 'approved',
  approvedBy: 'Operations supervisor',
  stops: [
    { id: 'stop-1', routeId: 'route-1', sequence: 1, householdId: 'household-1', addressAlias: 'North district delivery point', serviceWindowStartsAt: '2026-11-30T09:30:00Z', serviceWindowEndsAt: '2026-11-30T10:30:00Z', estimatedServiceMinutes: 15, estimatedTravelMinutes: 20, packageCount: 2, estimatedWeight: 45, storageZones: ['ambient'], accessibilityInstructions: ['Use step-free entrance'], contactInstruction: 'Call only with consent', state: 'planned' },
    { id: 'stop-2', routeId: 'route-1', sequence: 2, agencyId: 'agency-1', addressAlias: 'Central partner dock', serviceWindowStartsAt: '2026-11-30T10:00:00Z', serviceWindowEndsAt: '2026-11-30T11:30:00Z', estimatedServiceMinutes: 20, estimatedTravelMinutes: 15, packageCount: 10, estimatedWeight: 300, storageZones: ['ambient', 'refrigerated'], accessibilityInstructions: [], contactInstruction: 'Use program desk', state: 'planned' },
  ],
  notes: '',
}
const attempt: DeliveryAttemptRecord = { id: 'attempt-1', stopId: 'stop-1', routeId: route.id, attemptNumber: 1, arrivedAt: '2026-11-30T09:30:00Z', completedAt: '2026-11-30T09:40:00Z', state: 'delivered', contactAttempted: false, contactChannel: 'none', proofId: 'proof-1', recordedBy: 'Driver alias' }
const proof: DeliveryProof = { id: 'proof-1', attemptId: attempt.id, stopId: 'stop-1', recordedAt: '2026-11-30T09:40:00Z', recipientAlias: 'Household contact', recipientRole: 'Household representative', packageCount: 2, sealIntact: true, temperatureConfirmed: true, deliveryLocation: 'Step-free entrance', signatureMethod: 'typed-alias', exceptions: [], notes: '' }
const lot: InventoryLot = { id: 'lot-1', itemId: 'item-1', donorId: 'donor-1', donationId: 'donation-1', receivedOn: '2026-11-01', expiresOn: '2027-01-01', quantityReceived: 100, quantityAvailable: 50, location: 'Cooler A', status: 'available', notes: '' }
const excursion: TemperatureExcursion = { id: 'excursion-1', source: 'storage', sourceId: 'cooler-1', zone: 'refrigerated', detectedAt: '2026-11-30T10:00:00Z', detectedBy: 'Warehouse lead', minimumObservedC: 2, maximumObservedC: 9, safeMinimumC: 0, safeMaximumC: 5, estimatedStartAt: '2026-11-30T09:00:00Z', endedAt: '2026-11-30T10:00:00Z', affectedLotIds: [lot.id], immediateActions: ['Close cooler', 'Quarantine lots'], disposition: 'pending' }
const recall: RecallCase = {
  id: 'recall-1',
  noticeReference: 'RCL-DEMO-1',
  title: 'Fictional product recall',
  initiatedAt: '2026-11-30T10:00:00Z',
  initiatedBy: 'Food-safety lead',
  source: 'vendor',
  classification: 'class-ii',
  reason: 'Potential undeclared allergen in a fictional product.',
  affectedItemIds: [lot.itemId],
  affectedLotIds: [lot.id],
  status: 'active',
  distributionCutoffAt: '2026-11-30T10:00:00Z',
  quantityOnHand: 50,
  quantityQuarantined: 50,
  quantityDistributed: 20,
  quantityRecovered: 0,
  quantityDisposed: 0,
  contactTasks: [
    { id: 'task-1', recallId: 'recall-1', recipientType: 'household', recipientId: 'household-1', destinationMasked: '***-***-0101', language: 'English', channel: 'phone', status: 'confirmed', attempts: 1, lastAttemptAt: '2026-11-30T11:00:00Z', confirmedAt: '2026-11-30T11:00:00Z', outcome: 'Household confirmed notice.' },
    { id: 'task-2', recallId: 'recall-1', recipientType: 'agency', recipientId: 'agency-1', destinationMasked: 'program desk', language: 'English', channel: 'email', status: 'pending', attempts: 0, outcome: '' },
  ],
}
const order: PurchaseOrder = { id: 'order-1', number: 'PO-1001', vendorId: 'vendor-1', status: 'partially-received', requestedBy: 'Planner', approvedBy: 'Supervisor', orderedOn: '2026-11-01', expectedOn: '2026-11-10', shippingCost: 10, taxCost: 0, lines: [{ id: 'po-line-1', itemId: 'item-1', description: 'Shelf-stable cases', orderedQuantity: 100, receivedQuantity: 80, unitCost: 20, unit: 'case', requestedDeliveryOn: '2026-11-10', notes: '' }], notes: '' }
const invoice: InvoiceRecord = { id: 'invoice-1', invoiceNumber: 'INV-DEMO-1', vendorId: 'vendor-1', purchaseOrderId: order.id, invoiceDate: '2026-11-10', dueOn: '2026-12-10', subtotal: 1600, shipping: 10, tax: 0, total: 1610, lines: [{ id: 'invoice-line-1', purchaseOrderLineId: 'po-line-1', description: 'Shelf-stable cases', quantity: 80, unitPrice: 20, amount: 1600 }], status: 'review', enteredBy: 'Accounts payable' }

describe('delivery routes and proof', () => {
  it('accepts a coherent approved route', () => {
    expect(validateRoutePlan(route)).toEqual([])
  })

  it('requires unique stop sequences', () => {
    const changed = { ...route, stops: route.stops.map((stop) => ({ ...stop, sequence: 1 })) }
    expect(validateRoutePlan(changed).some((issue) => issue.message.includes('unique'))).toBe(true)
  })

  it('blocks overweight routes', () => {
    expect(validateRoutePlan({ ...route, maximumWeight: 100 }).some((issue) => issue.field === 'maximumWeight')).toBe(true)
  })

  it('requires approval separation', () => {
    expect(validateRoutePlan({ ...route, approvedBy: route.dispatcher }).some((issue) => issue.message.includes('own'))).toBe(true)
  })

  it('calculates ordered route timeline', () => {
    const timeline = routeTimeline(route)
    expect(timeline).toHaveLength(2)
    expect(timeline[0].arriveAt).toBe('2026-11-30T09:30:00.000Z')
    expect(timeline[1].arriveAt).toBe('2026-11-30T10:00:00.000Z')
    expect(timeline.every((entry) => !entry.late)).toBe(true)
  })

  it('accepts a completed delivery attempt with proof', () => {
    expect(validateDeliveryAttempt(attempt, route.stops[0])).toEqual([])
  })

  it('requires failure reason for failed attempts', () => {
    const failed = { ...attempt, state: 'failed' as const, proofId: undefined, failureReason: undefined }
    expect(validateDeliveryAttempt(failed, route.stops[0]).some((issue) => issue.field === 'failureReason')).toBe(true)
  })

  it('accepts matching delivery proof', () => {
    expect(validateDeliveryProof(proof, attempt, route.stops[0])).toEqual([])
  })

  it('requires cold-chain confirmation for cold stops', () => {
    const coldAttempt = { ...attempt, stopId: 'stop-2' }
    const coldProof = { ...proof, stopId: 'stop-2', attemptId: coldAttempt.id, packageCount: 10, temperatureConfirmed: false }
    expect(validateDeliveryProof(coldProof, coldAttempt, route.stops[1]).some((issue) => issue.field === 'temperatureConfirmed')).toBe(true)
  })

  it('requires notes for proof exceptions', () => {
    expect(validateDeliveryProof({ ...proof, exceptions: ['One package dented'] }, attempt, route.stops[0]).some((issue) => issue.field === 'notes')).toBe(true)
  })

  it('validates failed-delivery recovery and contact permission', () => {
    const failed = { ...attempt, state: 'failed' as const, proofId: undefined, failureReason: 'no-answer' as const }
    const recovery: FailedDeliveryRecovery = { id: 'recovery', attemptId: failed.id, stopId: failed.stopId, openedAt: '', openedBy: 'Dispatcher', foodRecovered: true, returnedAt: '2026-11-30T11:00:00Z', returnTemperatureC: 4, stockDisposition: 'restock', householdContactAllowed: false, nextAction: 'reschedule', assignedTo: 'Case team', resolution: '' }
    expect(validateRecovery(recovery, failed).some((issue) => issue.field === 'nextAction')).toBe(true)
  })
})

describe('temperature excursions and recalls', () => {
  it('identifies an unsafe excursion and quarantine actions', () => {
    const result = evaluateExcursion(excursion)
    expect(result.safe).toBe(false)
    expect(result.durationMinutes).toBe(60)
    expect(result.actions.some((action) => action.includes('quarantine'))).toBe(true)
  })

  it('requires final disposition assessment metadata', () => {
    const result = evaluateExcursion({ ...excursion, disposition: 'released' })
    expect(result.issues.some((issue) => issue.field === 'disposition')).toBe(true)
  })

  it('puts every affected available lot on hold', () => {
    const changed = applyExcursionHold([lot, { ...lot, id: 'unaffected' }], excursion)
    expect(changed[0].status).toBe('hold')
    expect(changed[0].notes).toContain(excursion.id)
    expect(changed[1].status).toBe('available')
  })

  it('accepts an active recall with known lots', () => {
    expect(validateRecall(recall, [lot])).toEqual([])
  })

  it('rejects unknown recall lots', () => {
    expect(validateRecall({ ...recall, affectedLotIds: ['missing'] }, [lot]).some((issue) => issue.message.includes('Unknown'))).toBe(true)
  })

  it('marks affected item and lot inventory recalled', () => {
    const changed = recalledLotStatuses([lot, { ...lot, id: 'other', itemId: 'other-item' }], recall)
    expect(changed[0].status).toBe('recalled')
    expect(changed[1].status).toBe('available')
  })

  it('calculates recall contact effectiveness', () => {
    const effectiveness = recallEffectiveness(recall)
    expect(effectiveness.state).toBe('in-progress')
    expect(effectiveness.percent).toBe(50)
    expect(effectiveness.pending).toHaveLength(1)
  })

  it('requires completed contacts before recall closure', () => {
    const closed = { ...recall, status: 'closed' as const, closedAt: '2026-12-01T10:00:00Z', closedBy: 'Food-safety lead', closureRationale: 'Inventory reconciled.' }
    expect(validateRecall(closed, [lot]).some((issue) => issue.field === 'contactTasks')).toBe(true)
  })
})

describe('procurement three-way match', () => {
  const receipts = [{ purchaseOrderLineId: 'po-line-1', acceptedQuantity: 80, rejectedQuantity: 0, lastReceivedAt: '2026-11-10T10:00:00Z' }]

  it('calculates invoice total', () => {
    expect(invoiceTotal(invoice)).toBe(1610)
  })

  it('matches PO, accepted receipt, and invoice', () => {
    const match = threeWayMatch(invoice, order, receipts, [])
    expect(match.matched).toBe(true)
    expect(match.variances).toEqual([])
    expect(match.receivedTotal).toBe(1600)
  })

  it('blocks invoice quantity above accepted receipt', () => {
    const changed = { ...invoice, lines: [{ ...invoice.lines[0], quantity: 90, amount: 1800 }], subtotal: 1800, total: 1810 }
    expect(threeWayMatch(changed, order, receipts, []).variances.some((variance) => variance.kind === 'quantity')).toBe(true)
  })

  it('blocks price outside tolerance', () => {
    const changed = { ...invoice, lines: [{ ...invoice.lines[0], unitPrice: 21, amount: 1680 }], subtotal: 1680, total: 1690 }
    expect(threeWayMatch(changed, order, receipts, []).variances.some((variance) => variance.kind === 'unit-price')).toBe(true)
  })

  it('blocks duplicate invoices', () => {
    const duplicate = { ...invoice, id: 'existing' }
    expect(threeWayMatch(invoice, order, receipts, [duplicate]).variances.some((variance) => variance.kind === 'duplicate-invoice')).toBe(true)
  })

  it('blocks unknown purchase order', () => {
    expect(threeWayMatch(invoice, undefined, receipts, []).variances[0].kind).toBe('missing-po')
  })

  it('requires independent approval', () => {
    const match = threeWayMatch(invoice, order, receipts, [])
    const approved = { ...invoice, status: 'approved' as const, approvedBy: invoice.enteredBy }
    expect(validateInvoiceApproval(approved, match).some((issue) => issue.message.includes('same invoice'))).toBe(true)
  })

  it('blocks approval with unresolved variances', () => {
    const changed = { ...invoice, status: 'approved' as const, approvedBy: 'Finance manager', lines: [{ ...invoice.lines[0], quantity: 90, amount: 1800 }], total: 1810 }
    const match = threeWayMatch(changed, order, receipts, [])
    expect(validateInvoiceApproval(changed, match).some((issue) => issue.field === 'match')).toBe(true)
  })
})

describe('preventive maintenance and continuity drills', () => {
  const plan: PreventiveMaintenancePlan = {
    id: 'maintenance-plan',
    assetId: 'asset-cooler',
    title: 'Quarterly cooler inspection',
    frequency: 'quarterly',
    interval: 3,
    lastCompletedOn: '2026-08-01',
    nextDueOn: '2026-11-01',
    checklist: [
      { id: 'item-seal', sequence: 1, instruction: 'Inspect door seal', required: true, responseType: 'pass-fail', safetyCritical: true },
      { id: 'item-temp', sequence: 2, instruction: 'Record operating temperature', required: true, responseType: 'number', minimum: 0, maximum: 5, safetyCritical: true },
    ],
    ownerRole: 'Facilities lead',
    active: true,
  }

  it('marks overdue preventive maintenance due', () => {
    expect(preventiveMaintenanceDue(plan, '2026-11-30').due).toBe(true)
  })

  it('requires every required checklist response', () => {
    const completion: MaintenanceCompletion = { id: 'completion', planId: plan.id, assetId: plan.assetId, completedAt: '', completedBy: 'Technician', responses: [], failedItemIds: [], followUpWorkOrderIds: [], returnedToService: false }
    expect(validateMaintenanceCompletion(completion, plan)).toHaveLength(2)
  })

  it('blocks return to service after safety failure', () => {
    const completion: MaintenanceCompletion = { id: 'completion', planId: plan.id, assetId: plan.assetId, completedAt: '', completedBy: 'Technician', responses: [{ checklistItemId: 'item-seal', value: false, notes: '' }, { checklistItemId: 'item-temp', value: 4, notes: '' }], failedItemIds: ['item-seal'], followUpWorkOrderIds: ['work-order'], returnedToService: true, verifiedBy: 'Facilities lead' }
    expect(validateMaintenanceCompletion(completion, plan).some((issue) => issue.field === 'returnedToService')).toBe(true)
  })

  it('requires work orders for checklist failures', () => {
    const completion: MaintenanceCompletion = { id: 'completion', planId: plan.id, assetId: plan.assetId, completedAt: '', completedBy: 'Technician', responses: [{ checklistItemId: 'item-seal', value: false, notes: '' }, { checklistItemId: 'item-temp', value: 4, notes: '' }], failedItemIds: ['item-seal'], followUpWorkOrderIds: [], returnedToService: false }
    expect(validateMaintenanceCompletion(completion, plan).some((issue) => issue.field === 'followUpWorkOrderIds')).toBe(true)
  })

  const drill: ContinuityDrill = {
    id: 'drill-1',
    planId: 'continuity-plan',
    name: 'Cold storage outage drill',
    scenario: 'Simulated utility outage affecting cooler and freezer storage.',
    scheduledAt: '2026-11-30T09:00:00Z',
    startedAt: '2026-11-30T09:00:00Z',
    endedAt: '2026-11-30T10:00:00Z',
    facilitator: 'Continuity lead',
    participants: ['Warehouse lead', 'Programs lead', 'Driver'],
    objectives: [
      { id: 'objective-one', description: 'Identify affected lots', targetMinutes: 10, achievedMinutes: 8, result: 'met' },
      { id: 'objective-two', description: 'Move cold stock', targetMinutes: 30, achievedMinutes: 40, result: 'partially-met' },
    ],
    observations: [{ id: 'observation', category: 'logistics', observation: 'Backup vehicle arrived later than planned.', correctiveAction: 'Test alternate driver call tree.', owner: 'Fleet lead', dueOn: '2026-12-15', status: 'assigned' }],
    status: 'completed',
    afterActionDueOn: '2026-12-05',
  }

  it('accepts a completed drill with assigned actions', () => {
    expect(drillReadiness(drill)).toEqual([])
  })

  it('scores met and partial drill objectives', () => {
    expect(drillScore(drill)).toEqual({ percent: 75, met: 1, partial: 1, missed: 0, openActions: 1 })
  })

  it('requires actions for gap observations', () => {
    const changed = { ...drill, observations: [{ ...drill.observations[0], correctiveAction: undefined, owner: undefined, dueOn: undefined }] }
    expect(drillReadiness(changed).some((issue) => issue.field === 'observation')).toBe(true)
  })
})
