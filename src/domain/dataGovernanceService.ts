import type { ValidationIssue } from './types'
import type {
  ActorProfile,
  ApprovalPolicy,
  AudienceRule,
  AudienceSegment,
  BackupPackage,
  ColumnMapping,
  ConfigurableField,
  ConfigurableForm,
  ConfigurableResponse,
  ContactPreference,
  DataDictionaryField,
  DutyConflict,
  ExportColumn,
  GovernedApproval,
  GovernanceRole,
  ImportCellIssue,
  ImportPreviewRow,
  ImportSchema,
  MessageTemplateVersion,
  MetricDefinition,
  MetricPredicate,
  MetricResult,
  OutboundCampaign,
  PermissionGrant,
  ReportDefinition,
  ReportFilter,
  ReportSchedule,
  RestoreInspection,
  SchemaMigration,
  UndoPlan,
  AuditEvent,
} from './dataGovernance'

export function validateTemplateVersion(template: MessageTemplateVersion): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!template.templateId.trim()) issues.push({ field: 'templateId', message: 'Template family is required.' })
  if (!Number.isInteger(template.version) || template.version < 1) issues.push({ field: 'version', message: 'Version must be a positive whole number.' })
  if (!template.language.trim()) issues.push({ field: 'language', message: 'Language is required.' })
  if (!template.body.trim()) issues.push({ field: 'body', message: 'Message body is required.' })
  if (template.channel === 'email' && !template.subject?.trim()) issues.push({ field: 'subject', message: 'Email messages require a subject.' })
  if (template.channel === 'sms' && template.body.length > 480) issues.push({ field: 'body', message: 'SMS body cannot exceed three standard segments.' })
  if (template.channel === 'voice' && template.body.length > 1200) issues.push({ field: 'body', message: 'Voice script is too long for the local simulation.' })
  const variables = [...template.body.matchAll(/\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/g)].map((match) => match[1])
  const unknown = variables.filter((variable) => !template.variableKeys.includes(variable))
  const unused = template.variableKeys.filter((variable) => !variables.includes(variable) && !template.subject?.includes(`{{${variable}}}`))
  if (unknown.length) issues.push({ field: 'body', message: `Unknown variables: ${[...new Set(unknown)].join(', ')}.` })
  if (unused.length) issues.push({ field: 'variableKeys', message: `Declared but unused variables: ${unused.join(', ')}.` })
  if (template.status === 'approved' && (!template.approvedAt || !template.approvedBy)) issues.push({ field: 'status', message: 'Approved versions require approver and date.' })
  return issues
}

export function renderMessage(
  template: MessageTemplateVersion,
  values: Record<string, string>,
): { subject?: string; body: string; missing: string[]; issues: ValidationIssue[] } {
  const missing = new Set<string>()
  const replace = (text: string) => text.replace(/\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/g, (_match, key: string) => {
    const value = values[key]
    if (value === undefined || value === '') {
      missing.add(key)
      return `{{${key}}}`
    }
    return value
  })
  const subject = template.subject ? replace(template.subject) : undefined
  const body = replace(template.body)
  const issues = validateTemplateVersion(template)
  if (missing.size) issues.push({ field: 'variables', message: `Missing values: ${[...missing].join(', ')}.` })
  return { subject, body, missing: [...missing], issues }
}

export function validateAudience(segment: AudienceSegment): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (segment.name.trim().length < 3) issues.push({ field: 'name', message: 'Audience name must contain at least three characters.' })
  if (!segment.rules.length) issues.push({ field: 'rules', message: 'Audience requires at least one selection rule.' })
  if (segment.minimumAudienceSize < 1) issues.push({ field: 'minimumAudienceSize', message: 'Minimum audience size must be at least one.' })
  const identifiers = new Set<string>()
  for (const rule of segment.rules) {
    if (identifiers.has(rule.id)) issues.push({ field: 'rules', message: 'Audience rule identifiers must be unique.' })
    identifiers.add(rule.id)
    if (!rule.field.trim()) issues.push({ field: rule.id, message: 'Rule field is required.' })
    if (['equals', 'not-equals', 'contains', 'before', 'after'].includes(rule.operator) && rule.value === undefined) {
      issues.push({ field: rule.id, message: `${rule.operator} requires a value.` })
    }
    if (rule.operator === 'in' && !rule.values?.length) issues.push({ field: rule.id, message: 'In rule requires one or more values.' })
  }
  return issues
}

