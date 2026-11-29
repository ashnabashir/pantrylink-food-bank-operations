import { useMemo, useState } from 'react'
import {
  ArchiveRestore,
  BarChart3,
  BellRing,
  Check,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileClock,
  FileSpreadsheet,
  FormInput,
  History,
  KeyRound,
  MailCheck,
  Plus,
  Save,
  Send,
  ShieldCheck,
  TableProperties,
  Upload,
  UserCog,
  XCircle,
} from 'lucide-react'
import { Badge, Button, Card, CardHeader, EmptyState, Field, InlineAlert, PageHeader, Progress, Stat } from '../components/ui'
import { usePantry } from '../data/PantryContext'
import { useAdvanced } from '../data/AdvancedContext'
import type {
  ActorProfile,
  AudienceSegment,
  ColumnMapping,
  ConfigurableField,
  ConfigurableForm,
  ConfigurableResponse,
  ContactPreference,
  GovernedApproval,
  GovernanceRole,
  ImportSchema,
  MessageTemplateVersion,
  MetricDefinition,
  OutboundCampaign,
  ReportDefinition,
} from '../domain/dataGovernance'
import {
  authorize,
  calculateMetric,
  campaignReadiness,
  createBackupPackage,
  exportCsv,
  parseDelimited,
  planUndo,
  previewImport,
  renderMessage,
  selectSegmentAudience,
  validateForm,
  validateReport,
  validateResponse,
} from '../domain/dataGovernanceService'

type Workspace = 'communications' | 'forms' | 'imports' | 'reports' | 'audit' | 'access' | 'backup'

const now = new Date().toISOString()
const template: MessageTemplateVersion = {
  id: 'template-version-reminder-2',
  templateId: 'appointment-reminder',
  version: 2,
  channel: 'sms',
  language: 'English',
  body: 'Reminder: your pantry appointment is {{appointment_time}} at {{site_name}}. Call {{pantry_phone}} to reschedule.',
  variableKeys: ['appointment_time', 'site_name', 'pantry_phone'],
  status: 'approved',
  createdAt: now,
  createdBy: 'communications-editor',
  approvedAt: now,
  approvedBy: 'operations-supervisor',
  changeSummary: 'Clarified location and rescheduling instructions.',
}

const segment: AudienceSegment = {
  id: 'segment-upcoming',
  name: 'Upcoming confirmed appointments',
  entity: 'household',
  match: 'all',
  rules: [
    { id: 'rule-status', field: 'status', operator: 'equals', value: 'confirmed' },
    { id: 'rule-language', field: 'language', operator: 'in', values: ['English'] },
  ],
  excludeSuppressed: true,
  minimumAudienceSize: 1,
  createdAt: now,
  updatedAt: now,
}

const preferences: ContactPreference[] = [
  { id: 'preference-1', subjectType: 'household', subjectId: 'appointment-2', channel: 'sms', category: 'reminder', allowed: false, language: 'English', source: 'self-service', updatedAt: now, updatedBy: 'household' },
]

const campaign: OutboundCampaign = {
  id: 'campaign-reminder',
  name: 'Tomorrow appointment reminders',
  category: 'reminder',
  templateVersionId: template.id,
  segmentId: segment.id,
  status: 'draft',
  timeZone: 'Local',
  createdBy: 'local-operator',
  createdAt: now,
  estimatedRecipients: 0,
  sentCount: 0,
  deliveredCount: 0,
  failedCount: 0,
  suppressedCount: 0,
}

const householdSchema: ImportSchema = {
  entity: 'household',
  version: 1,
  naturalKey: ['caseNumber'],
  allowUpdates: true,
  maximumRows: 1000,
  fields: [
    { key: 'caseNumber', label: 'Case number', dataType: 'text', required: true, sensitive: false, unique: true, aliases: ['case_number', 'case'], description: 'Fictional operational case identifier.' },
    { key: 'displayName', label: 'Display alias', dataType: 'text', required: true, sensitive: false, unique: false, aliases: ['display_name', 'alias'], description: 'Privacy-safe household alias.' },
    { key: 'householdSize', label: 'Household size', dataType: 'integer', required: true, sensitive: false, unique: false, aliases: ['household_size', 'size'], minimum: 1, maximum: 25, description: 'Current household member count.' },
    { key: 'language', label: 'Preferred language', dataType: 'enum', required: true, sensitive: false, unique: false, aliases: ['preferred_language'], enumValues: ['English', 'Spanish', 'Arabic', 'French'], description: 'Preferred service language.' },
    { key: 'active', label: 'Active', dataType: 'boolean', required: true, sensitive: false, unique: false, aliases: ['is_active'], description: 'Whether the household receives active services.' },
  ],
}

