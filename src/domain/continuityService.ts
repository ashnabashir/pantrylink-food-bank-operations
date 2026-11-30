import type { FoodItem, Household, ID, InventoryLot, ISODate, StorageZone, ValidationIssue } from './types'

export type EquipmentStatus = 'available' | 'in-use' | 'maintenance' | 'out-of-service' | 'retired'
export type WorkOrderPriority = 'routine' | 'priority' | 'urgent' | 'emergency'
export type ComplaintCategory = 'accessibility' | 'food-quality' | 'staff-conduct' | 'privacy' | 'wait-time' | 'eligibility' | 'safety' | 'other'
export type ContinuityLevel = 'normal' | 'advisory' | 'partial-activation' | 'full-activation' | 'recovery'
export type NutrientBand = 'low' | 'moderate' | 'high'

export interface Facility {
  id: ID
  name: string
  siteCode: string
  addressAlias: string
  timeZone: string
  active: boolean
  publicService: boolean
  maximumOccupancy: number
  loadingDockCount: number
  squareFeet: number
  storageZones: StorageZone[]
  generatorCapacityKw?: number
  generatorFuelHours?: number
  lastFireInspectionOn?: ISODate
  fireInspectionDueOn?: ISODate
  lastPestInspectionOn?: ISODate
  accessibilityFeatures: string[]
  emergencyContacts: EmergencyContact[]
}

export interface EmergencyContact {
  id: ID
  role: string
  contactAlias: string
  phone: string
  priority: number
  availableAfterHours: boolean
}

export interface EquipmentAsset {
  id: ID
  facilityId: ID
  assetTag: string
  name: string
  category: 'refrigeration' | 'freezer' | 'material-handling' | 'vehicle-support' | 'safety' | 'generator' | 'technology' | 'other'
  manufacturer: string
  modelAlias: string
  acquiredOn: ISODate
  warrantyEndsOn?: ISODate
  status: EquipmentStatus
  criticality: 'low' | 'medium' | 'high' | 'life-safety'
  serviceIntervalDays: number
  lastServicedOn?: ISODate
  nextServiceOn: ISODate
  meterReading?: number
  meterUnit?: 'hours' | 'miles' | 'cycles'
  location: string
  notes: string
}

export interface MaintenanceWorkOrder {
  id: ID
  facilityId: ID
  assetId?: ID
  title: string
  description: string
  priority: WorkOrderPriority
  status: 'new' | 'triaged' | 'assigned' | 'in-progress' | 'waiting-parts' | 'completed' | 'cancelled'
  reportedAt: string
  reportedBy: string
  assignedTo?: string
  dueAt?: string
  completedAt?: string
  estimatedCost?: number
  actualCost?: number
  affectsFoodSafety: boolean
  affectsPublicAccess: boolean
  lockoutTagoutRequired: boolean
  resolution: string
}

export interface UtilityReading {
  id: ID
  facilityId: ID
  utility: 'electricity' | 'natural-gas' | 'water' | 'generator-fuel'
  periodStartsOn: ISODate
  periodEndsOn: ISODate
  quantity: number
  unit: 'kwh' | 'therms' | 'gallons' | 'liters'
  cost: number
  estimated: boolean
  recordedAt: string
}

export interface ContinuityPlan {
  id: ID
  facilityId: ID
  name: string
  version: number
  status: 'draft' | 'approved' | 'retired'
  approvedOn?: ISODate
  approvedBy?: string
  reviewDueOn: ISODate
  recoveryTimeObjectiveHours: number
  minimumServiceCapacityPercent: number
  criticalFunctions: CriticalFunction[]
  dependencies: ContinuityDependency[]
  activationCriteria: string[]
  communicationsChecklist: string[]
}

export interface CriticalFunction {
  id: ID
  name: string
  ownerRole: string
  maximumTolerableDowntimeHours: number
  minimumPeople: number
  minimumEquipment: string[]
  alternateProcedure: string
  recoverySteps: string[]
}

export interface ContinuityDependency {
  id: ID
  category: 'facility' | 'power' | 'water' | 'technology' | 'supplier' | 'transportation' | 'staffing' | 'communications'
  name: string
  criticality: 'required' | 'degraded-service' | 'deferrable'
  alternate: string
  lastTestedOn?: ISODate
  testDueOn?: ISODate
}

