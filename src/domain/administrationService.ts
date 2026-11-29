import type { ID, PantryState, ValidationIssue } from './types'
import type {
  ApprovalRequest,
  AudienceFilter,
  BackupEnvelope,
  CommunicationCampaign,
  DeliveryAttempt,
  Expense,
  FormDefinition,
  FormField,
  FormResponse,
  Grant,
  ImportJob,
  KpiDefinition,
  NotificationTemplate,
  OutcomeCommitment,
  ProgramBudget,
  Role,
  SavedReport,
  UserAssignment,
} from './advancedTypes'

export interface CsvPreviewRow {
  rowNumber: number
  source: Record<string, string>
  mapped: Record<string, unknown>
  issues: ValidationIssue[]
  accepted: boolean
}

export interface CsvPreview {
  headers: string[]
  rows: CsvPreviewRow[]
  validRows: number
  invalidRows: number
  truncated: boolean
}

export interface AuditChange {
  field: string
  before: unknown
  after: unknown
  sensitive: boolean
}

export interface HistoryEntry {
  id: ID
  entityType: string
  entityId: ID
  action: 'create' | 'update' | 'delete' | 'restore'
  occurredAt: string
  actorId: ID
  reason: string
  changes: AuditChange[]
  reversible: boolean
  reversedById?: ID
}

export interface PermissionDecision {
  allowed: boolean
  permission: string
  actorId: ID
  roles: string[]
  reasons: string[]
}

export interface Migration {
  from: number
  to: number
  migrate(payload: unknown): unknown
}

export function grantBalance(grant: Grant, expenses: Expense[]): {
  award: number
  spent: number
  committed: number
  available: number
  percentUsed: number
} {
  const allocations = expenses.flatMap((expense) =>
    expense.allocations.filter((allocation) => allocation.grantId === grant.id)
      .map((allocation) => ({ amount: allocation.amount, status: expense.status })))
  const spent = allocations.filter((allocation) => ['approved', 'paid'].includes(allocation.status))
    .reduce((sum, allocation) => sum + allocation.amount, 0)
  const committed = allocations.filter((allocation) => ['draft', 'submitted'].includes(allocation.status))
    .reduce((sum, allocation) => sum + allocation.amount, 0)
  return {
    award: grant.awardAmount,
    spent: Number(spent.toFixed(2)),
    committed: Number(committed.toFixed(2)),
    available: Number((grant.awardAmount - spent - committed).toFixed(2)),
    percentUsed: grant.awardAmount > 0 ? Number((spent / grant.awardAmount * 100).toFixed(1)) : 0,
  }
}

export function validateExpense(expense: Expense, grants: Grant[], budgets: ProgramBudget[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!expense.description.trim()) issues.push({ field: 'description', message: 'Expense description is required.' })
  if (!Number.isFinite(expense.amount) || expense.amount <= 0) issues.push({ field: 'amount', message: 'Expense amount must be positive.' })
  const allocated = expense.allocations.reduce((sum, allocation) => sum + allocation.amount, 0)
  if (Math.abs(allocated - expense.amount) > 0.01) issues.push({ field: 'allocations', message: 'Expense allocations must equal the expense amount.' })
  for (const allocation of expense.allocations) {
    if (allocation.amount <= 0) issues.push({ field: 'allocations', message: 'Allocation amounts must be positive.' })
    const grant = allocation.grantId ? grants.find((entry) => entry.id === allocation.grantId) : undefined
    if (allocation.grantId && !grant) issues.push({ field: 'allocations', message: 'Allocation references an unknown grant.' })
    if (grant && (!grant.programIds.includes(allocation.programId) || !grant.allowedCategories.includes(expense.category))) {
      issues.push({ field: 'allocations', message: `${grant.name} does not permit this program/category combination.` })
    }
    const budget = budgets.find((entry) => entry.programId === allocation.programId)
    if (!budget) issues.push({ field: 'allocations', message: 'Allocation program has no approved budget.' })
  }
  if (expense.status === 'approved' && !expense.approvedBy) issues.push({ field: 'approvedBy', message: 'Approved expense requires an approver.' })
  if (expense.approvedBy && expense.approvedBy === expense.submittedBy) issues.push({ field: 'approvedBy', message: 'Submitter cannot approve the same expense.' })
  return issues
}