const initialForm: ConfigurableForm = {
  id: 'form-accessibility',
  name: 'Service accommodation check',
  purpose: 'Capture minimum necessary service accommodation details before a distribution.',
  entityType: 'household',
  version: 1,
  status: 'draft',
  sections: [
    { id: 'section-service', title: 'Service needs', description: 'Operational accommodations only.', order: 1 },
    { id: 'section-confirm', title: 'Confirmation', description: 'Review and acknowledge.', order: 2 },
  ],
  fields: [
    { id: 'field-mode', sectionId: 'section-service', key: 'pickup_mode', label: 'Preferred pickup mode', helpText: 'Choose the most accessible option.', type: 'single-choice', required: true, sensitive: false, options: ['Curbside', 'Inside', 'Mobile stop', 'Proxy pickup'], order: 1 },
    { id: 'field-help', sectionId: 'section-service', key: 'loading_help', label: 'Loading assistance needed', helpText: 'This controls staging at pickup.', type: 'yes-no', required: true, sensitive: false, options: ['Yes', 'No'], order: 2 },
    { id: 'field-note', sectionId: 'section-service', key: 'accommodation_note', label: 'Accommodation note', helpText: 'Do not enter diagnoses or unrelated personal details.', type: 'long-text', required: false, sensitive: true, options: [], maximum: 300, order: 3 },
    { id: 'field-confirm', sectionId: 'section-confirm', key: 'details_confirmed', label: 'Details confirmed with household', helpText: 'Confirm before publishing.', type: 'acknowledgment', required: true, sensitive: false, options: [], order: 4 },
  ],
  confirmationText: 'Accommodation details were reviewed and are limited to service needs.',
  createdAt: now,
  updatedAt: now,
}

const metrics: MetricDefinition[] = [
  { id: 'metric-households', name: 'Households served', description: 'Distinct households with completed distributions.', source: 'distributions', measure: 'distinct-count', valueField: 'householdId', unit: 'households', privacyThreshold: 3, targetDirection: 'increase', owner: 'Programs', active: true },
  { id: 'metric-pounds', name: 'Pounds distributed', description: 'Total estimated product weight.', source: 'distributions', measure: 'sum', valueField: 'weight', unit: 'pounds', privacyThreshold: 1, targetDirection: 'increase', owner: 'Operations', active: true },
  { id: 'metric-no-show', name: 'Appointment completion', description: 'Completed appointments as a share of closed appointments.', source: 'appointments', measure: 'ratio', numerator: [{ field: 'status', operator: 'equals', value: 'completed' }], denominator: [{ field: 'closed', operator: 'equals', value: true }], unit: 'percent', privacyThreshold: 5, targetDirection: 'increase', owner: 'Client services', active: true },
]

const report: ReportDefinition = {
  id: 'report-service',
  name: 'Monthly service health',
  description: 'Privacy-thresholded service, inventory, and appointment indicators.',
  widgets: [
    { id: 'widget-households', title: 'Households served', metricId: 'metric-households', chart: 'scorecard', filters: [], width: 1, showTarget: true, target: 120 },
    { id: 'widget-pounds', title: 'Food distributed', metricId: 'metric-pounds', chart: 'bar', groupBy: 'week', filters: [], width: 2, showTarget: false },
    { id: 'widget-completion', title: 'Appointment completion', metricId: 'metric-no-show', chart: 'line', groupBy: 'week', filters: [], width: 2, showTarget: true, target: 85 },
  ],
  globalFilters: [],
  owner: 'Programs team',
  sharedWithRoles: ['role-supervisor', 'role-auditor'],
  status: 'published',
  createdAt: now,
  updatedAt: now,
}

const roles: GovernanceRole[] = [
  { id: 'role-intake', name: 'Intake specialist', description: 'Household intake and appointment work.', grants: [{ resource: 'households', actions: ['read', 'create', 'update'], scope: 'site', sensitiveFields: 'masked' }, { resource: 'appointments', actions: ['read', 'create', 'update'], scope: 'site', sensitiveFields: 'none' }], incompatibleRoleIds: ['role-auditor'], active: true, system: false },
  { id: 'role-supervisor', name: 'Operations supervisor', description: 'Approvals and site operations.', grants: [{ resource: '*', actions: ['read', 'create', 'update', 'approve'], scope: 'all', sensitiveFields: 'full' }], incompatibleRoleIds: [], active: true, system: true },
  { id: 'role-auditor', name: 'Read-only auditor', description: 'Oversight without operational mutation.', grants: [{ resource: '*', actions: ['read', 'export'], scope: 'all', sensitiveFields: 'masked' }], incompatibleRoleIds: ['role-intake'], active: true, system: true },
]

const localActor: ActorProfile = {
  id: 'local-operator',
  displayAlias: 'Local operator',
  roleIds: ['role-intake'],
  siteIds: ['main-pantry'],
  active: true,
  lastActiveAt: now,
}

export function DataGovernanceWorkspace() {
  const [workspace, setWorkspace] = useState<Workspace>('communications')
  const tabs: Array<{ id: Workspace; label: string; icon: typeof BellRing }> = [
    { id: 'communications', label: 'Communications', icon: BellRing },
    { id: 'forms', label: 'Form builder', icon: FormInput },
    { id: 'imports', label: 'Import & export', icon: FileSpreadsheet },
    { id: 'reports', label: 'Report builder', icon: BarChart3 },
    { id: 'audit', label: 'Audit & approvals', icon: History },
    { id: 'access', label: 'Roles & permissions', icon: KeyRound },
    { id: 'backup', label: 'Backup & restore', icon: ArchiveRestore },
  ]
  return (
    <>
      <PageHeader eyebrow="Administration" title="Data & governance workspace" description="Build safe communications, forms, imports, reports, approvals, access controls, and recoverable local backups." />
      <div className="ops-tabs wrap" role="tablist" aria-label="Data and governance workspaces">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} role="tab" aria-selected={workspace === id} className={workspace === id ? 'active' : ''} onClick={() => setWorkspace(id)}>
            <Icon aria-hidden="true" />{label}
          </button>
        ))}
      </div>
      {workspace === 'communications' && <Communications />}
      {workspace === 'forms' && <FormBuilder />}
      {workspace === 'imports' && <ImportExport />}
      {workspace === 'reports' && <ReportBuilder />}
      {workspace === 'audit' && <AuditApprovals />}
      {workspace === 'access' && <AccessControl />}
      {workspace === 'backup' && <BackupRestore />}
    </>
  )
}

