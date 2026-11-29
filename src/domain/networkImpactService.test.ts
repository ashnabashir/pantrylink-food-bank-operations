import { describe, expect, it } from 'vitest'
import type {
  AgencyAllocationPolicy,
  AgencyCatalogItem,
  AgencyComplianceRecord,
  AgencyMonthlyReport,
  AgencyOrder,
  AgencyProfile,
  ComplianceRequirement,
  GrantAgreement,
  GrantMilestone,
  PlannedShift,
  TimeEntry,
  VolunteerAvailability,
  VolunteerCredential,
} from './networkImpactService'
import {
  allocateAgencySupply,
  complianceSummary,
  credentialState,
  milestoneProgress,
  shiftAssignmentDecision,
  timeEntryHours,
  validateAgency,
  validateAgencyOrder,
  validateGrantAgreement,
  validateGrantReport,
  validateMonthlyReport,
  validateTimeEntry,
} from './networkImpactService'

const agency: AgencyProfile = {
  id: 'agency-1',
  agencyCode: 'NORTH-01',
  name: 'North Neighborhood Center',
  serviceAreas: ['North'],
  programs: ['Community pantry'],
  active: true,
  primaryContactRole: 'Program coordinator',
  email: 'programs@north.example',
  phone: '(555) 010-0500',
  storageZones: ['ambient', 'refrigerated'],
  maximumPallets: 10,
  monthlyHouseholdCapacity: 200,
  languages: ['English', 'Spanish'],
  accessibilityFeatures: ['Step-free entrance'],
  agreementStartsOn: '2026-01-01',
  agreementEndsOn: '2027-01-01',
  orderLeadDays: 3,
  deliveryDays: [2, 4],
  notes: '',
}
const requirements: ComplianceRequirement[] = [
  { id: 'agreement', name: 'Partner agreement', category: 'agreement', required: true, expires: true, renewalLeadDays: 30, instructions: '' },
  { id: 'safety', name: 'Food-safety certification', category: 'food-safety', required: true, expires: true, renewalLeadDays: 30, instructions: '' },
]
const records: AgencyComplianceRecord[] = requirements.map((requirement) => ({ id: `record-${requirement.id}`, agencyId: agency.id, requirementId: requirement.id, state: 'approved', metadataReference: `DOC-${requirement.id}`, submittedOn: '2026-01-01', reviewedOn: '2026-01-02', reviewedBy: 'Partner manager', effectiveOn: '2026-01-01', expiresOn: '2027-01-01', findings: [], notes: '' }))
const catalog: AgencyCatalogItem[] = [{ id: 'catalog-1', itemId: 'item-1', description: 'Shelf-stable cases', unit: 'case', availableQuantity: 100, maximumPerOrder: 50, minimumOrderQuantity: 1, storageZone: 'ambient', programRestrictions: [], availableFrom: '2026-01-01', active: true }]
const order: AgencyOrder = { id: 'order-1', number: 'AO-1001', agencyId: agency.id, programId: 'program-1', requestedOn: '2026-11-01', neededOn: '2026-11-10', status: 'submitted', lines: [{ id: 'line-1', catalogItemId: 'catalog-1', requestedQuantity: 20, approvedQuantity: 0, allocatedQuantity: 0, substitutionAllowed: true, notes: '' }], submittedBy: 'Agency coordinator', notes: '' }