function ruleMatches(record: Record<string, unknown>, rule: AudienceRule): boolean {
  const actual = record[rule.field]
  const text = actual === undefined || actual === null ? '' : String(actual)
  if (rule.operator === 'is-empty') return text === ''
  if (rule.operator === 'is-not-empty') return text !== ''
  if (rule.operator === 'equals') return text === String(rule.value ?? '')
  if (rule.operator === 'not-equals') return text !== String(rule.value ?? '')
  if (rule.operator === 'contains') return text.toLocaleLowerCase().includes(String(rule.value ?? '').toLocaleLowerCase())
  if (rule.operator === 'in') return (rule.values ?? []).includes(text)
  if (rule.operator === 'before') return text < String(rule.value ?? '')
  if (rule.operator === 'after') return text > String(rule.value ?? '')
  return false
}

export function selectSegmentAudience(
  segment: AudienceSegment,
  records: Array<Record<string, unknown> & { id: string }>,
  preferences: ContactPreference[],
  category: ContactPreference['category'],
  channel: ContactPreference['channel'],
): { selected: string[]; suppressed: Array<{ id: string; reason: string }> } {
  const selected: string[] = []
  const suppressed: Array<{ id: string; reason: string }> = []
  for (const record of records) {
    const results = segment.rules.map((rule) => ruleMatches(record, rule))
    const matches = segment.match === 'all' ? results.every(Boolean) : results.some(Boolean)
    if (!matches) continue
    const preference = preferences.find((entry) => entry.subjectId === record.id && entry.channel === channel && entry.category === category)
    if (segment.excludeSuppressed && preference?.allowed === false) {
      suppressed.push({ id: record.id, reason: 'Communication preference blocks this category and channel.' })
      continue
    }
    selected.push(record.id)
  }
  return { selected, suppressed }
}

export function campaignReadiness(
  campaign: OutboundCampaign,
  template: MessageTemplateVersion | undefined,
  segment: AudienceSegment | undefined,
): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (campaign.name.trim().length < 3) issues.push({ field: 'name', message: 'Campaign name must contain at least three characters.' })
  if (!template) issues.push({ field: 'templateVersionId', message: 'Campaign template version does not exist.' })
  else {
    issues.push(...validateTemplateVersion(template))
    if (template.status !== 'approved') issues.push({ field: 'templateVersionId', message: 'Campaign must use an approved template version.' })
  }
  if (!segment) issues.push({ field: 'segmentId', message: 'Campaign audience does not exist.' })
  else issues.push(...validateAudience(segment))
  if (campaign.status === 'scheduled' && !campaign.scheduledAt) issues.push({ field: 'scheduledAt', message: 'Scheduled campaign requires a date and time.' })
  if (campaign.estimatedRecipients < 0) issues.push({ field: 'estimatedRecipients', message: 'Estimated recipients cannot be negative.' })
  return issues
}

export function parseDelimited(text: string, delimiter = ','): { headers: string[]; records: Record<string, string>[] } {
  const rows: string[][] = []
  let row: string[] = []
  let value = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]
    if (character === '"' && quoted && text[index + 1] === '"') {
      value += '"'
      index += 1
    } else if (character === '"') {
      quoted = !quoted
    } else if (character === delimiter && !quoted) {
      row.push(value)
      value = ''
    } else if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && text[index + 1] === '\n') index += 1
      row.push(value)
      if (row.some((cell) => cell.trim())) rows.push(row)
      row = []
      value = ''
    } else {
      value += character
    }
  }
  if (quoted) throw new Error('Delimited file contains an unclosed quoted field.')
  row.push(value)
  if (row.some((cell) => cell.trim())) rows.push(row)
  if (!rows.length) return { headers: [], records: [] }
  const headers = rows[0].map((header) => header.trim())
  if (headers.some((header) => !header)) throw new Error('Column headings cannot be blank.')
  if (new Set(headers.map((header) => header.toLocaleLowerCase())).size !== headers.length) throw new Error('Column headings must be unique.')
  const records = rows.slice(1).map((cells) => Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ''])))
  return { headers, records }
}