function Communications() {
  const { state } = usePantry()
  const [appointmentTime, setAppointmentTime] = useState('Tomorrow at 10:30 AM')
  const [simulation, setSimulation] = useState(false)
  const appointmentRecords = state.appointments.map((appointment, index) => ({
    id: appointment.id,
    status: appointment.status === 'scheduled' ? 'confirmed' : appointment.status,
    language: index % 3 === 0 ? 'Spanish' : 'English',
    householdId: appointment.householdId,
  }))
  const audience = selectSegmentAudience(segment, appointmentRecords, preferences, campaign.category, template.channel)
  const rendered = renderMessage(template, { appointment_time: appointmentTime, site_name: state.settings.pantryName, pantry_phone: '(555) 010-0100' })
  const readiness = campaignReadiness({ ...campaign, estimatedRecipients: audience.selected.length }, template, segment)
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact">
        <Stat label="Eligible recipients" value={audience.selected.length} icon={<MailCheck />} />
        <Stat label="Preference suppressions" value={audience.suppressed.length} icon={<ShieldCheck />} />
        <Stat label="Template version" value={`v${template.version}`} />
        <Stat label="Readiness issues" value={readiness.length} />
      </div>
      <div className="dashboard-grid">
        <Card>
          <CardHeader title="Campaign setup" description="Tomorrow appointment reminders" action={<Badge tone={readiness.length ? 'warning' : 'success'}>{readiness.length ? 'Needs review' : 'Ready'}</Badge>} />
          <div className="ops-form-body">
            <Field label="Appointment time preview"><input value={appointmentTime} onChange={(event) => setAppointmentTime(event.target.value)} /></Field>
            <Field label="Audience segment"><select value={segment.id} disabled><option value={segment.id}>{segment.name}</option></select></Field>
            <div className="detail-list">
              <div><span>Match mode</span><strong>All rules</strong></div>
              <div><span>Rules</span><strong>{segment.rules.length}</strong></div>
              <div><span>Preference filtering</span><strong>Required</strong></div>
              <div><span>Minimum audience</span><strong>{segment.minimumAudienceSize}</strong></div>
            </div>
            <Button disabled={readiness.length > 0} onClick={() => setSimulation(true)}><Send /> Simulate send</Button>
            <InlineAlert tone="success">Simulation never contacts a real recipient or external provider.</InlineAlert>
          </div>
        </Card>
        <Card>
          <CardHeader title="Rendered preview" description={`${template.channel.toUpperCase()} · ${template.language} · approved version`} />
          <div className="message-preview"><p>{rendered.body}</p><small>{rendered.body.length} characters · destination is masked at delivery</small></div>
          {rendered.issues.length > 0 && <InlineAlert tone="danger">{rendered.issues.map((issue) => issue.message).join(' ')}</InlineAlert>}
          {simulation && <div className="simulation-result"><Check /><div><strong>Local delivery simulation complete</strong><span>{audience.selected.length} queued · {audience.suppressed.length} suppressed · 0 external requests</span></div></div>}
        </Card>
      </div>
      <Card>
        <CardHeader title="Template governance" description="Versioned content keeps approved messages stable while editors draft changes." action={<Button variant="secondary"><Plus /> New draft version</Button>} />
        <div className="responsive-table"><table><thead><tr><th>Version</th><th>Channel</th><th>Language</th><th>Status</th><th>Variables</th><th>Change summary</th></tr></thead><tbody><tr><td>v{template.version}</td><td>{template.channel}</td><td>{template.language}</td><td><Badge tone="success">{template.status}</Badge></td><td>{template.variableKeys.join(', ')}</td><td>{template.changeSummary}</td></tr></tbody></table></div>
      </Card>
    </div>
  )
}

