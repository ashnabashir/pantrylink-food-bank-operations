import { daysBetween, todayISO } from './rules'
import type { Household, ID, InventoryLot, ValidationIssue } from './types'
import type {
  AccessibilityProfile,
  ChainOfCustodyReading,
  DietaryProfile,
  DuplicateHouseholdCandidate,
  HouseholdGoal,
  HouseholdReferral,
  MobileRoute,
  MobileStop,
  ProofOfDelivery,
  ReferralPartner,
  RetentionPolicy,
  RouteManifestLine,
  Vehicle,
} from './advancedTypes'

export function validateGoal(goal: HouseholdGoal): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (goal.title.trim().length < 3) issues.push({ field: 'title', message: 'Goal title must contain at least three characters.' })
  if (goal.description.trim().length < 10) issues.push({ field: 'description', message: 'Goal description must explain the desired outcome.' })
  if (goal.progressPercent < 0 || goal.progressPercent > 100) issues.push({ field: 'progressPercent', message: 'Progress must be between zero and 100.' })
  if (goal.targetOn && goal.targetOn < goal.openedOn) issues.push({ field: 'targetOn', message: 'Target date cannot precede opening date.' })
  if (['achieved', 'closed'].includes(goal.status) && !goal.closedOn) issues.push({ field: 'closedOn', message: 'Closed goals require a closure date.' })
  if (goal.closedOn && goal.closedOn < goal.openedOn) issues.push({ field: 'closedOn', message: 'Closure date cannot precede opening date.' })
  if (goal.status === 'achieved' && goal.progressPercent !== 100) issues.push({ field: 'progressPercent', message: 'Achieved goals must show 100% progress.' })
  return issues
}

export function advanceGoal(goal: HouseholdGoal, progressPercent: number, nextStep: string, on = todayISO()): HouseholdGoal {
  if (['achieved', 'closed'].includes(goal.status)) throw new Error('Closed goals cannot be advanced.')
  if (!Number.isFinite(progressPercent) || progressPercent < goal.progressPercent || progressPercent > 100) {
    throw new Error('Goal progress cannot decrease or exceed 100.')
  }
  if (!nextStep.trim() && progressPercent < 100) throw new Error('An active goal requires a next step.')
  return {
    ...goal,
    progressPercent,
    nextStep: nextStep.trim(),
    status: progressPercent === 100 ? 'achieved' : 'active',
    closedOn: progressPercent === 100 ? on : undefined,
  }
}

export function validateReferral(
  referral: HouseholdReferral,
  partners: ReferralPartner[],
  goals: HouseholdGoal[],
  consentIds: Set<ID>,
): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const partner = partners.find((entry) => entry.id === referral.partnerId && entry.active)
  if (!partner) issues.push({ field: 'partnerId', message: 'Select an active referral partner.' })
  const goal = referral.goalId ? goals.find((entry) => entry.id === referral.goalId && entry.householdId === referral.householdId) : undefined
  if (referral.goalId && !goal) issues.push({ field: 'goalId', message: 'Referral goal does not belong to this household.' })
  if (!consentIds.has(referral.consentRecordId)) issues.push({ field: 'consentRecordId', message: 'Referral requires current data-sharing consent.' })
  if (referral.serviceRequested.trim().length < 5) issues.push({ field: 'serviceRequested', message: 'Describe the service requested.' })
  if (referral.followUpOn && referral.followUpOn < referral.referredOn) issues.push({ field: 'followUpOn', message: 'Follow-up date cannot precede referral date.' })
  if (partner && goal && !partner.serviceCategories.includes(goal.category)) issues.push({ field: 'partnerId', message: 'Partner does not offer the goal’s service category.' })
  return issues
}

export function referralFollowUps(referrals: HouseholdReferral[], asOf = todayISO()): HouseholdReferral[] {
  return referrals.filter((referral) => referral.followUpOn && referral.followUpOn <= asOf
    && !['completed', 'declined'].includes(referral.status))
    .toSorted((a, b) => (a.followUpOn ?? '').localeCompare(b.followUpOn ?? '') || a.urgency.localeCompare(b.urgency))
}

export function validateDietaryProfile(profile: DietaryProfile): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const normalizedAllergens = profile.allergens.map((entry) => entry.trim().toLowerCase())
  if (normalizedAllergens.some((entry) => !entry)) issues.push({ field: 'allergens', message: 'Allergen labels cannot be blank.' })
  if (new Set(normalizedAllergens).size !== normalizedAllergens.length) issues.push({ field: 'allergens', message: 'Remove duplicate allergen labels.' })
  const contradictions = profile.excludedFoods.filter((food) =>
    profile.culturalPreferences.some((preference) => preference.toLowerCase() === food.toLowerCase()))
  if (contradictions.length) issues.push({ field: 'excludedFoods', message: `Foods cannot be both preferred and excluded: ${contradictions.join(', ')}.` })
  if (!profile.lastReviewedOn) issues.push({ field: 'lastReviewedOn', message: 'Dietary profile review date is required.' })
  return issues
}

