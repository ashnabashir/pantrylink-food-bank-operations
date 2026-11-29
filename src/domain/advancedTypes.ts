import type { ID, ISODate, ValidationIssue } from './types'

export interface HouseholdGoal {
  id: ID
  householdId: ID
  category: 'food-access' | 'benefits' | 'housing' | 'employment' | 'healthcare' | 'transportation' | 'other'
  title: string
  description: string
  status: 'planned' | 'active' | 'paused' | 'achieved' | 'closed'
  openedOn: ISODate
  targetOn?: ISODate
  closedOn?: ISODate
  ownerAlias: string
  progressPercent: number
  nextStep: string
}

export interface ReferralPartner {
  id: ID
  name: string
  serviceCategories: HouseholdGoal['category'][]
  serviceArea: string
  languages: string[]
  phone: string
  email: string
  active: boolean
  eligibilitySummary: string
}

export interface HouseholdReferral {
  id: ID
  householdId: ID
  partnerId: ID
  goalId?: ID
  referredOn: ISODate
  status: 'draft' | 'sent' | 'accepted' | 'declined' | 'completed' | 'unable-to-contact'
  consentRecordId: ID
  urgency: 'routine' | 'priority' | 'urgent'
  serviceRequested: string
  followUpOn?: ISODate
  outcome: string
}

export interface DietaryProfile {
  householdId: ID
  allergens: string[]
  medicalDietLabels: string[]
  culturalPreferences: string[]
  excludedFoods: string[]
  preparationLimitations: string[]
  kitchenEquipment: string[]
  lastReviewedOn: ISODate
}

export interface AccessibilityProfile {
  householdId: ID
  mobility: string[]
  communication: string[]
  sensory: string[]
  literacySupport: string[]
  pickupAccommodations: string[]
  serviceAnimal: boolean
  lastReviewedOn: ISODate
}

export interface RetentionPolicy {
  id: ID
  recordType: 'household' | 'case-note' | 'document-metadata' | 'consent' | 'distribution' | 'communication'
  retentionDays: number
  legalHold: boolean
  anonymizeAfterExpiry: boolean
  active: boolean
}

export interface DuplicateHouseholdCandidate {
  leftHouseholdId: ID
  rightHouseholdId: ID
  score: number
  reasons: string[]
  status: 'pending' | 'not-duplicate' | 'confirmed' | 'merged'
}

export interface Vehicle {
  id: ID
  name: string
  vehicleType: 'van' | 'box-truck' | 'refrigerated-truck' | 'trailer'
  plateAlias: string
  maximumWeight: number
  ambientCapacity: number
  refrigeratedCapacity: number
  frozenCapacity: number
  active: boolean
  inspectionDueOn: ISODate
  mileage: number
}

export interface MobileRoute {
  id: ID
  name: string
  serviceDate: ISODate
  vehicleId: ID
  driverVolunteerId?: ID
  status: 'draft' | 'loading' | 'dispatched' | 'completed' | 'cancelled'
  startsAt: string
  expectedReturnAt: string
  actualReturnAt?: string
  startMileage?: number
  endMileage?: number
  notes: string
}

export interface MobileStop {
  id: ID
  routeId: ID
  sequence: number
  name: string
  addressAlias: string
  latitude?: number
  longitude?: number
  appointmentCapacity: number
  walkInCapacity: number
  serviceStartsAt: string
  serviceEndsAt: string
  partnerAgencyId?: ID
  status: 'planned' | 'arrived' | 'serving' | 'departed' | 'skipped'
  householdsServed: number
  peopleServed: number
}

export interface RouteManifestLine {
  id: ID
  routeId: ID
  lotId: ID
  itemId: ID
  quantityLoaded: number
  quantityDistributed: number
  quantityReturned: number
  storageZone: 'ambient' | 'refrigerated' | 'frozen'
  sealNumber?: string
}

export interface ChainOfCustodyReading {
  id: ID
  routeId: ID
  stopId?: ID
  zone: 'refrigerated' | 'frozen'
  celsius: number
  recordedAt: string
  recordedBy: string
  withinRange: boolean
  correctiveAction?: string
}

export interface ProofOfDelivery {
  id: ID
  routeId: ID
  stopId: ID
  recordedAt: string
  recipientRole: string
  signatureAlias: string
  manifestLineCount: number
  exceptions: string[]
  notes: string
}

export interface Grant {
  id: ID
  name: string
  funder: string
  reference: string
  startsOn: ISODate
  endsOn: ISODate
  awardAmount: number
  restricted: boolean
  allowedCategories: ExpenseCategory[]
  programIds: ID[]
  status: 'prospect' | 'applied' | 'awarded' | 'active' | 'closed' | 'declined'
  reportingFrequency: 'monthly' | 'quarterly' | 'annual' | 'final-only'
}

