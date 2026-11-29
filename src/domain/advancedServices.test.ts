import { describe, expect, it } from 'vitest'
import { createSeedState } from '../data/seed'
import type { Household, InventoryLot } from './types'
import type {
  FormDefinition,
  Grant,
  HouseholdGoal,
  MobileRoute,
  MobileStop,
  ProgramBudget,
  RetentionPolicy,
  Role,
  Vehicle,
} from './advancedTypes'
import {
  advanceGoal,
  detectHouseholdDuplicates,
  evaluateColdChain,
  manifestCapacity,
  profileReviewDue,
  reconcileManifest,
  referralFollowUps,
  retentionActions,
  transitionRoute,
  validateDietaryProfile,
  validateGoal,
  validateProofOfDelivery,
  validateReferral,
  validateRoute,
  validateVehicle,
} from './caseLogisticsService'
import {
  budgetVariance,
  campaignDeliverySummary,
  createBackup,
  decideApproval,
  diffRecords,
  evaluateKpi,
  grantBalance,
  outcomeProgress,
  permissionDecision,
  previewCsv,
  renderTemplate,
  reportDue,
  restoreBackup,
  reverseHistory,
  selectAudience,
  updateImportJob,
  validateExpense,
  validateFormDefinition,
  validateFormResponse,
  validateTemplate,
} from './administrationService'

const household = (id: string, caseNumber: string, displayName: string): Household => ({
  id,
  caseNumber,
  displayName,
  neighborhood: 'North',
  householdSize: 2,
  members: [],
  monthlyIncome: 1000,
  incomeLimit: 2000,
  eligibilityStatus: 'eligible',
  eligibilityExpiresOn: '2027-01-01',
  consentToText: true,
  phoneMasked: '(***) ***-0100',
  notes: '',
})

const goal: HouseholdGoal = {
  id: 'goal-a',
  householdId: 'household-a',
  category: 'food-access',
  title: 'Improve food access',
  description: 'Establish a reliable monthly pantry pickup plan.',
  status: 'active',
  openedOn: '2026-01-01',
  targetOn: '2026-06-01',
  ownerAlias: 'Case worker',
  progressPercent: 25,
  nextStep: 'Schedule follow-up.',
}

const vehicle: Vehicle = {
  id: 'vehicle-a',
  name: 'Mobile van',
  vehicleType: 'van',
  plateAlias: 'VAN-A',
  maximumWeight: 1000,
  ambientCapacity: 600,
  refrigeratedCapacity: 200,
  frozenCapacity: 100,
  active: true,
  inspectionDueOn: '2027-01-01',
  mileage: 10000,
}

const route: MobileRoute = {
  id: 'route-a',
  name: 'North route',
  serviceDate: '2026-04-01',
  vehicleId: vehicle.id,
  status: 'draft',
  startsAt: '2026-04-01T09:00:00Z',
  expectedReturnAt: '2026-04-01T15:00:00Z',
  notes: '',
}

const stop: MobileStop = {
  id: 'stop-a',
  routeId: route.id,
  sequence: 1,
  name: 'Library',
  addressAlias: 'North site',
  appointmentCapacity: 20,
  walkInCapacity: 10,
  serviceStartsAt: '2026-04-01T10:00:00Z',
  serviceEndsAt: '2026-04-01T12:00:00Z',
  status: 'planned',
  householdsServed: 0,
  peopleServed: 0,
}

const lot: InventoryLot = {
  id: 'lot-a',
  itemId: 'item-a',
  donorId: 'donor-a',
  donationId: 'donation-a',
  receivedOn: '2026-01-01',
  expiresOn: '2026-12-01',
  quantityReceived: 100,
  quantityAvailable: 100,
  location: 'Dry A',
  status: 'available',
  notes: '',
}

