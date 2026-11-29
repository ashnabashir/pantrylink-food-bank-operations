import { describe, expect, it } from 'vitest'
import type {
  ActorProfile,
  ApprovalPolicy,
  AudienceSegment,
  BackupPackage,
  ConfigurableForm,
  ConfigurableResponse,
  ContactPreference,
  GovernedApproval,
  GovernanceRole,
  ImportSchema,
  MessageTemplateVersion,
  MetricDefinition,
  ReportDefinition,
} from './dataGovernance'
import {
  applyReportFilters,
  authorize,
  calculateMetric,
  campaignReadiness,
  createBackupPackage,
  decideGovernedApproval,
  detectDutyConflicts,
  exportCsv,
  inspectRestore,
  migrateBackup,
  nextReportRun,
  parseDelimited,
  planUndo,
  previewImport,
  renderMessage,
  selectSegmentAudience,
  validateAudience,
  validateForm,
  validateReport,
  validateResponse,
  validateTemplateVersion,
} from './dataGovernanceService'

const approvedTemplate: MessageTemplateVersion = {
  id: 'version-1',
  templateId: 'reminder',
  version: 1,
  channel: 'sms',
  language: 'English',
  body: 'Hello {{alias}}, your appointment is {{time}}.',
  variableKeys: ['alias', 'time'],
  status: 'approved',
  createdAt: '2026-01-01T00:00:00Z',
  createdBy: 'editor',
  approvedAt: '2026-01-02T00:00:00Z',
  approvedBy: 'supervisor',
  changeSummary: 'Initial version',
}

const audience: AudienceSegment = {
  id: 'segment-1',
  name: 'Active English households',
  entity: 'household',
  match: 'all',
  rules: [
    { id: 'active', field: 'active', operator: 'equals', value: 'true' },
    { id: 'language', field: 'language', operator: 'in', values: ['English'] },
  ],
  excludeSuppressed: true,
  minimumAudienceSize: 1,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
}

const schema: ImportSchema = {
  entity: 'household',
  version: 1,
  naturalKey: ['caseNumber'],
  allowUpdates: true,
  maximumRows: 10,
  fields: [
    { key: 'caseNumber', label: 'Case number', dataType: 'text', required: true, sensitive: false, unique: true, aliases: [], description: '' },
    { key: 'size', label: 'Size', dataType: 'integer', required: true, sensitive: false, unique: false, aliases: [], minimum: 1, maximum: 20, description: '' },
    { key: 'active', label: 'Active', dataType: 'boolean', required: true, sensitive: false, unique: false, aliases: [], description: '' },
    { key: 'language', label: 'Language', dataType: 'enum', required: true, sensitive: false, unique: false, aliases: [], enumValues: ['English', 'Spanish'], description: '' },
  ],
}

const form: ConfigurableForm = {
  id: 'form-1',
  name: 'Pickup review',
  purpose: 'Capture operational pickup needs.',
  entityType: 'household',
  version: 2,
  status: 'published',
  sections: [{ id: 'section-1', title: 'Review', description: '', order: 1 }],
  fields: [
    { id: 'field-mode', sectionId: 'section-1', key: 'pickup_mode', label: 'Pickup mode', helpText: '', type: 'single-choice', required: true, sensitive: false, options: ['Inside', 'Curbside'], order: 1 },
    { id: 'field-count', sectionId: 'section-1', key: 'bag_count', label: 'Bag count', helpText: '', type: 'number', required: true, sensitive: false, options: [], minimum: 1, maximum: 10, order: 2 },
    { id: 'field-note', sectionId: 'section-1', key: 'note', label: 'Note', helpText: '', type: 'short-text', required: false, sensitive: true, options: [], pattern: '^[A-Za-z ]+$', order: 3 },
    { id: 'field-help', sectionId: 'section-1', key: 'help_detail', label: 'Help detail', helpText: '', type: 'short-text', required: true, sensitive: false, options: [], visibility: { fieldKey: 'pickup_mode', operator: 'equals', value: 'Curbside' }, order: 4 },
  ],
  confirmationText: 'Reviewed',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
}

