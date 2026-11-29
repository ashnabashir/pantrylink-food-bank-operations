import { describe, expect, it } from 'vitest'
import type { FoodItem, Household, InventoryLot } from './types'
import type {
  AccessibilityReview,
  ComplaintCase,
  ContinuityPlan,
  EquipmentAsset,
  Facility,
  HouseholdFoodProfile,
  MaintenanceWorkOrder,
  NutritionCandidate,
  NutritionPolicy,
  ServiceTranslation,
  UtilityReading,
} from './continuityService'
import {
  accessibilityScore,
  activationReadiness,
  complaintEscalations,
  complaintSla,
  householdNutritionProfile,
  maintenanceDue,
  rankNutritionCandidates,
  scoreNutritionCandidate,
  summarizeNutritionBasket,
  triageWorkOrder,
  utilityTrend,
  validateAsset,
  validateComplaint,
  validateContinuityPlan,
  validateFacility,
  validateTranslation,
  validateWorkOrderCompletion,
} from './continuityService'

const facility: Facility = {
  id: 'facility-main',
  name: 'Main community pantry',
  siteCode: 'MAIN-01',
  addressAlias: 'Central district',
  timeZone: 'Local',
  active: true,
  publicService: true,
  maximumOccupancy: 125,
  loadingDockCount: 2,
  squareFeet: 12000,
  storageZones: ['ambient', 'refrigerated', 'frozen'],
  generatorCapacityKw: 80,
  generatorFuelHours: 36,
  lastFireInspectionOn: '2026-03-01',
  fireInspectionDueOn: '2027-03-01',
  lastPestInspectionOn: '2026-10-01',
  accessibilityFeatures: ['Step-free entrance', 'Accessible restroom', 'Hearing loop'],
  emergencyContacts: [
    { id: 'contact-1', role: 'Facilities lead', contactAlias: 'On-call facilities', phone: '(555) 010-0200', priority: 1, availableAfterHours: true },
    { id: 'contact-2', role: 'Operations lead', contactAlias: 'On-call operations', phone: '(555) 010-0201', priority: 2, availableAfterHours: true },
  ],
}

const asset: EquipmentAsset = {
  id: 'asset-cooler',
  facilityId: facility.id,
  assetTag: 'REF-001',
  name: 'Walk-in cooler compressor',
  category: 'refrigeration',
  manufacturer: 'Fictional Equipment Cooperative',
  modelAlias: 'COOL-DEMO',
  acquiredOn: '2024-01-15',
  warrantyEndsOn: '2029-01-15',
  status: 'available',
  criticality: 'high',
  serviceIntervalDays: 90,
  lastServicedOn: '2026-10-01',
  nextServiceOn: '2026-12-30',
  meterReading: 2400,
  meterUnit: 'hours',
  location: 'Cooler mechanical room',
  notes: '',
}

const order: MaintenanceWorkOrder = {
  id: 'order-1',
  facilityId: facility.id,
  assetId: asset.id,
  title: 'Cooler alarm',
  description: 'High temperature alarm repeats after reset.',
  priority: 'routine',
  status: 'new',
  reportedAt: '2026-11-29T08:00:00Z',
  reportedBy: 'Warehouse lead',
  affectsFoodSafety: true,
  affectsPublicAccess: false,
  lockoutTagoutRequired: true,
  resolution: '',
}