export interface ContinuityActivation {
  id: ID
  planId: ID
  activatedAt: string
  activatedBy: string
  level: ContinuityLevel
  incidentSummary: string
  affectedFunctions: ID[]
  operatingFacilityIds: ID[]
  estimatedDurationHours: number
  decisions: ContinuityDecision[]
  statusUpdates: ContinuityUpdate[]
  deactivatedAt?: string
  afterActionReviewDueOn?: ISODate
}

export interface ContinuityDecision {
  id: ID
  decidedAt: string
  decidedBy: string
  decision: string
  rationale: string
  risksAccepted: string[]
  reviewAt?: string
}

export interface ContinuityUpdate {
  id: ID
  recordedAt: string
  recordedBy: string
  audience: 'internal' | 'partners' | 'public'
  summary: string
  nextUpdateAt?: string
}

export interface ComplaintCase {
  id: ID
  reference: string
  receivedAt: string
  receivedBy: string
  channel: 'in-person' | 'phone' | 'email' | 'web' | 'partner-referral'
  category: ComplaintCategory
  severity: 'low' | 'moderate' | 'high' | 'critical'
  householdId?: ID
  anonymous: boolean
  language: string
  interpreterNeeded: boolean
  communicationPreference?: 'email' | 'sms' | 'letter' | 'phone' | 'in-person' | 'none'
  summary: string
  immediateSafetyConcern: boolean
  privacyConcern: boolean
  desiredResolution: string
  status: 'new' | 'acknowledged' | 'investigating' | 'awaiting-response' | 'resolved' | 'closed'
  assignedTo?: string
  acknowledgmentDueAt: string
  resolutionDueAt: string
  consentToContact: boolean
  contactAlias?: string
  findings: ComplaintFinding[]
  actions: ComplaintAction[]
  resolutionSummary?: string
  closedAt?: string
}

export interface ComplaintFinding {
  id: ID
  recordedAt: string
  recordedBy: string
  finding: string
  evidenceReferences: string[]
  substantiated: boolean | null
  confidential: boolean
}

export interface ComplaintAction {
  id: ID
  title: string
  owner: string
  dueOn: ISODate
  status: 'planned' | 'in-progress' | 'completed' | 'cancelled'
  completedOn?: ISODate
  effectivenessReviewOn?: ISODate
  effectivenessResult?: string
}

export interface NutrientProfile {
  itemId: ID
  servingGrams: number
  calories: number
  proteinGrams: number
  fiberGrams: number
  sodiumMilligrams: number
  addedSugarGrams: number
  saturatedFatGrams: number
  fruitVegetableServings: number
  wholeGrain: boolean
  source: 'label' | 'reference-estimate' | 'recipe-estimate'
  reviewedOn: ISODate
}

export interface HouseholdFoodProfile {
  householdId: ID
  allergens: string[]
  excludedIngredients: string[]
  dietaryPatterns: Array<'vegetarian' | 'vegan' | 'halal' | 'kosher' | 'gluten-free' | 'low-sodium' | 'diabetes-aware' | 'texture-modified'>
  culturalPreferences: string[]
  cookingEquipment: string[]
  refrigerationAvailable: boolean
  preparationTimeLimitMinutes?: number
  memberAgeBands: Array<'infant' | 'child' | 'adult' | 'senior'>
  preferredLanguages: string[]
  reviewedOn: ISODate
}

export interface NutritionPolicy {
  id: ID
  name: string
  maximumSodiumMilligramsPerPerson?: number
  minimumProteinGramsPerPerson?: number
  minimumFiberGramsPerPerson?: number
  minimumFruitVegetableServingsPerPerson?: number
  maximumAddedSugarGramsPerPerson?: number
  prohibitedAllergenCrossContact: boolean
  substitutionsRequireConsent: boolean
  active: boolean
}

export interface NutritionCandidate {
  lot: InventoryLot
  item: FoodItem
  profile?: NutrientProfile
  quantity: number
}

export interface NutritionMatch {
  itemId: ID
  lotId: ID
  quantity: number
  score: number
  safe: boolean
  reasons: string[]
  cautions: string[]
  expiresOn: ISODate
}

export interface NutritionBasketSummary {
  calories: number
  proteinGrams: number
  fiberGrams: number
  sodiumMilligrams: number
  addedSugarGrams: number
  fruitVegetableServings: number
  allergenConflicts: string[]
  unmetTargets: string[]
  score: number
}

