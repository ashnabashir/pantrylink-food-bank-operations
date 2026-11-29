import type { ID, ISODate, ValidationIssue } from './types'

export type CommunicationChannel = 'email' | 'sms' | 'voice' | 'print'
export type DeliveryState = 'draft' | 'queued' | 'sent' | 'delivered' | 'failed' | 'suppressed' | 'cancelled'
export type ImportEntity = 'household' | 'donor' | 'volunteer' | 'inventory-item' | 'inventory-lot' | 'partner-agency'
export type DataType = 'text' | 'integer' | 'decimal' | 'boolean' | 'date' | 'datetime' | 'email' | 'phone' | 'enum'
export type ReportChart = 'table' | 'bar' | 'line' | 'donut' | 'scorecard'
export type AuditAction = 'create' | 'update' | 'delete' | 'restore' | 'approve' | 'reject' | 'export' | 'login'

export interface ContactPreference {
  id: ID
  subjectType: 'household' | 'donor' | 'volunteer'
  subjectId: ID
  channel: CommunicationChannel
  category: 'service' | 'reminder' | 'fundraising' | 'volunteer' | 'emergency'
  allowed: boolean
  language: string
  quietHoursStart?: string
  quietHoursEnd?: string
  verifiedAt?: string
  source: 'self-service' | 'staff' | 'import'
  updatedAt: string
  updatedBy: string
}

export interface MessageTemplateVersion {
  id: ID
  templateId: ID
  version: number
  channel: CommunicationChannel
  language: string
  subject?: string
  body: string
  variableKeys: string[]
  status: 'draft' | 'approved' | 'retired'
  createdAt: string
  createdBy: string
  approvedAt?: string
  approvedBy?: string
  changeSummary: string
}

export interface AudienceRule {
  id: ID
  field: string
  operator: 'equals' | 'not-equals' | 'contains' | 'in' | 'before' | 'after' | 'is-empty' | 'is-not-empty'
  value?: string
  values?: string[]
}

export interface AudienceSegment {
  id: ID
  name: string
  entity: 'household' | 'donor' | 'volunteer'
  match: 'all' | 'any'
  rules: AudienceRule[]
  excludeSuppressed: boolean
  minimumAudienceSize: number
  createdAt: string
  updatedAt: string
}

export interface OutboundCampaign {
  id: ID
  name: string
  category: ContactPreference['category']
  templateVersionId: ID
  segmentId: ID
  status: 'draft' | 'review' | 'approved' | 'scheduled' | 'running' | 'completed' | 'cancelled'
  scheduledAt?: string
  timeZone: string
  createdBy: string
  approvedBy?: string
  createdAt: string
  estimatedRecipients: number
  sentCount: number
  deliveredCount: number
  failedCount: number
  suppressedCount: number
}

export interface MessageDelivery {
  id: ID
  campaignId: ID
  subjectType: ContactPreference['subjectType']
  subjectId: ID
  channel: CommunicationChannel
  destinationMasked: string
  state: DeliveryState
  queuedAt: string
  sentAt?: string
  deliveredAt?: string
  providerCode?: string
  failureCategory?: 'invalid-destination' | 'temporary' | 'preference' | 'quiet-hours' | 'content' | 'unknown'
  failureDetail?: string
  retryCount: number
  nextRetryAt?: string
}

export interface DataDictionaryField {
  key: string
  label: string
  dataType: DataType
  required: boolean
  sensitive: boolean
  unique: boolean
  aliases: string[]
  enumValues?: string[]
  minimum?: number
  maximum?: number
  dateNotBefore?: ISODate
  dateNotAfter?: ISODate
  description: string
}

export interface ImportSchema {
  entity: ImportEntity
  version: number
  fields: DataDictionaryField[]
  naturalKey: string[]
  allowUpdates: boolean
  maximumRows: number
}

export interface ColumnMapping {
  sourceColumn: string
  targetField?: string
  transform: 'none' | 'trim' | 'uppercase' | 'lowercase' | 'date-us' | 'date-iso' | 'boolean' | 'number'
  defaultValue?: string
  ignored: boolean
}