const roles: GovernanceRole[] = [
  {
    id: 'operator',
    name: 'Operator',
    description: '',
    grants: [{ resource: 'households', actions: ['read', 'update'], scope: 'site', sensitiveFields: 'masked' }],
    incompatibleRoleIds: ['auditor'],
    active: true,
    system: false,
  },
  {
    id: 'approver',
    name: 'Approver',
    description: '',
    grants: [{ resource: 'expense', actions: ['read', 'approve'], scope: 'all', sensitiveFields: 'full' }],
    incompatibleRoleIds: [],
    active: true,
    system: false,
  },
  {
    id: 'auditor',
    name: 'Auditor',
    description: '',
    grants: [{ resource: '*', actions: ['read', 'export'], scope: 'all', sensitiveFields: 'masked' }],
    incompatibleRoleIds: ['operator'],
    active: true,
    system: false,
  },
]

describe('message templates and audiences', () => {
  it('accepts a complete approved template', () => {
    expect(validateTemplateVersion(approvedTemplate)).toEqual([])
  })

  it('requires an email subject', () => {
    const issues = validateTemplateVersion({ ...approvedTemplate, channel: 'email', subject: undefined })
    expect(issues.some((issue) => issue.field === 'subject')).toBe(true)
  })

  it('rejects unknown message variables', () => {
    const issues = validateTemplateVersion({ ...approvedTemplate, body: 'Hello {{unknown}}' })
    expect(issues.some((issue) => issue.message.includes('Unknown'))).toBe(true)
  })

  it('reports declared but unused variables', () => {
    const issues = validateTemplateVersion({ ...approvedTemplate, body: 'Static reminder' })
    expect(issues.some((issue) => issue.field === 'variableKeys')).toBe(true)
  })

  it('limits local SMS simulations to three segments', () => {
    const issues = validateTemplateVersion({ ...approvedTemplate, body: 'x'.repeat(481), variableKeys: [] })
    expect(issues.some((issue) => issue.message.includes('three'))).toBe(true)
  })

  it('renders all provided values', () => {
    const result = renderMessage(approvedTemplate, { alias: 'Maple household', time: '10:30' })
    expect(result.body).toBe('Hello Maple household, your appointment is 10:30.')
    expect(result.missing).toEqual([])
  })

  it('preserves placeholders and reports missing values', () => {
    const result = renderMessage(approvedTemplate, { alias: 'Maple household' })
    expect(result.body).toContain('{{time}}')
    expect(result.missing).toEqual(['time'])
  })

  it('validates audience rule values', () => {
    const invalid = { ...audience, rules: [{ id: 'rule', field: 'active', operator: 'equals' as const }] }
    expect(validateAudience(invalid).some((issue) => issue.field === 'rule')).toBe(true)
  })

  it('matches every rule in an all segment', () => {
    const result = selectSegmentAudience(audience, [
      { id: 'one', active: true, language: 'English' },
      { id: 'two', active: true, language: 'Spanish' },
      { id: 'three', active: false, language: 'English' },
    ], [], 'reminder', 'sms')
    expect(result.selected).toEqual(['one'])
  })

  it('honors explicit communication suppression', () => {
    const preferences: ContactPreference[] = [{
      id: 'preference-1',
      subjectType: 'household',
      subjectId: 'one',
      channel: 'sms',
      category: 'reminder',
      allowed: false,
      language: 'English',
      source: 'self-service',
      updatedAt: '2026-01-01T00:00:00Z',
      updatedBy: 'household',
    }]
    const result = selectSegmentAudience(audience, [{ id: 'one', active: true, language: 'English' }], preferences, 'reminder', 'sms')
    expect(result.selected).toEqual([])
    expect(result.suppressed[0].reason).toContain('preference')
  })

  it('requires approved content for campaign readiness', () => {
    const issues = campaignReadiness({
      id: 'campaign',
      name: 'Reminder campaign',
      category: 'reminder',
      templateVersionId: approvedTemplate.id,
      segmentId: audience.id,
      status: 'draft',
      timeZone: 'Local',
      createdBy: 'operator',
      createdAt: '2026-01-01T00:00:00Z',
      estimatedRecipients: 1,
      sentCount: 0,
      deliveredCount: 0,
      failedCount: 0,
      suppressedCount: 0,
    }, { ...approvedTemplate, status: 'draft', approvedAt: undefined, approvedBy: undefined }, audience)
    expect(issues.some((issue) => issue.message.includes('approved'))).toBe(true)
  })
})