function transformValue(value: string, mapping: ColumnMapping): string {
  const source = value || mapping.defaultValue || ''
  if (mapping.transform === 'trim') return source.trim()
  if (mapping.transform === 'uppercase') return source.trim().toLocaleUpperCase()
  if (mapping.transform === 'lowercase') return source.trim().toLocaleLowerCase()
  if (mapping.transform === 'boolean') {
    const normalized = source.trim().toLocaleLowerCase()
    if (['true', 'yes', '1', 'y'].includes(normalized)) return 'true'
    if (['false', 'no', '0', 'n'].includes(normalized)) return 'false'
    return source.trim()
  }
  if (mapping.transform === 'number') return source.replace(/[$,\s]/g, '')
  if (mapping.transform === 'date-us') {
    const match = source.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
    return match ? `${match[3]}-${match[1].padStart(2, '0')}-${match[2].padStart(2, '0')}` : source.trim()
  }
  return source.trim()
}

function normalizeField(value: string, field: DataDictionaryField): { value: unknown; issues: Omit<ImportCellIssue, 'row' | 'column'>[] } {
  const issues: Omit<ImportCellIssue, 'row' | 'column'>[] = []
  const issue = (code: string, message: string, suggestion?: string) => issues.push({
    field: field.key,
    severity: 'error',
    code,
    message,
    value,
    suggestion,
  })
  if (!value && field.required) issue('required', `${field.label} is required.`)
  if (!value) return { value: '', issues }
  if (field.dataType === 'integer') {
    const number = Number(value)
    if (!Number.isInteger(number)) issue('integer', `${field.label} must be a whole number.`)
    else {
      if (field.minimum !== undefined && number < field.minimum) issue('minimum', `${field.label} must be at least ${field.minimum}.`)
      if (field.maximum !== undefined && number > field.maximum) issue('maximum', `${field.label} cannot exceed ${field.maximum}.`)
      return { value: number, issues }
    }
  }
  if (field.dataType === 'decimal') {
    const number = Number(value)
    if (!Number.isFinite(number)) issue('decimal', `${field.label} must be numeric.`)
    else return { value: number, issues }
  }
  if (field.dataType === 'boolean') {
    if (!['true', 'false'].includes(value)) issue('boolean', `${field.label} must be true or false.`, 'Use yes/no with the boolean transform.')
    else return { value: value === 'true', issues }
  }
  if (field.dataType === 'date' || field.dataType === 'datetime') {
    const date = new Date(field.dataType === 'date' ? `${value}T12:00:00Z` : value)
    if (Number.isNaN(date.getTime())) issue('date', `${field.label} is not a valid date.`)
    else {
      if (field.dateNotBefore && value < field.dateNotBefore) issue('date-minimum', `${field.label} cannot be before ${field.dateNotBefore}.`)
      if (field.dateNotAfter && value > field.dateNotAfter) issue('date-maximum', `${field.label} cannot be after ${field.dateNotAfter}.`)
      return { value: field.dataType === 'date' ? value : date.toISOString(), issues }
    }
  }
  if (field.dataType === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) issue('email', `${field.label} is not a valid email address.`)
  if (field.dataType === 'phone' && value.replace(/\D/g, '').length < 10) issue('phone', `${field.label} must include at least ten digits.`)
  if (field.dataType === 'enum' && !field.enumValues?.includes(value)) issue('enum', `${field.label} must be one of: ${field.enumValues?.join(', ')}.`)
  return { value, issues }
}

