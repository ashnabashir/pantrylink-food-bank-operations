import type { ID, ISODate, InventoryCategory, StorageZone, ValidationIssue } from './types'

export type RecallSeverity = 'advisory' | 'class-iii' | 'class-ii' | 'class-i'
export type RecallState = 'draft' | 'active' | 'closed'
export type DisposalReason = 'expired' | 'spoiled' | 'damaged' | 'recalled' | 'temperature-excursion' | 'other'
export type TemperatureDisposition = 'accepted' | 'quarantine' | 'rejected'
export type IntakeDocumentKind = 'identity' | 'address' | 'income' | 'program-enrollment' | 'self-attestation'
export type VerificationState = 'not-requested' | 'requested' | 'verified' | 'rejected' | 'expired'
export type ProgramCode = 'tefap' | 'csfp' | 'local-emergency' | 'general-pantry'
export type DistributionMode = 'appointment' | 'walk-in' | 'mobile' | 'delivery'
export type SubstitutionReason = 'allergen' | 'dietary' | 'out-of-stock' | 'preference' | 'damaged'
export type TrainingState = 'not-started' | 'in-progress' | 'completed' | 'expired' | 'waived'
export type AuditRisk = 'routine' | 'sensitive' | 'financial' | 'safety-critical'

export interface RecallNotice {
  id: ID
  title: string
  source: string
  reference: string
  severity: RecallSeverity
  state: RecallState
  openedAt: string
  closedAt?: string
  itemIds: ID[]
  lotIds: ID[]
  supplierLotCodes: string[]
  reason: string
  instructions: string
  createdBy: string
}

export interface RecallImpact {
  noticeId: ID
  affectedLotIds: ID[]
  onHandQuantity: number
  distributedQuantity: number
  affectedDistributionIds: ID[]
  affectedHouseholdIds: ID[]
  unresolvedLotIds: ID[]
}

export interface DisposalRecord {
  id: ID
  lotId: ID
  quantity: number
  reason: DisposalReason
  recordedOn: ISODate
  method: 'landfill' | 'compost' | 'rendering' | 'return-to-donor' | 'other'
  witnessedBy?: string
  notes: string
}

export interface TemperatureReading {
  id: ID
  lotId?: ID
  donationId?: ID
  measuredAt: string
  celsius: number
  acceptableMinimum: number
  acceptableMaximum: number
  disposition: TemperatureDisposition
  deviceAlias: string
  recordedBy: string
  notes: string
}

export interface StockAdjustment {
  id: ID
  lotId: ID
  quantityDelta: number
  reason: 'cycle-count' | 'damage' | 'disposal' | 'return' | 'correction' | 'transfer'
  occurredAt: string
  actor: string
  notes: string
}

export interface StorageLocation {
  id: ID
  name: string
  zone: StorageZone
  capacity: number
  active: boolean
  temperatureMinimum?: number
  temperatureMaximum?: number
}

export interface ItemPolicy {
  itemId: ID
  minimumShelfLifeDays: number
  maximumDistributionQuantity?: number
  requiredStorage: StorageZone
  category: InventoryCategory
  allowedTemperatureExcursionMinutes?: number
}

export interface EligibilityProgram {
  code: ProgramCode
  name: string
  active: boolean
  certificationDays: number
  visitIntervalDays: number
  incomeLimitByHouseholdSize: Record<number, number>
  categoricalPrograms: string[]
  requiresAddress: boolean
  allowsSelfAttestation: boolean
}

export interface ProgramEnrollment {
  id: ID
  householdId: ID
  programCode: ProgramCode
  status: 'pending' | 'active' | 'expired' | 'denied' | 'withdrawn'
  appliedOn: ISODate
  certifiedOn?: ISODate
  expiresOn?: ISODate
  basis: 'income' | 'categorical' | 'emergency' | 'manual-override'
  basisReference?: string
  verifiedBy?: string
  denialReason?: string
}

export interface IntakeDocument {
  id: ID
  householdId: ID
  kind: IntakeDocumentKind
  state: VerificationState
  requestedOn?: ISODate
  receivedOn?: ISODate
  verifiedOn?: ISODate
  reviewedOn?: ISODate
  reviewedBy?: string
  expiresOn?: ISODate
  verifierAlias?: string
  reference?: string
  rejectionReason?: string
  metadataOnly: boolean
  notes: string
}

export interface ConsentRecord {
  id: ID
  householdId: ID
  channel: 'sms' | 'email' | 'phone' | 'data-sharing' | 'photo'
  granted: boolean
  capturedAt: string
  withdrawnAt?: string
  policyVersion: string
  capturedBy: string
}