describe('delimited import and safe export', () => {
  it('parses quoted commas and escaped quotes', () => {
    const parsed = parseDelimited('case,note\nHH-1,"Contains, comma"\nHH-2,"Says ""hello"""')
    expect(parsed.headers).toEqual(['case', 'note'])
    expect(parsed.records[0].note).toBe('Contains, comma')
    expect(parsed.records[1].note).toBe('Says "hello"')
  })

  it('supports Windows line endings', () => {
    const parsed = parseDelimited('case,size\r\nHH-1,2\r\nHH-2,3\r\n')
    expect(parsed.records).toHaveLength(2)
  })

  it('rejects duplicate headings without case sensitivity', () => {
    expect(() => parseDelimited('Case,case\none,two')).toThrow('unique')
  })

  it('rejects an unclosed quoted field', () => {
    expect(() => parseDelimited('case,note\nHH-1,"open')).toThrow('unclosed')
  })

  it('normalizes mapped import values', () => {
    const rows = previewImport([{ case: ' HH-1 ', size: '2', active: 'yes', language: 'English' }], schema, [
      { sourceColumn: 'case', targetField: 'caseNumber', transform: 'trim', ignored: false },
      { sourceColumn: 'size', targetField: 'size', transform: 'number', ignored: false },
      { sourceColumn: 'active', targetField: 'active', transform: 'boolean', ignored: false },
      { sourceColumn: 'language', targetField: 'language', transform: 'trim', ignored: false },
    ])
    expect(rows[0].normalized).toEqual({ caseNumber: 'HH-1', size: 2, active: true, language: 'English' })
    expect(rows[0].action).toBe('create')
  })

  it('identifies updates by a natural key', () => {
    const rows = previewImport([{ case: 'HH-1', size: '2', active: 'true', language: 'English' }], schema, [
      { sourceColumn: 'case', targetField: 'caseNumber', transform: 'none', ignored: false },
      { sourceColumn: 'size', targetField: 'size', transform: 'none', ignored: false },
      { sourceColumn: 'active', targetField: 'active', transform: 'none', ignored: false },
      { sourceColumn: 'language', targetField: 'language', transform: 'none', ignored: false },
    ], [{ id: 'existing', caseNumber: 'HH-1' }])
    expect(rows[0].action).toBe('update')
    expect(rows[0].existingId).toBe('existing')
  })

  it('blocks invalid integers and enum values', () => {
    const rows = previewImport([{ case: 'HH-1', size: '2.5', active: 'true', language: 'Unknown' }], schema, [
      { sourceColumn: 'case', targetField: 'caseNumber', transform: 'none', ignored: false },
      { sourceColumn: 'size', targetField: 'size', transform: 'none', ignored: false },
      { sourceColumn: 'active', targetField: 'active', transform: 'none', ignored: false },
      { sourceColumn: 'language', targetField: 'language', transform: 'none', ignored: false },
    ])
    expect(rows[0].action).toBe('blocked')
    expect(rows[0].issues.map((issue) => issue.code)).toEqual(expect.arrayContaining(['integer', 'enum']))
  })

  it('blocks updates when the schema disallows them', () => {
    const rows = previewImport([{ case: 'HH-1', size: '2', active: 'true', language: 'English' }], { ...schema, allowUpdates: false }, [
      { sourceColumn: 'case', targetField: 'caseNumber', transform: 'none', ignored: false },
      { sourceColumn: 'size', targetField: 'size', transform: 'none', ignored: false },
      { sourceColumn: 'active', targetField: 'active', transform: 'none', ignored: false },
      { sourceColumn: 'language', targetField: 'language', transform: 'none', ignored: false },
    ], [{ id: 'existing', caseNumber: 'HH-1' }])
    expect(rows[0].issues.some((issue) => issue.code === 'duplicate')).toBe(true)
  })

  it('rejects duplicate target mappings', () => {
    expect(() => previewImport([{ first: 'HH-1', second: 'HH-2' }], schema, [
      { sourceColumn: 'first', targetField: 'caseNumber', transform: 'none', ignored: false },
      { sourceColumn: 'second', targetField: 'caseNumber', transform: 'none', ignored: false },
    ])).toThrow('Multiple columns')
  })

  it('enforces schema row limits', () => {
    expect(() => previewImport(new Array(11).fill({}), schema, [])).toThrow('row limit')
  })

  it('quotes CSV values and redacts selected fields', () => {
    const csv = exportCsv([{ alias: 'River, Household', phone: '5550100100', active: true }], [
      { field: 'alias', heading: 'Alias', format: 'raw', redact: false },
      { field: 'phone', heading: 'Phone', format: 'raw', redact: true },
      { field: 'active', heading: 'Active', format: 'boolean', redact: false },
    ])
    expect(csv).toContain('"River, Household"')
    expect(csv).toContain('[REDACTED]')
    expect(csv).toContain('Yes')
    expect(csv).not.toContain('5550100100')
  })
})