function FormBuilder() {
  const [form, setForm] = useState(initialForm)
  const [selectedFieldId, setSelectedFieldId] = useState(form.fields[0].id)
  const [previewValues, setPreviewValues] = useState<Record<string, unknown>>({})
  const [published, setPublished] = useState(false)
  const selectedField = form.fields.find((field) => field.id === selectedFieldId)
  const formIssues = validateForm(form)
  const response: ConfigurableResponse = validateResponse(form, {
    id: 'response-preview',
    formId: form.id,
    formVersion: form.version,
    entityId: 'preview-household',
    values: previewValues,
    status: 'draft',
    issues: [],
  })
  function updateField(patch: Partial<ConfigurableField>) {
    setForm((current) => ({ ...current, updatedAt: new Date().toISOString(), fields: current.fields.map((field) => field.id === selectedFieldId ? { ...field, ...patch } : field) }))
  }
  function addField() {
    const id = `field-${Date.now()}`
    setForm((current) => ({ ...current, fields: [...current.fields, { id, sectionId: current.sections[0].id, key: `new_field_${current.fields.length + 1}`, label: 'New field', helpText: '', type: 'short-text', required: false, sensitive: false, options: [], order: current.fields.length + 1 }] }))
    setSelectedFieldId(id)
  }
  function publish() {
    if (formIssues.length) return
    setForm((current) => ({ ...current, status: 'published' }))
    setPublished(true)
  }
  return (
    <div className="workspace-stack">
      <div className="builder-toolbar">
        <div><strong>{form.name}</strong><Badge tone={form.status === 'published' ? 'success' : 'warning'}>{form.status} · v{form.version}</Badge></div>
        <div><Button variant="secondary" onClick={addField}><Plus /> Add field</Button><Button disabled={formIssues.length > 0} onClick={publish}><Save /> Publish version</Button></div>
      </div>
      {published && <InlineAlert tone="success">Version {form.version} published locally. Existing responses remain tied to their original version.</InlineAlert>}
      <div className="three-column-builder">
        <Card className="builder-outline">
          <CardHeader title="Outline" description={`${form.sections.length} sections · ${form.fields.length} fields`} />
          {form.sections.sort((left, right) => left.order - right.order).map((section) => (
            <div key={section.id} className="outline-section">
              <strong>{section.title}</strong>
              {form.fields.filter((field) => field.sectionId === section.id).sort((left, right) => left.order - right.order).map((field) => (
                <button key={field.id} className={field.id === selectedFieldId ? 'selected' : ''} onClick={() => setSelectedFieldId(field.id)}>
                  <FormInput /><span>{field.label}</span>{field.required && <em>Required</em>}<ChevronRight />
                </button>
              ))}
            </div>
          ))}
        </Card>
        <Card>
          <CardHeader title="Field settings" description="Keys stay stable after publication." />
          {selectedField ? <div className="ops-form-body">
            <Field label="Label"><input value={selectedField.label} onChange={(event) => updateField({ label: event.target.value })} /></Field>
            <Field label="Field key" hint="Lowercase letters, numbers, and underscores"><input value={selectedField.key} onChange={(event) => updateField({ key: event.target.value })} /></Field>
            <Field label="Type"><select value={selectedField.type} onChange={(event) => updateField({ type: event.target.value as ConfigurableField['type'] })}>{['short-text', 'long-text', 'number', 'date', 'single-choice', 'multiple-choice', 'yes-no', 'acknowledgment'].map((value) => <option key={value}>{value}</option>)}</select></Field>
            <Field label="Help text"><textarea rows={3} value={selectedField.helpText} onChange={(event) => updateField({ helpText: event.target.value })} /></Field>
            {['single-choice', 'multiple-choice', 'yes-no'].includes(selectedField.type) && <Field label="Options" hint="One option per line"><textarea rows={4} value={selectedField.options.join('\n')} onChange={(event) => updateField({ options: event.target.value.split('\n').filter(Boolean) })} /></Field>}
            <label className="check-row"><input type="checkbox" checked={selectedField.required} onChange={(event) => updateField({ required: event.target.checked })} /><span>Required response</span></label>
            <label className="check-row"><input type="checkbox" checked={selectedField.sensitive} onChange={(event) => updateField({ sensitive: event.target.checked })} /><span>Sensitive operational data</span></label>
          </div> : <EmptyState title="Select a field" description="Choose a field from the outline to edit it." />}
        </Card>
        <Card>
          <CardHeader title="Live response preview" description="Validation reflects the current draft." />
          <div className="ops-form-body">
            {form.fields.map((field) => <PreviewField key={field.id} field={field} value={previewValues[field.key]} onChange={(value) => setPreviewValues((current) => ({ ...current, [field.key]: value }))} error={response.issues.find((issue) => issue.field === field.key)?.message} />)}
            {response.issues.length ? <InlineAlert tone="warning">{response.issues.length} response issue(s) require attention.</InlineAlert> : <InlineAlert tone="success">Preview response passes all field rules.</InlineAlert>}
          </div>
        </Card>
      </div>
      {formIssues.length > 0 && <Card><CardHeader title="Definition issues" />{formIssues.map((issue) => <div className="issue-row" key={`${issue.field}-${issue.message}`}><XCircle /><span><strong>{issue.field}</strong>{issue.message}</span></div>)}</Card>}
    </div>
  )
}

function PreviewField({ field, value, onChange, error }: { field: ConfigurableField; value: unknown; onChange(value: unknown): void; error?: string }) {
  if (field.type === 'acknowledgment' || field.type === 'yes-no') return <Field label={field.label} error={error} hint={field.helpText}><select value={String(value ?? '')} onChange={(event) => onChange(event.target.value)}><option value="">Select…</option><option>Yes</option><option>No</option></select></Field>
  if (field.type === 'single-choice') return <Field label={field.label} error={error} hint={field.helpText}><select value={String(value ?? '')} onChange={(event) => onChange(event.target.value)}><option value="">Select…</option>{field.options.map((option) => <option key={option}>{option}</option>)}</select></Field>
  if (field.type === 'multiple-choice') return <Field label={field.label} error={error} hint={field.helpText}><select multiple value={Array.isArray(value) ? value.map(String) : []} onChange={(event) => onChange([...event.target.selectedOptions].map((option) => option.value))}>{field.options.map((option) => <option key={option}>{option}</option>)}</select></Field>
  if (field.type === 'long-text') return <Field label={field.label} error={error} hint={field.helpText}><textarea rows={3} value={String(value ?? '')} onChange={(event) => onChange(event.target.value)} /></Field>
  if (field.type === 'number') return <Field label={field.label} error={error} hint={field.helpText}><input type="number" value={String(value ?? '')} onChange={(event) => onChange(event.target.value === '' ? '' : Number(event.target.value))} /></Field>
  return <Field label={field.label} error={error} hint={field.helpText}><input type={field.type === 'date' ? 'date' : 'text'} value={String(value ?? '')} onChange={(event) => onChange(event.target.value)} /></Field>
}