export interface ServiceTranslation {
  id: ID
  key: string
  language: string
  text: string
  status: 'draft' | 'reviewed' | 'approved' | 'retired'
  reviewedBy?: string
  reviewedAt?: string
  readingLevel?: string
  notes: string
}

export interface AccessibilityReview {
  id: ID
  page: string
  reviewedOn: ISODate
  reviewer: string
  keyboardComplete: boolean
  screenReaderComplete: boolean
  zoomComplete: boolean
  reducedMotionComplete: boolean
  colorIndependent: boolean
  languageComplete: boolean
  findings: AccessibilityFinding[]
}

export interface AccessibilityFinding {
  id: ID
  criterion: string
  severity: 'minor' | 'moderate' | 'serious' | 'critical'
  description: string
  remediation: string
  owner: string
  dueOn: ISODate
  status: 'open' | 'in-progress' | 'verified' | 'accepted-risk'
}

export function validateFacility(facility: Facility): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!facility.name.trim()) issues.push({ field: 'name', message: 'Facility name is required.' })
  if (!/^[A-Z0-9-]{2,12}$/.test(facility.siteCode)) issues.push({ field: 'siteCode', message: 'Site code must use 2–12 uppercase letters, numbers, or hyphens.' })
  if (facility.maximumOccupancy < 1) issues.push({ field: 'maximumOccupancy', message: 'Maximum occupancy must be positive.' })
  if (facility.squareFeet < 1) issues.push({ field: 'squareFeet', message: 'Facility area must be positive.' })
  if (!facility.storageZones.length) issues.push({ field: 'storageZones', message: 'Facility requires at least one storage zone.' })
  const priorities = facility.emergencyContacts.map((contact) => contact.priority)
  if (new Set(priorities).size !== priorities.length) issues.push({ field: 'emergencyContacts', message: 'Emergency contact priorities must be unique.' })
  return issues
}

export function validateAsset(asset: EquipmentAsset, facilities: Facility[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!facilities.some((facility) => facility.id === asset.facilityId && facility.active)) issues.push({ field: 'facilityId', message: 'Asset requires an active facility.' })
  if (!asset.assetTag.trim()) issues.push({ field: 'assetTag', message: 'Asset tag is required.' })
  if (!asset.name.trim()) issues.push({ field: 'name', message: 'Asset name is required.' })
  if (asset.serviceIntervalDays < 1) issues.push({ field: 'serviceIntervalDays', message: 'Service interval must be positive.' })
  if (asset.lastServicedOn && asset.nextServiceOn < asset.lastServicedOn) issues.push({ field: 'nextServiceOn', message: 'Next service cannot precede last service.' })
  if (asset.status === 'retired' && asset.criticality === 'life-safety') issues.push({ field: 'status', message: 'Life-safety asset replacement must be documented before retirement.' })
  return issues
}

export function maintenanceDue(assets: EquipmentAsset[], asOf: ISODate): Array<{ asset: EquipmentAsset; days: number; overdue: boolean }> {
  const asOfTime = new Date(`${asOf}T12:00:00Z`).getTime()
  return assets.filter((asset) => asset.status !== 'retired').map((asset) => {
    const dueTime = new Date(`${asset.nextServiceOn}T12:00:00Z`).getTime()
    const days = Math.ceil((dueTime - asOfTime) / 86400000)
    return { asset, days, overdue: days < 0 }
  }).filter((entry) => entry.days <= 30).sort((left, right) => left.days - right.days)
}

export function triageWorkOrder(order: MaintenanceWorkOrder, asset?: EquipmentAsset): MaintenanceWorkOrder {
  let priority = order.priority
  if (order.affectsFoodSafety || asset?.criticality === 'life-safety') priority = 'emergency'
  else if (order.affectsPublicAccess || asset?.criticality === 'high') priority = priority === 'routine' ? 'priority' : priority
  const dueHours = priority === 'emergency' ? 2 : priority === 'urgent' ? 8 : priority === 'priority' ? 48 : 168
  const due = new Date(new Date(order.reportedAt).getTime() + dueHours * 3600000).toISOString()
  return { ...order, priority, status: order.status === 'new' ? 'triaged' : order.status, dueAt: order.dueAt ?? due }
}

