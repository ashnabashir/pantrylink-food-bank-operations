import { describe, expect, it } from 'vitest'
import type { FoodItem, InventoryLot, Shift, Volunteer } from './types'
import {
  allocateTransferFEFO,
  applyPurchaseReceipt,
  calculateNetWeight,
  campaignProgress,
  issueDonationReceipt,
  overduePledges,
  pledgeOccurrences,
  purchaseOrderTotal,
  transitionPurchaseOrder,
  transitionTransfer,
  validateAgencyTransfer,
  validateDonationAppointment,
  validatePurchaseOrder,
  valueDonation,
} from './supplyService'
import type { AgencyTransfer, PartnerAgency, PurchaseOrder, Vendor } from './supplyService'
import {
  assignVolunteer,
  canCloseIncident,
  earnedRecognitions,
  evaluateSanitationInspection,
  temperatureCompliance,
  temperatureException,
  trainingState,
  transitionIncident,
  transitionOnboarding,
  validateIncident,
  validateVolunteerApplication,
} from './workforceSafetyService'
import type { SafetyIncident, VolunteerApplication } from './workforceSafetyService'

const item: FoodItem = {
  id: 'item-a',
  name: 'Rice',
  category: 'grains',
  unit: 'lb',
  storage: 'ambient',
  allergens: [],
  lowStockThreshold: 10,
}
const coldItem: FoodItem = { ...item, id: 'item-b', name: 'Milk', category: 'dairy', unit: 'case', storage: 'refrigerated', allergens: ['milk'] }
const vendor: Vendor = {
  id: 'vendor-a',
  name: 'Fictional Supply',
  accountReference: 'ACCT-1',
  contactRole: 'Sales desk',
  email: 'sales@supply.example',
  phone: '(555) 010-0300',
  paymentTermsDays: 30,
  active: true,
  approvedCategories: ['grains'],
  notes: '',
}
const order: PurchaseOrder = {
  id: 'order-a',
  number: 'PO-1000',
  vendorId: vendor.id,
  status: 'draft',
  requestedBy: 'Coordinator',
  shippingCost: 10,
  taxCost: 2,
  lines: [{
    id: 'order-line-a',
    itemId: item.id,
    description: 'Rice',
    orderedQuantity: 100,
    receivedQuantity: 0,
    unitCost: 1.25,
    unit: 'lb',
    requestedDeliveryOn: '2026-06-01',
    notes: '',
  }],
  notes: '',
}
const agency: PartnerAgency = {
  id: 'agency-a',
  name: 'Fictional Neighborhood Center',
  agencyCode: 'ANC-1',
  serviceArea: 'North',
  contactRole: 'Coordinator',
  email: 'contact@agency.example',
  phone: '(555) 010-0301',
  active: true,
  storageCapabilities: ['ambient'],
  monthlyHouseholds: 50,
  complianceExpiresOn: '2027-01-01',
  notes: '',
}
const lot = (id: string, expiresOn: string, quantityAvailable: number): InventoryLot => ({
  id,
  itemId: item.id,
  donorId: 'donor-a',
  donationId: 'donation-a',
  receivedOn: '2026-01-01',
  expiresOn,
  quantityReceived: quantityAvailable,
  quantityAvailable,
  location: 'Dry A',
  status: 'available',
  notes: '',
})