function ImportExport() {
  const { state } = usePantry()
  const [csv, setCsv] = useState('case_number,display_name,household_size,preferred_language,is_active\nHH-9101,Maple Household,3,English,yes\nHH-9102,River Household,invalid,Spanish,yes\nHH-9103,Hill Household,2,French,no')
  const [mappings, setMappings] = useState<ColumnMapping[]>([
    { sourceColumn: 'case_number', targetField: 'caseNumber', transform: 'trim', ignored: false },
    { sourceColumn: 'display_name', targetField: 'displayName', transform: 'trim', ignored: false },
    { sourceColumn: 'household_size', targetField: 'householdSize', transform: 'number', ignored: false },
    { sourceColumn: 'preferred_language', targetField: 'language', transform: 'trim', ignored: false },
    { sourceColumn: 'is_active', targetField: 'active', transform: 'boolean', ignored: false },
  ])
  const [selectedRows, setSelectedRows] = useState<number[]>([])
  const [commitMessage, setCommitMessage] = useState('')
  const parsed = useMemo(() => {
    try { return { ...parseDelimited(csv), error: '' } } catch (reason) { return { headers: [], records: [], error: reason instanceof Error ? reason.message : 'Unable to parse file.' } }
  }, [csv])
  const preview = useMemo(() => parsed.error ? [] : previewImport(parsed.records, householdSchema, mappings, state.households.map((household) => ({ ...household }))), [mappings, parsed, state.households])
  const errors = preview.flatMap((row) => row.issues.filter((issue) => issue.severity === 'error'))
  const exportText = exportCsv(state.households.map((household) => ({ ...household })), [
    { field: 'caseNumber', heading: 'Case Number', format: 'raw', redact: false },
    { field: 'displayName', heading: 'Household Alias', format: 'raw', redact: false },
    { field: 'memberCount', heading: 'Members', format: 'number', redact: false },
    { field: 'phone', heading: 'Phone', format: 'raw', redact: true },
  ])
  function commit() {
    const chosen = preview.filter((row) => selectedRows.includes(row.rowNumber) && row.action !== 'blocked')
    setCommitMessage(`${chosen.length} row(s) passed a local commit simulation: ${chosen.filter((row) => row.action === 'create').length} create, ${chosen.filter((row) => row.action === 'update').length} update.`)
  }
  function downloadExport() {
    const blob = new Blob([exportText], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'pantrylink-households-redacted.csv'
    link.click()
    URL.revokeObjectURL(url)
  }
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Source rows" value={parsed.records.length} icon={<Upload />} /><Stat label="Ready rows" value={preview.filter((row) => row.action !== 'blocked').length} /><Stat label="Blocked rows" value={preview.filter((row) => row.action === 'blocked').length} /><Stat label="Cell errors" value={errors.length} /></div>
      <div className="dashboard-grid">
        <Card>
          <CardHeader title="1. Source file" description="Paste UTF-8 CSV content for a local preview." />
          <div className="ops-form-body"><Field label="CSV content" error={parsed.error}><textarea rows={9} value={csv} onChange={(event) => setCsv(event.target.value)} /></Field><InlineAlert tone="success">No source content is uploaded or transmitted.</InlineAlert></div>
        </Card>
        <Card>
          <CardHeader title="2. Column mapping" description={`${mappings.length} source columns mapped`} />
          <div className="mapping-list">{mappings.map((mapping, index) => <div key={mapping.sourceColumn}><strong>{mapping.sourceColumn}</strong><ChevronRight /><select value={mapping.targetField} onChange={(event) => setMappings((current) => current.map((entry, entryIndex) => entryIndex === index ? { ...entry, targetField: event.target.value } : entry))}>{householdSchema.fields.map((field) => <option key={field.key} value={field.key}>{field.label}</option>)}</select><select value={mapping.transform} onChange={(event) => setMappings((current) => current.map((entry, entryIndex) => entryIndex === index ? { ...entry, transform: event.target.value as ColumnMapping['transform'] } : entry))}>{['none', 'trim', 'uppercase', 'lowercase', 'date-us', 'date-iso', 'boolean', 'number'].map((value) => <option key={value}>{value}</option>)}</select></div>)}</div>
        </Card>
      </div>
      <Card>
        <CardHeader title="3. Validate and select rows" description="Blocked rows cannot be committed until corrected." action={<Button disabled={!selectedRows.length} onClick={commit}><ClipboardCheck /> Commit simulation</Button>} />
        <div className="responsive-table"><table><thead><tr><th><span className="sr-only">Select</span></th><th>Row</th><th>Action</th><th>Case</th><th>Alias</th><th>Size</th><th>Language</th><th>Validation</th></tr></thead><tbody>{preview.map((row) => <tr key={row.rowNumber}><td><input aria-label={`Select row ${row.rowNumber}`} type="checkbox" disabled={row.action === 'blocked'} checked={selectedRows.includes(row.rowNumber)} onChange={(event) => setSelectedRows((current) => event.target.checked ? [...current, row.rowNumber] : current.filter((entry) => entry !== row.rowNumber))} /></td><td>{row.rowNumber}</td><td><Badge tone={row.action === 'blocked' ? 'danger' : row.action === 'update' ? 'warning' : 'success'}>{row.action}</Badge></td><td>{String(row.normalized.caseNumber ?? '')}</td><td>{String(row.normalized.displayName ?? '')}</td><td>{String(row.normalized.householdSize ?? '')}</td><td>{String(row.normalized.language ?? '')}</td><td>{row.issues.length ? row.issues.map((issue) => issue.message).join(' ') : 'Ready'}</td></tr>)}</tbody></table></div>
        {commitMessage && <InlineAlert tone="success">{commitMessage}</InlineAlert>}
      </Card>
      <Card><CardHeader title="Safe export" description="Selected columns, explicit formatting, and field-level redaction." action={<Button variant="secondary" onClick={downloadExport}><Download /> Download redacted CSV</Button>} /><pre className="export-preview">{exportText.split('\r\n').slice(0, 4).join('\n')}</pre></Card>
    </div>
  )
}

