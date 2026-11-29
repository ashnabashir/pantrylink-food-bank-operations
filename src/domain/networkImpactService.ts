import type { ID, ISODate, ValidationIssue } from './types'

export type ComplianceState = 'not-started' | 'submitted' | 'review' | 'approved' | 'expired' | 'suspended'
export type CredentialState = 'pending' | 'active' | 'expiring' | 'expired' | 'revoked'
export type GrantMilestoneState = 'planned' | 'in-progress' | 'at-risk' | 'completed' | 'missed'

export interface AgencyProfile {
  id: ID
  agencyCode: string
  name: string
  serviceAreas: string[]
  programs: string[]
  active: boolean
  primaryContactRole: string
  email: string
  phone: string
  storageZones: Array<'ambient' | 'refrigerated' | 'frozen'>
  maximumPallets: number
  monthlyHouseholdCapacity: number
  languages: string[]
  accessibilityFeatures: string[]
  agreementStartsOn: ISODate
  agreementEndsOn: ISODate
  orderLeadDays: number
  deliveryDays: number[]
  notes: string
}

export interface ComplianceRequirement {
  id: ID
  name: string
  category: 'agreement' | 'insurance' | 'food-safety' | 'civil-rights' | 'reporting' | 'storage' | 'training'
  required: boolean
  expires: boolean
  renewalLeadDays: number
  instructions: string
}

export interface AgencyComplianceRecord {
  id: ID
  agencyId: ID
  requirementId: ID
  state: ComplianceState
  metadataReference?: string
  submittedOn?: ISODate
  reviewedOn?: ISODate
  reviewedBy?: string
  effectiveOn?: ISODate
  expiresOn?: ISODate
  findings: string[]
  correctiveActionDueOn?: ISODate
  notes: string
}

export interface AgencyCatalogItem {
  id: ID
  itemId: ID
  description: string
  unit: string
  availableQuantity: number
  maximumPerOrder: number
  minimumOrderQuantity: number
  storageZone: AgencyProfile['storageZones'][number]
  programRestrictions: string[]
  availableFrom: ISODate
  availableThrough?: ISODate
  active: boolean
}

export interface AgencyOrder {
  id: ID
  number: string
  agencyId: ID
  programId: ID
  requestedOn: ISODate
  neededOn: ISODate
  status: 'draft' | 'submitted' | 'review' | 'approved' | 'allocated' | 'dispatched' | 'received' | 'cancelled'
  lines: AgencyOrderLine[]
  submittedBy: string
  approvedBy?: string
  notes: string
}

export interface AgencyOrderLine {
  id: ID
  catalogItemId: ID
  requestedQuantity: number
  approvedQuantity: number
  allocatedQuantity: number
  substitutionAllowed: boolean
  notes: string
}

export interface AgencyAllocationPolicy {
  id: ID
  name: string
  programId: ID
  method: 'equal-share' | 'households-served' | 'capacity-weighted' | 'priority-score'
  reservePercent: number
  minimumShare: number
  maximumShare?: number
  priorityServiceAreas: string[]
  active: boolean
}

export interface AgencyAllocation {
  agencyId: ID
  requested: number
  recommended: number
  approved: number
  score: number
  reasons: string[]
}

export interface AgencyMonthlyReport {
  id: ID
  agencyId: ID
  month: string
  householdsServed: number
  peopleServed: number
  newHouseholds: number
  poundsDistributed: number
  distributions: number
  serviceAreaCounts: Record<string, number>
  demographicCounts: Record<string, number>
  inventoryOnHand: number
  wastePounds: number
  incidents: number
  submittedAt?: string
  submittedBy?: string
  status: 'draft' | 'submitted' | 'accepted' | 'returned'
  returnReason?: string
}

export interface VolunteerCredential {
  id: ID
  volunteerId: ID
  credentialType: 'background-check' | 'food-handler' | 'driver-license' | 'first-aid' | 'forklift' | 'confidentiality' | 'civil-rights'
  state: CredentialState
  issuedOn?: ISODate
  expiresOn?: ISODate
  metadataReference?: string
  verifiedBy?: string
  verifiedOn?: ISODate
  restrictions: string[]
  notes: string
}