describe('partner agency operations', () => {
  it('accepts a coherent agency profile', () => {
    expect(validateAgency(agency)).toEqual([])
  })

  it('validates agency code and capacities', () => {
    const issues = validateAgency({ ...agency, agencyCode: 'bad code', maximumPallets: -1 })
    expect(issues.some((issue) => issue.field === 'agencyCode')).toBe(true)
    expect(issues.some((issue) => issue.field === 'capacity')).toBe(true)
  })

  it('reports complete compliance', () => {
    const summary = complianceSummary(agency, requirements, records, '2026-11-01')
    expect(summary.compliant).toBe(true)
    expect(summary.percent).toBe(100)
  })

  it('blocks missing compliance requirements', () => {
    const summary = complianceSummary(agency, requirements, records.slice(0, 1), '2026-11-01')
    expect(summary.compliant).toBe(false)
    expect(summary.missing).toEqual(['Food-safety certification'])
  })

  it('flags expiring compliance', () => {
    const summary = complianceSummary(agency, requirements, records, '2026-12-15')
    expect(summary.expiring).toHaveLength(2)
  })

  it('blocks expired compliance', () => {
    const summary = complianceSummary(agency, requirements, records, '2027-01-02')
    expect(summary.blocking.some((reason) => reason.includes('expired'))).toBe(true)
  })

  it('accepts an order for a compliant agency', () => {
    expect(validateAgencyOrder(order, [agency], catalog, complianceSummary(agency, requirements, records, '2026-11-01'))).toEqual([])
  })

  it('blocks incompatible cold storage', () => {
    const frozenCatalog = [{ ...catalog[0], storageZone: 'frozen' as const }]
    expect(validateAgencyOrder(order, [agency], frozenCatalog, complianceSummary(agency, requirements, records, '2026-11-01')).some((issue) => issue.message.includes('store'))).toBe(true)
  })

  it('enforces catalog order limits', () => {
    const changed = { ...order, lines: [{ ...order.lines[0], requestedQuantity: 100 }] }
    expect(validateAgencyOrder(changed, [agency], catalog, complianceSummary(agency, requirements, records, '2026-11-01')).some((issue) => issue.message.includes('limits'))).toBe(true)
  })

  it('requires submitter and approver separation', () => {
    const changed = { ...order, status: 'approved' as const, approvedBy: order.submittedBy }
    expect(validateAgencyOrder(changed, [agency], catalog, complianceSummary(agency, requirements, records, '2026-11-01')).some((issue) => issue.message.includes('Submitter'))).toBe(true)
  })

  it('allocates supply by household capacity with reserve', () => {
    const second = { ...agency, id: 'agency-2', agencyCode: 'SOUTH-01', monthlyHouseholdCapacity: 100 }
    const policy: AgencyAllocationPolicy = { id: 'policy', name: 'Capacity allocation', programId: 'program', method: 'households-served', reservePercent: 10, minimumShare: 0, priorityServiceAreas: [], active: true }
    const result = allocateAgencySupply(300, [{ agency, requested: 300 }, { agency: second, requested: 300 }], policy)
    expect(result[0].recommended).toBe(180)
    expect(result[1].recommended).toBe(90)
  })

  it('keeps an explicit emergency reserve', () => {
    const policy: AgencyAllocationPolicy = { id: 'policy', name: 'Equal allocation', programId: 'program', method: 'equal-share', reservePercent: 20, minimumShare: 0, priorityServiceAreas: [], active: true }
    const result = allocateAgencySupply(100, [{ agency, requested: 100 }], policy)
    expect(result[0].recommended).toBe(80)
  })

  it('validates monthly report relationships', () => {
    const report: AgencyMonthlyReport = { id: 'report', agencyId: agency.id, month: '2026-10', householdsServed: 100, peopleServed: 250, newHouseholds: 20, poundsDistributed: 5000, distributions: 120, serviceAreaCounts: { North: 100 }, demographicCounts: {}, inventoryOnHand: 800, wastePounds: 10, incidents: 0, status: 'draft' }
    expect(validateMonthlyReport(report)).toEqual([])
    expect(validateMonthlyReport({ ...report, peopleServed: 50 }).some((issue) => issue.field === 'peopleServed')).toBe(true)
  })
})