export function previewImport(
  sourceRecords: Record<string, string>[],
  schema: ImportSchema,
  mappings: ColumnMapping[],
  existing: Array<Record<string, unknown> & { id: string }> = [],
): ImportPreviewRow[] {
  if (sourceRecords.length > schema.maximumRows) throw new Error(`Import exceeds the ${schema.maximumRows} row limit.`)
  const activeMappings = mappings.filter((mapping) => !mapping.ignored && mapping.targetField)
  const duplicateTargets = activeMappings.map((mapping) => mapping.targetField).filter((value, index, values) => values.indexOf(value) !== index)
  if (duplicateTargets.length) throw new Error(`Multiple columns map to ${[...new Set(duplicateTargets)].join(', ')}.`)
  return sourceRecords.map((record, rowIndex) => {
    const normalized: Record<string, unknown> = {}
    const issues: ImportCellIssue[] = []
    for (const field of schema.fields) {
      const mapping = activeMappings.find((entry) => entry.targetField === field.key)
      const source = mapping ? record[mapping.sourceColumn] ?? '' : ''
      const transformed = mapping ? transformValue(source, mapping) : ''
      const result = normalizeField(transformed, field)
      normalized[field.key] = result.value
      for (const found of result.issues) issues.push({ ...found, row: rowIndex + 2, column: mapping?.sourceColumn ?? field.key })
    }
    const match = existing.find((entry) => schema.naturalKey.every((key) => String(entry[key] ?? '') === String(normalized[key] ?? '')))
    let action: ImportPreviewRow['action'] = match ? 'update' : 'create'
    if (match && !schema.allowUpdates) {
      action = 'blocked'
      issues.push({ row: rowIndex + 2, column: schema.naturalKey.join(', '), severity: 'error', code: 'duplicate', message: 'A record with this natural key already exists.', value: '', suggestion: 'Skip the row or use an update-enabled schema.' })
    }
    if (issues.some((entry) => entry.severity === 'error')) action = 'blocked'
    return { rowNumber: rowIndex + 2, source: record, normalized, issues, action, selected: action !== 'blocked', existingId: match?.id }
  })
}