export function profileReviewDue(
  dietary: DietaryProfile | undefined,
  accessibility: AccessibilityProfile | undefined,
  reviewDays: number,
  asOf = todayISO(),
): { due: boolean; reasons: string[] } {
  const reasons: string[] = []
  if (!dietary) reasons.push('Dietary profile has not been completed.')
  else if (daysBetween(dietary.lastReviewedOn, asOf) >= reviewDays) reasons.push('Dietary profile review is due.')
  if (!accessibility) reasons.push('Accessibility profile has not been completed.')
  else if (daysBetween(accessibility.lastReviewedOn, asOf) >= reviewDays) reasons.push('Accessibility profile review is due.')
  return { due: reasons.length > 0, reasons }
}

function tokenSimilarity(left: string, right: string): number {
  const leftTokens = new Set(left.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(/\s+/).filter(Boolean))
  const rightTokens = new Set(right.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(/\s+/).filter(Boolean))
  if (!leftTokens.size && !rightTokens.size) return 1
  const overlap = [...leftTokens].filter((token) => rightTokens.has(token)).length
  return overlap / new Set([...leftTokens, ...rightTokens]).size
}

export function detectHouseholdDuplicates(households: Household[], threshold = 0.6): DuplicateHouseholdCandidate[] {
  const results: DuplicateHouseholdCandidate[] = []
  for (let leftIndex = 0; leftIndex < households.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < households.length; rightIndex += 1) {
      const left = households[leftIndex]
      const right = households[rightIndex]
      const reasons: string[] = []
      let score = 0
      if (left.caseNumber === right.caseNumber) { score += 0.7; reasons.push('Same case number') }
      const nameScore = tokenSimilarity(left.displayName, right.displayName)
      if (nameScore >= 0.5) { score += nameScore * 0.35; reasons.push('Similar household alias') }
      if (left.phoneMasked === right.phoneMasked && left.phoneMasked.length > 5) { score += 0.25; reasons.push('Same masked phone') }
      if (left.neighborhood === right.neighborhood) { score += 0.1; reasons.push('Same neighborhood') }
      if (left.householdSize === right.householdSize) { score += 0.1; reasons.push('Same household size') }
      score = Math.min(1, Number(score.toFixed(2)))
      if (score >= threshold) results.push({ leftHouseholdId: left.id, rightHouseholdId: right.id, score, reasons, status: 'pending' })
    }
  }
  return results.toSorted((a, b) => b.score - a.score)
}

export function retentionActions(
  entityDates: Array<{ id: ID; recordType: RetentionPolicy['recordType']; lastActivityOn: string }>,
  policies: RetentionPolicy[],
  asOf = todayISO(),
): Array<{ id: ID; action: 'retain' | 'anonymize' | 'delete'; reason: string }> {
  return entityDates.map((entity) => {
    const policy = policies.find((entry) => entry.recordType === entity.recordType && entry.active)
    if (!policy) return { id: entity.id, action: 'retain' as const, reason: 'No active retention policy.' }
    if (policy.legalHold) return { id: entity.id, action: 'retain' as const, reason: 'Record type is under legal hold.' }
    const age = daysBetween(entity.lastActivityOn.slice(0, 10), asOf)
    if (age < policy.retentionDays) return { id: entity.id, action: 'retain' as const, reason: `${policy.retentionDays - age} retention days remain.` }
    return { id: entity.id, action: policy.anonymizeAfterExpiry ? 'anonymize' as const : 'delete' as const, reason: 'Retention period has elapsed.' }
  })
}

export function validateVehicle(vehicle: Vehicle): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!vehicle.name.trim()) issues.push({ field: 'name', message: 'Vehicle name is required.' })
  if (vehicle.maximumWeight <= 0) issues.push({ field: 'maximumWeight', message: 'Maximum weight must be positive.' })
  if ([vehicle.ambientCapacity, vehicle.refrigeratedCapacity, vehicle.frozenCapacity].some((capacity) => capacity < 0)) {
    issues.push({ field: 'capacity', message: 'Zone capacities cannot be negative.' })
  }
  if (vehicle.ambientCapacity + vehicle.refrigeratedCapacity + vehicle.frozenCapacity <= 0) {
    issues.push({ field: 'capacity', message: 'Vehicle requires at least one storage zone.' })
  }
  if (vehicle.mileage < 0) issues.push({ field: 'mileage', message: 'Mileage cannot be negative.' })
  return issues
}

export function validateRoute(route: MobileRoute, vehicle: Vehicle | undefined, stops: MobileStop[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!vehicle?.active) issues.push({ field: 'vehicleId', message: 'Select an active vehicle.' })
  if (route.expectedReturnAt <= route.startsAt) issues.push({ field: 'expectedReturnAt', message: 'Expected return must follow departure.' })
  if (route.serviceDate !== route.startsAt.slice(0, 10)) issues.push({ field: 'startsAt', message: 'Departure must occur on the service date.' })
  const routeStops = stops.filter((stop) => stop.routeId === route.id)
  if (!routeStops.length) issues.push({ field: 'stops', message: 'Mobile route requires at least one stop.' })
  const sequences = routeStops.map((stop) => stop.sequence)
  if (new Set(sequences).size !== sequences.length) issues.push({ field: 'stops', message: 'Stop sequence numbers must be unique.' })
  for (const stop of routeStops) {
    if (stop.serviceEndsAt <= stop.serviceStartsAt) issues.push({ field: stop.id, message: 'Stop end time must follow start time.' })
    if (stop.appointmentCapacity < 0 || stop.walkInCapacity < 0) issues.push({ field: stop.id, message: 'Stop capacities cannot be negative.' })
  }
  return issues
}