const plan: ContinuityPlan = {
  id: 'plan-main',
  facilityId: facility.id,
  name: 'Main pantry continuity plan',
  version: 3,
  status: 'approved',
  approvedOn: '2026-06-01',
  approvedBy: 'Operations director',
  reviewDueOn: '2027-06-01',
  recoveryTimeObjectiveHours: 8,
  minimumServiceCapacityPercent: 50,
  criticalFunctions: [
    {
      id: 'function-cold',
      name: 'Cold-chain protection',
      ownerRole: 'Warehouse lead',
      maximumTolerableDowntimeHours: 2,
      minimumPeople: 2,
      minimumEquipment: ['Temperature probes', 'Refrigerated vehicle'],
      alternateProcedure: 'Move released cold stock to the refrigerated vehicle or partner cold room.',
      recoverySteps: ['Confirm power stability', 'Inspect equipment', 'Verify temperature', 'Release or quarantine stock'],
    },
    {
      id: 'function-service',
      name: 'Emergency food distribution',
      ownerRole: 'Programs lead',
      maximumTolerableDowntimeHours: 24,
      minimumPeople: 4,
      minimumEquipment: ['Mobile tables', 'Paper intake kit'],
      alternateProcedure: 'Operate a reduced mobile distribution from the alternate site.',
      recoverySteps: ['Confirm alternate site', 'Notify partners', 'Stage shelf-stable inventory', 'Open reduced service'],
    },
  ],
  dependencies: [
    { id: 'dependency-power', category: 'power', name: 'Utility power', criticality: 'required', alternate: 'Automatic generator', lastTestedOn: '2026-11-01', testDueOn: '2026-12-01' },
    { id: 'dependency-system', category: 'technology', name: 'Local application', criticality: 'degraded-service', alternate: 'Printed continuity forms', lastTestedOn: '2026-09-01', testDueOn: '2027-03-01' },
  ],
  activationCriteria: ['Facility is inaccessible for more than two hours.', 'Cold storage loses safe power.', 'Local system outage exceeds four hours.'],
  communicationsChecklist: ['Notify staff and volunteers.', 'Notify scheduled households through approved channels.', 'Update partner agencies.', 'Post accessible service status.'],
}

const complaint: ComplaintCase = {
  id: 'complaint-1',
  reference: 'CMP-1001',
  receivedAt: '2026-11-29T08:00:00Z',
  receivedBy: 'Client services lead',
  channel: 'phone',
  category: 'accessibility',
  severity: 'high',
  householdId: 'household-1',
  anonymous: false,
  language: 'Spanish',
  interpreterNeeded: true,
  summary: 'Household reported that the pickup lane did not support the requested mobility accommodation.',
  immediateSafetyConcern: false,
  privacyConcern: false,
  desiredResolution: 'Confirm an accessible pickup method before the next visit.',
  status: 'new',
  acknowledgmentDueAt: '2026-11-29T12:00:00Z',
  resolutionDueAt: '2026-12-03T08:00:00Z',
  consentToContact: true,
  contactAlias: 'Household contact',
  findings: [],
  actions: [],
}

const item: FoodItem = {
  id: 'item-beans',
  name: 'No-salt-added beans',
  category: 'protein',
  unit: 'each',
  storage: 'ambient',
  allergens: [],
  lowStockThreshold: 10,
}

const lot: InventoryLot = {
  id: 'lot-beans',
  itemId: item.id,
  donorId: 'donor-1',
  donationId: 'donation-1',
  receivedOn: '2026-11-01',
  expiresOn: '2027-05-01',
  quantityReceived: 100,
  quantityAvailable: 80,
  location: 'Dry A',
  status: 'available',
  notes: '',
}

const householdProfile: HouseholdFoodProfile = {
  householdId: 'household-1',
  allergens: ['peanut'],
  excludedIngredients: [],
  dietaryPatterns: ['low-sodium'],
  culturalPreferences: [],
  cookingEquipment: ['stovetop'],
  refrigerationAvailable: true,
  memberAgeBands: ['adult', 'child'],
  preferredLanguages: ['Spanish'],
  reviewedOn: '2026-11-01',
}

const candidate: NutritionCandidate = {
  item,
  lot,
  quantity: 4,
  profile: {
    itemId: item.id,
    servingGrams: 130,
    calories: 120,
    proteinGrams: 7,
    fiberGrams: 6,
    sodiumMilligrams: 35,
    addedSugarGrams: 0,
    saturatedFatGrams: 0,
    fruitVegetableServings: 0,
    wholeGrain: false,
    source: 'label',
    reviewedOn: '2026-10-01',
  },
}

const nutritionPolicy: NutritionPolicy = {
  id: 'policy-1',
  name: 'Balanced pantry basket',
  maximumSodiumMilligramsPerPerson: 2300,
  minimumProteinGramsPerPerson: 15,
  minimumFiberGramsPerPerson: 10,
  minimumFruitVegetableServingsPerPerson: 2,
  maximumAddedSugarGramsPerPerson: 30,
  prohibitedAllergenCrossContact: true,
  substitutionsRequireConsent: true,
  active: true,
}