export function budgetVariance(budget: ProgramBudget, expenses: Expense[]): Record<string, { budget: number; actual: number; remaining: number }> {
  const result: Record<string, { budget: number; actual: number; remaining: number }> = {}
  for (const [category, amount] of Object.entries(budget.categoryBudgets)) {
    const actual = expenses.filter((expense) => ['approved', 'paid'].includes(expense.status) && expense.category === category)
      .flatMap((expense) => expense.allocations.filter((allocation) => allocation.programId === budget.programId))
      .reduce((sum, allocation) => sum + allocation.amount, 0)
    result[category] = { budget: amount, actual: Number(actual.toFixed(2)), remaining: Number((amount - actual).toFixed(2)) }
  }
  return result
}

export function outcomeProgress(commitment: OutcomeCommitment): { percent: number; state: 'not-started' | 'behind' | 'on-track' | 'met' } {
  if (commitment.actual <= 0) return { percent: 0, state: 'not-started' }
  const percent = commitment.target > 0 ? Number((commitment.actual / commitment.target * 100).toFixed(1)) : 100
  return { percent, state: percent >= 100 ? 'met' : percent >= 75 ? 'on-track' : 'behind' }
}

export function validateTemplate(template: NotificationTemplate): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!template.name.trim()) issues.push({ field: 'name', message: 'Template name is required.' })
  if (template.channel === 'email' && !template.subject?.trim()) issues.push({ field: 'subject', message: 'Email template requires a subject.' })
  if (!template.body.trim()) issues.push({ field: 'body', message: 'Template body is required.' })
  const used = [...template.body.matchAll(/\{\{([a-zA-Z0-9_]+)\}\}/g)].map((match) => match[1])
  const unsupported = used.filter((variable) => !template.allowedVariables.includes(variable))
  if (unsupported.length) issues.push({ field: 'body', message: `Unsupported variables: ${[...new Set(unsupported)].join(', ')}.` })
  if (template.channel === 'sms' && template.body.length > 480) issues.push({ field: 'body', message: 'SMS template exceeds three message segments.' })
  return issues
}

export function renderTemplate(template: NotificationTemplate, values: Record<string, string>): { subject?: string; body: string; missing: string[] } {
  const missing: string[] = []
  const render = (text: string) => text.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_, key: string) => {
    const value = values[key]
    if (value === undefined) { missing.push(key); return `{{${key}}}` }
    return value
  })
  return { subject: template.subject ? render(template.subject) : undefined, body: render(template.body), missing: [...new Set(missing)] }
}

export function selectAudience<T extends { id: ID; active?: boolean }>(
  entities: T[],
  filter: AudienceFilter,
  attributes: (entity: T) => { neighborhood?: string; language?: string; eligibilityStatus?: string; tags?: string[] },
): T[] {
  return entities.filter((entity) => {
    const details = attributes(entity)
    if (filter.activeOnly && entity.active === false) return false
    if (filter.neighborhoods?.length && !filter.neighborhoods.includes(details.neighborhood ?? '')) return false
    if (filter.languages?.length && !filter.languages.includes(details.language ?? '')) return false
    if (filter.eligibilityStatuses?.length && !filter.eligibilityStatuses.includes(details.eligibilityStatus ?? '')) return false
    if (filter.tags?.length && !filter.tags.some((tag) => details.tags?.includes(tag))) return false
    return true
  })
}

export function campaignDeliverySummary(campaign: CommunicationCampaign, attempts: DeliveryAttempt[]): Record<DeliveryAttempt['status'], number> {
  const summary = { queued: 0, sent: 0, delivered: 0, failed: 0, suppressed: 0 }
  for (const attempt of attempts.filter((entry) => entry.campaignId === campaign.id)) summary[attempt.status] += 1
  return summary
}

export function validateFormDefinition(form: FormDefinition): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (form.name.trim().length < 3) issues.push({ field: 'name', message: 'Form name must contain at least three characters.' })
  if (!form.fields.length) issues.push({ field: 'fields', message: 'Form requires at least one field.' })
  const keys = new Set<string>()
  for (const field of form.fields) {
    if (!/^[a-z][a-z0-9_]*$/.test(field.key)) issues.push({ field: field.id, message: 'Field key must use lowercase letters, numbers, and underscores.' })
    if (keys.has(field.key)) issues.push({ field: field.id, message: 'Field key must be unique.' })
    keys.add(field.key)
    if (!field.label.trim()) issues.push({ field: field.id, message: 'Field label is required.' })
    if (['select', 'multiselect'].includes(field.type) && !field.options?.length) issues.push({ field: field.id, message: 'Selection fields require options.' })
    if (field.minimum !== undefined && field.maximum !== undefined && field.minimum > field.maximum) issues.push({ field: field.id, message: 'Minimum cannot exceed maximum.' })
    if (field.pattern) {
      try { new RegExp(field.pattern) } catch { issues.push({ field: field.id, message: 'Field pattern is not a valid regular expression.' }) }
    }
  }
  return issues
}