export type ExpenseCategory = 'food' | 'transportation' | 'personnel' | 'facility' | 'equipment' | 'outreach' | 'technology' | 'other'

export interface ProgramBudget {
  id: ID
  programId: ID
  fiscalYear: number
  categoryBudgets: Record<ExpenseCategory, number>
  approvedBy: string
  approvedOn: ISODate
  revision: number
}

export interface Expense {
  id: ID
  occurredOn: ISODate
  vendorAlias: string
  description: string
  category: ExpenseCategory
  amount: number
  allocations: Array<{ grantId?: ID; programId: ID; amount: number }>
  receiptReference: string
  status: 'draft' | 'submitted' | 'approved' | 'rejected' | 'paid'
  submittedBy: string
  approvedBy?: string
}

export interface OutcomeCommitment {
  id: ID
  grantId: ID
  metric: string
  target: number
  actual: number
  periodStartsOn: ISODate
  periodEndsOn: ISODate
  narrative: string
}

export interface NotificationTemplate {
  id: ID
  name: string
  channel: 'email' | 'sms' | 'print'
  subject?: string
  body: string
  allowedVariables: string[]
  language: string
  active: boolean
  category: 'appointment' | 'recertification' | 'donor' | 'volunteer' | 'incident' | 'general'
}

export interface CommunicationCampaign {
  id: ID
  name: string
  templateId: ID
  audienceDefinition: AudienceFilter
  scheduledAt?: string
  status: 'draft' | 'scheduled' | 'sending' | 'completed' | 'cancelled'
  createdBy: string
}

export interface AudienceFilter {
  entity: 'household' | 'donor' | 'volunteer'
  activeOnly: boolean
  neighborhoods?: string[]
  languages?: string[]
  eligibilityStatuses?: string[]
  tags?: string[]
}

export interface DeliveryAttempt {
  id: ID
  campaignId: ID
  recipientId: ID
  channel: NotificationTemplate['channel']
  destinationMasked: string
  status: 'queued' | 'sent' | 'delivered' | 'failed' | 'suppressed'
  attemptedAt?: string
  failureReason?: string
}

export interface FormDefinition {
  id: ID
  name: string
  description: string
  version: number
  status: 'draft' | 'published' | 'retired'
  entityType: string
  fields: FormField[]
  createdAt: string
}

export interface FormField {
  id: ID
  key: string
  label: string
  type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'multiselect' | 'checkbox'
  required: boolean
  helpText: string
  options?: string[]
  minimum?: number
  maximum?: number
  pattern?: string
  sensitive: boolean
}

export interface FormResponse {
  id: ID
  formId: ID
  formVersion: number
  entityId: ID
  submittedAt: string
  submittedBy: string
  values: Record<string, unknown>
  issues: ValidationIssue[]
}

export interface ImportJob {
  id: ID
  fileName: string
  entityType: string
  status: 'mapping' | 'preview' | 'ready' | 'importing' | 'completed' | 'failed'
  createdAt: string
  mapping: Record<string, string>
  totalRows: number
  validRows: number
  invalidRows: number
  committedRows: number
}

export interface KpiDefinition {
  id: ID
  name: string
  description: string
  source: string
  aggregation: 'count' | 'sum' | 'average' | 'distinct-count' | 'percentage'
  field?: string
  numeratorFilter?: Record<string, string>
  denominatorFilter?: Record<string, string>
  unit: string
  privacyThreshold: number
}

export interface SavedReport {
  id: ID
  name: string
  kpiIds: ID[]
  filters: Record<string, string>
  groupBy: string[]
  owner: string
  shared: boolean
  schedule?: 'daily' | 'weekly' | 'monthly' | 'quarterly'
  lastRunAt?: string
}

export interface Role {
  id: ID
  name: string
  permissions: string[]
  description: string
  active: boolean
}

export interface UserAssignment {
  actorId: ID
  displayName: string
  roleIds: ID[]
  active: boolean
}

export interface ApprovalRequest {
  id: ID
  entityType: string
  entityId: ID
  action: string
  requestedBy: ID
  requestedAt: string
  status: 'pending' | 'approved' | 'rejected' | 'cancelled'
  decidedBy?: ID
  decidedAt?: string
  reason: string
}

export interface BackupEnvelope {
  format: 'pantrylink-backup'
  schemaVersion: number
  createdAt: string
  createdBy: string
  checksum: string
  payload: unknown
}