describe('procurement and transfers', () => {
  it('totals and validates purchase orders', () => {
    expect(purchaseOrderTotal(order)).toBe(137)
    expect(validatePurchaseOrder(order, [vendor], [item])).toEqual([])
    expect(validatePurchaseOrder({ ...order, number: 'bad' }, [vendor], [item])[0].field).toBe('number')
  })
  it('enforces purchase order transitions', () => {
    const submitted = transitionPurchaseOrder(order, 'submitted', 'Coordinator')
    const approved = transitionPurchaseOrder(submitted, 'approved', 'Supervisor')
    expect(approved.approvedBy).toBe('Supervisor')
    expect(() => transitionPurchaseOrder(order, 'received', 'Supervisor')).toThrow('Cannot transition')
  })
  it('applies partial and complete receipts without over-receiving', () => {
    const ordered = { ...order, status: 'ordered' as const }
    const partial = applyPurchaseReceipt(ordered, {
      id: 'receipt-a',
      purchaseOrderId: order.id,
      receivedAt: '2026-06-01T10:00:00Z',
      receivedBy: 'Receiver',
      packingSlipReference: 'PS-1',
      lines: [{ id: 'receive-line-a', purchaseOrderLineId: 'order-line-a', quantity: 40, acceptedQuantity: 38, rejectedQuantity: 2, rejectionReason: 'Damaged' }],
      notes: '',
    })
    expect(partial.status).toBe('partially-received')
    expect(partial.lines[0].receivedQuantity).toBe(38)
    expect(() => applyPurchaseReceipt(partial, {
      id: 'receipt-b',
      purchaseOrderId: order.id,
      receivedAt: '2026-06-02T10:00:00Z',
      receivedBy: 'Receiver',
      packingSlipReference: 'PS-2',
      lines: [{ id: 'receive-line-b', purchaseOrderLineId: 'order-line-a', quantity: 70, acceptedQuantity: 70, rejectedQuantity: 0 }],
      notes: '',
    })).toThrow('over-receive')
  })
  it('validates partner storage capabilities', () => {
    const transfer: AgencyTransfer = {
      id: 'transfer-a',
      number: 'TR-1',
      agencyId: agency.id,
      status: 'requested',
      requestedOn: '2026-05-01',
      neededBy: '2026-05-10',
      lines: [{ id: 'line-a', itemId: coldItem.id, requestedQuantity: 5, approvedQuantity: 5, allocations: [] }],
      notes: '',
    }
    expect(validateAgencyTransfer(transfer, [agency], [coldItem])[0].message).toContain('cannot safely store')
  })
  it('allocates agency transfers by FEFO', () => {
    const transfer: AgencyTransfer = {
      id: 'transfer-a',
      number: 'TR-1',
      agencyId: agency.id,
      status: 'approved',
      requestedOn: '2026-05-01',
      neededBy: '2026-05-10',
      lines: [{ id: 'line-a', itemId: item.id, requestedQuantity: 8, approvedQuantity: 8, allocations: [] }],
      notes: '',
    }
    const allocated = allocateTransferFEFO(transfer, [lot('later', '2026-12-01', 10), lot('first', '2026-06-01', 3)], [item], agency)
    expect(allocated.status).toBe('picking')
    expect(allocated.lines[0].allocations).toEqual([{ lotId: 'first', quantity: 3 }, { lotId: 'later', quantity: 5 }])
    expect(transitionTransfer(allocated, 'in-transit', 'Dispatcher').dispatchedAt).toBeTruthy()
  })
})