export function validateWorkOrderCompletion(order: MaintenanceWorkOrder): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (order.status === 'completed' && !order.completedAt) issues.push({ field: 'completedAt', message: 'Completed work order requires completion time.' })
  if (order.status === 'completed' && order.resolution.trim().length < 10) issues.push({ field: 'resolution', message: 'Completed work order requires a useful resolution.' })
  if (order.actualCost !== undefined && order.actualCost < 0) issues.push({ field: 'actualCost', message: 'Actual cost cannot be negative.' })
  if (order.lockoutTagoutRequired && order.status === 'completed' && !order.resolution.toLocaleLowerCase().includes('lockout')) issues.push({ field: 'resolution', message: 'Resolution must document lockout/tagout clearance.' })
  return issues
}

export function utilityTrend(readings: UtilityReading[], facilityId: ID, utility: UtilityReading['utility']): {
  periods: number
  totalQuantity: number
  totalCost: number
  averageUnitCost: number
  latestChangePercent: number | null
} {
  const selected = readings.filter((reading) => reading.facilityId === facilityId && reading.utility === utility).sort((left, right) => left.periodEndsOn.localeCompare(right.periodEndsOn))
  const totalQuantity = selected.reduce((sum, reading) => sum + reading.quantity, 0)
  const totalCost = selected.reduce((sum, reading) => sum + reading.cost, 0)
  const previous = selected.at(-2)
  const latest = selected.at(-1)
  const latestChangePercent = previous && latest && previous.quantity > 0 ? Number(((latest.quantity - previous.quantity) / previous.quantity * 100).toFixed(1)) : null
  return { periods: selected.length, totalQuantity: Number(totalQuantity.toFixed(2)), totalCost: Number(totalCost.toFixed(2)), averageUnitCost: totalQuantity ? Number((totalCost / totalQuantity).toFixed(4)) : 0, latestChangePercent }
}

export function validateContinuityPlan(plan: ContinuityPlan, facilities: Facility[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!facilities.some((facility) => facility.id === plan.facilityId && facility.active)) issues.push({ field: 'facilityId', message: 'Plan requires an active facility.' })
  if (!plan.name.trim()) issues.push({ field: 'name', message: 'Plan name is required.' })
  if (plan.recoveryTimeObjectiveHours <= 0) issues.push({ field: 'recoveryTimeObjectiveHours', message: 'Recovery time objective must be positive.' })
  if (plan.minimumServiceCapacityPercent < 0 || plan.minimumServiceCapacityPercent > 100) issues.push({ field: 'minimumServiceCapacityPercent', message: 'Minimum service capacity must be between 0 and 100.' })
  if (!plan.criticalFunctions.length) issues.push({ field: 'criticalFunctions', message: 'Plan requires at least one critical function.' })
  if (!plan.activationCriteria.length) issues.push({ field: 'activationCriteria', message: 'Plan requires activation criteria.' })
  for (const criticalFunction of plan.criticalFunctions) {
    if (criticalFunction.maximumTolerableDowntimeHours <= 0) issues.push({ field: criticalFunction.id, message: 'Critical function downtime must be positive.' })
    if (!criticalFunction.alternateProcedure.trim()) issues.push({ field: criticalFunction.id, message: 'Critical function requires an alternate procedure.' })
    if (!criticalFunction.recoverySteps.length) issues.push({ field: criticalFunction.id, message: 'Critical function requires recovery steps.' })
  }
  if (plan.status === 'approved' && (!plan.approvedOn || !plan.approvedBy)) issues.push({ field: 'status', message: 'Approved plan requires approver and date.' })
  return issues
}

export function activationReadiness(plan: ContinuityPlan, facilities: Facility[], asOf: ISODate): {
  ready: boolean
  score: number
  blockers: string[]
  warnings: string[]
} {
  const blockers = validateContinuityPlan(plan, facilities).map((issue) => issue.message)
  const warnings: string[] = []
  if (plan.reviewDueOn < asOf) warnings.push('Continuity plan review is overdue.')
  for (const dependency of plan.dependencies) {
    if (dependency.criticality === 'required' && !dependency.alternate.trim()) blockers.push(`${dependency.name} has no alternate.`)
    if (dependency.testDueOn && dependency.testDueOn < asOf) warnings.push(`${dependency.name} alternate test is overdue.`)
  }
  const deductions = blockers.length * 25 + warnings.length * 5
  return { ready: blockers.length === 0, score: Math.max(0, 100 - deductions), blockers, warnings }
}