describe('household case management', () => {
  it('validates goal dates, progress, and closure', () => {
    expect(validateGoal(goal)).toEqual([])
    expect(validateGoal({ ...goal, status: 'achieved', progressPercent: 90, closedOn: undefined }).map((issue) => issue.field)).toEqual(['closedOn', 'progressPercent'])
  })
  it('advances a goal and closes it at completion', () => {
    const updated = advanceGoal(goal, 100, '', '2026-04-01')
    expect(updated.status).toBe('achieved')
    expect(updated.closedOn).toBe('2026-04-01')
    expect(() => advanceGoal(goal, 10, 'Go backward')).toThrow('cannot decrease')
  })
  it('requires consent and matching partners for referrals', () => {
    const issues = validateReferral({
      id: 'referral-a',
      householdId: 'household-a',
      partnerId: 'partner-a',
      goalId: goal.id,
      referredOn: '2026-04-01',
      status: 'draft',
      consentRecordId: 'consent-a',
      urgency: 'routine',
      serviceRequested: 'Housing navigation',
      outcome: '',
    }, [{
      id: 'partner-a',
      name: 'Fictional Partner',
      serviceCategories: ['housing'],
      serviceArea: 'North',
      languages: ['English'],
      phone: '(555) 010-0600',
      email: 'help@partner.example',
      active: true,
      eligibilitySummary: 'Local residents',
    }], [goal], new Set())
    expect(issues.map((issue) => issue.field)).toContain('consentRecordId')
    expect(issues.map((issue) => issue.field)).toContain('partnerId')
  })
  it('orders overdue referral follow-ups', () => {
    const referrals = [{
      id: 'referral-a',
      householdId: 'household-a',
      partnerId: 'partner-a',
      referredOn: '2026-01-01',
      status: 'sent' as const,
      consentRecordId: 'consent-a',
      urgency: 'urgent' as const,
      serviceRequested: 'Transport',
      followUpOn: '2026-02-01',
      outcome: '',
    }]
    expect(referralFollowUps(referrals, '2026-04-01')).toHaveLength(1)
  })
  it('detects contradictory dietary profiles', () => {
    const issues = validateDietaryProfile({
      householdId: 'household-a',
      allergens: ['Milk', 'milk'],
      medicalDietLabels: [],
      culturalPreferences: ['Beans'],
      excludedFoods: ['beans'],
      preparationLimitations: [],
      kitchenEquipment: [],
      lastReviewedOn: '2026-01-01',
    })
    expect(issues).toHaveLength(2)
  })
  it('flags stale or missing household profiles', () => {
    const result = profileReviewDue({
      householdId: 'household-a',
      allergens: [],
      medicalDietLabels: [],
      culturalPreferences: [],
      excludedFoods: [],
      preparationLimitations: [],
      kitchenEquipment: [],
      lastReviewedOn: '2025-01-01',
    }, undefined, 365, '2026-04-01')
    expect(result.due).toBe(true)
    expect(result.reasons).toHaveLength(2)
  })
  it('scores possible duplicates without auto-merging', () => {
    const candidates = detectHouseholdDuplicates([
      household('a', 'HH-100', 'Oak household'),
      household('b', 'HH-100', 'Oak family'),
      { ...household('c', 'HH-300', 'Pine household'), phoneMasked: '(***) ***-0300' },
    ])
    expect(candidates[0].leftHouseholdId).toBe('a')
    expect(candidates[0].status).toBe('pending')
  })
  it('applies retention policy and legal holds', () => {
    const policies: RetentionPolicy[] = [
      { id: 'policy-a', recordType: 'case-note', retentionDays: 365, legalHold: false, anonymizeAfterExpiry: true, active: true },
      { id: 'policy-b', recordType: 'consent', retentionDays: 30, legalHold: true, anonymizeAfterExpiry: false, active: true },
    ]
    const actions = retentionActions([
      { id: 'note-a', recordType: 'case-note', lastActivityOn: '2020-01-01' },
      { id: 'consent-a', recordType: 'consent', lastActivityOn: '2020-01-01' },
    ], policies, '2026-01-01')
    expect(actions.map((entry) => entry.action)).toEqual(['anonymize', 'retain'])
  })
})

describe('mobile pantry logistics', () => {
  it('validates vehicles and route schedules', () => {
    expect(validateVehicle(vehicle)).toEqual([])
    expect(validateRoute(route, vehicle, [stop])).toEqual([])
    expect(validateRoute({ ...route, expectedReturnAt: route.startsAt }, vehicle, [stop])[0].field).toBe('expectedReturnAt')
  })
  it('enforces total and storage-zone capacity', () => {
    const manifest = [
      { id: 'line-a', routeId: route.id, lotId: lot.id, itemId: lot.itemId, quantityLoaded: 700, quantityDistributed: 0, quantityReturned: 700, storageZone: 'ambient' as const },
    ]
    const result = manifestCapacity(manifest, [lot], vehicle)
    expect(result.allowed).toBe(false)
    expect(result.violations).toContain('Manifest exceeds ambient capacity.')
  })
  it('requires manifest reconciliation', () => {
    expect(reconcileManifest({ id: 'line-a', routeId: route.id, lotId: lot.id, itemId: lot.itemId, quantityLoaded: 10, quantityDistributed: 7, quantityReturned: 2, storageZone: 'ambient' })[0].message).toContain('must equal')
  })
  it('requires readings and corrective actions for cold chain', () => {
    const result = evaluateColdChain([{
      id: 'reading-a',
      routeId: route.id,
      zone: 'refrigerated',
      celsius: 10,
      recordedAt: '2026-04-01T10:00:00Z',
      recordedBy: 'Driver',
      withinRange: false,
    }], route.id, ['refrigerated', 'frozen'])
    expect(result.compliant).toBe(false)
    expect(result.missingZones).toEqual(['frozen'])
    expect(result.exceptions).toHaveLength(1)
  })
  it('enforces route transition prerequisites', () => {
    expect(() => transitionRoute(route, 'loading', [])).not.toThrow()
    expect(() => transitionRoute({ ...route, status: 'loading' }, 'dispatched', [])).toThrow('manifest')
  })
  it('validates proof of delivery against the stop and manifest', () => {
    const issues = validateProofOfDelivery({
      id: 'proof-a',
      routeId: route.id,
      stopId: stop.id,
      recordedAt: '2026-04-01T12:00:00Z',
      recipientRole: '',
      signatureAlias: '',
      manifestLineCount: 2,
      exceptions: [],
      notes: '',
    }, stop, [{ id: 'line-a', routeId: route.id, lotId: lot.id, itemId: lot.itemId, quantityLoaded: 10, quantityDistributed: 8, quantityReturned: 2, storageZone: 'ambient' }])
    expect(issues).toHaveLength(3)
  })
})