describe('forms and responses', () => {
  it('accepts a coherent form', () => {
    expect(validateForm(form)).toEqual([])
  })

  it('rejects duplicate field keys', () => {
    const duplicate = { ...form, fields: [...form.fields, { ...form.fields[0], id: 'duplicate' }] }
    expect(validateForm(duplicate).some((issue) => issue.message.includes('unique'))).toBe(true)
  })

  it('rejects choice fields without options', () => {
    const changed = { ...form, fields: form.fields.map((field) => field.id === 'field-mode' ? { ...field, options: [] } : field) }
    expect(validateForm(changed).some((issue) => issue.message.includes('options'))).toBe(true)
  })

  it('rejects invalid regular expressions', () => {
    const changed = { ...form, fields: form.fields.map((field) => field.id === 'field-note' ? { ...field, pattern: '[' } : field) }
    expect(validateForm(changed).some((issue) => issue.message.includes('pattern'))).toBe(true)
  })

  it('validates a complete response', () => {
    const response: ConfigurableResponse = {
      id: 'response',
      formId: form.id,
      formVersion: form.version,
      entityId: 'household',
      values: { pickup_mode: 'Inside', bag_count: 3, note: 'Side door' },
      status: 'draft',
      issues: [],
    }
    expect(validateResponse(form, response).issues).toEqual([])
  })

  it('requires visible conditional fields', () => {
    const response: ConfigurableResponse = {
      id: 'response',
      formId: form.id,
      formVersion: form.version,
      entityId: 'household',
      values: { pickup_mode: 'Curbside', bag_count: 3 },
      status: 'draft',
      issues: [],
    }
    expect(validateResponse(form, response).issues.some((issue) => issue.field === 'help_detail')).toBe(true)
  })

  it('does not require a hidden conditional field', () => {
    const response: ConfigurableResponse = {
      id: 'response',
      formId: form.id,
      formVersion: form.version,
      entityId: 'household',
      values: { pickup_mode: 'Inside', bag_count: 3 },
      status: 'draft',
      issues: [],
    }
    expect(validateResponse(form, response).issues.some((issue) => issue.field === 'help_detail')).toBe(false)
  })

  it('checks response version', () => {
    const response: ConfigurableResponse = {
      id: 'response',
      formId: form.id,
      formVersion: 1,
      entityId: 'household',
      values: { pickup_mode: 'Inside', bag_count: 3 },
      status: 'draft',
      issues: [],
    }
    expect(validateResponse(form, response).issues.some((issue) => issue.field === 'formId')).toBe(true)
  })

  it('rejects unknown response fields', () => {
    const response: ConfigurableResponse = {
      id: 'response',
      formId: form.id,
      formVersion: form.version,
      entityId: 'household',
      values: { pickup_mode: 'Inside', bag_count: 3, unknown: 'value' },
      status: 'draft',
      issues: [],
    }
    expect(validateResponse(form, response).issues.some((issue) => issue.field === 'unknown')).toBe(true)
  })

  it('enforces numeric limits and patterns', () => {
    const response: ConfigurableResponse = {
      id: 'response',
      formId: form.id,
      formVersion: form.version,
      entityId: 'household',
      values: { pickup_mode: 'Inside', bag_count: 11, note: 'Invalid 123' },
      status: 'draft',
      issues: [],
    }
    const issues = validateResponse(form, response).issues
    expect(issues.some((issue) => issue.field === 'bag_count')).toBe(true)
    expect(issues.some((issue) => issue.field === 'note')).toBe(true)
  })
})