function quoteCsv(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function exportCsv(records: Record<string, unknown>[], columns: ExportColumn[]): string {
  const active = columns.filter((column) => column.field && column.heading)
  const header = active.map((column) => quoteCsv(column.heading)).join(',')
  const rows = records.map((record) => active.map((column) => {
    if (column.redact && record[column.field]) return quoteCsv('[REDACTED]')
    const value = record[column.field]
    if (column.format === 'boolean') return quoteCsv(value ? 'Yes' : 'No')
    if (column.format === 'currency' && typeof value === 'number') return quoteCsv(value.toFixed(2))
    if (column.format === 'date' && value) return quoteCsv(String(value).slice(0, 10))
    return quoteCsv(value)
  }).join(','))
  return [header, ...rows].join('\r\n')
}

function predicateMatches(record: Record<string, unknown>, predicate: MetricPredicate | ReportFilter): boolean {
  const actual = record[predicate.field]
  if (predicate.operator === 'exists') return actual !== undefined && actual !== null && actual !== ''
  if (predicate.operator === 'equals') return String(actual) === String(predicate.value)
  if (predicate.operator === 'not-equals') return String(actual) !== String(predicate.value)
  if (predicate.operator === 'greater-than') return Number(actual) > Number(predicate.value)
  if (predicate.operator === 'less-than') return Number(actual) < Number(predicate.value)
  if (predicate.operator === 'in') return (predicate.values ?? []).map(String).includes(String(actual))
  if (predicate.operator === 'between' && 'endValue' in predicate) return Number(actual) >= Number(predicate.value) && Number(actual) <= Number(predicate.endValue)
  return false
}

export function applyReportFilters(records: Record<string, unknown>[], filters: ReportFilter[]): Record<string, unknown>[] {
  return records.filter((record) => filters.every((filter) => predicateMatches(record, filter)))
}

export function calculateMetric(definition: MetricDefinition, records: Record<string, unknown>[]): MetricResult {
  if (records.length < definition.privacyThreshold) {
    return { metricId: definition.id, value: null, suppressed: true, reason: `Fewer than ${definition.privacyThreshold} records.`, evaluatedRecords: records.length }
  }
  const numeric = records.map((record) => Number(record[definition.valueField ?? ''])).filter(Number.isFinite)
  if (definition.measure === 'count') return { metricId: definition.id, value: records.length, suppressed: false, evaluatedRecords: records.length }
  if (definition.measure === 'distinct-count') return { metricId: definition.id, value: new Set(records.map((record) => record[definition.valueField ?? 'id'])).size, suppressed: false, evaluatedRecords: records.length }
  if (definition.measure === 'sum') return { metricId: definition.id, value: Number(numeric.reduce((sum, value) => sum + value, 0).toFixed(2)), suppressed: false, evaluatedRecords: records.length }
  if (definition.measure === 'average') return { metricId: definition.id, value: numeric.length ? Number((numeric.reduce((sum, value) => sum + value, 0) / numeric.length).toFixed(2)) : 0, suppressed: false, evaluatedRecords: records.length }
  if (definition.measure === 'minimum') return { metricId: definition.id, value: numeric.length ? Math.min(...numeric) : 0, suppressed: false, evaluatedRecords: records.length }
  if (definition.measure === 'maximum') return { metricId: definition.id, value: numeric.length ? Math.max(...numeric) : 0, suppressed: false, evaluatedRecords: records.length }
  const numerator = records.filter((record) => (definition.numerator ?? []).every((predicate) => predicateMatches(record, predicate))).length
  const denominator = records.filter((record) => (definition.denominator ?? []).every((predicate) => predicateMatches(record, predicate))).length
  return { metricId: definition.id, value: denominator ? Number((numerator / denominator * 100).toFixed(1)) : 0, numerator, denominator, suppressed: false, evaluatedRecords: records.length }
}

export function validateReport(report: ReportDefinition, metrics: MetricDefinition[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (report.name.trim().length < 3) issues.push({ field: 'name', message: 'Report name must contain at least three characters.' })
  if (!report.widgets.length) issues.push({ field: 'widgets', message: 'Report needs at least one widget.' })
  const widgetIds = new Set<string>()
  for (const widget of report.widgets) {
    if (widgetIds.has(widget.id)) issues.push({ field: widget.id, message: 'Widget identifiers must be unique.' })
    widgetIds.add(widget.id)
    if (!widget.title.trim()) issues.push({ field: widget.id, message: 'Widget title is required.' })
    if (!metrics.some((metric) => metric.id === widget.metricId && metric.active)) issues.push({ field: widget.id, message: 'Widget metric is missing or inactive.' })
    if (widget.width < 1 || widget.width > 3) issues.push({ field: widget.id, message: 'Widget width must be between one and three.' })
  }
  return issues
}

export function nextReportRun(schedule: ReportSchedule, from = new Date()): string {
  const next = new Date(from)
  const [hours, minutes] = schedule.runAt.split(':').map(Number)
  next.setUTCHours(hours || 0, minutes || 0, 0, 0)
  if (next <= from) next.setUTCDate(next.getUTCDate() + 1)
  if (schedule.frequency === 'weekly') {
    while (next.getUTCDay() !== (schedule.dayOfWeek ?? 1)) next.setUTCDate(next.getUTCDate() + 1)
  }
  if (schedule.frequency === 'monthly' || schedule.frequency === 'quarterly') {
    const target = Math.min(schedule.dayOfMonth ?? 1, 28)
    while (next.getUTCDate() !== target) next.setUTCDate(next.getUTCDate() + 1)
    if (schedule.frequency === 'quarterly') {
      while (![0, 3, 6, 9].includes(next.getUTCMonth())) next.setUTCMonth(next.getUTCMonth() + 1, target)
    }
  }
  return next.toISOString()
}

export function validateForm(form: ConfigurableForm): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (form.name.trim().length < 3) issues.push({ field: 'name', message: 'Form name must contain at least three characters.' })
  if (!form.purpose.trim()) issues.push({ field: 'purpose', message: 'Form purpose is required.' })
  if (!form.sections.length) issues.push({ field: 'sections', message: 'Form requires at least one section.' })
  if (!form.fields.length) issues.push({ field: 'fields', message: 'Form requires at least one field.' })
  const keys = new Set<string>()
  for (const field of form.fields) {
    if (!form.sections.some((section) => section.id === field.sectionId)) issues.push({ field: field.id, message: 'Field section does not exist.' })
    if (!/^[a-z][a-z0-9_]*$/.test(field.key)) issues.push({ field: field.id, message: 'Field key must use lowercase snake case.' })
    if (keys.has(field.key)) issues.push({ field: field.id, message: 'Field key must be unique.' })
    keys.add(field.key)
    if (!field.label.trim()) issues.push({ field: field.id, message: 'Field label is required.' })
    if (['single-choice', 'multiple-choice'].includes(field.type) && !field.options.length) issues.push({ field: field.id, message: 'Choice fields require options.' })
    if (field.minimum !== undefined && field.maximum !== undefined && field.minimum > field.maximum) issues.push({ field: field.id, message: 'Minimum cannot exceed maximum.' })
    if (field.pattern) {
      try { new RegExp(field.pattern) } catch { issues.push({ field: field.id, message: 'Field pattern is invalid.' }) }
    }
  }
  return issues
}

function fieldVisible(field: ConfigurableField, values: Record<string, unknown>): boolean {
  if (!field.visibility) return true
  const actual = values[field.visibility.fieldKey]
  if (field.visibility.operator === 'is-answered') return actual !== undefined && actual !== ''
  if (field.visibility.operator === 'equals') return String(actual) === String(field.visibility.value)
  if (field.visibility.operator === 'not-equals') return String(actual) !== String(field.visibility.value)
  if (field.visibility.operator === 'contains') return Array.isArray(actual) ? actual.map(String).includes(String(field.visibility.value)) : String(actual).includes(String(field.visibility.value))
  return true
}

export function validateResponse(form: ConfigurableForm, response: ConfigurableResponse): ConfigurableResponse {
  const issues: ValidationIssue[] = []
  if (response.formId !== form.id || response.formVersion !== form.version) issues.push({ field: 'formId', message: 'Response does not match the published form version.' })
  const known = new Set(form.fields.map((field) => field.key))
  for (const field of form.fields) {
    if (!fieldVisible(field, response.values)) continue
    const value = response.values[field.key]
    const empty = value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)
    if (field.required && empty) issues.push({ field: field.key, message: `${field.label} is required.` })
    if (empty) continue
    if (field.type === 'number' && typeof value !== 'number') issues.push({ field: field.key, message: `${field.label} must be numeric.` })
    if (typeof value === 'number' && field.minimum !== undefined && value < field.minimum) issues.push({ field: field.key, message: `${field.label} is below its minimum.` })
    if (typeof value === 'number' && field.maximum !== undefined && value > field.maximum) issues.push({ field: field.key, message: `${field.label} exceeds its maximum.` })
    if (field.type === 'multiple-choice' && !Array.isArray(value)) issues.push({ field: field.key, message: `${field.label} must contain a list.` })
    const selections = Array.isArray(value) ? value : [value]
    if (field.options.length && selections.some((selection) => !field.options.includes(String(selection)))) issues.push({ field: field.key, message: `${field.label} contains an unsupported choice.` })
    if (field.pattern && typeof value === 'string' && !new RegExp(field.pattern).test(value)) issues.push({ field: field.key, message: `${field.label} has an invalid format.` })
  }
  for (const key of Object.keys(response.values)) if (!known.has(key)) issues.push({ field: key, message: 'Response contains an unknown field.' })
  return { ...response, issues }
}