describe('facility and equipment controls', () => {
  it('accepts a coherent facility', () => {
    expect(validateFacility(facility)).toEqual([])
  })

  it('requires a valid site code', () => {
    expect(validateFacility({ ...facility, siteCode: 'invalid code' }).some((issue) => issue.field === 'siteCode')).toBe(true)
  })

  it('requires storage capability', () => {
    expect(validateFacility({ ...facility, storageZones: [] }).some((issue) => issue.field === 'storageZones')).toBe(true)
  })

  it('requires unique emergency contact priorities', () => {
    const duplicate = { ...facility, emergencyContacts: facility.emergencyContacts.map((contact) => ({ ...contact, priority: 1 })) }
    expect(validateFacility(duplicate).some((issue) => issue.field === 'emergencyContacts')).toBe(true)
  })

  it('accepts an asset at an active facility', () => {
    expect(validateAsset(asset, [facility])).toEqual([])
  })

  it('rejects assets at inactive facilities', () => {
    expect(validateAsset(asset, [{ ...facility, active: false }]).some((issue) => issue.field === 'facilityId')).toBe(true)
  })

  it('rejects next service before last service', () => {
    expect(validateAsset({ ...asset, nextServiceOn: '2026-09-30' }, [facility]).some((issue) => issue.field === 'nextServiceOn')).toBe(true)
  })

  it('sorts overdue maintenance ahead of upcoming maintenance', () => {
    const due = maintenanceDue([
      { ...asset, id: 'later', nextServiceOn: '2026-12-10' },
      { ...asset, id: 'overdue', nextServiceOn: '2026-11-20' },
      { ...asset, id: 'future', nextServiceOn: '2027-03-01' },
    ], '2026-11-29')
    expect(due.map((entry) => entry.asset.id)).toEqual(['overdue', 'later'])
    expect(due[0].overdue).toBe(true)
  })

  it('escalates food-safety work to emergency', () => {
    const triaged = triageWorkOrder(order, asset)
    expect(triaged.priority).toBe('emergency')
    expect(triaged.status).toBe('triaged')
    expect(triaged.dueAt).toBe('2026-11-29T10:00:00.000Z')
  })

  it('escalates high-criticality assets to priority', () => {
    const triaged = triageWorkOrder({ ...order, affectsFoodSafety: false, lockoutTagoutRequired: false }, asset)
    expect(triaged.priority).toBe('priority')
  })

  it('requires a detailed completion resolution', () => {
    const issues = validateWorkOrderCompletion({ ...order, status: 'completed', completedAt: '2026-11-29T09:00:00Z', resolution: 'Fixed' })
    expect(issues.some((issue) => issue.field === 'resolution')).toBe(true)
  })

  it('documents lockout clearance', () => {
    const complete = { ...order, status: 'completed' as const, completedAt: '2026-11-29T09:00:00Z', resolution: 'Lockout removed after electrical repair and verification.' }
    expect(validateWorkOrderCompletion(complete)).toEqual([])
  })

  it('calculates utility trend and unit cost', () => {
    const readings: UtilityReading[] = [
      { id: 'one', facilityId: facility.id, utility: 'electricity', periodStartsOn: '2026-09-01', periodEndsOn: '2026-09-30', quantity: 1000, unit: 'kwh', cost: 150, estimated: false, recordedAt: '' },
      { id: 'two', facilityId: facility.id, utility: 'electricity', periodStartsOn: '2026-10-01', periodEndsOn: '2026-10-31', quantity: 1100, unit: 'kwh', cost: 176, estimated: false, recordedAt: '' },
    ]
    const trend = utilityTrend(readings, facility.id, 'electricity')
    expect(trend.totalQuantity).toBe(2100)
    expect(trend.averageUnitCost).toBeCloseTo(0.1552)
    expect(trend.latestChangePercent).toBe(10)
  })
})

describe('continuity planning', () => {
  it('accepts an approved, complete plan', () => {
    expect(validateContinuityPlan(plan, [facility])).toEqual([])
  })

  it('requires approval metadata', () => {
    expect(validateContinuityPlan({ ...plan, approvedBy: undefined }, [facility]).some((issue) => issue.field === 'status')).toBe(true)
  })

  it('requires critical function alternate procedures', () => {
    const changed = { ...plan, criticalFunctions: plan.criticalFunctions.map((entry, index) => index ? entry : { ...entry, alternateProcedure: '' }) }
    expect(validateContinuityPlan(changed, [facility]).some((issue) => issue.message.includes('alternate'))).toBe(true)
  })

  it('reports a ready plan', () => {
    const readiness = activationReadiness(plan, [facility], '2026-11-29')
    expect(readiness.ready).toBe(true)
    expect(readiness.score).toBe(100)
  })

  it('warns about overdue alternate testing', () => {
    const changed = { ...plan, dependencies: plan.dependencies.map((entry) => ({ ...entry, testDueOn: '2026-01-01' })) }
    const readiness = activationReadiness(changed, [facility], '2026-11-29')
    expect(readiness.warnings).toHaveLength(2)
    expect(readiness.score).toBe(90)
  })

  it('blocks a required dependency without an alternate', () => {
    const changed = { ...plan, dependencies: plan.dependencies.map((entry, index) => index ? entry : { ...entry, alternate: '' }) }
    const readiness = activationReadiness(changed, [facility], '2026-11-29')
    expect(readiness.ready).toBe(false)
    expect(readiness.blockers[0]).toContain('no alternate')
  })
})