export interface VolunteerAvailability {
  id: ID
  volunteerId: ID
  startsOn: ISODate
  endsOn?: ISODate
  weekdays: number[]
  earliestStart: string
  latestEnd: string
  maximumHoursPerWeek: number
  preferredSites: ID[]
  unavailableDates: ISODate[]
  notes: string
}

export interface ShiftRequirement {
  skill: string
  minimumPeople: number
  credentialTypes: VolunteerCredential['credentialType'][]
}

export interface PlannedShift {
  id: ID
  siteId: ID
  title: string
  startsAt: string
  endsAt: string
  minimumPeople: number
  maximumPeople: number
  requirements: ShiftRequirement[]
  assignedVolunteerIds: ID[]
  waitlistedVolunteerIds: ID[]
  status: 'draft' | 'open' | 'filled' | 'in-progress' | 'completed' | 'cancelled'
}

export interface ShiftAssignmentDecision {
  volunteerId: ID
  allowed: boolean
  reasons: string[]
  warnings: string[]
  credentialCoverage: Record<string, boolean>
  projectedWeeklyHours: number
}

export interface TimeEntry {
  id: ID
  volunteerId: ID
  shiftId?: ID
  siteId: ID
  startsAt: string
  endsAt: string
  breakMinutes: number
  source: 'kiosk' | 'staff' | 'import'
  status: 'draft' | 'submitted' | 'approved' | 'rejected' | 'corrected'
  submittedBy: string
  approvedBy?: string
  correctionReason?: string
  notes: string
}

export interface GrantAgreement {
  id: ID
  grantCode: string
  name: string
  funder: string
  status: 'prospect' | 'application' | 'awarded' | 'active' | 'closeout' | 'closed'
  startsOn: ISODate
  endsOn: ISODate
  awardAmount: number
  matchRequired: number
  indirectRatePercent: number
  programIds: ID[]
  restrictions: string[]
  reportingSchedule: 'monthly' | 'quarterly' | 'semiannual' | 'annual'
  owner: string
  financeOwner: string
  approvedBy?: string
}

export interface GrantMilestone {
  id: ID
  grantId: ID
  title: string
  description: string
  dueOn: ISODate
  state: GrantMilestoneState
  owner: string
  target: number
  actual: number
  unit: string
  evidenceReferences: string[]
  risks: string[]
  completedOn?: ISODate
}

export interface GrantReport {
  id: ID
  grantId: ID
  periodStartsOn: ISODate
  periodEndsOn: ISODate
  dueOn: ISODate
  status: 'draft' | 'review' | 'approved' | 'submitted' | 'accepted' | 'returned'
  financialActual: number
  financialBudget: number
  outcomeResults: Array<{ milestoneId: ID; target: number; actual: number; narrative: string }>
  challenges: string
  correctiveActions: string
  preparedBy: string
  approvedBy?: string
  submittedAt?: string
}

export function validateAgency(profile: AgencyProfile): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!/^[A-Z0-9-]{2,12}$/.test(profile.agencyCode)) issues.push({ field: 'agencyCode', message: 'Agency code must use uppercase letters, numbers, or hyphens.' })
  if (profile.name.trim().length < 3) issues.push({ field: 'name', message: 'Agency name is required.' })
  if (!profile.serviceAreas.length) issues.push({ field: 'serviceAreas', message: 'Agency requires at least one service area.' })
  if (!profile.storageZones.length) issues.push({ field: 'storageZones', message: 'Agency requires at least one storage capability.' })
  if (profile.maximumPallets < 0 || profile.monthlyHouseholdCapacity < 0) issues.push({ field: 'capacity', message: 'Agency capacity cannot be negative.' })
  if (profile.agreementEndsOn <= profile.agreementStartsOn) issues.push({ field: 'agreementEndsOn', message: 'Agreement end must follow start.' })
  if (profile.orderLeadDays < 0) issues.push({ field: 'orderLeadDays', message: 'Order lead days cannot be negative.' })
  if (profile.deliveryDays.some((day) => day < 0 || day > 6)) issues.push({ field: 'deliveryDays', message: 'Delivery weekdays must be between zero and six.' })
  return issues
}