export interface ImportCellIssue {
  row: number
  column: string
  field?: string
  severity: 'error' | 'warning'
  code: string
  message: string
  value: string
  suggestion?: string
}

export interface ImportPreviewRow {
  rowNumber: number
  source: Record<string, string>
  normalized: Record<string, unknown>
  issues: ImportCellIssue[]
  action: 'create' | 'update' | 'skip' | 'blocked'
  selected: boolean
  existingId?: ID
}

export interface ImportSession {
  id: ID
  entity: ImportEntity
  fileName: string
  schemaVersion: number
  status: 'uploaded' | 'mapping' | 'validating' | 'ready' | 'committing' | 'completed' | 'cancelled' | 'failed'
  mappings: ColumnMapping[]
  rows: ImportPreviewRow[]
  createdAt: string
  createdBy: string
  committedAt?: string
  createdCount: number
  updatedCount: number
  skippedCount: number
  errorCount: number
  checksum: string
}

export interface ExportColumn {
  field: string
  heading: string
  format?: 'raw' | 'date' | 'datetime' | 'currency' | 'number' | 'boolean'
  redact: boolean
}

export interface ExportDefinition {
  id: ID
  name: string
  entity: ImportEntity | 'distribution' | 'appointment' | 'expense' | 'audit'
  columns: ExportColumn[]
  filters: ReportFilter[]
  sort: ReportSort[]
  format: 'csv' | 'json'
  includeHeaders: boolean
  createdBy: string
  shared: boolean
}

export interface MetricDefinition {
  id: ID
  name: string
  description: string
  source: string
  measure: 'count' | 'sum' | 'average' | 'minimum' | 'maximum' | 'distinct-count' | 'ratio'
  valueField?: string
  numerator?: MetricPredicate[]
  denominator?: MetricPredicate[]
  unit: 'count' | 'people' | 'households' | 'pounds' | 'dollars' | 'hours' | 'percent' | 'days'
  privacyThreshold: number
  targetDirection: 'increase' | 'decrease' | 'maintain'
  owner: string
  active: boolean
}

export interface MetricPredicate {
  field: string
  operator: 'equals' | 'not-equals' | 'greater-than' | 'less-than' | 'in' | 'exists'
  value?: string | number | boolean
  values?: Array<string | number>
}

export interface ReportFilter {
  field: string
  operator: MetricPredicate['operator'] | 'between'
  value?: string | number | boolean
  values?: Array<string | number>
  endValue?: string | number
}

export interface ReportSort {
  field: string
  direction: 'ascending' | 'descending'
}

export interface ReportWidget {
  id: ID
  title: string
  metricId: ID
  chart: ReportChart
  groupBy?: string
  filters: ReportFilter[]
  width: 1 | 2 | 3
  showTarget: boolean
  target?: number
}

export interface ReportDefinition {
  id: ID
  name: string
  description: string
  widgets: ReportWidget[]
  globalFilters: ReportFilter[]
  owner: string
  sharedWithRoles: ID[]
  status: 'draft' | 'published' | 'retired'
  createdAt: string
  updatedAt: string
}

export interface ReportSchedule {
  id: ID
  reportId: ID
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly'
  dayOfWeek?: number
  dayOfMonth?: number
  runAt: string
  timeZone: string
  recipients: string[]
  format: 'csv' | 'print'
  active: boolean
  nextRunAt: string
  lastRunAt?: string
  lastStatus?: 'success' | 'failed' | 'suppressed'
}

export interface MetricResult {
  metricId: ID
  value: number | null
  numerator?: number
  denominator?: number
  suppressed: boolean
  reason?: string
  evaluatedRecords: number
}

export interface AuditFieldChange {
  field: string
  before: unknown
  after: unknown
  classification: 'public' | 'internal' | 'confidential' | 'restricted'
}