function validateFormValue(field: FormField, value: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const empty = value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)
  if (field.required && empty) return [{ field: field.key, message: `${field.label} is required.` }]
  if (empty) return []
  if (field.type === 'number' && typeof value !== 'number') issues.push({ field: field.key, message: `${field.label} must be a number.` })
  if (typeof value === 'number' && field.minimum !== undefined && value < field.minimum) issues.push({ field: field.key, message: `${field.label} is below its minimum.` })
  if (typeof value === 'number' && field.maximum !== undefined && value > field.maximum) issues.push({ field: field.key, message: `${field.label} exceeds its maximum.` })
  if (field.type === 'checkbox' && typeof value !== 'boolean') issues.push({ field: field.key, message: `${field.label} must be checked or unchecked.` })
  if (field.type === 'multiselect' && !Array.isArray(value)) issues.push({ field: field.key, message: `${field.label} must be a list.` })
  const selected = Array.isArray(value) ? value : [value]
  if (field.options && selected.some((entry) => !field.options?.includes(String(entry)))) issues.push({ field: field.key, message: `${field.label} contains an unsupported option.` })
  if (field.pattern && typeof value === 'string' && !new RegExp(field.pattern).test(value)) issues.push({ field: field.key, message: `${field.label} has an invalid format.` })
  return issues
}

export function validateFormResponse(form: FormDefinition, response: Omit<FormResponse, 'issues'>): FormResponse {
  const issues: ValidationIssue[] = []
  if (response.formId !== form.id || response.formVersion !== form.version) issues.push({ field: 'formId', message: 'Response form/version does not match.' })
  for (const field of form.fields) issues.push(...validateFormValue(field, response.values[field.key]))
  const knownKeys = new Set(form.fields.map((field) => field.key))
  for (const key of Object.keys(response.values)) if (!knownKeys.has(key)) issues.push({ field: key, message: 'Response contains an unknown field.' })
  return { ...response, issues }
}

function parseCsvLine(line: string): string[] {
  const values: string[] = []
  let value = ''
  let quoted = false
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]
    if (char === '"' && quoted && line[index + 1] === '"') { value += '"'; index += 1 }
    else if (char === '"') quoted = !quoted
    else if (char === ',' && !quoted) { values.push(value); value = '' }
    else value += char
  }
  values.push(value)
  if (quoted) throw new Error('CSV row contains an unclosed quote.')
  return values
}

export function previewCsv(
  csv: string,
  mapping: Record<string, string>,
  validators: Record<string, (value: string) => unknown>,
  limit = 1000,
): CsvPreview {
  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line.trim())
  if (!lines.length) return { headers: [], rows: [], validRows: 0, invalidRows: 0, truncated: false }
  const headers = parseCsvLine(lines[0]).map((header) => header.trim())
  if (new Set(headers).size !== headers.length) throw new Error('CSV headers must be unique.')
  const rows = lines.slice(1, limit + 1).map((line, index): CsvPreviewRow => {
    const values = parseCsvLine(line)
    const source = Object.fromEntries(headers.map((header, column) => [header, values[column] ?? '']))
    const mapped: Record<string, unknown> = {}
    const issues: ValidationIssue[] = []
    if (values.length !== headers.length) issues.push({ field: 'row', message: 'Column count does not match the header.' })
    for (const [sourceKey, targetKey] of Object.entries(mapping)) {
      const raw = source[sourceKey] ?? ''
      try { mapped[targetKey] = validators[targetKey] ? validators[targetKey](raw) : raw.trim() }
      catch (reason) { issues.push({ field: targetKey, message: reason instanceof Error ? reason.message : 'Invalid value.' }) }
    }
    return { rowNumber: index + 2, source, mapped, issues, accepted: issues.length === 0 }
  })
  return {
    headers,
    rows,
    validRows: rows.filter((row) => row.accepted).length,
    invalidRows: rows.filter((row) => !row.accepted).length,
    truncated: lines.length - 1 > limit,
  }
}

export function updateImportJob(job: ImportJob, preview: CsvPreview): ImportJob {
  return { ...job, status: preview.invalidRows ? 'preview' : 'ready', totalRows: preview.rows.length, validRows: preview.validRows, invalidRows: preview.invalidRows }
}