function grantCovers(grant: PermissionGrant, resource: string, action: PermissionGrant['actions'][number]): boolean {
  return (grant.resource === resource || grant.resource === '*') && grant.actions.includes(action)
}

export function authorize(
  actor: ActorProfile,
  roles: GovernanceRole[],
  resource: string,
  action: PermissionGrant['actions'][number],
): { allowed: boolean; reasons: string[]; scope?: PermissionGrant['scope']; sensitiveFields?: PermissionGrant['sensitiveFields'] } {
  const reasons: string[] = []
  if (!actor.active) reasons.push('Actor is inactive.')
  const assigned = roles.filter((role) => actor.roleIds.includes(role.id) && role.active)
  if (!assigned.length) reasons.push('Actor has no active role.')
  const grants = assigned.flatMap((role) => role.grants).filter((grant) => grantCovers(grant, resource, action))
  if (!grants.length) reasons.push(`No role grants ${action} on ${resource}.`)
  const incompatible = assigned.flatMap((role) => role.incompatibleRoleIds).some((id) => actor.roleIds.includes(id))
  if (incompatible) reasons.push('Actor has incompatible role assignments.')
  const sensitivity = grants.some((grant) => grant.sensitiveFields === 'full') ? 'full' : grants.some((grant) => grant.sensitiveFields === 'masked') ? 'masked' : 'none'
  const scope = grants.some((grant) => grant.scope === 'all') ? 'all' : grants.some((grant) => grant.scope === 'site') ? 'site' : 'assigned'
  return { allowed: reasons.length === 0, reasons, scope, sensitiveFields: sensitivity }
}