describe('complaint casework', () => {
  it('accepts a complete open complaint', () => {
    expect(validateComplaint(complaint)).toEqual([])
  })

  it('requires a structured complaint reference', () => {
    expect(validateComplaint({ ...complaint, reference: 'bad' }).some((issue) => issue.field === 'reference')).toBe(true)
  })

  it('requires contact alias only with contact consent', () => {
    expect(validateComplaint({ ...complaint, contactAlias: undefined }).some((issue) => issue.field === 'contactAlias')).toBe(true)
    expect(validateComplaint({ ...complaint, consentToContact: false, contactAlias: undefined }).some((issue) => issue.field === 'contactAlias')).toBe(false)
  })

  it('requires resolution details before closing', () => {
    expect(validateComplaint({ ...complaint, status: 'closed' }).some((issue) => issue.field === 'status')).toBe(true)
  })

  it('calculates due and overdue service levels', () => {
    const status = complaintSla(complaint, new Date('2026-11-29T09:00:00Z'))
    expect(status.acknowledgment).toBe('due')
    expect(status.resolution).toBe('on-track')
    const overdue = complaintSla(complaint, new Date('2026-12-04T09:00:00Z'))
    expect(overdue.acknowledgment).toBe('overdue')
    expect(overdue.resolution).toBe('overdue')
  })

  it('identifies accessibility and language escalation paths', () => {
    const escalations = complaintEscalations(complaint)
    expect(escalations.some((entry) => entry.includes('accessible'))).toBe(true)
    expect(escalations.some((entry) => entry.includes('Spanish'))).toBe(true)
  })

  it('restricts contact without consent', () => {
    expect(complaintEscalations({ ...complaint, consentToContact: false }).some((entry) => entry.includes('Do not initiate'))).toBe(true)
  })
})

