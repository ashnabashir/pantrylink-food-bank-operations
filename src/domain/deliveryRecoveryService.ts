import type { ID, ValidationIssue } from './types'
import type { DeliveryAttemptRecord, DeliveryProof, DeliveryRoutePlan, DeliveryStopPlan, FailedDeliveryRecovery } from './assuranceService'
import { routeTimeline, validateDeliveryAttempt, validateDeliveryProof, validateRecovery, validateRoutePlan } from './assuranceService'

export interface RouteCustodyEvent {
  id: ID
  routeId: ID
  stopId?: ID
  occurredAt: string
  actor: string
  action: 'loaded' | 'departed' | 'arrived' | 'delivered' | 'failed' | 'returned' | 'quarantined' | 'released'
  packageCount: number
  sealReference?: string
  temperatureC?: number
  notes: string
}

export interface RecoveryCase {
  id: ID
  routeId: ID
  stopId: ID
  attemptId: ID
  openedAt: string
  priority: 'routine' | 'urgent' | 'food-safety'
  owner: string
  state: 'open' | 'rescheduled' | 'returned' | 'resolved'
  recovery: FailedDeliveryRecovery
  custody: RouteCustodyEvent[]
  resolution?: string
}

export interface RouteControlSummary {
  routeId: ID
  valid: boolean
  plannedWeight: number
  deliveredPackages: number
  failedStops: number
  lateStops: number
  openRecoveries: number
  issues: ValidationIssue[]
}

export function validateCustody(events: RouteCustodyEvent[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const ordered = events.toSorted((a, b) => a.occurredAt.localeCompare(b.occurredAt))
  if (new Set(events.map((event) => event.id)).size !== events.length) issues.push({ field: 'custody', message: 'Custody event identifiers must be unique.' })
  for (const event of events) {
    if (!event.actor.trim()) issues.push({ field: event.id, message: 'Custody event requires an actor.' })
    if (!Number.isInteger(event.packageCount) || event.packageCount < 0) issues.push({ field: event.id, message: 'Package count must be a nonnegative integer.' })
    if (event.action === 'delivered' && !event.sealReference) issues.push({ field: event.id, message: 'Delivered custody requires a seal reference.' })
  }
  const loaded = ordered.filter((event) => event.action === 'loaded').reduce((sum, event) => sum + event.packageCount, 0)
  const resolved = ordered.filter((event) => ['delivered', 'returned'].includes(event.action)).reduce((sum, event) => sum + event.packageCount, 0)
  if (resolved > loaded) issues.push({ field: 'custody', message: 'Delivered and returned packages exceed loaded packages.' })
  return issues
}

export function routeControlSummary(
  route: DeliveryRoutePlan,
  attempts: DeliveryAttemptRecord[],
  proofs: DeliveryProof[],
  recoveries: RecoveryCase[],
): RouteControlSummary {
  const issues = [...validateRoutePlan(route)]
  for (const attempt of attempts) {
    const stop = route.stops.find((entry) => entry.id === attempt.stopId)
    if (!stop) {
      issues.push({ field: attempt.id, message: 'Delivery attempt references an unknown stop.' })
      continue
    }
    issues.push(...validateDeliveryAttempt(attempt, stop))
    const proof = proofs.find((entry) => entry.attemptId === attempt.id)
    if (proof) issues.push(...validateDeliveryProof(proof, attempt, stop))
    if (attempt.state === 'delivered' && !proof) issues.push({ field: attempt.id, message: 'Delivered attempt requires proof.' })
    if (attempt.state === 'failed' && !recoveries.some((entry) => entry.attemptId === attempt.id)) issues.push({ field: attempt.id, message: 'Failed attempt requires recovery.' })
  }
  recoveries.forEach((entry) => {
    const attempt = attempts.find((item) => item.id === entry.attemptId)
    if (!attempt) issues.push({ field: entry.id, message: 'Recovery references an unknown attempt.' })
    else issues.push(...validateRecovery(entry.recovery, attempt))
    issues.push(...validateCustody(entry.custody))
  })
  const timeline = routeTimeline(route)
  return {
    routeId: route.id,
    valid: issues.length === 0,
    plannedWeight: route.stops.reduce((sum, stop) => sum + stop.estimatedWeight, 0),
    deliveredPackages: proofs.reduce((sum, proof) => sum + proof.packageCount, 0),
    failedStops: attempts.filter((attempt) => attempt.state === 'failed').length,
    lateStops: timeline.filter((entry) => entry.late).length,
    openRecoveries: recoveries.filter((entry) => entry.state !== 'resolved').length,
    issues,
  }
}

export function openRecoveryCase(
  route: DeliveryRoutePlan,
  stop: DeliveryStopPlan,
  attempt: DeliveryAttemptRecord,
  owner: string,
): RecoveryCase {
  if (stop.routeId !== route.id || attempt.stopId !== stop.id || attempt.state !== 'failed') throw new Error('Recovery requires a failed attempt on this route and stop.')
  const returned = attempt.failureReason === 'unsafe-location' || stop.storageZones.some((zone) => zone !== 'ambient')
  const recovery: FailedDeliveryRecovery = {
    id: `recovery-${attempt.id}`,
    attemptId: attempt.id,
    stopId: stop.id,
    openedAt: attempt.completedAt ?? new Date().toISOString(),
    openedBy: owner,
    foodRecovered: returned,
    stockDisposition: returned ? 'quarantine' : 'return-to-stock',
    householdContactAllowed: attempt.contactAttempted,
    nextAction: 'dispatcher-review',
    assignedTo: owner,
    resolution: '',
  }
  return {
    id: `case-${attempt.id}`,
    routeId: route.id,
    stopId: stop.id,
    attemptId: attempt.id,
    openedAt: recovery.openedAt,
    priority: stop.storageZones.includes('frozen') || stop.storageZones.includes('refrigerated') ? 'food-safety' : 'urgent',
    owner,
    state: 'open',
    recovery,
    custody: [],
  }
}

export function appendCustodyEvent(record: RecoveryCase, event: RouteCustodyEvent): RecoveryCase {
  if (event.routeId !== record.routeId || event.stopId && event.stopId !== record.stopId) throw new Error('Custody event does not belong to this recovery.')
  const custody = [...record.custody, event].toSorted((a, b) => a.occurredAt.localeCompare(b.occurredAt))
  const issues = validateCustody(custody)
  if (issues.some((issue) => issue.field === event.id)) throw new Error(issues.find((issue) => issue.field === event.id)!.message)
  return { ...record, custody }
}

export function resolveRecovery(record: RecoveryCase, resolution: string, actor: string): RecoveryCase {
  if (resolution.trim().length < 10) throw new Error('A meaningful recovery resolution is required.')
  if (!actor.trim()) throw new Error('Recovery resolver is required.')
  if (validateCustody(record.custody).length) throw new Error('Resolve custody issues before closing recovery.')
  return {
    ...record,
    state: 'resolved',
    resolution: resolution.trim(),
    recovery: { ...record.recovery, resolution: `${resolution.trim()} Verified by ${actor}.` },
  }
}