export function complianceSummary(
  agency: AgencyProfile,
  requirements: ComplianceRequirement[],
  records: AgencyComplianceRecord[],
  asOf: ISODate,
): { compliant: boolean; percent: number; missing: string[]; expiring: string[]; blocking: string[] } {
  const required = requirements.filter((requirement) => requirement.required)
  const missing: string[] = []
  const expiring: string[] = []
  const blocking: string[] = []
  for (const requirement of required) {
    const record = records.find((entry) => entry.agencyId === agency.id && entry.requirementId === requirement.id)
    if (!record || !['approved'].includes(record.state)) {
      missing.push(requirement.name)
      blocking.push(`${requirement.name} is not approved.`)
      continue
    }
    if (requirement.expires && record.expiresOn) {
      const days = Math.ceil((new Date(`${record.expiresOn}T12:00:00Z`).getTime() - new Date(`${asOf}T12:00:00Z`).getTime()) / 86400000)
      if (days < 0) blocking.push(`${requirement.name} expired.`)
      else if (days <= requirement.renewalLeadDays) expiring.push(requirement.name)
    }
    if (record.findings.length && record.correctiveActionDueOn && record.correctiveActionDueOn < asOf) blocking.push(`${requirement.name} has overdue corrective action.`)
  }
  const approved = required.filter((requirement) => records.some((record) => record.agencyId === agency.id && record.requirementId === requirement.id && record.state === 'approved' && (!record.expiresOn || record.expiresOn >= asOf))).length
  return { compliant: blocking.length === 0 && missing.length === 0, percent: required.length ? Number((approved / required.length * 100).toFixed(1)) : 100, missing, expiring, blocking }
}

export function validateAgencyOrder(order: AgencyOrder, agencies: AgencyProfile[], catalog: AgencyCatalogItem[], compliance: ReturnType<typeof complianceSummary>): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const agency = agencies.find((entry) => entry.id === order.agencyId && entry.active)
  if (!agency) issues.push({ field: 'agencyId', message: 'Order requires an active agency.' })
  if (!compliance.compliant) issues.push({ field: 'compliance', message: 'Agency compliance blocks ordering.' })
  if (!/^AO-\d{4,}$/.test(order.number)) issues.push({ field: 'number', message: 'Order number must use AO- followed by at least four digits.' })
  if (order.neededOn < order.requestedOn) issues.push({ field: 'neededOn', message: 'Needed date cannot precede request date.' })
  if (!order.lines.length) issues.push({ field: 'lines', message: 'Order requires at least one line.' })
  for (const line of order.lines) {
    const item = catalog.find((entry) => entry.id === line.catalogItemId && entry.active)
    if (!item) issues.push({ field: line.id, message: 'Order line references an unavailable catalog item.' })
    if (item && agency && !agency.storageZones.includes(item.storageZone)) issues.push({ field: line.id, message: `Agency cannot safely store ${item.storageZone} product.` })
    if (item && (line.requestedQuantity < item.minimumOrderQuantity || line.requestedQuantity > item.maximumPerOrder)) issues.push({ field: line.id, message: 'Requested quantity is outside catalog limits.' })
    if (line.approvedQuantity < 0 || line.approvedQuantity > line.requestedQuantity) issues.push({ field: line.id, message: 'Approved quantity must be within requested quantity.' })
    if (line.allocatedQuantity < 0 || line.allocatedQuantity > line.approvedQuantity) issues.push({ field: line.id, message: 'Allocated quantity must be within approved quantity.' })
  }
  if (order.status === 'approved' && !order.approvedBy) issues.push({ field: 'approvedBy', message: 'Approved order requires an approver.' })
  if (order.approvedBy === order.submittedBy) issues.push({ field: 'approvedBy', message: 'Submitter cannot approve the same order.' })
  return issues
}