export function validateActivation(activation: ContinuityActivation, plan: ContinuityPlan): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (activation.planId !== plan.id) issues.push({ field: 'planId', message: 'Activation does not match the selected plan.' })
  if (!activation.incidentSummary.trim()) issues.push({ field: 'incidentSummary', message: 'Activation requires an incident summary.' })
  if (!activation.affectedFunctions.length) issues.push({ field: 'affectedFunctions', message: 'Select at least one affected function.' })
  if (activation.affectedFunctions.some((id) => !plan.criticalFunctions.some((criticalFunction) => criticalFunction.id === id))) issues.push({ field: 'affectedFunctions', message: 'Activation references an unknown critical function.' })
  if (activation.estimatedDurationHours <= 0) issues.push({ field: 'estimatedDurationHours', message: 'Estimated duration must be positive.' })
  if (activation.level === 'recovery' && !activation.afterActionReviewDueOn) issues.push({ field: 'afterActionReviewDueOn', message: 'Recovery requires an after-action review date.' })
  return issues
}

export function validateComplaint(complaint: ComplaintCase): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!/^CMP-\d{4,}$/.test(complaint.reference)) issues.push({ field: 'reference', message: 'Complaint reference must use CMP- followed by at least four digits.' })
  if (complaint.summary.trim().length < 15) issues.push({ field: 'summary', message: 'Complaint summary must contain enough detail for triage.' })
  if (!complaint.desiredResolution.trim()) issues.push({ field: 'desiredResolution', message: 'Record the desired resolution.' })
  if (!complaint.anonymous && complaint.consentToContact && !complaint.contactAlias?.trim()) issues.push({ field: 'contactAlias', message: 'Contact alias is required when follow-up consent is recorded.' })
  if (complaint.status === 'closed' && (!complaint.closedAt || !complaint.resolutionSummary?.trim())) issues.push({ field: 'status', message: 'Closed complaint requires closure time and resolution summary.' })
  if (complaint.findings.some((finding) => !finding.finding.trim())) issues.push({ field: 'findings', message: 'Findings cannot be blank.' })
  return issues
}

export function complaintSla(complaint: ComplaintCase, now = new Date()): {
  acknowledgment: 'on-track' | 'due' | 'overdue' | 'complete'
  resolution: 'on-track' | 'due' | 'overdue' | 'complete'
  acknowledgmentHours: number
  resolutionHours: number
} {
  const hours = (value: string) => Math.ceil((new Date(value).getTime() - now.getTime()) / 3600000)
  const acknowledgmentHours = hours(complaint.acknowledgmentDueAt)
  const resolutionHours = hours(complaint.resolutionDueAt)
  const acknowledgment = complaint.status !== 'new' ? 'complete' : acknowledgmentHours < 0 ? 'overdue' : acknowledgmentHours <= 4 ? 'due' : 'on-track'
  const resolution = ['resolved', 'closed'].includes(complaint.status) ? 'complete' : resolutionHours < 0 ? 'overdue' : resolutionHours <= 24 ? 'due' : 'on-track'
  return { acknowledgment, resolution, acknowledgmentHours, resolutionHours }
}

export function complaintEscalations(complaint: ComplaintCase): string[] {
  const escalations: string[] = []
  if (complaint.severity === 'critical' || complaint.immediateSafetyConcern) escalations.push('Notify the on-duty safety lead immediately.')
  if (complaint.privacyConcern || complaint.category === 'privacy') escalations.push('Restrict case access and notify the privacy lead.')
  if (complaint.category === 'staff-conduct') escalations.push('Assign an investigator outside the subject’s reporting line.')
  if (complaint.category === 'accessibility') escalations.push('Offer an accessible communication channel and accommodation.')
  if (complaint.interpreterNeeded) escalations.push(`Arrange a qualified ${complaint.language} interpreter.`)
  if (!complaint.consentToContact) escalations.push('Do not initiate complainant contact; document resolution internally.')
  return escalations
}

function allergenConflict(item: FoodItem, profile: HouseholdFoodProfile): string[] {
  const excluded = new Set([...profile.allergens, ...profile.excludedIngredients].map((value) => value.toLocaleLowerCase()))
  return item.allergens.filter((allergen) => excluded.has(allergen.toLocaleLowerCase()))
}