export function manifestCapacity(
  manifest: RouteManifestLine[],
  lots: InventoryLot[],
  vehicle: Vehicle,
): {
  allowed: boolean
  totalWeight: number
  zoneUsage: Record<RouteManifestLine['storageZone'], number>
  violations: string[]
} {
  const violations: string[] = []
  const lotMap = new Map(lots.map((lot) => [lot.id, lot]))
  const zoneUsage = { ambient: 0, refrigerated: 0, frozen: 0 }
  let totalWeight = 0
  for (const line of manifest) {
    const lot = lotMap.get(line.lotId)
    if (!lot || lot.itemId !== line.itemId) violations.push(`Manifest line ${line.id} is not traceable to its lot.`)
    if (line.quantityLoaded <= 0) violations.push(`Manifest line ${line.id} must load a positive quantity.`)
    if (lot && line.quantityLoaded > lot.quantityAvailable) violations.push(`Manifest line ${line.id} exceeds available lot quantity.`)
    zoneUsage[line.storageZone] += Math.max(0, line.quantityLoaded)
    totalWeight += Math.max(0, line.quantityLoaded)
  }
  if (totalWeight > vehicle.maximumWeight) violations.push('Manifest exceeds vehicle maximum weight.')
  if (zoneUsage.ambient > vehicle.ambientCapacity) violations.push('Manifest exceeds ambient capacity.')
  if (zoneUsage.refrigerated > vehicle.refrigeratedCapacity) violations.push('Manifest exceeds refrigerated capacity.')
  if (zoneUsage.frozen > vehicle.frozenCapacity) violations.push('Manifest exceeds frozen capacity.')
  return { allowed: violations.length === 0, totalWeight, zoneUsage, violations }
}

export function reconcileManifest(line: RouteManifestLine): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if ([line.quantityLoaded, line.quantityDistributed, line.quantityReturned].some((quantity) => quantity < 0)) {
    issues.push({ field: line.id, message: 'Manifest quantities cannot be negative.' })
  }
  if (Math.abs(line.quantityDistributed + line.quantityReturned - line.quantityLoaded) > 0.001) {
    issues.push({ field: line.id, message: 'Distributed and returned quantities must equal loaded quantity.' })
  }
  return issues
}

export function evaluateColdChain(
  readings: ChainOfCustodyReading[],
  routeId: ID,
  requiredZones: Array<'refrigerated' | 'frozen'>,
): { compliant: boolean; missingZones: string[]; exceptions: ChainOfCustodyReading[] } {
  const routeReadings = readings.filter((reading) => reading.routeId === routeId)
  const missingZones = requiredZones.filter((zone) => !routeReadings.some((reading) => reading.zone === zone))
  const exceptions = routeReadings.filter((reading) => !reading.withinRange && !reading.correctiveAction?.trim())
  return { compliant: missingZones.length === 0 && exceptions.length === 0, missingZones, exceptions }
}

export function transitionRoute(route: MobileRoute, status: MobileRoute['status'], manifest: RouteManifestLine[]): MobileRoute {
  const allowed: Record<MobileRoute['status'], MobileRoute['status'][]> = {
    draft: ['loading', 'cancelled'],
    loading: ['dispatched', 'draft', 'cancelled'],
    dispatched: ['completed'],
    completed: [],
    cancelled: [],
  }
  if (!allowed[route.status].includes(status)) throw new Error(`Cannot transition route from ${route.status} to ${status}.`)
  if (status === 'dispatched' && !manifest.length) throw new Error('Route requires a manifest before dispatch.')
  if (status === 'completed' && manifest.some((line) => reconcileManifest(line).length)) throw new Error('Reconcile every manifest line before completing the route.')
  return { ...route, status, actualReturnAt: status === 'completed' ? new Date().toISOString() : route.actualReturnAt }
}

export function validateProofOfDelivery(proof: ProofOfDelivery, stop: MobileStop, manifest: RouteManifestLine[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (proof.routeId !== stop.routeId || proof.stopId !== stop.id) issues.push({ field: 'stopId', message: 'Proof of delivery does not match the stop.' })
  if (!proof.recipientRole.trim()) issues.push({ field: 'recipientRole', message: 'Recipient role is required.' })
  if (!proof.signatureAlias.trim()) issues.push({ field: 'signatureAlias', message: 'Signature alias is required.' })
  if (proof.manifestLineCount !== manifest.filter((line) => line.routeId === stop.routeId).length) issues.push({ field: 'manifestLineCount', message: 'Manifest line count does not match.' })
  return issues
}