export function allocateAgencySupply(
  available: number,
  requests: Array<{ agency: AgencyProfile; requested: number; priorityScore?: number }>,
  policy: AgencyAllocationPolicy,
): AgencyAllocation[] {
  if (available < 0) throw new Error('Available quantity cannot be negative.')
  const distributable = Math.max(0, available * (1 - policy.reservePercent / 100))
  const weights = requests.map((entry) => {
    if (policy.method === 'equal-share') return 1
    if (policy.method === 'households-served') return Math.max(1, entry.agency.monthlyHouseholdCapacity)
    if (policy.method === 'capacity-weighted') return Math.max(1, entry.agency.maximumPallets)
    return Math.max(1, entry.priorityScore ?? 1)
  })
  const weightTotal = weights.reduce((sum, weight) => sum + weight, 0)
  let remaining = distributable
  const allocations = requests.map((entry, index): AgencyAllocation => {
    const proportional = weightTotal ? distributable * weights[index] / weightTotal : 0
    const bounded = Math.max(policy.minimumShare, Math.min(entry.requested, policy.maximumShare ?? Infinity, proportional))
    const recommended = Math.max(0, Math.min(remaining, Math.floor(bounded)))
    remaining -= recommended
    const reasons = [`${policy.method} weight ${weights[index].toFixed(1)}.`]
    if (policy.priorityServiceAreas.some((area) => entry.agency.serviceAreas.includes(area))) reasons.push('Serves a priority service area.')
    if (recommended < entry.requested) reasons.push('Available supply does not satisfy the full request.')
    return { agencyId: entry.agency.id, requested: entry.requested, recommended, approved: recommended, score: weights[index], reasons }
  })
  return allocations
}

export function validateMonthlyReport(report: AgencyMonthlyReport): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!/^\d{4}-\d{2}$/.test(report.month)) issues.push({ field: 'month', message: 'Report month must use YYYY-MM.' })
  const nonnegative = ['householdsServed', 'peopleServed', 'newHouseholds', 'poundsDistributed', 'distributions', 'inventoryOnHand', 'wastePounds', 'incidents'] as const
  for (const field of nonnegative) if (report[field] < 0) issues.push({ field, message: `${field} cannot be negative.` })
  if (report.peopleServed < report.householdsServed) issues.push({ field: 'peopleServed', message: 'People served cannot be below households served.' })
  if (report.newHouseholds > report.householdsServed) issues.push({ field: 'newHouseholds', message: 'New households cannot exceed households served.' })
  const serviceAreaTotal = Object.values(report.serviceAreaCounts).reduce((sum, count) => sum + count, 0)
  if (serviceAreaTotal > report.householdsServed) issues.push({ field: 'serviceAreaCounts', message: 'Service area counts exceed households served.' })
  if (report.status === 'submitted' && (!report.submittedAt || !report.submittedBy)) issues.push({ field: 'status', message: 'Submitted report requires submitter and time.' })
  if (report.status === 'returned' && !report.returnReason?.trim()) issues.push({ field: 'returnReason', message: 'Returned report requires a reason.' })
  return issues
}

export function credentialState(credential: VolunteerCredential, asOf: ISODate, warningDays = 30): CredentialState {
  if (credential.state === 'revoked') return 'revoked'
  if (!credential.expiresOn) return credential.issuedOn ? 'active' : 'pending'
  const days = Math.ceil((new Date(`${credential.expiresOn}T12:00:00Z`).getTime() - new Date(`${asOf}T12:00:00Z`).getTime()) / 86400000)
  return days < 0 ? 'expired' : days <= warningDays ? 'expiring' : 'active'
}