function ReportBuilder() {
  const { state } = usePantry()
  const [selectedWidget, setSelectedWidget] = useState(report.widgets[0].id)
  const [dateRange, setDateRange] = useState('Last 30 days')
  const records = state.distributions.map((distribution, index) => ({
    householdId: distribution.householdId,
    weight: distribution.lines.reduce((sum, line) => sum + line.quantity * 1.25, 0),
    status: 'completed',
    week: `Week ${(index % 4) + 1}`,
  }))
  const results = metrics.map((metric) => calculateMetric(metric, metric.source === 'distributions' ? records : state.appointments.map((appointment) => ({ status: appointment.status === 'completed' ? 'completed' : appointment.status, closed: ['completed', 'no-show', 'cancelled'].includes(appointment.status) }))))
  const issues = validateReport(report, metrics)
  return (
    <div className="workspace-stack">
      <div className="builder-toolbar"><div><strong>{report.name}</strong><Badge tone="success">{report.status}</Badge></div><div><Field label="Date range"><select value={dateRange} onChange={(event) => setDateRange(event.target.value)}><option>Last 30 days</option><option>Current quarter</option><option>Fiscal year to date</option></select></Field><Button variant="secondary"><Save /> Save view</Button></div></div>
      <div className="report-canvas">
        {report.widgets.map((widget) => {
          const metric = metrics.find((entry) => entry.id === widget.metricId)
          const result = results.find((entry) => entry.metricId === widget.metricId)
          return <button key={widget.id} className={`report-widget width-${widget.width} ${selectedWidget === widget.id ? 'selected' : ''}`} onClick={() => setSelectedWidget(widget.id)}><div><span>{widget.title}</span><Badge>{widget.chart}</Badge></div><strong>{result?.suppressed ? 'Suppressed' : `${result?.value ?? 0}${metric?.unit === 'percent' ? '%' : ''}`}</strong><small>{result?.suppressed ? result.reason : `${result?.evaluatedRecords ?? 0} records · ${dateRange}`}</small>{widget.showTarget && <Progress value={Number(result?.value ?? 0)} max={widget.target ?? 100} label={`Target ${widget.target ?? 100}`} />}</button>
        })}
      </div>
      <div className="dashboard-grid">
        <Card><CardHeader title="Widget configuration" description="Measures remain centrally defined and reusable." /><div className="detail-list">{report.widgets.filter((widget) => widget.id === selectedWidget).map((widget) => <div key={widget.id} className="ops-form-body"><Field label="Title"><input value={widget.title} readOnly /></Field><Field label="Metric"><select value={widget.metricId} disabled>{metrics.map((metric) => <option key={metric.id} value={metric.id}>{metric.name}</option>)}</select></Field><Field label="Visualization"><select value={widget.chart} disabled><option>{widget.chart}</option></select></Field><Field label="Group by"><input value={widget.groupBy ?? 'None'} readOnly /></Field></div>)}</div></Card>
        <Card><CardHeader title="Privacy and scheduling" description="Small cohorts are suppressed before display or export." /><div className="ops-checklist">{metrics.map((metric) => <div key={metric.id}><ShieldCheck /><span>{metric.name}: threshold {metric.privacyThreshold}</span></div>)}</div><div className="schedule-card"><FileClock /><div><strong>Monthly operational review</strong><span>First business day · print preview · local simulation</span></div><Badge tone="info">Active</Badge></div>{issues.length ? <InlineAlert tone="danger">{issues.map((issue) => issue.message).join(' ')}</InlineAlert> : <InlineAlert tone="success">Report passes definition checks.</InlineAlert>}</Card>
      </div>
    </div>
  )
}