describe('metrics and reports', () => {
  const countMetric: MetricDefinition = { id: 'count', name: 'Count', description: '', source: 'demo', measure: 'count', unit: 'count', privacyThreshold: 2, targetDirection: 'increase', owner: 'owner', active: true }
  const sumMetric: MetricDefinition = { ...countMetric, id: 'sum', measure: 'sum', valueField: 'amount' }

  it('suppresses metrics below their privacy threshold', () => {
    expect(calculateMetric(countMetric, [{ id: 'one' }]).suppressed).toBe(true)
  })

  it('counts records at or above the threshold', () => {
    expect(calculateMetric(countMetric, [{ id: 'one' }, { id: 'two' }]).value).toBe(2)
  })

  it('sums numeric fields and ignores nonnumeric values', () => {
    expect(calculateMetric(sumMetric, [{ amount: 2.5 }, { amount: '3.25' }, { amount: 'invalid' }]).value).toBe(5.75)
  })

  it('calculates a distinct count', () => {
    const metric = { ...countMetric, measure: 'distinct-count' as const, valueField: 'household' }
    expect(calculateMetric(metric, [{ household: 'one' }, { household: 'one' }, { household: 'two' }]).value).toBe(2)
  })

  it('calculates average, minimum, and maximum values', () => {
    const records = [{ amount: 2 }, { amount: 4 }, { amount: 9 }]
    expect(calculateMetric({ ...sumMetric, measure: 'average' }, records).value).toBe(5)
    expect(calculateMetric({ ...sumMetric, measure: 'minimum' }, records).value).toBe(2)
    expect(calculateMetric({ ...sumMetric, measure: 'maximum' }, records).value).toBe(9)
  })

  it('calculates ratio measures', () => {
    const metric: MetricDefinition = {
      ...countMetric,
      measure: 'ratio',
      numerator: [{ field: 'status', operator: 'equals', value: 'complete' }],
      denominator: [{ field: 'closed', operator: 'equals', value: true }],
    }
    const result = calculateMetric(metric, [{ status: 'complete', closed: true }, { status: 'missed', closed: true }, { status: 'open', closed: false }])
    expect(result.value).toBe(50)
    expect(result.numerator).toBe(1)
    expect(result.denominator).toBe(2)
  })

  it('applies all report filters', () => {
    const result = applyReportFilters([{ site: 'north', count: 4 }, { site: 'south', count: 7 }, { site: 'north', count: 9 }], [
      { field: 'site', operator: 'equals', value: 'north' },
      { field: 'count', operator: 'greater-than', value: 5 },
    ])
    expect(result).toEqual([{ site: 'north', count: 9 }])
  })

  it('validates missing and inactive widget metrics', () => {
    const report: ReportDefinition = {
      id: 'report',
      name: 'Demo report',
      description: '',
      widgets: [{ id: 'widget', title: 'Missing', metricId: 'missing', chart: 'table', filters: [], width: 1, showTarget: false }],
      globalFilters: [],
      owner: 'owner',
      sharedWithRoles: [],
      status: 'draft',
      createdAt: '',
      updatedAt: '',
    }
    expect(validateReport(report, [countMetric]).some((issue) => issue.message.includes('missing'))).toBe(true)
  })

  it('computes a future weekly schedule time', () => {
    const next = nextReportRun({ id: 'schedule', reportId: 'report', frequency: 'weekly', dayOfWeek: 1, runAt: '09:30', timeZone: 'UTC', recipients: [], format: 'csv', active: true, nextRunAt: '' }, new Date('2026-01-06T12:00:00Z'))
    expect(new Date(next).getUTCDay()).toBe(1)
    expect(next).toContain('09:30:00')
  })
})