describe('nutrition and household matching', () => {
  it('scores a safe, fiber-rich protein candidate', () => {
    const result = scoreNutritionCandidate(candidate, householdProfile)
    expect(result.safe).toBe(true)
    expect(result.score).toBeGreaterThan(70)
    expect(result.reasons).toContain('Contributes protein.')
  })

  it('blocks an allergen conflict', () => {
    const result = scoreNutritionCandidate({ ...candidate, item: { ...item, allergens: ['peanut'] } }, householdProfile)
    expect(result.safe).toBe(false)
    expect(result.score).toBe(0)
  })

  it('blocks unavailable lots', () => {
    const result = scoreNutritionCandidate({ ...candidate, lot: { ...lot, status: 'hold' } }, householdProfile)
    expect(result.safe).toBe(false)
    expect(result.score).toBe(0)
  })

  it('warns when cold storage is unavailable', () => {
    const result = scoreNutritionCandidate({ ...candidate, item: { ...item, storage: 'refrigerated' } }, { ...householdProfile, refrigerationAvailable: false })
    expect(result.cautions.some((entry) => entry.includes('cold storage'))).toBe(true)
  })

  it('warns about high sodium for a low-sodium profile', () => {
    const result = scoreNutritionCandidate({ ...candidate, profile: { ...candidate.profile!, sodiumMilligrams: 800 } }, householdProfile)
    expect(result.cautions.some((entry) => entry.includes('High sodium'))).toBe(true)
  })

  it('ranks safe choices before unsafe choices', () => {
    const unsafe = { ...candidate, lot: { ...lot, id: 'unsafe-lot' }, item: { ...item, id: 'unsafe-item', allergens: ['peanut'] } }
    const ranked = rankNutritionCandidates([unsafe, candidate], householdProfile)
    expect(ranked[0].safe).toBe(true)
    expect(ranked[1].safe).toBe(false)
  })

  it('uses expiry as a tie breaker after nutrition score', () => {
    const later = { ...candidate, lot: { ...lot, id: 'later', expiresOn: '2027-06-01' } }
    const earlier = { ...candidate, lot: { ...lot, id: 'earlier', expiresOn: '2027-02-01' } }
    expect(rankNutritionCandidates([later, earlier], householdProfile)[0].lotId).toBe('earlier')
  })

  it('summarizes basket nutrients per policy', () => {
    const summary = summarizeNutritionBasket([candidate], householdProfile, nutritionPolicy, 2)
    expect(summary.proteinGrams).toBe(28)
    expect(summary.fiberGrams).toBe(24)
    expect(summary.unmetTargets).toContain('Fruit and vegetable target is not met.')
  })

  it('penalizes allergen conflicts in basket score', () => {
    const unsafe = { ...candidate, item: { ...item, allergens: ['peanut'] } }
    const summary = summarizeNutritionBasket([unsafe], householdProfile, nutritionPolicy, 2)
    expect(summary.allergenConflicts).toEqual(['peanut'])
    expect(summary.score).toBeLessThan(50)
  })

  it('derives dietary patterns and allergens from household members', () => {
    const household: Household = {
      id: 'household-1',
      caseNumber: 'HH-1001',
      displayName: 'Maple household',
      neighborhood: 'North',
      householdSize: 2,
      members: [
        { id: 'member-1', ageBand: 'adult', dietaryNeeds: ['low-sodium', 'allergy: peanut'] },
        { id: 'member-2', ageBand: 'child', dietaryNeeds: ['vegetarian'] },
      ],
      monthlyIncome: 1200,
      incomeLimit: 2000,
      eligibilityStatus: 'eligible',
      eligibilityExpiresOn: '2027-01-01',
      consentToText: false,
      phoneMasked: '***-***-0100',
      notes: '',
    }
    const profile = householdNutritionProfile(household, '2026-11-29')
    expect(profile.dietaryPatterns).toEqual(['vegetarian', 'low-sodium'])
    expect(profile.allergens).toEqual(['peanut'])
  })
})

describe('multilingual accessibility', () => {
  const source: ServiceTranslation = { id: 'source', key: 'appointment.reminder', language: 'English', text: 'Appointment at {{time}} for {{alias}}.', status: 'approved', reviewedBy: 'Reviewer', reviewedAt: '2026-01-01', notes: '' }

  it('accepts translated text with matching variables', () => {
    const translated: ServiceTranslation = { ...source, id: 'spanish', language: 'Spanish', text: 'Cita a las {{time}} para {{alias}}.' }
    expect(validateTranslation(translated, source)).toEqual([])
  })

  it('rejects translation variable drift', () => {
    const translated: ServiceTranslation = { ...source, id: 'spanish', language: 'Spanish', text: 'Cita a las {{date}}.' }
    expect(validateTranslation(translated, source).some((issue) => issue.message.includes('variables'))).toBe(true)
  })

  it('requires approval review metadata', () => {
    expect(validateTranslation({ ...source, reviewedBy: undefined }).some((issue) => issue.field === 'status')).toBe(true)
  })

  it('scores a complete accessibility review', () => {
    const review: AccessibilityReview = {
      id: 'review',
      page: '/appointments',
      reviewedOn: '2026-11-29',
      reviewer: 'Accessibility reviewer',
      keyboardComplete: true,
      screenReaderComplete: true,
      zoomComplete: true,
      reducedMotionComplete: true,
      colorIndependent: true,
      languageComplete: true,
      findings: [],
    }
    expect(accessibilityScore(review)).toEqual({ score: 100, status: 'passing', openFindings: 0 })
  })

  it('blocks release for a critical accessibility finding', () => {
    const review: AccessibilityReview = {
      id: 'review',
      page: '/appointments',
      reviewedOn: '2026-11-29',
      reviewer: 'Accessibility reviewer',
      keyboardComplete: true,
      screenReaderComplete: false,
      zoomComplete: true,
      reducedMotionComplete: true,
      colorIndependent: true,
      languageComplete: true,
      findings: [{ id: 'finding', criterion: '4.1.2', severity: 'critical', description: 'Dialog has no accessible name.', remediation: 'Connect heading with aria-labelledby.', owner: 'Frontend', dueOn: '2026-12-01', status: 'open' }],
    }
    const score = accessibilityScore(review)
    expect(score.status).toBe('blocked')
    expect(score.openFindings).toBe(1)
  })
})