export function detectDutyConflicts(
  actor: ActorProfile,
  roles: GovernanceRole[],
  approval: GovernedApproval,
  policy: ApprovalPolicy,
): DutyConflict[] {
  const conflicts: DutyConflict[] = []
  if (policy.requesterCannotApprove && approval.requestedBy === actor.id) conflicts.push({
    code: 'self-approval',
    description: 'Requester cannot approve their own action.',
    actorId: actor.id,
    entityType: approval.entityType,
    entityId: approval.entityId,
    blocking: true,
  })
  const actorRoles = roles.filter((role) => actor.roleIds.includes(role.id))
  if (policy.requiredRoleIds.length && !actorRoles.some((role) => policy.requiredRoleIds.includes(role.id))) conflicts.push({
    code: 'missing-approver-role',
    description: 'Actor does not hold a role permitted by the approval policy.',
    actorId: actor.id,
    entityType: approval.entityType,
    entityId: approval.entityId,
    blocking: true,
  })
  if (approval.decisions.some((decision) => decision.actorId === actor.id)) conflicts.push({
    code: 'duplicate-decision',
    description: 'Actor already recorded a decision for this request.',
    actorId: actor.id,
    entityType: approval.entityType,
    entityId: approval.entityId,
    blocking: true,
  })
  return conflicts
}

export function decideGovernedApproval(
  approval: GovernedApproval,
  policy: ApprovalPolicy,
  actor: ActorProfile,
  roles: GovernanceRole[],
  decision: 'approve' | 'reject',
  comment: string,
  at = new Date().toISOString(),
): GovernedApproval {
  if (approval.status !== 'pending') throw new Error('Only pending approvals can receive a decision.')
  const conflicts = detectDutyConflicts(actor, roles, approval, policy).filter((entry) => entry.blocking)
  if (conflicts.length) throw new Error(conflicts.map((entry) => entry.description).join(' '))
  if (decision === 'reject' && comment.trim().length < 5) throw new Error('Rejections require a useful comment.')
  const decisions = [...approval.decisions, { actorId: actor.id, decision, decidedAt: at, comment: comment.trim() }]
  const approvals = decisions.filter((entry) => entry.decision === 'approve').length
  const status = decision === 'reject' ? 'rejected' : approvals >= policy.minimumApprovers ? 'approved' : 'pending'
  return { ...approval, decisions, status }
}

export function planUndo(event: AuditEvent, current: Record<string, unknown>): UndoPlan {
  const reasons: string[] = []
  const inversePatch: Record<string, unknown> = {}
  if (!event.reversible) reasons.push('Audit event is marked non-reversible.')
  if (event.reversedBy) reasons.push('Audit event was already reversed.')
  if (!['create', 'update', 'delete'].includes(event.action)) reasons.push(`${event.action} events cannot be automatically reversed.`)
  for (const change of event.changes) {
    if (event.action !== 'delete' && JSON.stringify(current[change.field]) !== JSON.stringify(change.after)) reasons.push(`${change.field} changed after this event.`)
    inversePatch[change.field] = change.before
  }
  return {
    eventId: event.id,
    entityType: event.entityType,
    entityId: event.entityId,
    allowed: reasons.length === 0,
    reasons,
    inversePatch,
    requiresApproval: event.changes.some((change) => change.classification === 'restricted') || event.action === 'delete',
  }
}