describe('donor campaign and intake', () => {
  it('calculates campaign progress from eligible receipts', () => {
    const progress = campaignProgress({
      id: 'campaign-a',
      name: 'Spring drive',
      code: 'SPRING',
      status: 'active',
      startsOn: '2026-04-01',
      endsOn: '2026-04-30',
      goalPounds: 100,
      goalValue: 200,
      acceptedCategories: ['grains'],
      donorIds: ['donor-a'],
      notes: '',
    }, [{
      id: 'donation-a',
      donorId: 'donor-a',
      receivedOn: '2026-04-10',
      reference: 'D-1',
      totalPounds: 50,
      status: 'received',
      acknowledged: false,
      notes: '',
    }], [{
      donationId: 'donation-a',
      method: 'category-rate',
      categoryRates: { grains: 2 },
      calculatedValue: 100,
      valuedAt: '2026-04-10T00:00:00Z',
      valuedBy: 'Worker',
      notes: '',
    }])
    expect(progress.poundsPercent).toBe(50)
    expect(progress.valuePercent).toBe(50)
  })
  it('expands recurring pledge dates and detects overdue pledges', () => {
    const pledge = {
      id: 'pledge-a',
      donorId: 'donor-a',
      frequency: 'monthly' as const,
      promisedPounds: 50,
      promisedValue: 0,
      startsOn: '2026-01-01',
      nextExpectedOn: '2026-02-01',
      active: true,
      notes: '',
    }
    expect(pledgeOccurrences(pledge, '2026-04-01')).toEqual(['2026-02-01', '2026-03-01', '2026-04-01'])
    expect(overduePledges([pledge], [], '2026-04-02')).toHaveLength(1)
  })
  it('prevents dock double-booking', () => {
    const appointment = {
      id: 'appointment-a',
      donorId: 'donor-a',
      startsAt: '2026-04-01T10:00:00Z',
      endsAt: '2026-04-01T11:00:00Z',
      dockLocation: 'Dock A',
      expectedCategories: ['grains' as const],
      expectedPounds: 100,
      vehicleDescription: 'Van',
      status: 'scheduled' as const,
      notes: '',
    }
    const conflict = { ...appointment, id: 'appointment-b', startsAt: '2026-04-01T10:30:00Z', endsAt: '2026-04-01T11:30:00Z' }
    const donors = [{ id: 'donor-a', organization: 'Fictional donor', contactAlias: 'Desk', email: 'desk@donor.example', phone: '(555) 010-0302', donorType: 'business' as const, active: true, totalPounds: 0, notes: '' }]
    expect(validateDonationAppointment(conflict, donors, [appointment])[0].field).toBe('startsAt')
  })
  it('calculates net weight and rejects impossible tare', () => {
    const weighing = calculateNetWeight({
      id: 'weight-a',
      grossWeight: 125,
      tareWeight: 25,
      unit: 'lb',
      scaleAlias: 'Scale A',
      weighedAt: '2026-04-01T10:00:00Z',
      weighedBy: 'Receiver',
    })
    expect(weighing.netWeight).toBe(100)
    expect(() => calculateNetWeight({ ...weighing, grossWeight: 10, tareWeight: 10 })).toThrow('less than')
  })
  it('values donation lots and issues a disclaimer receipt', () => {
    const donation = { id: 'donation-a', donorId: 'donor-a', receivedOn: '2026-04-01', reference: 'D-1', totalPounds: 10, status: 'received' as const, acknowledged: false, notes: '' }
    const valuation = valueDonation(donation, [lot('lot-a', '2026-12-01', 10)], [item], { grains: 2.5 }, 'Worker')
    expect(valuation.calculatedValue).toBe(25)
    const donor = { id: 'donor-a', organization: 'Fictional donor', contactAlias: 'Desk', email: 'desk@donor.example', phone: '(555) 010-0302', donorType: 'business' as const, active: true, totalPounds: 0, notes: '' }
    const receipt = issueDonationReceipt(donation, donor, valuation, 12, '2026-04-01T10:00:00Z')
    expect(receipt.receiptNumber).toBe('GIFT-2026-000012')
    expect(receipt.disclaimer).toContain('tax adviser')
  })
})

