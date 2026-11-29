import type { ID, ISODate, ValidationIssue } from './types'
import type { ComplaintCase, ServiceTranslation } from './continuityService'
import { complaintEscalations, complaintSla, validateComplaint, validateTranslation } from './continuityService'

export interface ComplaintInvestigation {
  id: ID
  complaintId: ID
  openedAt: string
  investigator: string
  allegation: string
  evidenceReferences: string[]
  interviewsCompleted: number
  determination?: 'substantiated' | 'partially-substantiated' | 'unsubstantiated' | 'inconclusive'
  findings: string[]
  correctiveActions: string[]
  completedAt?: string
  reviewedBy?: string
}

export interface NoticeTemplate {
  id: ID
  key: string
  purpose: 'acknowledgment' | 'status' | 'resolution' | 'appeal-rights'
  language: string
  subject: string
  body: string
  variables: string[]
  sourceTemplateId?: ID
  translation?: ServiceTranslation
  active: boolean
}

export interface ComplaintNotice {
  id: ID
  complaintId: ID
  templateId: ID
  language: string
  channel: 'email' | 'sms' | 'letter' | 'phone' | 'in-person'
  renderedSubject: string
  renderedBody: string
  createdAt: string
  createdBy: string
  approvedBy?: string
  sentAt?: string
  deliveryStatus: 'draft' | 'approved' | 'sent' | 'failed'
}

export function validateInvestigation(investigation: ComplaintInvestigation, complaint: ComplaintCase): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (investigation.complaintId !== complaint.id) issues.push({ field: 'complaintId', message: 'Investigation belongs to another complaint.' })
  if (!investigation.investigator.trim()) issues.push({ field: 'investigator', message: 'Investigator is required.' })
  if (investigation.allegation.trim().length < 10) issues.push({ field: 'allegation', message: 'Investigation requires a clear allegation.' })
  if (investigation.completedAt) {
    if (!investigation.determination) issues.push({ field: 'determination', message: 'Completed investigation requires a determination.' })
    if (!investigation.findings.length) issues.push({ field: 'findings', message: 'Completed investigation requires findings.' })
    if (!investigation.reviewedBy || investigation.reviewedBy === investigation.investigator) issues.push({ field: 'reviewedBy', message: 'Completed investigation requires independent review.' })
  }
  return issues
}

export function validateNoticeTemplate(template: NoticeTemplate, source?: NoticeTemplate): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!template.key.trim()) issues.push({ field: 'key', message: 'Notice key is required.' })
  if (!template.subject.trim() || template.body.trim().length < 10) issues.push({ field: 'body', message: 'Notice subject and meaningful body are required.' })
  const used = [...template.subject.matchAll(/\{\{(\w+)\}\}/g), ...template.body.matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1])
  const undeclared = used.filter((variable) => !template.variables.includes(variable))
  if (undeclared.length) issues.push({ field: 'variables', message: `Undeclared variables: ${[...new Set(undeclared)].join(', ')}.` })
  if (source && template.language !== source.language) {
    if (!template.translation) issues.push({ field: 'translation', message: 'Translated notice requires a translation record.' })
    else {
      const sourceTranslation: ServiceTranslation = { id: source.id, key: source.key, language: source.language, text: `${source.subject}\n${source.body}`, status: 'approved', reviewedBy: 'Source owner', reviewedAt: new Date().toISOString(), readingLevel: 'Plain language', notes: '' }
      issues.push(...validateTranslation(template.translation, sourceTranslation))
    }
  }
  return issues
}

export function renderComplaintNotice(
  complaint: ComplaintCase,
  template: NoticeTemplate,
  values: Record<string, string>,
  actor: string,
): ComplaintNotice {
  const complaintIssues = validateComplaint(complaint)
  const templateIssues = validateNoticeTemplate(template)
  if (complaintIssues.length || templateIssues.length) throw new Error([...complaintIssues, ...templateIssues].map((issue) => issue.message).join(' '))
  const missing = template.variables.filter((variable) => !values[variable]?.trim())
  if (missing.length) throw new Error(`Missing notice values: ${missing.join(', ')}.`)
  const replace = (text: string) => text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key])
  return {
    id: `notice-${complaint.id}-${template.purpose}`,
    complaintId: complaint.id,
    templateId: template.id,
    language: template.language,
    channel: complaint.communicationPreference === 'none' || !complaint.communicationPreference ? 'letter' : complaint.communicationPreference,
    renderedSubject: replace(template.subject),
    renderedBody: replace(template.body),
    createdAt: new Date().toISOString(),
    createdBy: actor,
    deliveryStatus: 'draft',
  }
}

export function approveComplaintNotice(notice: ComplaintNotice, approver: string): ComplaintNotice {
  if (notice.deliveryStatus !== 'draft') throw new Error('Only draft notices can be approved.')
  if (!approver.trim() || approver === notice.createdBy) throw new Error('Notice requires independent approval.')
  return { ...notice, deliveryStatus: 'approved', approvedBy: approver }
}

export function sendComplaintNotice(notice: ComplaintNotice, contactAllowed: boolean): ComplaintNotice {
  if (notice.deliveryStatus !== 'approved') throw new Error('Notice must be approved before sending.')
  if (!contactAllowed && !['letter', 'in-person'].includes(notice.channel)) throw new Error('Complaint contact permission does not allow this channel.')
  return { ...notice, deliveryStatus: 'sent', sentAt: new Date().toISOString() }
}

export function complaintQueue(cases: ComplaintCase[], asOf = new Date()): Array<{ complaint: ComplaintCase; urgency: number; escalations: string[] }> {
  return cases.map((complaint) => {
    const sla = complaintSla(complaint, asOf)
    const escalations = complaintEscalations(complaint)
    const urgency = (sla.acknowledgment === 'overdue' ? 50 : 0) + (sla.resolution === 'overdue' ? 30 : 0) + escalations.length * 10
    return { complaint, urgency, escalations }
  }).toSorted((a, b) => b.urgency - a.urgency || a.complaint.receivedAt.localeCompare(b.complaint.receivedAt))
}

export function appealDeadline(resolvedOn: ISODate, calendarDays: number): ISODate {
  if (!Number.isInteger(calendarDays) || calendarDays < 1) throw new Error('Appeal period must be a positive number of days.')
  const date = new Date(`${resolvedOn}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + calendarDays)
  return date.toISOString().slice(0, 10)
}