export interface PrivacyPreference {
  householdId: ID
  preferredLanguage: string
  safeContactChannels: Array<'sms' | 'email' | 'phone' | 'mail'>
  unsafeContactTimes: string[]
  suppressVoicemail: boolean
  suppressHouseholdName: boolean
}

export interface HouseholdIntakeDraft {
  caseNumber: string
  displayName: string
  householdSize: number
  neighborhood: string
  monthlyIncome: number
  categoricalPrograms: string[]
  requestedPrograms: ProgramCode[]
  preferredLanguage: string
  dietaryNeeds: string[]
  consentChannels: ConsentRecord['channel'][]
}

export interface EligibilityDecision {
  programCode: ProgramCode
  eligible: boolean
  basis?: ProgramEnrollment['basis']
  incomeLimit: number
  reportedIncome: number
  certificationDays: number
  expiresOn?: ISODate
  reasons: string[]
  requiredDocuments: IntakeDocumentKind[]
  issues: ValidationIssue[]
}

export interface DistributionRequestLine {
  id: ID
  itemId?: ID
  category?: InventoryCategory
  requestedQuantity: number
  minimumQuantity: number
  allowSubstitution: boolean
  excludedAllergens: string[]
  excludedItemIds: ID[]
  priority: number
}

export interface DistributionPlanRequest {
  householdId: ID
  appointmentId?: ID
  mode: DistributionMode
  serviceDate: ISODate
  programCodes: ProgramCode[]
  lines: DistributionRequestLine[]
  requestedBy: string
}

export interface PlannedAllocation {
  requestLineId: ID
  itemId: ID
  lotId: ID
  quantity: number
  expiresOn: ISODate
  substitutedForItemId?: ID
  substitutionReason?: SubstitutionReason
}

export interface DistributionPlan {
  id: ID
  request: DistributionPlanRequest
  allocations: PlannedAllocation[]
  unfilledLines: Array<{ requestLineId: ID; quantity: number; reason: string }>
  warnings: string[]
  status: 'draft' | 'ready' | 'blocked' | 'committed' | 'cancelled'
  totalQuantity: number
  createdAt: string
}

export interface SubstitutionRule {
  id: ID
  sourceItemId?: ID
  sourceCategory?: InventoryCategory
  replacementItemIds: ID[]
  priority: number
  active: boolean
  reason: string
}

export interface CapacityWindow {
  startsAt: string
  endsAt: string
  serviceMode: DistributionMode
  stations: number
  appointmentsPerStation: number
  reservedWalkInSlots: number
}

export interface CapacityDecision {
  allowed: boolean
  totalCapacity: number
  appointmentCapacity: number
  walkInCapacity: number
  bookedAppointments: number
  bookedWalkIns: number
  remaining: number
  reasons: string[]
}

export interface TrainingCourse {
  id: ID
  title: string
  description: string
  validityDays?: number
  requiredForSkills: string[]
  active: boolean
}

export interface TrainingRecord {
  id: ID
  volunteerId: ID
  courseId: ID
  state: TrainingState
  startedOn?: ISODate
  completedOn?: ISODate
  expiresOn?: ISODate
  verifiedBy?: string
  notes: string
}

export interface ShiftRequirement {
  skill: string
  minimumPeople: number
  trainingCourseIds: ID[]
}

export interface ShiftAssignmentDecision {
  allowed: boolean
  volunteerId: ID
  shiftId: ID
  missingSkills: string[]
  missingTraining: ID[]
  conflicts: ID[]
  capacityRemaining: number
  reasons: string[]
}

export interface ImportColumn {
  source: string
  target: string
  required: boolean
  transform?: 'trim' | 'lowercase' | 'uppercase' | 'number' | 'date' | 'boolean'
}

export interface ImportRowResult<T> {
  rowNumber: number
  accepted: boolean
  value?: T
  issues: ValidationIssue[]
  raw: Record<string, string>
}

export interface ImportResult<T> {
  fileName: string
  rows: ImportRowResult<T>[]
  accepted: T[]
  rejectedCount: number
  warnings: string[]
}

export interface ExportManifest {
  exportedAt: string
  schemaVersion: number
  recordCounts: Record<string, number>
  filters: Record<string, string>
  privacyMode: 'aggregate' | 'deidentified' | 'operational'
  digest?: string
}

export interface DetailedAuditEvent {
  id: ID
  correlationId: ID
  occurredAt: string
  actor: string
  actorRole: string
  action: string
  entityType: string
  entityId: ID
  risk: AuditRisk
  before?: Record<string, unknown>
  after?: Record<string, unknown>
  reason?: string
  ipClassification: 'local' | 'private-network' | 'public' | 'unknown'
}