function equipmentCompatible(item: FoodItem, profile: HouseholdFoodProfile): string[] {
  const cautions: string[] = []
  if (item.storage !== 'ambient' && !profile.refrigerationAvailable) cautions.push('Household does not report reliable cold storage.')
  if (profile.preparationTimeLimitMinutes !== undefined && profile.preparationTimeLimitMinutes <= 15 && item.category === 'grains') cautions.push('Confirm item can be prepared within the household time limit.')
  if (!profile.cookingEquipment.length && ['protein', 'grains'].includes(item.category)) cautions.push('Confirm item is ready-to-eat or does not require missing equipment.')
  return cautions
}

export function scoreNutritionCandidate(candidate: NutritionCandidate, household: HouseholdFoodProfile): NutritionMatch {
  const conflicts = allergenConflict(candidate.item, household)
  const cautions = equipmentCompatible(candidate.item, household)
  const reasons: string[] = []
  let score = 50
  if (candidate.item.category === 'produce') { score += 20; reasons.push('Adds fruit or vegetable variety.') }
  if (candidate.item.category === 'protein') { score += 15; reasons.push('Contributes protein.') }
  if (candidate.item.category === 'grains' && candidate.profile?.wholeGrain) { score += 10; reasons.push('Whole-grain option.') }
  if ((candidate.profile?.fiberGrams ?? 0) >= 3) { score += 8; reasons.push('Meaningful fiber per serving.') }
  if ((candidate.profile?.sodiumMilligrams ?? 0) > 600 && household.dietaryPatterns.includes('low-sodium')) { score -= 25; cautions.push('High sodium for a low-sodium preference.') }
  if ((candidate.profile?.addedSugarGrams ?? 0) > 12 && household.dietaryPatterns.includes('diabetes-aware')) { score -= 15; cautions.push('High added sugar for a diabetes-aware preference.') }
  if (conflicts.length) { score = 0; reasons.push(`Blocked allergen conflict: ${conflicts.join(', ')}.`) }
  if (candidate.lot.status !== 'available' || candidate.quantity <= 0) { score = 0; reasons.push('Lot is not available for allocation.') }
  return { itemId: candidate.item.id, lotId: candidate.lot.id, quantity: candidate.quantity, score: Math.max(0, Math.min(100, score - cautions.length * 3)), safe: conflicts.length === 0 && candidate.lot.status === 'available' && candidate.quantity > 0, reasons, cautions, expiresOn: candidate.lot.expiresOn }
}

export function rankNutritionCandidates(candidates: NutritionCandidate[], household: HouseholdFoodProfile): NutritionMatch[] {
  return candidates.map((candidate) => scoreNutritionCandidate(candidate, household)).sort((left, right) => {
    if (left.safe !== right.safe) return left.safe ? -1 : 1
    if (left.score !== right.score) return right.score - left.score
    return left.expiresOn.localeCompare(right.expiresOn)
  })
}

export function summarizeNutritionBasket(
  candidates: NutritionCandidate[],
  household: HouseholdFoodProfile,
  policy: NutritionPolicy,
  people: number,
): NutritionBasketSummary {
  const selected = candidates.filter((candidate) => candidate.quantity > 0)
  const totals = selected.reduce((summary, candidate) => {
    const multiplier = candidate.quantity
    summary.calories += (candidate.profile?.calories ?? 0) * multiplier
    summary.proteinGrams += (candidate.profile?.proteinGrams ?? 0) * multiplier
    summary.fiberGrams += (candidate.profile?.fiberGrams ?? 0) * multiplier
    summary.sodiumMilligrams += (candidate.profile?.sodiumMilligrams ?? 0) * multiplier
    summary.addedSugarGrams += (candidate.profile?.addedSugarGrams ?? 0) * multiplier
    summary.fruitVegetableServings += (candidate.profile?.fruitVegetableServings ?? 0) * multiplier
    summary.allergenConflicts.push(...allergenConflict(candidate.item, household))
    return summary
  }, { calories: 0, proteinGrams: 0, fiberGrams: 0, sodiumMilligrams: 0, addedSugarGrams: 0, fruitVegetableServings: 0, allergenConflicts: [] as string[] })
  const divisor = Math.max(1, people)
  const unmetTargets: string[] = []
  if (policy.minimumProteinGramsPerPerson !== undefined && totals.proteinGrams / divisor < policy.minimumProteinGramsPerPerson) unmetTargets.push('Protein target is not met.')
  if (policy.minimumFiberGramsPerPerson !== undefined && totals.fiberGrams / divisor < policy.minimumFiberGramsPerPerson) unmetTargets.push('Fiber target is not met.')
  if (policy.minimumFruitVegetableServingsPerPerson !== undefined && totals.fruitVegetableServings / divisor < policy.minimumFruitVegetableServingsPerPerson) unmetTargets.push('Fruit and vegetable target is not met.')
  if (policy.maximumSodiumMilligramsPerPerson !== undefined && totals.sodiumMilligrams / divisor > policy.maximumSodiumMilligramsPerPerson) unmetTargets.push('Sodium guideline is exceeded.')
  if (policy.maximumAddedSugarGramsPerPerson !== undefined && totals.addedSugarGrams / divisor > policy.maximumAddedSugarGramsPerPerson) unmetTargets.push('Added sugar guideline is exceeded.')
  const conflicts = [...new Set(totals.allergenConflicts)]
  const score = Math.max(0, 100 - unmetTargets.length * 15 - conflicts.length * 40)
  return { ...totals, allergenConflicts: conflicts, unmetTargets, score }
}