function checksum(text: string): string {
  let hash = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.entries(value as Record<string, unknown>).sort(([left], [right]) => left.localeCompare(right)).map(([key, child]) => `${JSON.stringify(key)}:${stable(child)}`).join(',')}}`
  return JSON.stringify(value)
}

export function createBackupPackage(
  stores: Record<string, unknown>,
  schemaVersion: number,
  actor: string,
  notes = '',
  at = new Date().toISOString(),
): BackupPackage {
  const cloned = structuredClone(stores)
  const recordCounts = Object.fromEntries(Object.entries(cloned).map(([key, value]) => [key, Array.isArray(value) ? value.length : 1]))
  const manifest = {
    product: 'PantryLink' as const,
    formatVersion: 1,
    schemaVersion,
    createdAt: at,
    createdBy: actor,
    recordCounts,
    includedStores: Object.keys(cloned).sort(),
    checksum: checksum(stable(cloned)),
    encrypted: false,
    notes,
  }
  return { manifest, stores: cloned }
}

export function inspectRestore(
  backup: BackupPackage,
  targetSchemaVersion: number,
  migrations: SchemaMigration[],
): RestoreInspection {
  const warnings: string[] = []
  const errors: string[] = []
  const migrationNames: string[] = []
  if (backup.manifest.product !== 'PantryLink') errors.push('Backup is not a PantryLink package.')
  if (backup.manifest.formatVersion !== 1) errors.push('Backup format version is unsupported.')
  if (backup.manifest.checksum !== checksum(stable(backup.stores))) errors.push('Backup checksum does not match its stores.')
  if (!backup.manifest.encrypted) warnings.push('Backup is not encrypted; store it only in an approved protected location.')
  let version = backup.manifest.schemaVersion
  const visited = new Set<number>()
  while (version < targetSchemaVersion) {
    if (visited.has(version)) {
      errors.push('Migration path contains a cycle.')
      break
    }
    visited.add(version)
    const migration = migrations.find((entry) => entry.fromVersion === version)
    if (!migration) {
      errors.push(`No migration is available from schema version ${version}.`)
      break
    }
    migrationNames.push(`${migration.id}: ${migration.description}`)
    version = migration.toVersion
  }
  if (version > targetSchemaVersion) errors.push('Backup comes from a newer schema and cannot be downgraded.')
  const actualCounts = Object.fromEntries(Object.entries(backup.stores).map(([key, value]) => [key, Array.isArray(value) ? value.length : 1]))
  for (const [store, expected] of Object.entries(backup.manifest.recordCounts)) {
    if (actualCounts[store] !== expected) errors.push(`${store} record count does not match the manifest.`)
  }
  if (!backup.manifest.includedStores.length) errors.push('Backup does not contain any stores.')
  return {
    valid: errors.length === 0,
    sourceSchemaVersion: backup.manifest.schemaVersion,
    targetSchemaVersion,
    migrations: migrationNames,
    warnings,
    errors,
    recordCounts: actualCounts,
  }
}

export function migrateBackup(
  backup: BackupPackage,
  targetSchemaVersion: number,
  migrations: SchemaMigration[],
): BackupPackage {
  const inspection = inspectRestore(backup, targetSchemaVersion, migrations)
  if (!inspection.valid) throw new Error(inspection.errors.join(' '))
  let stores = structuredClone(backup.stores)
  let version = backup.manifest.schemaVersion
  while (version < targetSchemaVersion) {
    const migration = migrations.find((entry) => entry.fromVersion === version)
    if (!migration) throw new Error(`No migration from ${version}.`)
    stores = migration.migrate(stores)
    version = migration.toVersion
  }
  return createBackupPackage(stores, targetSchemaVersion, backup.manifest.createdBy, `Migrated from schema ${backup.manifest.schemaVersion}.`)
}