function AuditApprovals() {
  const { state } = usePantry()
  const [filter, setFilter] = useState('')
  const [approvalStatus, setApprovalStatus] = useState<Record<string, 'approved' | 'rejected'>>({})
  const displayed = state.audit.filter((event) => `${event.action} ${event.entityType} ${event.summary}`.toLocaleLowerCase().includes(filter.toLocaleLowerCase()))
  const sampleEvent = {
    id: 'audit-sample',
    occurredAt: now,
    actorId: 'local-operator',
    actorAlias: 'Local operator',
    action: 'update' as const,
    entityType: 'household',
    entityId: state.households[0]?.id ?? 'household-demo',
    summary: 'Updated household service language',
    reason: 'Household requested preference update',
    changes: [{ field: 'preferredLanguage', before: 'English', after: 'Spanish', classification: 'internal' as const }],
    correlationId: 'local-demo',
    reversible: true,
    source: 'user' as const,
  }
  const undo = planUndo(sampleEvent, { preferredLanguage: 'Spanish' })
  const approvals: GovernedApproval[] = [
    { id: 'approval-expense', policyId: 'policy-expense', entityType: 'expense', entityId: 'expense-104', action: 'approve', requestedBy: 'funding-coordinator', requestedAt: now, reason: 'Allocate refrigerated vehicle maintenance to transportation grant.', snapshot: { amount: 1250, category: 'transportation' }, status: 'pending', decisions: [] },
    { id: 'approval-adjustment', policyId: 'policy-adjustment', entityType: 'inventory-adjustment', entityId: 'adjustment-208', action: 'approve', requestedBy: 'inventory-operator', requestedAt: now, reason: 'Reconcile cycle count variance after recount.', snapshot: { quantity: -14, reason: 'cycle-count' }, status: 'pending', decisions: [] },
  ]
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Audit events" value={state.audit.length} icon={<History />} /><Stat label="Pending approvals" value={approvals.filter((entry) => !approvalStatus[entry.id]).length} /><Stat label="Reversible example" value={undo.allowed ? 'Yes' : 'No'} /><Stat label="Changed fields" value={sampleEvent.changes.length} /></div>
      <div className="dashboard-grid">
        <Card>
          <CardHeader title="Approval queue" description="Requester and approver duties remain separate." />
          <div className="approval-list">{approvals.map((approval) => <article key={approval.id}><div><Badge tone={approvalStatus[approval.id] === 'rejected' ? 'danger' : approvalStatus[approval.id] === 'approved' ? 'success' : 'warning'}>{approvalStatus[approval.id] ?? approval.status}</Badge><strong>{approval.entityType} · {approval.action}</strong><p>{approval.reason}</p><small>Requested by {approval.requestedBy}</small></div>{!approvalStatus[approval.id] && <div><Button variant="secondary" onClick={() => setApprovalStatus((current) => ({ ...current, [approval.id]: 'rejected' }))}>Reject</Button><Button onClick={() => setApprovalStatus((current) => ({ ...current, [approval.id]: 'approved' }))}>Approve</Button></div>}</article>)}</div>
        </Card>
        <Card>
          <CardHeader title="Safe undo preview" description={sampleEvent.summary} />
          <div className="change-diff"><div><span>Before</span><code>{String(sampleEvent.changes[0].before)}</code></div><ChevronRight /><div><span>After</span><code>{String(sampleEvent.changes[0].after)}</code></div></div>
          <div className="detail-list"><div><span>Reason</span><strong>{sampleEvent.reason}</strong></div><div><span>Current value matches event</span><strong>{undo.allowed ? 'Yes' : 'No'}</strong></div><div><span>Approval required</span><strong>{undo.requiresApproval ? 'Yes' : 'No'}</strong></div></div>
          <Button variant="secondary" disabled={!undo.allowed}><History /> Request undo</Button>
        </Card>
      </div>
      <Card>
        <CardHeader title="Audit history" description="Append-only operational history with human-readable summaries." action={<Field label="Filter events"><input type="search" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Action, entity, or summary" /></Field>} />
        {displayed.length ? <div className="responsive-table"><table><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Summary</th></tr></thead><tbody>{displayed.map((event) => <tr key={event.id}><td>{new Date(event.occurredAt).toLocaleString()}</td><td>{event.actor}</td><td><Badge>{event.action}</Badge></td><td>{event.entityType}</td><td>{event.summary}</td></tr>)}</tbody></table></div> : <EmptyState title="No matching audit events" description="Clear the filter or perform an operation that writes an audit event." />}
      </Card>
    </div>
  )
}