export function householdNutritionProfile(household: Household, reviewedOn: ISODate): HouseholdFoodProfile {
  const dietary = household.members.flatMap((member) => member.dietaryNeeds.map((need) => need.toLocaleLowerCase()))
  const knownPatterns: HouseholdFoodProfile['dietaryPatterns'] = []
  for (const pattern of ['vegetarian', 'vegan', 'halal', 'kosher', 'gluten-free', 'low-sodium', 'diabetes-aware', 'texture-modified'] as const) {
    if (dietary.includes(pattern)) knownPatterns.push(pattern)
  }
  const allergens = dietary.filter((need) => need.startsWith('allergy:')).map((need) => need.replace('allergy:', '').trim())
  return {
    householdId: household.id,
    allergens,
    excludedIngredients: [],
    dietaryPatterns: knownPatterns,
    culturalPreferences: [],
    cookingEquipment: ['stovetop'],
    refrigerationAvailable: true,
    memberAgeBands: household.members.map((member) => member.ageBand === 'child' ? 'child' : member.ageBand),
    preferredLanguages: ['English'],
    reviewedOn,
  }
}

export function validateTranslation(translation: ServiceTranslation, source?: ServiceTranslation): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!/^[a-z][a-z0-9_.-]+$/.test(translation.key)) issues.push({ field: 'key', message: 'Translation key format is invalid.' })
  if (!translation.language.trim()) issues.push({ field: 'language', message: 'Language is required.' })
  if (!translation.text.trim()) issues.push({ field: 'text', message: 'Translated text is required.' })
  if (translation.status === 'approved' && (!translation.reviewedAt || !translation.reviewedBy)) issues.push({ field: 'status', message: 'Approved translation requires reviewer and date.' })
  if (source && source.key !== translation.key) issues.push({ field: 'key', message: 'Translation does not match source key.' })
  if (source) {
    const variables = (text: string) => [...text.matchAll(/\{\{([a-z0-9_]+)\}\}/g)].map((match) => match[1]).sort()
    if (JSON.stringify(variables(source.text)) !== JSON.stringify(variables(translation.text))) issues.push({ field: 'text', message: 'Translation variables do not match the source.' })
  }
  return issues
}

export function accessibilityScore(review: AccessibilityReview): { score: number; status: 'passing' | 'needs-work' | 'blocked'; openFindings: number } {
  const checks = [review.keyboardComplete, review.screenReaderComplete, review.zoomComplete, review.reducedMotionComplete, review.colorIndependent, review.languageComplete]
  const open = review.findings.filter((finding) => !['verified', 'accepted-risk'].includes(finding.status))
  const critical = open.some((finding) => finding.severity === 'critical')
  const serious = open.filter((finding) => finding.severity === 'serious').length
  const score = Math.max(0, Math.round(checks.filter(Boolean).length / checks.length * 100) - serious * 10 - (critical ? 30 : 0))
  return { score, status: critical ? 'blocked' : score >= 90 ? 'passing' : 'needs-work', openFindings: open.length }
}