describe('volunteer credentials, scheduling, and time', () => {
  const availability: VolunteerAvailability = { id: 'availability', volunteerId: 'volunteer-1', startsOn: '2026-01-01', weekdays: [1], earliestStart: '08:00', latestEnd: '17:00', maximumHoursPerWeek: 8, preferredSites: ['site-main'], unavailableDates: [], notes: '' }
  const credential: VolunteerCredential = { id: 'credential', volunteerId: 'volunteer-1', credentialType: 'food-handler', state: 'active', issuedOn: '2026-01-01', expiresOn: '2027-01-01', metadataReference: 'CRED-DEMO', verifiedBy: 'Volunteer coordinator', verifiedOn: '2026-01-02', restrictions: [], notes: '' }
  const shift: PlannedShift = { id: 'shift', siteId: 'site-main', title: 'Distribution', startsAt: '2026-11-30T09:00:00Z', endsAt: '2026-11-30T13:00:00Z', minimumPeople: 2, maximumPeople: 4, requirements: [{ skill: 'distribution', minimumPeople: 2, credentialTypes: ['food-handler'] }], assignedVolunteerIds: [], waitlistedVolunteerIds: [], status: 'open' }

  it('calculates credential lifecycle state', () => {
    expect(credentialState(credential, '2026-11-01')).toBe('active')
    expect(credentialState(credential, '2026-12-15')).toBe('expiring')
    expect(credentialState(credential, '2027-01-02')).toBe('expired')
  })

  it('allows a qualified available volunteer', () => {
    const decision = shiftAssignmentDecision('volunteer-1', shift, availability, [credential], ['distribution'], [], [])
    expect(decision.allowed).toBe(true)
    expect(decision.projectedWeeklyHours).toBe(4)
  })

  it('blocks missing skills and credentials', () => {
    const decision = shiftAssignmentDecision('volunteer-1', shift, availability, [], [], [], [])
    expect(decision.allowed).toBe(false)
    expect(decision.reasons).toHaveLength(2)
  })

  it('blocks overlapping assignments', () => {
    const existing = [{ ...shift, id: 'other', assignedVolunteerIds: ['volunteer-1'], startsAt: '2026-11-30T10:00:00Z', endsAt: '2026-11-30T12:00:00Z' }]
    expect(shiftAssignmentDecision('volunteer-1', shift, availability, [credential], ['distribution'], existing, []).reasons).toContain('Shift overlaps another assignment.')
  })

  it('blocks weekly availability overages', () => {
    const time: TimeEntry = { id: 'time', volunteerId: 'volunteer-1', siteId: 'site-main', startsAt: '2026-11-29T09:00:00Z', endsAt: '2026-11-29T14:00:00Z', breakMinutes: 0, source: 'kiosk', status: 'approved', submittedBy: 'Volunteer', approvedBy: 'Coordinator', notes: '' }
    expect(shiftAssignmentDecision('volunteer-1', shift, availability, [credential], ['distribution'], [], [time]).reasons.some((reason) => reason.includes('weekly'))).toBe(true)
  })

  it('calculates net volunteer hours', () => {
    const entry: TimeEntry = { id: 'time', volunteerId: 'volunteer-1', siteId: 'site-main', startsAt: '2026-11-30T09:00:00Z', endsAt: '2026-11-30T14:00:00Z', breakMinutes: 30, source: 'kiosk', status: 'submitted', submittedBy: 'Volunteer', notes: '' }
    expect(timeEntryHours(entry)).toBe(4.5)
    expect(validateTimeEntry(entry)).toEqual([])
  })

  it('enforces independent time approval', () => {
    const entry: TimeEntry = { id: 'time', volunteerId: 'volunteer-1', siteId: 'site-main', startsAt: '2026-11-30T09:00:00Z', endsAt: '2026-11-30T14:00:00Z', breakMinutes: 30, source: 'kiosk', status: 'approved', submittedBy: 'Volunteer', approvedBy: 'Volunteer', notes: '' }
    expect(validateTimeEntry(entry).some((issue) => issue.message.includes('own'))).toBe(true)
  })

  it('requires reasons for corrected time', () => {
    const entry: TimeEntry = { id: 'time', volunteerId: 'volunteer-1', siteId: 'site-main', startsAt: '2026-11-30T09:00:00Z', endsAt: '2026-11-30T14:00:00Z', breakMinutes: 30, source: 'staff', status: 'corrected', submittedBy: 'Coordinator', notes: '' }
    expect(validateTimeEntry(entry).some((issue) => issue.field === 'correctionReason')).toBe(true)
  })
})

describe('grant milestones and reporting', () => {
  const grant: GrantAgreement = { id: 'grant-1', grantCode: 'GR-1001', name: 'Community access award', funder: 'Fictional Community Foundation', status: 'active', startsOn: '2026-01-01', endsOn: '2026-12-31', awardAmount: 100000, matchRequired: 10000, indirectRatePercent: 10, programIds: ['program-1'], restrictions: ['Food and transportation'], reportingSchedule: 'quarterly', owner: 'Program director', financeOwner: 'Finance manager', approvedBy: 'Executive director' }
  const milestone: GrantMilestone = { id: 'milestone-1', grantId: grant.id, title: 'Households served', description: 'Serve households through pantry and mobile sites.', dueOn: '2026-12-31', state: 'in-progress', owner: 'Program director', target: 1000, actual: 800, unit: 'households', evidenceReferences: ['KPI-DEMO'], risks: [] }

  it('accepts a coherent active grant', () => {
    expect(validateGrantAgreement(grant)).toEqual([])
  })

  it('requires separate program and finance owners', () => {
    expect(validateGrantAgreement({ ...grant, financeOwner: grant.owner }).some((issue) => issue.field === 'financeOwner')).toBe(true)
  })

  it('marks completed milestones from actuals', () => {
    expect(milestoneProgress({ ...milestone, actual: 1000 }, '2026-11-01').state).toBe('completed')
  })

  it('marks near-term low progress at risk', () => {
    const result = milestoneProgress({ ...milestone, dueOn: '2026-11-20', actual: 500 }, '2026-11-01')
    expect(result.state).toBe('at-risk')
  })

  it('marks overdue milestones missed', () => {
    expect(milestoneProgress({ ...milestone, dueOn: '2026-10-01' }, '2026-11-01').state).toBe('missed')
  })

  it('validates grant report approval separation', () => {
    const report = { id: 'report', grantId: grant.id, periodStartsOn: '2026-01-01', periodEndsOn: '2026-03-31', dueOn: '2026-04-30', status: 'approved' as const, financialActual: 20000, financialBudget: 25000, outcomeResults: [{ milestoneId: milestone.id, target: 250, actual: 230, narrative: 'Service remained near target.' }], challenges: '', correctiveActions: '', preparedBy: 'Program director', approvedBy: 'Program director' }
    expect(validateGrantReport(report, grant, [milestone]).some((issue) => issue.message.includes('Preparer'))).toBe(true)
  })
})