function AccessControl() {
  const [actor, setActor] = useState(localActor)
  const [resource, setResource] = useState('households')
  const [action, setAction] = useState<'read' | 'create' | 'update' | 'delete' | 'approve' | 'export'>('update')
  const decision = authorize(actor, roles, resource, action)
  return (
    <div className="workspace-stack">
      <div className="stats-grid compact"><Stat label="Active roles" value={roles.filter((role) => role.active).length} icon={<UserCog />} /><Stat label="Assigned roles" value={actor.roleIds.length} /><Stat label="Sites in scope" value={actor.siteIds.length} /><Stat label="Permission result" value={decision.allowed ? 'Allowed' : 'Denied'} /></div>
      <div className="dashboard-grid">
        <Card>
          <CardHeader title="Permission simulator" description="Test effective access before assigning a role." />
          <div className="ops-form-body"><Field label="Actor"><input value={actor.displayAlias} onChange={(event) => setActor({ ...actor, displayAlias: event.target.value })} /></Field><Field label="Resource"><select value={resource} onChange={(event) => setResource(event.target.value)}>{['households', 'appointments', 'inventory', 'expenses', 'audit', 'reports'].map((value) => <option key={value}>{value}</option>)}</select></Field><Field label="Action"><select value={action} onChange={(event) => setAction(event.target.value as typeof action)}>{['read', 'create', 'update', 'delete', 'approve', 'export'].map((value) => <option key={value}>{value}</option>)}</select></Field><div className={`permission-decision ${decision.allowed ? 'allowed' : 'denied'}`}>{decision.allowed ? <Check /> : <XCircle />}<div><strong>{decision.allowed ? 'Access allowed' : 'Access denied'}</strong><span>{decision.allowed ? `${decision.scope} scope · ${decision.sensitiveFields} sensitive fields` : decision.reasons.join(' ')}</span></div></div></div>
        </Card>
        <Card>
          <CardHeader title="Actor assignments" description="Incompatible duties are blocked at assignment time." />
          {roles.map((role) => <label className="role-assignment" key={role.id}><input type="checkbox" checked={actor.roleIds.includes(role.id)} onChange={(event) => setActor((current) => ({ ...current, roleIds: event.target.checked ? [...current.roleIds, role.id] : current.roleIds.filter((id) => id !== role.id) }))} /><span><strong>{role.name}</strong><small>{role.description}</small></span><Badge>{role.grants.length} grants</Badge></label>)}
          {decision.reasons.some((reason) => reason.includes('incompatible')) && <InlineAlert tone="danger">Incompatible role assignments violate separation of duties.</InlineAlert>}
        </Card>
      </div>
      <Card><CardHeader title="Role matrix" description="Explicit resource, action, scope, and field sensitivity grants." /><div className="responsive-table"><table><thead><tr><th>Role</th><th>Resource</th><th>Actions</th><th>Scope</th><th>Sensitive fields</th><th>Conflicts</th></tr></thead><tbody>{roles.flatMap((role) => role.grants.map((grant, index) => <tr key={`${role.id}-${grant.resource}`}><td>{index === 0 ? role.name : ''}</td><td>{grant.resource}</td><td>{grant.actions.join(', ')}</td><td>{grant.scope}</td><td>{grant.sensitiveFields}</td><td>{role.incompatibleRoleIds.map((id) => roles.find((entry) => entry.id === id)?.name ?? id).join(', ') || 'None'}</td></tr>))}</tbody></table></div></Card>
    </div>
  )
}

function BackupRestore() {
  const { state } = usePantry()
  const { state: advanced } = useAdvanced()
  const [backup, setBackup] = useState<ReturnType<typeof createBackupPackage> | null>(null)
  const [restoreText, setRestoreText] = useState('')
  const [restoreMessage, setRestoreMessage] = useState('')
  function create() {
    setBackup(createBackupPackage({ pantry: state, advanced }, 1, 'Local operator', 'Manual local recovery point.'))
  }
  function download() {
    if (!backup) return
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `pantrylink-backup-${backup.manifest.createdAt.slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
  }
  function inspect() {
    try {
      const parsed = JSON.parse(restoreText) as ReturnType<typeof createBackupPackage>
      if (parsed.manifest.product !== 'PantryLink') throw new Error('File is not a PantryLink backup.')
      if (!parsed.manifest.includedStores.includes('pantry')) throw new Error('Backup does not include the primary pantry store.')
      setRestoreMessage(`Inspection passed for schema ${parsed.manifest.schemaVersion}. ${Object.values(parsed.manifest.recordCounts).reduce((sum, value) => sum + value, 0)} record groups represented. Restore remains a separate confirmation step.`)
    } catch (reason) {
      setRestoreMessage(reason instanceof Error ? reason.message : 'Backup inspection failed.')
    }
  }
  return (
    <div className="workspace-stack">
      <div className="dashboard-grid">
        <Card>
          <CardHeader title="Create recovery point" description="Package both local stores with a manifest and deterministic checksum." />
          <div className="backup-contents"><div><TableProperties /><span>Primary pantry store</span><strong>{state.version}</strong></div><div><TableProperties /><span>Advanced operations store</span><strong>{advanced.version}</strong></div><div><ShieldCheck /><span>External secrets</span><strong>Excluded</strong></div><div><ArchiveRestore /><span>Encryption</span><strong>Use protected storage</strong></div></div>
          <div className="button-row"><Button onClick={create}><ArchiveRestore /> Create recovery point</Button><Button variant="secondary" disabled={!backup} onClick={download}><Download /> Download</Button></div>
          {backup && <InlineAlert tone="success">Backup ready · checksum {backup.manifest.checksum} · {backup.manifest.includedStores.length} stores</InlineAlert>}
        </Card>
        <Card>
          <CardHeader title="Inspect restore file" description="Inspection never changes active data." />
          <div className="ops-form-body"><Field label="Backup JSON" hint="Paste a PantryLink backup package"><textarea rows={10} value={restoreText} onChange={(event) => setRestoreText(event.target.value)} /></Field><Button variant="secondary" onClick={inspect}><Upload /> Inspect package</Button>{restoreMessage && <InlineAlert tone={restoreMessage.includes('passed') ? 'success' : 'danger'}>{restoreMessage}</InlineAlert>}</div>
        </Card>
      </div>
      <Card><CardHeader title="Restore runbook" description="A guarded restore is inspect, compare, confirm, apply, and verify." /><ol className="help-steps"><li><strong>Protect the current state</strong><span>Create and download a fresh recovery point before inspection.</span></li><li><strong>Inspect without mutation</strong><span>Validate product, format, checksum, schema path, stores, and record counts.</span></li><li><strong>Review differences</strong><span>Compare record counts and confirm the intended recovery point with a supervisor.</span></li><li><strong>Apply with explicit confirmation</strong><span>Restore both stores together to avoid cross-store references drifting.</span></li><li><strong>Verify critical workflows</strong><span>Open inventory, client services, distributions, permissions, and audit history.</span></li></ol></Card>
    </div>
  )
}