export function shiftAssignmentDecision(
  volunteerId: ID,
  shift: PlannedShift,
  availability: VolunteerAvailability | undefined,
  credentials: VolunteerCredential[],
  skills: string[],
  existingShifts: PlannedShift[],
  timeEntries: TimeEntry[],
): ShiftAssignmentDecision {
  const reasons: string[] = []
  const warnings: string[] = []
  const start = new Date(shift.startsAt)
  const end = new Date(shift.endsAt)
  const date = shift.startsAt.slice(0, 10)
  if (!availability) reasons.push('Volunteer availability is missing.')
  else {
    if (date < availability.startsOn || (availability.endsOn && date > availability.endsOn)) reasons.push('Shift falls outside the availability period.')
    if (!availability.weekdays.includes(start.getUTCDay())) reasons.push('Volunteer is unavailable on this weekday.')
    if (shift.startsAt.slice(11, 16) < availability.earliestStart || shift.endsAt.slice(11, 16) > availability.latestEnd) reasons.push('Shift falls outside available hours.')
    if (availability.unavailableDates.includes(date)) reasons.push('Volunteer marked this date unavailable.')
    if (availability.preferredSites.length && !availability.preferredSites.includes(shift.siteId)) warnings.push('Shift is outside preferred sites.')
  }
  if (existingShifts.some((entry) => entry.id !== shift.id && entry.assignedVolunteerIds.includes(volunteerId) && entry.startsAt < shift.endsAt && entry.endsAt > shift.startsAt)) reasons.push('Shift overlaps another assignment.')
  const credentialCoverage: Record<string, boolean> = {}
  for (const requirement of shift.requirements) {
    if (!skills.includes(requirement.skill)) reasons.push(`Missing required skill: ${requirement.skill}.`)
    for (const type of requirement.credentialTypes) {
      const credential = credentials.find((entry) => entry.volunteerId === volunteerId && entry.credentialType === type)
      const active = Boolean(credential && credentialState(credential, date) === 'active')
      credentialCoverage[type] = active
      if (!active) reasons.push(`Missing active credential: ${type}.`)
    }
  }
  const weekStart = new Date(start)
  weekStart.setUTCDate(start.getUTCDate() - start.getUTCDay())
  const weekEnd = new Date(weekStart)
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 7)
  const priorHours = timeEntries.filter((entry) => entry.volunteerId === volunteerId && new Date(entry.startsAt) >= weekStart && new Date(entry.startsAt) < weekEnd && entry.status !== 'rejected').reduce((sum, entry) => sum + Math.max(0, (new Date(entry.endsAt).getTime() - new Date(entry.startsAt).getTime()) / 3600000 - entry.breakMinutes / 60), 0)
  const shiftHours = Math.max(0, (end.getTime() - start.getTime()) / 3600000)
  const projectedWeeklyHours = Number((priorHours + shiftHours).toFixed(2))
  if (availability && projectedWeeklyHours > availability.maximumHoursPerWeek) reasons.push('Assignment exceeds weekly availability hours.')
  return { volunteerId, allowed: reasons.length === 0, reasons, warnings, credentialCoverage, projectedWeeklyHours }
}

export function validateTimeEntry(entry: TimeEntry): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const durationMinutes = (new Date(entry.endsAt).getTime() - new Date(entry.startsAt).getTime()) / 60000
  if (durationMinutes <= 0) issues.push({ field: 'endsAt', message: 'Time entry end must follow start.' })
  if (entry.breakMinutes < 0 || entry.breakMinutes >= durationMinutes) issues.push({ field: 'breakMinutes', message: 'Break must be within the worked duration.' })
  if (durationMinutes - entry.breakMinutes > 16 * 60) issues.push({ field: 'duration', message: 'Time entry exceeds sixteen hours and requires correction.' })
  if (!entry.submittedBy.trim()) issues.push({ field: 'submittedBy', message: 'Submitter alias is required.' })
  if (entry.status === 'approved' && !entry.approvedBy) issues.push({ field: 'approvedBy', message: 'Approved time requires an approver.' })
  if (entry.approvedBy === entry.submittedBy) issues.push({ field: 'approvedBy', message: 'Submitter cannot approve their own time.' })
  if (entry.status === 'corrected' && (!entry.correctionReason || entry.correctionReason.trim().length < 5)) issues.push({ field: 'correctionReason', message: 'Corrected time requires a meaningful reason.' })
  return issues
}

export function timeEntryHours(entry: TimeEntry): number {
  const duration = (new Date(entry.endsAt).getTime() - new Date(entry.startsAt).getTime()) / 3600000
  return Number(Math.max(0, duration - entry.breakMinutes / 60).toFixed(2))
}