describe('permissions, approvals, audit undo, and backup', () => {
  const actor: ActorProfile = { id: 'operator-1', displayAlias: 'Operator', roleIds: ['operator'], siteIds: ['north'], active: true }

  it('grants an assigned role action', () => {
    const result = authorize(actor, roles, 'households', 'update')
    expect(result.allowed).toBe(true)
    expect(result.scope).toBe('site')
    expect(result.sensitiveFields).toBe('masked')
  })

  it('denies a missing action', () => {
    expect(authorize(actor, roles, 'households', 'delete').allowed).toBe(false)
  })

  it('denies inactive actors', () => {
    expect(authorize({ ...actor, active: false }, roles, 'households', 'read').reasons).toContain('Actor is inactive.')
  })

  it('detects incompatible role assignments', () => {
    const result = authorize({ ...actor, roleIds: ['operator', 'auditor'] }, roles, 'households', 'read')
    expect(result.reasons.some((reason) => reason.includes('incompatible'))).toBe(true)
  })

  it('detects self-approval', () => {
    const approval: GovernedApproval = { id: 'approval', policyId: 'policy', entityType: 'expense', entityId: 'expense', action: 'approve', requestedBy: actor.id, requestedAt: '', reason: '', snapshot: {}, status: 'pending', decisions: [] }
    const policy: ApprovalPolicy = { id: 'policy', name: 'Expense approval', entityType: 'expense', action: 'approve', minimumApprovers: 1, requiredRoleIds: ['operator'], requesterCannotApprove: true, active: true }
    expect(detectDutyConflicts(actor, roles, approval, policy)[0].code).toBe('self-approval')
  })

  it('requires a permitted approver role', () => {
    const approval: GovernedApproval = { id: 'approval', policyId: 'policy', entityType: 'expense', entityId: 'expense', action: 'approve', requestedBy: 'requester', requestedAt: '', reason: '', snapshot: {}, status: 'pending', decisions: [] }
    const policy: ApprovalPolicy = { id: 'policy', name: 'Expense approval', entityType: 'expense', action: 'approve', minimumApprovers: 1, requiredRoleIds: ['approver'], requesterCannotApprove: true, active: true }
    expect(() => decideGovernedApproval(approval, policy, actor, roles, 'approve', 'Reviewed')).toThrow('role')
  })

  it('approves after the required decision count', () => {
    const approver = { ...actor, id: 'approver-1', roleIds: ['approver'] }
    const approval: GovernedApproval = { id: 'approval', policyId: 'policy', entityType: 'expense', entityId: 'expense', action: 'approve', requestedBy: 'requester', requestedAt: '', reason: '', snapshot: {}, status: 'pending', decisions: [] }
    const policy: ApprovalPolicy = { id: 'policy', name: 'Expense approval', entityType: 'expense', action: 'approve', minimumApprovers: 1, requiredRoleIds: ['approver'], requesterCannotApprove: true, active: true }
    expect(decideGovernedApproval(approval, policy, approver, roles, 'approve', 'Reviewed').status).toBe('approved')
  })

  it('requires a useful rejection comment', () => {
    const approver = { ...actor, id: 'approver-1', roleIds: ['approver'] }
    const approval: GovernedApproval = { id: 'approval', policyId: 'policy', entityType: 'expense', entityId: 'expense', action: 'approve', requestedBy: 'requester', requestedAt: '', reason: '', snapshot: {}, status: 'pending', decisions: [] }
    const policy: ApprovalPolicy = { id: 'policy', name: 'Expense approval', entityType: 'expense', action: 'approve', minimumApprovers: 1, requiredRoleIds: ['approver'], requesterCannotApprove: true, active: true }
    expect(() => decideGovernedApproval(approval, policy, approver, roles, 'reject', 'No')).toThrow('comment')
  })

  it('plans an inverse patch when current state matches', () => {
    const plan = planUndo({
      id: 'event',
      occurredAt: '',
      actorId: actor.id,
      actorAlias: actor.displayAlias,
      action: 'update',
      entityType: 'household',
      entityId: 'household',
      summary: 'Updated language',
      changes: [{ field: 'language', before: 'English', after: 'Spanish', classification: 'internal' }],
      correlationId: 'correlation',
      reversible: true,
      source: 'user',
    }, { language: 'Spanish' })
    expect(plan.allowed).toBe(true)
    expect(plan.inversePatch).toEqual({ language: 'English' })
  })

  it('blocks undo when the entity changed later', () => {
    const plan = planUndo({
      id: 'event',
      occurredAt: '',
      actorId: actor.id,
      actorAlias: actor.displayAlias,
      action: 'update',
      entityType: 'household',
      entityId: 'household',
      summary: 'Updated language',
      changes: [{ field: 'language', before: 'English', after: 'Spanish', classification: 'internal' }],
      correlationId: 'correlation',
      reversible: true,
      source: 'user',
    }, { language: 'French' })
    expect(plan.allowed).toBe(false)
    expect(plan.reasons[0]).toContain('changed after')
  })

  it('creates a deterministic backup manifest', () => {
    const backup = createBackupPackage({ households: [{ id: 'one' }], lots: [] }, 2, 'operator', 'test', '2026-01-01T00:00:00Z')
    expect(backup.manifest.recordCounts).toEqual({ households: 1, lots: 0 })
    expect(backup.manifest.includedStores).toEqual(['households', 'lots'])
    expect(backup.manifest.checksum).toHaveLength(8)
  })

  it('detects backup payload tampering', () => {
    const backup = createBackupPackage({ households: [{ id: 'one' }] }, 1, 'operator')
    backup.stores.households = [{ id: 'changed' }]
    const inspection = inspectRestore(backup, 1, [])
    expect(inspection.valid).toBe(false)
    expect(inspection.errors.some((error) => error.includes('checksum'))).toBe(true)
  })

  it('reports a missing migration path', () => {
    const backup = createBackupPackage({ households: [] }, 1, 'operator')
    const inspection = inspectRestore(backup, 2, [])
    expect(inspection.errors.some((error) => error.includes('No migration'))).toBe(true)
  })

  it('migrates stores through a declared path', () => {
    const backup = createBackupPackage({ households: [] }, 1, 'operator')
    const migrated = migrateBackup(backup, 2, [{
      id: 'add-settings',
      fromVersion: 1,
      toVersion: 2,
      description: 'Add settings store',
      migrate(stores) { return { ...stores, settings: { theme: 'system' } } },
    }])
    expect(migrated.manifest.schemaVersion).toBe(2)
    expect(migrated.stores.settings).toEqual({ theme: 'system' })
  })

  it('warns that local backup packages are not encrypted', () => {
    const backup = createBackupPackage({ households: [] }, 1, 'operator')
    expect(inspectRestore(backup, 1, []).warnings.some((warning) => warning.includes('not encrypted'))).toBe(true)
  })

  it('rejects a foreign backup product', () => {
    const backup = createBackupPackage({ households: [] }, 1, 'operator') as BackupPackage
    Object.assign(backup.manifest, { product: 'Other' })
    expect(inspectRestore(backup, 1, []).valid).toBe(false)
  })
})
