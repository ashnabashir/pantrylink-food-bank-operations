import { describe, expect, it } from 'vitest'
import { createSeedState } from '../data/seed'
import type { Appointment, FoodItem, Household, InventoryLot } from './types'
import type {
  EligibilityProgram,
  HouseholdIntakeDraft,
  IntakeDocument,
  ItemPolicy,
  RecallNotice,
  StorageLocation,
  SubstitutionRule,
} from './operations'
import {
  activateRecall,
  applyStockAdjustment,
  buildInventorySnapshot,
  calculateRecallImpact,
  closeRecall,
  inspectReceiving,
  inventoryAgingBuckets,
  reconcileCycleCount,
  recordDisposal,
  verifyLotTraceability,
} from './inventoryService'
import {
  canContact,
  createEnrollment,
  decideEligibility,
  householdDataQuality,
  incomeLimitFor,
  recertificationStatus,
  validateCaseNote,
  validateIntake,
  voidCaseNote,
} from './eligibilityService'
import {
  buildPickList,
  calculateCapacity,
  createDistributionPlan,
  nextQueueEntry,
  queueSnapshot,
  validatePackingSignoff,
  validatePlanRequest,
} from './distributionService'

const item: FoodItem = {
  id: 'item-a',
  name: 'Safe food',
  category: 'canned',
  unit: 'case',
  storage: 'ambient',
  allergens: [],
  lowStockThreshold: 2,
}

const lot: InventoryLot = {
  id: 'lot-a',
  itemId: item.id,
  donorId: 'donor-a',
  donationId: 'donation-a',
  receivedOn: '2026-04-01',
  expiresOn: '2026-06-01',
  quantityReceived: 10,
  quantityAvailable: 8,
  location: 'Dry A',
  status: 'available',
  notes: '',
}

const location: StorageLocation = {
  id: 'location-a',
  name: 'Dry A',
  zone: 'ambient',
  capacity: 100,
  active: true,
}

const policy: ItemPolicy = {
  itemId: item.id,
  minimumShelfLifeDays: 14,
  requiredStorage: 'ambient',
  category: 'canned',
}

const household: Household = {
  id: 'household-a',
  caseNumber: 'HH-100',
  displayName: 'Oak household',
  neighborhood: 'North',
  householdSize: 2,
  members: [
    { id: 'member-a', ageBand: 'adult', dietaryNeeds: [] },
    { id: 'member-b', ageBand: 'child', dietaryNeeds: [] },
  ],
  monthlyIncome: 1000,
  incomeLimit: 2500,
  eligibilityStatus: 'eligible',
  eligibilityExpiresOn: '2026-12-01',
  consentToText: true,
  phoneMasked: '(***) ***-0000',
  notes: '',
}

const program: EligibilityProgram = {
  code: 'general-pantry',
  name: 'General pantry',
  active: true,
  certificationDays: 180,
  visitIntervalDays: 7,
  incomeLimitByHouseholdSize: { 1: 1800, 2: 2400, 3: 3000 },
  categoricalPrograms: ['SNAP'],
  requiresAddress: false,
  allowsSelfAttestation: true,
}

const intake: HouseholdIntakeDraft = {
  caseNumber: 'hh-100',
  displayName: 'Oak household',
  householdSize: 2,
  neighborhood: 'North',
  monthlyIncome: 1000,
  categoricalPrograms: [],
  requestedPrograms: ['general-pantry'],
  preferredLanguage: 'English',
  dietaryNeeds: ['Low Sodium', 'low sodium'],
  consentChannels: ['sms'],
}