describe('volunteer workforce and safety', () => {
  const application: VolunteerApplication = {
    id: 'application-a',
    displayName: 'Alex R.',
    email: 'alex@volunteer.example',
    phone: '(555) 010-0400',
    status: 'orientation',
    availability: ['weekday morning'],
    interests: ['inventory'],
    accessibilityNeeds: [],
    emergencyContactRecorded: true,
    backgroundCheckRequired: true,
    backgroundCheckState: 'clear',
    appliedOn: '2026-01-01',
    notes: '',
  }
  const volunteer: Volunteer = {
    id: 'volunteer-a',
    displayName: 'Alex R.',
    email: 'alex@volunteer.example',
    phone: '(555) 010-0400',
    skills: ['inventory'],
    active: true,
    joinedOn: '2026-01-01',
  }
  const shift: Shift = {
    id: 'shift-a',
    title: 'Receiving',
    startsAt: '2026-04-01T09:00:00Z',
    endsAt: '2026-04-01T12:00:00Z',
    capacity: 2,
    volunteerIds: [],
    requiredSkills: ['inventory'],
    notes: '',
  }
  it('validates and transitions volunteer onboarding', () => {
    expect(validateVolunteerApplication(application)).toEqual([])
    expect(transitionOnboarding(application, 'active').status).toBe('active')
    expect(() => transitionOnboarding({ ...application, backgroundCheckState: 'pending' }, 'active')).toThrow('screening')
  })
  it('derives training expiry', () => {
    const course = { id: 'course-a', title: 'Food safety', description: '', validityDays: 365, requiredForSkills: ['inventory'], active: true }
    expect(trainingState({ id: 'training-a', volunteerId: volunteer.id, courseId: course.id, state: 'completed', completedOn: '2025-01-01', notes: '' }, course, '2026-04-01')).toBe('expired')
  })
  it('checks skills, training, conflicts, and capacity before assignment', () => {
    const course = { id: 'course-a', title: 'Food safety', description: '', requiredForSkills: ['inventory'], active: true }
    const decision = assignVolunteer(volunteer, shift, [], [{ skill: 'inventory', minimumPeople: 1, trainingCourseIds: [course.id] }], [{
      id: 'skill-a',
      volunteerId: volunteer.id,
      skill: 'inventory',
      proficiency: 'independent',
      verifiedOn: '2026-01-01',
      verifiedBy: 'Trainer',
    }], [course], [{ id: 'training-a', volunteerId: volunteer.id, courseId: course.id, state: 'completed', completedOn: '2026-01-01', notes: '' }])
    expect(decision.allowed).toBe(true)
  })
  it('earns each recognition milestone only once', () => {
    const earned = earnedRecognitions(volunteer.id, [{ id: 'hours-a', volunteerId: volunteer.id, date: '2026-03-01', hours: 25, approved: true, notes: '' }], [
      { id: 'milestone-10', name: 'Ten hours', thresholdHours: 10, active: true, message: 'Thanks' },
      { id: 'milestone-50', name: 'Fifty hours', thresholdHours: 50, active: true, message: 'Thanks' },
    ], [])
    expect(earned.map((entry) => entry.milestoneId)).toEqual(['milestone-10'])
  })
  const incident: SafetyIncident = {
    id: 'incident-a',
    reference: 'INC-2026-1000',
    occurredAt: '2026-04-01T10:00:00Z',
    reportedAt: '2026-04-01T10:10:00Z',
    locationId: 'location-a',
    severity: 'serious',
    status: 'reported',
    category: 'injury',
    reporterAlias: 'Worker',
    description: 'A volunteer slipped near the receiving entrance.',
    immediateActions: 'Area blocked and first aid offered.',
    peopleAffectedCount: 1,
    lotIds: [],
    confidential: true,
    supervisorNotifiedAt: '2026-04-01T10:15:00Z',
  }
  it('validates and transitions safety incidents', () => {
    expect(validateIncident(incident)).toEqual([])
    expect(transitionIncident(incident, 'triaged').status).toBe('triaged')
    expect(() => transitionIncident(incident, 'closed')).toThrow('Cannot move')
  })
  it('requires corrective action before serious closure', () => {
    expect(canCloseIncident({ ...incident, status: 'investigating' }, []).allowed).toBe(false)
    expect(canCloseIncident({ ...incident, status: 'corrective-action' }, [{
      id: 'action-a',
      incidentId: incident.id,
      description: 'Install nonslip mat.',
      owner: 'Facilities',
      dueOn: '2026-04-10',
      status: 'completed',
      completedOn: '2026-04-05',
      evidence: 'Work order complete',
    }]).allowed).toBe(true)
  })
  it('scores sanitation checklists', () => {
    const checklist = [
      { id: 'clean', label: 'Floor clean', required: true, frequency: 'daily' as const },
      { id: 'labels', label: 'Labels forward', required: false, frequency: 'daily' as const },
    ]
    expect(evaluateSanitationInspection({
      id: 'inspection-a',
      locationId: 'location-a',
      inspectedAt: '2026-04-01T10:00:00Z',
      inspector: 'Worker',
      result: 'pass',
      responses: [{ itemId: 'clean', passed: true, note: '' }, { itemId: 'labels', passed: false, note: 'Corrected' }],
      correctiveActionIds: [],
      nextDueOn: '2026-04-02',
    }, checklist)).toBe('conditional')
  })
  it('calculates temperature exception severity and compliance', () => {
    const normal = { id: 'temperature-a', locationId: 'cooler-a', recordedAt: '2026-04-01T10:00:00Z', celsius: 3, minimum: 0, maximum: 5, recordedBy: 'Worker', correctiveAction: '' }
    const exception = { ...normal, id: 'temperature-b', celsius: 12 }
    expect(temperatureException(normal).exception).toBe(false)
    expect(temperatureException(exception).severity).toBe('critical')
    expect(temperatureCompliance([normal, { ...exception, resolvedAt: '2026-04-01T10:30:00Z' }], '2026-04-01', '2026-04-01')).toEqual({
      readings: 2,
      exceptions: 1,
      unresolved: 0,
      compliancePercent: 50,
    })
  })
})