export function evaluateKpi(definition: KpiDefinition, records: Array<Record<string, unknown>>): number | null {
  if (records.length < definition.privacyThreshold) return null
  if (definition.aggregation === 'count') return records.length
  if (definition.aggregation === 'distinct-count') return new Set(records.map((record) => record[definition.field ?? 'id'])).size
  const values = records.map((record) => Number(record[definition.field ?? ''])).filter(Number.isFinite)
  if (definition.aggregation === 'sum') return Number(values.reduce((sum, value) => sum + value, 0).toFixed(2))
  if (definition.aggregation === 'average') return values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2)) : 0
  if (definition.aggregation === 'percentage') {
    const matches = (record: Record<string, unknown>, filters?: Record<string, string>) =>
      !filters || Object.entries(filters).every(([key, value]) => String(record[key]) === value)
    const denominator = records.filter((record) => matches(record, definition.denominatorFilter)).length
    const numerator = records.filter((record) => matches(record, definition.numeratorFilter)).length
    return denominator ? Number((numerator / denominator * 100).toFixed(1)) : 0
  }
  return 0
}

export function reportDue(report: SavedReport, now = new Date()): boolean {
  if (!report.schedule) return false
  if (!report.lastRunAt) return true
  const elapsedDays = (now.getTime() - new Date(report.lastRunAt).getTime()) / 86400000
  return elapsedDays >= ({ daily: 1, weekly: 7, monthly: 28, quarterly: 90 }[report.schedule])
}

export function permissionDecision(actor: UserAssignment, roles: Role[], permission: string): PermissionDecision {
  const actorRoles = roles.filter((role) => actor.roleIds.includes(role.id) && role.active)
  const reasons: string[] = []
  if (!actor.active) reasons.push('Actor is inactive.')
  if (!actorRoles.length) reasons.push('Actor has no active role.')
  if (!actorRoles.some((role) => role.permissions.includes(permission) || role.permissions.includes('*'))) reasons.push(`Permission ${permission} is not granted.`)
  return { allowed: reasons.length === 0, permission, actorId: actor.actorId, roles: actorRoles.map((role) => role.name), reasons }
}

export function decideApproval(request: ApprovalRequest, decision: 'approved' | 'rejected', actor: UserAssignment, roles: Role[], at = new Date().toISOString()): ApprovalRequest {
  if (request.status !== 'pending') throw new Error('Only pending approvals can be decided.')
  if (request.requestedBy === actor.actorId) throw new Error('Requester cannot approve their own action.')
  const permission = permissionDecision(actor, roles, `approve:${request.action}`)
  if (!permission.allowed) throw new Error(permission.reasons.join(' '))
  return { ...request, status: decision, decidedBy: actor.actorId, decidedAt: at }
}

export function diffRecords(before: Record<string, unknown>, after: Record<string, unknown>, sensitiveFields: string[] = []): AuditChange[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  return [...keys].filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .map((key) => ({ field: key, before: before[key], after: after[key], sensitive: sensitiveFields.includes(key) }))
}

export function reverseHistory(entry: HistoryEntry, current: Record<string, unknown>): Record<string, unknown> {
  if (!entry.reversible || entry.reversedById) throw new Error('History entry cannot be reversed.')
  const result = { ...current }
  for (const change of entry.changes) {
    if (JSON.stringify(result[change.field]) !== JSON.stringify(change.after)) throw new Error(`Field ${change.field} changed after this history entry.`)
    if (change.before === undefined) delete result[change.field]
    else result[change.field] = change.before
  }
  return result
}

function simpleChecksum(value: string): string {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export function createBackup(state: PantryState, actor: string, at = new Date().toISOString()): BackupEnvelope {
  const payload = structuredClone(state)
  return { format: 'pantrylink-backup', schemaVersion: state.version, createdAt: at, createdBy: actor, checksum: simpleChecksum(JSON.stringify(payload)), payload }
}

export function restoreBackup(envelope: BackupEnvelope, migrations: Migration[], targetVersion: number): PantryState {
  if (envelope.format !== 'pantrylink-backup') throw new Error('Unsupported backup format.')
  if (simpleChecksum(JSON.stringify(envelope.payload)) !== envelope.checksum) throw new Error('Backup checksum does not match its payload.')
  let payload = structuredClone(envelope.payload)
  let version = envelope.schemaVersion
  while (version < targetVersion) {
    const migration = migrations.find((entry) => entry.from === version)
    if (!migration || migration.to <= version) throw new Error(`No valid migration from schema version ${version}.`)
    payload = migration.migrate(payload)
    version = migration.to
  }
  if (version !== targetVersion) throw new Error(`Backup schema ${version} cannot restore to ${targetVersion}.`)
  const state = payload as PantryState
  if (!state || !Array.isArray(state.items) || !Array.isArray(state.lots)) throw new Error('Backup payload is not a PantryLink state.')
  return { ...state, version: targetVersion }
}