describe('inventory receiving and traceability', () => {
  it('accepts a traceable shelf-stable receipt', () => {
    const result = inspectReceiving(
      lot,
      item,
      policy,
      [location],
      { id: 'donation-a', donorId: 'donor-a', receivedOn: '2026-04-01', reference: 'R-1', totalPounds: 10, status: 'received', acknowledged: false, notes: '' },
      '2026-04-01',
    )
    expect(result.accepted).toBe(true)
    expect(result.disposition).toBe('accepted')
    expect(result.minimumExpiryDate).toBe('2026-04-15')
  })

  it('quarantines cold food without a required temperature', () => {
    const coldItem = { ...item, storage: 'refrigerated' as const }
    const coldLocation = { ...location, zone: 'refrigerated' as const, temperatureMinimum: 0, temperatureMaximum: 5 }
    const result = inspectReceiving(
      { ...lot, location: coldLocation.name, temperatureC: undefined },
      coldItem,
      { ...policy, requiredStorage: 'refrigerated' },
      [coldLocation],
      { id: 'donation-a', donorId: 'donor-a', receivedOn: '2026-04-01', reference: 'R-1', totalPounds: 10, status: 'received', acknowledged: false, notes: '' },
      '2026-04-01',
    )
    expect(result.accepted).toBe(false)
    expect(result.disposition).toBe('quarantine')
    expect(result.issues.some((issue) => issue.field === 'temperatureC')).toBe(true)
  })

  it('builds a snapshot that excludes reserved stock', () => {
    const snapshot = buildInventorySnapshot(lot, [item], [], [], [location], 3, 14, '2026-04-10')
    expect(snapshot.availableToPromise).toBe(5)
    expect(snapshot.ageDays).toBe(9)
    expect(snapshot.locationCompliant).toBe(true)
  })

  it('flags active recalls in inventory snapshots', () => {
    const notice: RecallNotice = {
      id: 'recall-a',
      title: 'Test recall',
      source: 'Supplier',
      reference: 'RCL-1',
      severity: 'class-i',
      state: 'active',
      openedAt: '2026-04-10T00:00:00Z',
      itemIds: [],
      lotIds: [lot.id],
      supplierLotCodes: [],
      reason: 'Safety test',
      instructions: 'Hold',
      createdBy: 'Coordinator',
    }
    const snapshot = buildInventorySnapshot(lot, [item], [notice], [], [location], 0, 14, '2026-04-10')
    expect(snapshot.recalled).toBe(true)
    expect(snapshot.issues.some((issue) => issue.field === 'status')).toBe(true)
  })

  it('activates recalls and identifies distribution impact', () => {
    const notice: RecallNotice = {
      id: 'recall-a',
      title: 'Test recall',
      source: 'Supplier',
      reference: 'RCL-1',
      severity: 'class-ii',
      state: 'draft',
      openedAt: '2026-04-10T00:00:00Z',
      itemIds: [],
      lotIds: [lot.id],
      supplierLotCodes: [],
      reason: 'Safety test',
      instructions: 'Hold',
      createdBy: 'Coordinator',
    }
    const activated = activateRecall(notice, [lot])
    expect(activated.lots[0].status).toBe('recalled')
    const impact = calculateRecallImpact(activated.notice, activated.lots, [{
      id: 'distribution-a',
      householdId: household.id,
      distributedOn: '2026-04-09',
      householdSize: 2,
      pounds: 5,
      lines: [{ id: 'line-a', lotId: lot.id, itemId: item.id, quantity: 2 }],
      notes: '',
    }])
    expect(impact.distributedQuantity).toBe(2)
    expect(impact.affectedHouseholdIds).toEqual([household.id])
    expect(closeRecall(activated.notice, impact, '2026-04-12T00:00:00Z').state).toBe('closed')
  })

  it('records disposal without allowing negative inventory', () => {
    const result = recordDisposal({ ...lot, status: 'recalled' }, {
      quantity: 3,
      reason: 'recalled',
      recordedOn: '2026-04-11',
      method: 'landfill',
      notes: '',
    }, 'disposal-a')
    expect(result.lot.quantityAvailable).toBe(5)
    expect(result.disposal.lotId).toBe(lot.id)
    expect(() => recordDisposal(lot, {
      quantity: 9,
      reason: 'damaged',
      recordedOn: '2026-04-11',
      method: 'landfill',
      notes: '',
    }, 'disposal-b')).toThrow('exceeds')
  })

  it('requires supervisor review for material cycle-count variance', () => {
    const result = reconcileCycleCount(lot, 4, 'Counter', '2026-04-11T00:00:00Z', 10)
    expect(result.variance).toBe(-4)
    expect(result.requiresSupervisor).toBe(true)
    expect(result.adjustment?.reason).toBe('cycle-count')
    expect(applyStockAdjustment(lot, result.adjustment!).quantityAvailable).toBe(4)
  })

  it('summarizes expiry aging quantities', () => {
    const snapshots = [
      buildInventorySnapshot(lot, [item], [], [], [location], 0, 14, '2026-05-31'),
      buildInventorySnapshot({ ...lot, id: 'lot-b', expiresOn: '2026-04-01', quantityAvailable: 2 }, [item], [], [], [location], 0, 14, '2026-05-31'),
    ]
    expect(inventoryAgingBuckets(snapshots)['0-2']).toBe(8)
    expect(inventoryAgingBuckets(snapshots).expired).toBe(2)
  })

  it('detects broken traceability and impossible status', () => {
    const issues = verifyLotTraceability(
      [{ ...lot, quantityAvailable: 11 }, { ...lot, status: 'depleted', quantityAvailable: 1 }],
      [],
      [],
    )
    expect(issues.length).toBeGreaterThanOrEqual(5)
  })
})