const grant: Grant = {
  id: 'grant-a',
  name: 'Food access award',
  funder: 'Fictional Foundation',
  reference: 'G-1',
  startsOn: '2026-01-01',
  endsOn: '2026-12-31',
  awardAmount: 10000,
  restricted: true,
  allowedCategories: ['food', 'transportation'],
  programIds: ['program-a'],
  status: 'active',
  reportingFrequency: 'quarterly',
}
const budget: ProgramBudget = {
  id: 'budget-a',
  programId: 'program-a',
  fiscalYear: 2026,
  categoryBudgets: { food: 8000, transportation: 1000, personnel: 0, facility: 0, equipment: 0, outreach: 0, technology: 0, other: 0 },
  approvedBy: 'Director',
  approvedOn: '2026-01-01',
  revision: 1,
}

describe('funding, communications, forms, and governance', () => {
  const expense = {
    id: 'expense-a',
    occurredOn: '2026-04-01',
    vendorAlias: 'Supplier',
    description: 'Pantry food purchase',
    category: 'food' as const,
    amount: 1000,
    allocations: [{ grantId: grant.id, programId: 'program-a', amount: 1000 }],
    receiptReference: 'R-1',
    status: 'approved' as const,
    submittedBy: 'buyer',
    approvedBy: 'director',
  }
  it('calculates restricted grant balances', () => {
    expect(grantBalance(grant, [expense])).toMatchObject({ spent: 1000, available: 9000, percentUsed: 10 })
  })
  it('validates allocation and separation of duties', () => {
    expect(validateExpense(expense, [grant], [budget])).toEqual([])
    expect(validateExpense({ ...expense, approvedBy: 'buyer' }, [grant], [budget])[0].field).toBe('approvedBy')
  })
  it('reports category budget variance', () => {
    expect(budgetVariance(budget, [expense]).food).toEqual({ budget: 8000, actual: 1000, remaining: 7000 })
  })
  it('scores outcome commitments', () => {
    expect(outcomeProgress({ id: 'outcome-a', grantId: grant.id, metric: 'People served', target: 100, actual: 80, periodStartsOn: '2026-01-01', periodEndsOn: '2026-12-31', narrative: '' })).toEqual({ percent: 80, state: 'on-track' })
  })
  const template = {
    id: 'template-a',
    name: 'Reminder',
    channel: 'sms' as const,
    body: 'Hello {{household_alias}}, visit at {{time}}.',
    allowedVariables: ['household_alias', 'time'],
    language: 'English',
    active: true,
    category: 'appointment' as const,
  }
  it('validates and renders communication templates', () => {
    expect(validateTemplate(template)).toEqual([])
    expect(renderTemplate(template, { household_alias: 'Oak household' })).toMatchObject({ missing: ['time'] })
  })
  it('filters audiences without exposing details', () => {
    const selected = selectAudience([{ id: 'a', active: true }, { id: 'b', active: false }], { entity: 'volunteer', activeOnly: true, tags: ['driver'] }, (entity) => ({ tags: entity.id === 'a' ? ['driver'] : [] }))
    expect(selected.map((entry) => entry.id)).toEqual(['a'])
  })
  it('summarizes local delivery attempts', () => {
    expect(campaignDeliverySummary({ id: 'campaign-a', name: 'Reminder', templateId: template.id, audienceDefinition: { entity: 'household', activeOnly: true }, status: 'completed', createdBy: 'worker' }, [
      { id: 'a', campaignId: 'campaign-a', recipientId: 'h1', channel: 'sms', destinationMasked: '***', status: 'delivered' },
      { id: 'b', campaignId: 'campaign-a', recipientId: 'h2', channel: 'sms', destinationMasked: '***', status: 'suppressed' },
    ])).toMatchObject({ delivered: 1, suppressed: 1 })
  })
  const form: FormDefinition = {
    id: 'form-a',
    name: 'Feedback',
    description: '',
    version: 1,
    status: 'published',
    entityType: 'household',
    createdAt: '2026-01-01T00:00:00Z',
    fields: [
      { id: 'field-a', key: 'rating', label: 'Rating', type: 'number', required: true, helpText: '', minimum: 1, maximum: 5, sensitive: false },
      { id: 'field-b', key: 'language', label: 'Language', type: 'select', required: true, helpText: '', options: ['English', 'Spanish'], sensitive: false },
    ],
  }
  it('validates configurable forms and responses', () => {
    expect(validateFormDefinition(form)).toEqual([])
    const response = validateFormResponse(form, { id: 'response-a', formId: form.id, formVersion: 1, entityId: 'household-a', submittedAt: '2026-04-01T00:00:00Z', submittedBy: 'worker', values: { rating: 7, language: 'Unknown' } })
    expect(response.issues).toHaveLength(2)
  })
  it('parses CSV with row-level corrections', () => {
    const preview = previewCsv('case,size\nHH-1,2\nbad,nope', { case: 'caseNumber', size: 'size' }, {
      caseNumber(value) { if (!value.startsWith('HH-')) throw new Error('Invalid case.'); return value },
      size(value) { const result = Number(value); if (!Number.isInteger(result)) throw new Error('Invalid size.'); return result },
    })
    expect(preview.validRows).toBe(1)
    expect(preview.invalidRows).toBe(1)
    expect(updateImportJob({ id: 'job-a', fileName: 'households.csv', entityType: 'household', status: 'mapping', createdAt: '2026-04-01T00:00:00Z', mapping: {}, totalRows: 0, validRows: 0, invalidRows: 0, committedRows: 0 }, preview).status).toBe('preview')
  })
  it('evaluates KPIs with privacy suppression', () => {
    const definition = { id: 'kpi-a', name: 'Pounds', description: '', source: 'distribution', aggregation: 'sum' as const, field: 'pounds', unit: 'lb', privacyThreshold: 2 }
    expect(evaluateKpi(definition, [{ pounds: 10 }])).toBeNull()
    expect(evaluateKpi(definition, [{ pounds: 10 }, { pounds: 5 }])).toBe(15)
  })
  it('determines scheduled report due state', () => {
    expect(reportDue({ id: 'report-a', name: 'Weekly', kpiIds: [], filters: {}, groupBy: [], owner: 'worker', shared: false, schedule: 'weekly', lastRunAt: '2026-03-01T00:00:00Z' }, new Date('2026-04-01T00:00:00Z'))).toBe(true)
  })
  const roles: Role[] = [{ id: 'supervisor', name: 'Supervisor', permissions: ['approve:expense'], description: '', active: true }]
  it('enforces local role permissions and separation of duties', () => {
    const actor = { actorId: 'director', displayName: 'Director', roleIds: ['supervisor'], active: true }
    expect(permissionDecision(actor, roles, 'approve:expense').allowed).toBe(true)
    expect(decideApproval({ id: 'approval-a', entityType: 'expense', entityId: 'expense-a', action: 'expense', requestedBy: 'buyer', requestedAt: '2026-04-01T00:00:00Z', status: 'pending', reason: '' }, 'approved', actor, roles).status).toBe('approved')
  })
  it('creates diffs and safely reverses unchanged fields', () => {
    const changes = diffRecords({ status: 'draft', amount: 10 }, { status: 'approved', amount: 10 })
    expect(changes).toHaveLength(1)
    expect(reverseHistory({ id: 'history-a', entityType: 'expense', entityId: 'expense-a', action: 'update', occurredAt: '2026-04-01T00:00:00Z', actorId: 'director', reason: 'Approval', changes, reversible: true }, { status: 'approved', amount: 10 })).toEqual({ status: 'draft', amount: 10 })
  })
  it('backs up and restores versioned state with checksum validation', () => {
    const state = createSeedState()
    const backup = createBackup(state, 'operator', '2026-04-01T00:00:00Z')
    expect(restoreBackup(backup, [], state.version).items.length).toBe(state.items.length)
    expect(() => restoreBackup({ ...backup, checksum: 'invalid' }, [], state.version)).toThrow('checksum')
  })
})
