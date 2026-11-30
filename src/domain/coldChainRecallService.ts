import type { ID, InventoryLot, ValidationIssue } from './types'
import type { RecallCase, TemperatureExcursion } from './assuranceService'
import { applyExcursionHold, evaluateExcursion, recallEffectiveness, recalledLotStatuses, validateRecall } from './assuranceService'

export interface TemperatureObservation {
  id: ID
  sourceId: ID
  observedAt: string
  temperatureC: number
  deviceReference: string
  calibrationDueOn: string
  recordedBy: string
}

export interface ExcursionAssessment {
  excursionId: ID
  assessedAt: string
  assessedBy: string
  productReference?: string
  decision: 'hold' | 'release' | 'dispose'
  rationale: string
  observations: TemperatureObservation[]
  affectedLotIds: ID[]
  approvedBy?: string
}

export interface RecallReconciliation {
  recallId: ID
  expected: number
  quarantined: number
  recovered: number
  disposed: number
  unexplained: number
  contactPercent: number
  canClose: boolean
  issues: ValidationIssue[]
}

export function validateTemperatureObservations(observations: TemperatureObservation[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  for (const observation of observations) {
    if (!Number.isFinite(observation.temperatureC) || observation.temperatureC < -80 || observation.temperatureC > 80) issues.push({ field: observation.id, message: 'Temperature is outside the supported range.' })
    if (!observation.deviceReference.trim()) issues.push({ field: observation.id, message: 'Temperature observation requires a device reference.' })
    if (!observation.recordedBy.trim()) issues.push({ field: observation.id, message: 'Temperature observation requires a recorder.' })
    if (observation.calibrationDueOn < observation.observedAt.slice(0, 10)) issues.push({ field: observation.id, message: 'Temperature device calibration was overdue.' })
  }
  return issues
}

export function assessExcursion(
  excursion: TemperatureExcursion,
  observations: TemperatureObservation[],
  assessor: string,
  rationale: string,
): ExcursionAssessment {
  const evaluation = evaluateExcursion(excursion)
  const issues = validateTemperatureObservations(observations)
  if (!assessor.trim()) throw new Error('Excursion assessor is required.')
  if (rationale.trim().length < 15) throw new Error('Assessment rationale must explain the disposition.')
  const decision: ExcursionAssessment['decision'] = issues.length || !evaluation.safe ? 'hold' : 'release'
  return {
    excursionId: excursion.id,
    assessedAt: new Date().toISOString(),
    assessedBy: assessor,
    decision,
    rationale: rationale.trim(),
    observations: observations.toSorted((a, b) => a.observedAt.localeCompare(b.observedAt)),
    affectedLotIds: [...excursion.affectedLotIds],
  }
}

export function applyExcursionAssessment(lots: InventoryLot[], excursion: TemperatureExcursion, assessment: ExcursionAssessment): InventoryLot[] {
  if (assessment.excursionId !== excursion.id) throw new Error('Assessment belongs to another excursion.')
  if (assessment.decision === 'release' && !assessment.approvedBy) throw new Error('Independent approval is required to release held food.')
  if (assessment.decision === 'hold') return applyExcursionHold(lots, excursion)
  return lots.map((lot) => !assessment.affectedLotIds.includes(lot.id) ? lot : {
    ...lot,
    status: assessment.decision === 'dispose' ? 'depleted' as const : 'available' as const,
    quantityAvailable: assessment.decision === 'dispose' ? 0 : lot.quantityAvailable,
    notes: `${lot.notes} Excursion ${excursion.id}: ${assessment.decision}; ${assessment.rationale}`.trim(),
  })
}

export function reconcileRecall(recall: RecallCase, lots: InventoryLot[]): RecallReconciliation {
  const issues = validateRecall(recall, lots)
  const effectiveness = recallEffectiveness(recall)
  const accounted = recall.quantityQuarantined + recall.quantityRecovered + recall.quantityDisposed
  const expected = recall.quantityOnHand + recall.quantityDistributed
  const unexplained = Math.max(0, expected - accounted)
  if (unexplained) issues.push({ field: 'quantity', message: `${unexplained} affected units remain unexplained.` })
  if (effectiveness.pending.length) issues.push({ field: 'contacts', message: 'Required recall contacts remain pending.' })
  return {
    recallId: recall.id,
    expected,
    quarantined: recall.quantityQuarantined,
    recovered: recall.quantityRecovered,
    disposed: recall.quantityDisposed,
    unexplained,
    contactPercent: effectiveness.percent,
    canClose: issues.length === 0 && effectiveness.state === 'effective',
    issues,
  }
}

export function activateRecall(recall: RecallCase, lots: InventoryLot[]): { recall: RecallCase; lots: InventoryLot[] } {
  if (validateRecall(recall, lots).some((issue) => issue.field !== 'contacts')) throw new Error('Recall record has blocking validation issues.')
  return {
    recall: { ...recall, status: 'active', distributionCutoffAt: recall.distributionCutoffAt || new Date().toISOString() },
    lots: recalledLotStatuses(lots, recall),
  }
}

export function closeRecall(recall: RecallCase, lots: InventoryLot[], approver: string): RecallCase {
  const reconciliation = reconcileRecall(recall, lots)
  if (!reconciliation.canClose) throw new Error(reconciliation.issues.map((issue) => issue.message).join(' '))
  if (!approver.trim() || approver === recall.initiatedBy) throw new Error('Recall closure requires independent approval.')
  return { ...recall, status: 'closed', closedAt: new Date().toISOString(), closedBy: approver }
}