describe('eligibility, recertification, and privacy', () => {
  it('normalizes intake values and de-duplicates needs', () => {
    const result = validateIntake(intake)
    expect(result.valid).toBe(true)
    expect(result.normalized.caseNumber).toBe('HH-100')
    expect(result.normalized.dietaryNeeds).toEqual(['low sodium'])
  })

  it('extends the configured income limit for larger households', () => {
    expect(incomeLimitFor(program, 2)).toBe(2400)
    expect(incomeLimitFor(program, 4)).toBe(3600)
  })

  it('requires document metadata before certifying income eligibility', () => {
    const pending = decideEligibility(intake, program, [], '2026-04-01')
    expect(pending.eligible).toBe(false)
    expect(pending.issues.length).toBeGreaterThan(0)
    const documents: IntakeDocument[] = [
      { id: 'doc-a', householdId: household.id, kind: 'income', state: 'verified', verifiedOn: '2026-04-01', metadataOnly: true, notes: '' },
      { id: 'doc-b', householdId: household.id, kind: 'self-attestation', state: 'verified', verifiedOn: '2026-04-01', metadataOnly: true, notes: '' },
    ]
    const approved = decideEligibility(intake, program, documents, '2026-04-01')
    expect(approved.eligible).toBe(true)
    expect(approved.basis).toBe('income')
    expect(approved.expiresOn).toBe('2026-09-28')
  })

  it('creates denied and active enrollments from decisions', () => {
    const denied = createEnrollment(household.id, {
      programCode: 'general-pantry',
      eligible: false,
      incomeLimit: 100,
      reportedIncome: 200,
      certificationDays: 180,
      reasons: ['Over income'],
      requiredDocuments: [],
      issues: [],
    }, 'enrollment-a', 'Worker', '2026-04-01')
    expect(denied.status).toBe('denied')
    const active = createEnrollment(household.id, {
      programCode: 'general-pantry',
      eligible: true,
      basis: 'income',
      incomeLimit: 2400,
      reportedIncome: 1000,
      certificationDays: 180,
      expiresOn: '2026-09-28',
      reasons: [],
      requiredDocuments: [],
      issues: [],
    }, 'enrollment-b', 'Worker', '2026-04-01')
    expect(active.status).toBe('active')
  })

  it('classifies recertification windows', () => {
    const status = recertificationStatus({
      id: 'enrollment-a',
      householdId: household.id,
      programCode: 'general-pantry',
      status: 'active',
      appliedOn: '2026-01-01',
      certifiedOn: '2026-01-01',
      expiresOn: '2026-04-20',
      basis: 'income',
    }, [], 30, '2026-04-01')
    expect(status.state).toBe('due-soon')
    expect(status.daysRemaining).toBe(19)
  })

  it('requires current consent and safe channels', () => {
    const records = [{
      id: 'consent-a',
      householdId: household.id,
      channel: 'sms' as const,
      granted: true,
      capturedAt: '2026-01-01T00:00:00Z',
      policyVersion: '1',
      capturedBy: 'Worker',
    }]
    expect(canContact('sms', records, {
      householdId: household.id,
      preferredLanguage: 'English',
      safeContactChannels: ['sms'],
      unsafeContactTimes: [],
      suppressVoicemail: true,
      suppressHouseholdName: true,
    }, new Date('2026-04-01T12:00:00')).allowed).toBe(true)
    expect(canContact('phone', records, undefined).allowed).toBe(false)
  })

  it('rejects unsafe case-note content and visibility', () => {
    const issues = validateCaseNote({
      householdId: household.id,
      authorAlias: 'Worker',
      category: 'service',
      body: 'John Smith shared password secret.',
      sensitive: true,
      visibility: 'all-staff',
    })
    expect(issues.map((issue) => issue.field)).toContain('body')
    expect(issues.map((issue) => issue.field)).toContain('visibility')
  })

  it('preserves case-note history by voiding rather than deleting', () => {
    const note = {
      id: 'note-a',
      householdId: household.id,
      occurredAt: '2026-04-01T00:00:00Z',
      authorAlias: 'Worker',
      category: 'service' as const,
      body: 'Household requested curbside service.',
      sensitive: false,
      visibility: 'all-staff' as const,
    }
    expect(voidCaseNote(note, 'Entered against wrong case', '2026-04-02T00:00:00Z').voidReason).toBe('Entered against wrong case')
    expect(() => voidCaseNote({ ...note, voidedAt: '2026-04-02T00:00:00Z' }, 'Again')).toThrow('already')
  })

  it('checks household member and metadata integrity', () => {
    const issues = householdDataQuality({ ...household, householdSize: 3 }, household.members, [], [{
      id: 'doc-a',
      householdId: household.id,
      kind: 'income',
      state: 'verified',
      metadataOnly: false,
      notes: '',
    }])
    expect(issues.map((issue) => issue.field)).toContain('householdSize')
    expect(issues.map((issue) => issue.field)).toContain('enrollments')
    expect(issues.map((issue) => issue.field)).toContain('doc-a')
  })
})