export function validateGrantAgreement(grant: GrantAgreement): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!/^GR-\d{4,}$/.test(grant.grantCode)) issues.push({ field: 'grantCode', message: 'Grant code must use GR- followed by at least four digits.' })
  if (grant.name.trim().length < 3 || !grant.funder.trim()) issues.push({ field: 'name', message: 'Grant name and funder are required.' })
  if (grant.endsOn <= grant.startsOn) issues.push({ field: 'endsOn', message: 'Grant end must follow start.' })
  if (grant.awardAmount <= 0 || grant.matchRequired < 0) issues.push({ field: 'awardAmount', message: 'Award must be positive and match cannot be negative.' })
  if (grant.indirectRatePercent < 0 || grant.indirectRatePercent > 100) issues.push({ field: 'indirectRatePercent', message: 'Indirect rate must be between zero and one hundred.' })
  if (!grant.programIds.length) issues.push({ field: 'programIds', message: 'Grant requires at least one program.' })
  if (['awarded', 'active'].includes(grant.status) && !grant.approvedBy) issues.push({ field: 'approvedBy', message: 'Awarded grant requires approval metadata.' })
  if (grant.owner === grant.financeOwner) issues.push({ field: 'financeOwner', message: 'Program and finance ownership should be separated.' })
  return issues
}

export function milestoneProgress(milestone: GrantMilestone, asOf: ISODate): {
  percent: number
  state: GrantMilestoneState
  variance: number
  daysRemaining: number
  reasons: string[]
} {
  const percent = milestone.target > 0 ? Number((milestone.actual / milestone.target * 100).toFixed(1)) : milestone.actual > 0 ? 100 : 0
  const daysRemaining = Math.ceil((new Date(`${milestone.dueOn}T12:00:00Z`).getTime() - new Date(`${asOf}T12:00:00Z`).getTime()) / 86400000)
  const reasons: string[] = []
  let state = milestone.state
  if (percent >= 100) state = 'completed'
  else if (daysRemaining < 0) { state = 'missed'; reasons.push('Milestone due date has passed.') }
  else if (daysRemaining <= 30 && percent < 75) { state = 'at-risk'; reasons.push('Less than thirty days remain and progress is below 75%.') }
  if (milestone.risks.length) reasons.push(...milestone.risks)
  return { percent, state, variance: Number((milestone.actual - milestone.target).toFixed(2)), daysRemaining, reasons }
}

export function validateGrantReport(report: GrantReport, grant: GrantAgreement, milestones: GrantMilestone[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (report.grantId !== grant.id) issues.push({ field: 'grantId', message: 'Report does not match grant.' })
  if (report.periodEndsOn < report.periodStartsOn) issues.push({ field: 'periodEndsOn', message: 'Report period end cannot precede start.' })
  if (report.periodStartsOn < grant.startsOn || report.periodEndsOn > grant.endsOn) issues.push({ field: 'period', message: 'Report period must fall within the grant term.' })
  if (report.financialActual < 0 || report.financialBudget < 0) issues.push({ field: 'financial', message: 'Financial amounts cannot be negative.' })
  for (const result of report.outcomeResults) {
    if (!milestones.some((milestone) => milestone.id === result.milestoneId && milestone.grantId === grant.id)) issues.push({ field: result.milestoneId, message: 'Outcome references an unknown milestone.' })
    if (result.actual < 0 || result.target < 0) issues.push({ field: result.milestoneId, message: 'Outcome values cannot be negative.' })
    if (!result.narrative.trim()) issues.push({ field: result.milestoneId, message: 'Outcome result requires narrative context.' })
  }
  if (['approved', 'submitted'].includes(report.status) && !report.approvedBy) issues.push({ field: 'approvedBy', message: 'Approved or submitted report requires approver.' })
  if (report.status === 'submitted' && !report.submittedAt) issues.push({ field: 'submittedAt', message: 'Submitted report requires submission time.' })
  if (report.approvedBy === report.preparedBy) issues.push({ field: 'approvedBy', message: 'Preparer cannot approve the same report.' })
  return issues
}