export interface AuditEvent {
  id: ID
  occurredAt: string
  actorId: ID
  actorAlias: string
  action: AuditAction
  entityType: string
  entityId: ID
  summary: string
  reason?: string
  changes: AuditFieldChange[]
  correlationId: string
  reversible: boolean
  reversedBy?: ID
  source: 'user' | 'import' | 'system' | 'restore'
}

export interface UndoPlan {
  eventId: ID
  entityType: string
  entityId: ID
  allowed: boolean
  reasons: string[]
  inversePatch: Record<string, unknown>
  requiresApproval: boolean
}

export interface DutyConflict {
  code: string
  description: string
  actorId: ID
  entityType: string
  entityId: ID
  blocking: boolean
}

export interface PermissionGrant {
  resource: string
  actions: Array<'read' | 'create' | 'update' | 'delete' | 'approve' | 'export'>
  scope: 'all' | 'assigned' | 'site'
  sensitiveFields: 'none' | 'masked' | 'full'
}

export interface GovernanceRole {
  id: ID
  name: string
  description: string
  grants: PermissionGrant[]
  incompatibleRoleIds: ID[]
  active: boolean
  system: boolean
}

export interface ActorProfile {
  id: ID
  displayAlias: string
  roleIds: ID[]
  siteIds: ID[]
  active: boolean
  lastActiveAt?: string
  trainingExpiresOn?: ISODate
}

export interface ApprovalPolicy {
  id: ID
  name: string
  entityType: string
  action: string
  minimumApprovers: number
  requiredRoleIds: ID[]
  requesterCannotApprove: boolean
  thresholdField?: string
  thresholdAmount?: number
  active: boolean
}

export interface GovernedApproval {
  id: ID
  policyId: ID
  entityType: string
  entityId: ID
  action: string
  requestedBy: ID
  requestedAt: string
  reason: string
  snapshot: Record<string, unknown>
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'expired'
  decisions: ApprovalDecision[]
  expiresAt?: string
}

export interface ApprovalDecision {
  actorId: ID
  decision: 'approve' | 'reject'
  decidedAt: string
  comment: string
}

export interface BackupManifest {
  product: 'PantryLink'
  formatVersion: number
  schemaVersion: number
  createdAt: string
  createdBy: string
  recordCounts: Record<string, number>
  includedStores: string[]
  checksum: string
  encrypted: boolean
  notes: string
}

export interface BackupPackage {
  manifest: BackupManifest
  stores: Record<string, unknown>
}

export interface RestoreInspection {
  valid: boolean
  sourceSchemaVersion: number
  targetSchemaVersion: number
  migrations: string[]
  warnings: string[]
  errors: string[]
  recordCounts: Record<string, number>
}

export interface SchemaMigration {
  id: string
  fromVersion: number
  toVersion: number
  description: string
  migrate(stores: Record<string, unknown>): Record<string, unknown>
}

export interface FormSection {
  id: ID
  title: string
  description: string
  order: number
  visibility?: ConditionalRule
}

export interface ConfigurableField {
  id: ID
  sectionId: ID
  key: string
  label: string
  helpText: string
  type: 'short-text' | 'long-text' | 'number' | 'date' | 'single-choice' | 'multiple-choice' | 'yes-no' | 'acknowledgment'
  required: boolean
  sensitive: boolean
  options: string[]
  minimum?: number
  maximum?: number
  pattern?: string
  visibility?: ConditionalRule
  order: number
}

export interface ConditionalRule {
  fieldKey: string
  operator: 'equals' | 'not-equals' | 'contains' | 'is-answered'
  value?: string
}

export interface ConfigurableForm {
  id: ID
  name: string
  purpose: string
  entityType: string
  version: number
  status: 'draft' | 'published' | 'retired'
  sections: FormSection[]
  fields: ConfigurableField[]
  retentionPolicyId?: ID
  confirmationText: string
  createdAt: string
  updatedAt: string
}

export interface ConfigurableResponse {
  id: ID
  formId: ID
  formVersion: number
  entityId: ID
  values: Record<string, unknown>
  status: 'draft' | 'submitted' | 'reviewed' | 'voided'
  issues: ValidationIssue[]
  submittedAt?: string
  submittedBy?: ID
}