describe('distribution planning, queue, and sign-off', () => {
  const request = {
    householdId: household.id,
    mode: 'appointment' as const,
    serviceDate: '2026-04-10',
    programCodes: ['general-pantry' as const],
    requestedBy: 'Worker',
    lines: [{
      id: 'request-line-a',
      itemId: item.id,
      requestedQuantity: 5,
      minimumQuantity: 3,
      allowSubstitution: true,
      excludedAllergens: [],
      excludedItemIds: [],
      priority: 1,
    }],
  }

  it('validates malformed request lines', () => {
    const issues = validatePlanRequest({
      ...request,
      lines: [{ ...request.lines[0], itemId: undefined, category: undefined, requestedQuantity: 0 }],
    })
    expect(issues.length).toBe(3)
  })

  it('creates a ready FEFO plan', () => {
    const plan = createDistributionPlan('plan-a', request, household, [item], [lot], [], [], 7, '2026-04-10T08:00:00Z')
    expect(plan.status).toBe('ready')
    expect(plan.allocations[0].lotId).toBe(lot.id)
    expect(plan.totalQuantity).toBe(5)
  })

  it('uses configured substitutions after direct stock is exhausted', () => {
    const substitute = { ...item, id: 'item-b', name: 'Alternative' }
    const substituteLot = { ...lot, id: 'lot-b', itemId: substitute.id, quantityAvailable: 10 }
    const rules: SubstitutionRule[] = [{
      id: 'sub-a',
      sourceItemId: item.id,
      replacementItemIds: [substitute.id],
      priority: 1,
      active: true,
      reason: 'Equivalent item',
    }]
    const plan = createDistributionPlan('plan-a', request, household, [item, substitute], [{ ...lot, quantityAvailable: 2 }, substituteLot], [], rules, 7)
    expect(plan.status).toBe('ready')
    expect(plan.allocations).toHaveLength(2)
    expect(plan.allocations[1].substitutedForItemId).toBe(item.id)
  })

  it('blocks plans that cannot meet a required minimum', () => {
    const plan = createDistributionPlan('plan-a', request, household, [item], [{ ...lot, quantityAvailable: 2 }], [], [], 7)
    expect(plan.status).toBe('blocked')
    expect(plan.unfilledLines[0].reason).toContain('Minimum')
  })

  it('excludes recalled lots from planning', () => {
    const recall: RecallNotice = {
      id: 'recall-a',
      title: 'Recall',
      source: 'Supplier',
      reference: 'R-1',
      severity: 'class-i',
      state: 'active',
      openedAt: '2026-04-01T00:00:00Z',
      itemIds: [],
      lotIds: [lot.id],
      supplierLotCodes: [],
      reason: 'Safety',
      instructions: 'Hold',
      createdBy: 'Worker',
    }
    expect(createDistributionPlan('plan-a', request, household, [item], [lot], [recall], [], 7).status).toBe('blocked')
  })

  it('separates appointment and walk-in capacity', () => {
    const appointments: Appointment[] = [{
      id: 'appointment-a',
      householdId: household.id,
      startsAt: '2026-04-01T10:00:00Z',
      status: 'scheduled',
      partySize: 1,
      channel: 'phone',
      notes: '',
    }]
    const result = calculateCapacity({
      startsAt: '2026-04-01T09:00:00Z',
      endsAt: '2026-04-01T12:00:00Z',
      serviceMode: 'appointment',
      stations: 2,
      appointmentsPerStation: 3,
      reservedWalkInSlots: 2,
    }, appointments, [])
    expect(result.totalCapacity).toBe(6)
    expect(result.appointmentCapacity).toBe(4)
    expect(result.walkInCapacity).toBe(2)
    expect(result.remaining).toBe(5)
  })

  it('orders queue by accommodation before arrival time', () => {
    const entries = [
      { id: 'queue-a', householdId: household.id, joinedAt: '2026-04-01T09:00:00Z', priority: 'standard' as const, status: 'waiting' as const },
      { id: 'queue-b', householdId: household.id, joinedAt: '2026-04-01T09:05:00Z', priority: 'accommodation' as const, status: 'waiting' as const },
    ]
    expect(nextQueueEntry(entries)?.id).toBe('queue-b')
    expect(queueSnapshot(entries, 2, 10, new Date('2026-04-01T09:20:00Z')).longestWaitMinutes).toBe(20)
  })

  it('creates storage-ordered pick lists with allergen warnings', () => {
    const allergenItem = { ...item, allergens: ['wheat'] }
    const plan = createDistributionPlan('plan-a', request, household, [allergenItem], [lot], [], [], 7)
    const pickList = buildPickList(plan, household, [lot], [allergenItem])
    expect(pickList[0].sequence).toBe(1)
    expect(pickList[0].warnings[0]).toContain('wheat')
  })

  it('requires independent packing checks', () => {
    const plan = createDistributionPlan('plan-a', request, household, [item], [lot], [], [], 7)
    const issues = validatePackingSignoff({
      planId: plan.id,
      packedBy: 'Worker',
      checkedBy: 'Worker',
      packedAt: '2026-04-10T09:00:00Z',
      lineCount: plan.allocations.length,
      totalQuantity: plan.totalQuantity,
      allergenCheck: false,
      temperatureCheck: true,
      clientPreferenceCheck: true,
    }, plan)
    expect(issues.map((issue) => issue.field)).toContain('checkedBy')
    expect(issues.map((issue) => issue.field)).toContain('allergenCheck')
  })

  it('remains compatible with the existing seed model', () => {
    const state = createSeedState()
    expect(state.items.length).toBeGreaterThan(0)
    expect(state.lots.every((entry) => entry.quantityAvailable <= entry.quantityReceived)).toBe(true)
  })
})
