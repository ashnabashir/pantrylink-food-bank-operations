import type { PantryState } from '../domain/types'

const date = (offset: number, hour = 9) => {
  const value = new Date()
  value.setHours(hour, 0, 0, 0)
  value.setDate(value.getDate() + offset)
  return value
}
const day = (offset: number) => date(offset).toISOString().slice(0, 10)
const instant = (offset: number, hour = 9) => date(offset, hour).toISOString()

export function createSeedState(): PantryState {
  return {
    version: 1,
    settings: {
      pantryName: 'PantryLink Community Food Center',
      timezone: 'America/Chicago',
      expiryWarningDays: 14,
      appointmentSlotMinutes: 30,
      appointmentCapacity: 3,
      defaultVisitIntervalDays: 7,
      theme: 'light',
    },
    items: [
      { id: 'item-rice', name: 'Brown rice', category: 'grains', unit: 'lb', storage: 'ambient', allergens: [], lowStockThreshold: 40 },
      { id: 'item-beans', name: 'Black beans', category: 'canned', unit: 'case', storage: 'ambient', allergens: [], lowStockThreshold: 8 },
      { id: 'item-milk', name: 'Shelf-stable milk', category: 'dairy', unit: 'case', storage: 'ambient', allergens: ['milk'], lowStockThreshold: 6 },
      { id: 'item-eggs', name: 'Eggs', category: 'protein', unit: 'box', storage: 'refrigerated', allergens: ['egg'], lowStockThreshold: 12 },
      { id: 'item-apples', name: 'Apples', category: 'produce', unit: 'lb', storage: 'refrigerated', allergens: [], lowStockThreshold: 30 },
      { id: 'item-chicken', name: 'Frozen chicken', category: 'protein', unit: 'lb', storage: 'frozen', allergens: [], lowStockThreshold: 25 },
      { id: 'item-pasta', name: 'Whole wheat pasta', category: 'grains', unit: 'box', storage: 'ambient', allergens: ['wheat'], lowStockThreshold: 20 },
      { id: 'item-soup', name: 'Vegetable soup', category: 'canned', unit: 'case', storage: 'ambient', allergens: ['celery'], lowStockThreshold: 7 },
      { id: 'item-soap', name: 'Bar soap', category: 'hygiene', unit: 'each', storage: 'ambient', allergens: [], lowStockThreshold: 30 },
    ],
    donors: [
      { id: 'donor-cedar', organization: 'Cedar Street Market', contactAlias: 'Receiving desk', email: 'receiving@cedar-market.example', phone: '(555) 010-0101', donorType: 'grocery', active: true, totalPounds: 2840, lastDonationOn: day(-1), notes: 'Weekly produce recovery.' },
      { id: 'donor-farm', organization: 'Sunrise Cooperative Farm', contactAlias: 'Donation coordinator', email: 'give@sunrise-farm.example', phone: '(555) 010-0102', donorType: 'farm', active: true, totalPounds: 1720, lastDonationOn: day(-4), notes: 'Seasonal produce.' },
      { id: 'donor-bank', organization: 'North County Food Network', contactAlias: 'Warehouse team', email: 'orders@north-network.example', phone: '(555) 010-0103', donorType: 'community', active: true, totalPounds: 6240, lastDonationOn: day(-7), notes: 'Monthly agency allocation.' },
      { id: 'donor-bakery', organization: 'Bluebird Bakery Collective', contactAlias: 'Closing manager', email: 'share@bluebird.example', phone: '(555) 010-0104', donorType: 'business', active: true, totalPounds: 920, lastDonationOn: day(-2), notes: 'Call before pickup.' },
      { id: 'donor-drive', organization: 'Maple Block Neighbors', contactAlias: 'Drive organizer', email: 'hello@maple-block.example', phone: '(555) 010-0105', donorType: 'community', active: false, totalPounds: 460, lastDonationOn: day(-45), notes: 'Annual fall drive.' },
    ],
    donations: [
      { id: 'don-101', donorId: 'donor-cedar', receivedOn: day(-1), reference: 'RCV-1041', totalPounds: 184, status: 'received', acknowledged: true, notes: 'Temperature verified.' },
      { id: 'don-102', donorId: 'donor-farm', receivedOn: day(-4), reference: 'RCV-1039', totalPounds: 260, status: 'received', acknowledged: true, notes: 'Mixed orchard fruit.' },
      { id: 'don-103', donorId: 'donor-bank', receivedOn: day(-7), reference: 'AGY-228', totalPounds: 540, status: 'received', acknowledged: false, notes: 'Dry and frozen allocation.' },
      { id: 'don-104', donorId: 'donor-bakery', receivedOn: day(1), reference: 'PICKUP-77', totalPounds: 80, status: 'expected', acknowledged: false, notes: 'Estimated amount.' },
    ],
    lots: [
      { id: 'lot-201', itemId: 'item-apples', donorId: 'donor-cedar', donationId: 'don-101', receivedOn: day(-1), expiresOn: day(5), quantityReceived: 90, quantityAvailable: 62, location: 'Cooler A / 02', status: 'available', temperatureC: 3.4, notes: 'Inspect daily.' },
      { id: 'lot-202', itemId: 'item-eggs', donorId: 'donor-cedar', donationId: 'don-101', receivedOn: day(-1), expiresOn: day(10), quantityReceived: 24, quantityAvailable: 18, location: 'Cooler B / 01', status: 'available', temperatureC: 2.8, notes: '' },
      { id: 'lot-203', itemId: 'item-rice', donorId: 'donor-bank', donationId: 'don-103', receivedOn: day(-7), expiresOn: day(180), quantityReceived: 180, quantityAvailable: 144, location: 'Dry A / 04', status: 'available', notes: '' },
      { id: 'lot-204', itemId: 'item-chicken', donorId: 'donor-bank', donationId: 'don-103', receivedOn: day(-7), expiresOn: day(60), quantityReceived: 120, quantityAvailable: 74, location: 'Freezer A / 03', status: 'available', temperatureC: -18.2, notes: '' },
      { id: 'lot-205', itemId: 'item-beans', donorId: 'donor-bank', donationId: 'don-103', receivedOn: day(-7), expiresOn: day(320), quantityReceived: 18, quantityAvailable: 12, location: 'Dry B / 05', status: 'available', notes: '' },
      { id: 'lot-206', itemId: 'item-milk', donorId: 'donor-bank', donationId: 'don-103', receivedOn: day(-7), expiresOn: day(28), quantityReceived: 12, quantityAvailable: 4, location: 'Dry B / 02', status: 'available', notes: 'Low stock.' },
      { id: 'lot-207', itemId: 'item-apples', donorId: 'donor-farm', donationId: 'don-102', receivedOn: day(-4), expiresOn: day(2), quantityReceived: 160, quantityAvailable: 35, location: 'Cooler A / 01', status: 'available', temperatureC: 3.1, notes: 'FEFO priority.' },
      { id: 'lot-208', itemId: 'item-pasta', donorId: 'donor-bank', donationId: 'don-103', receivedOn: day(-7), expiresOn: day(270), quantityReceived: 40, quantityAvailable: 30, location: 'Dry A / 06', status: 'available', notes: '' },
      { id: 'lot-209', itemId: 'item-soup', donorId: 'donor-bank', donationId: 'don-103', receivedOn: day(-7), expiresOn: day(-1), quantityReceived: 8, quantityAvailable: 2, location: 'Hold / 01', status: 'hold', notes: 'Expired—awaiting disposal log.' },
      { id: 'lot-210', itemId: 'item-soap', donorId: 'donor-drive', donationId: 'don-103', receivedOn: day(-45), expiresOn: day(900), quantityReceived: 70, quantityAvailable: 48, location: 'Hygiene / 03', status: 'available', notes: '' },
    ],
    households: [
      { id: 'hh-301', caseNumber: 'HH-24031', displayName: 'Juniper household', neighborhood: 'West Ridge', householdSize: 4, members: [{ id: 'm1', ageBand: 'adult', dietaryNeeds: [] }, { id: 'm2', ageBand: 'adult', dietaryNeeds: ['low sodium'] }, { id: 'm3', ageBand: 'child', dietaryNeeds: [] }, { id: 'm4', ageBand: 'child', dietaryNeeds: ['milk allergy'] }], monthlyIncome: 2380, incomeLimit: 3900, eligibilityStatus: 'eligible', eligibilityExpiresOn: day(75), consentToText: true, phoneMasked: '(***) ***-0142', lastVisitOn: day(-14), notes: 'Avoid dairy in child allocation.' },
      { id: 'hh-302', caseNumber: 'HH-24044', displayName: 'Willow household', neighborhood: 'East Park', householdSize: 2, members: [{ id: 'm5', ageBand: 'senior', dietaryNeeds: ['diabetic-friendly'] }, { id: 'm6', ageBand: 'senior', dietaryNeeds: ['low sodium'] }], monthlyIncome: 1560, incomeLimit: 2500, eligibilityStatus: 'eligible', eligibilityExpiresOn: day(20), consentToText: false, phoneMasked: '(***) ***-0198', lastVisitOn: day(-8), notes: 'Prefers easy-open cans.' },
      { id: 'hh-303', caseNumber: 'HH-24059', displayName: 'Birch household', neighborhood: 'Central', householdSize: 1, members: [{ id: 'm7', ageBand: 'adult', dietaryNeeds: ['gluten-free'] }], monthlyIncome: 1180, incomeLimit: 1900, eligibilityStatus: 'eligible', eligibilityExpiresOn: day(3), consentToText: true, phoneMasked: '(***) ***-0127', notes: 'Recertification reminder sent.' },
      { id: 'hh-304', caseNumber: 'HH-24062', displayName: 'Clover household', neighborhood: 'West Ridge', householdSize: 5, members: [{ id: 'm8', ageBand: 'adult', dietaryNeeds: [] }, { id: 'm9', ageBand: 'adult', dietaryNeeds: [] }, { id: 'm10', ageBand: 'child', dietaryNeeds: [] }, { id: 'm11', ageBand: 'child', dietaryNeeds: [] }, { id: 'm12', ageBand: 'child', dietaryNeeds: [] }], monthlyIncome: 4100, incomeLimit: 4400, eligibilityStatus: 'expired', eligibilityExpiresOn: day(-2), consentToText: true, phoneMasked: '(***) ***-0165', lastVisitOn: day(-18), notes: 'Documents pending.' },
      { id: 'hh-305', caseNumber: 'HH-24070', displayName: 'Aspen household', neighborhood: 'South Gate', householdSize: 3, members: [{ id: 'm13', ageBand: 'adult', dietaryNeeds: ['vegetarian'] }, { id: 'm14', ageBand: 'adult', dietaryNeeds: [] }, { id: 'm15', ageBand: 'child', dietaryNeeds: [] }], monthlyIncome: 3400, incomeLimit: 3200, eligibilityStatus: 'ineligible', eligibilityExpiresOn: day(90), consentToText: false, phoneMasked: '(***) ***-0116', notes: 'Reassess if income changes.' },
    ],
    appointments: [
      { id: 'appt-401', householdId: 'hh-301', startsAt: instant(0, 10), status: 'scheduled', partySize: 1, channel: 'online', notes: '' },
      { id: 'appt-402', householdId: 'hh-302', startsAt: instant(0, 10), status: 'checked-in', partySize: 1, channel: 'phone', notes: 'Arrived early.' },
      { id: 'appt-403', householdId: 'hh-303', startsAt: instant(0, 11), status: 'scheduled', partySize: 1, channel: 'walk-in', notes: '' },
      { id: 'appt-404', householdId: 'hh-304', startsAt: instant(1, 9), status: 'scheduled', partySize: 2, channel: 'phone', notes: 'Eligibility review first.' },
    ],
    distributions: [
      { id: 'dist-501', householdId: 'hh-301', distributedOn: day(-14), householdSize: 4, pounds: 42, lines: [{ id: 'line-1', lotId: 'lot-203', itemId: 'item-rice', quantity: 8 }, { id: 'line-2', lotId: 'lot-204', itemId: 'item-chicken', quantity: 5 }], volunteerId: 'vol-601', notes: '' },
      { id: 'dist-502', householdId: 'hh-302', distributedOn: day(-8), householdSize: 2, pounds: 24, lines: [{ id: 'line-3', lotId: 'lot-205', itemId: 'item-beans', quantity: 1 }], volunteerId: 'vol-602', notes: 'Low sodium selection.' },
      { id: 'dist-503', householdId: 'hh-304', distributedOn: day(-18), householdSize: 5, pounds: 55, lines: [{ id: 'line-4', lotId: 'lot-203', itemId: 'item-rice', quantity: 10 }], volunteerId: 'vol-601', notes: '' },
    ],
    volunteers: [
      { id: 'vol-601', displayName: 'Alex R.', email: 'alex.r@volunteer.example', phone: '(555) 010-0201', skills: ['intake', 'inventory'], active: true, joinedOn: day(-180) },
      { id: 'vol-602', displayName: 'Morgan T.', email: 'morgan.t@volunteer.example', phone: '(555) 010-0202', skills: ['distribution', 'Spanish'], active: true, joinedOn: day(-95) },
      { id: 'vol-603', displayName: 'Sam K.', email: 'sam.k@volunteer.example', phone: '(555) 010-0203', skills: ['driver', 'food safety'], active: true, joinedOn: day(-60) },
      { id: 'vol-604', displayName: 'Taylor J.', email: 'taylor.j@volunteer.example', phone: '(555) 010-0204', skills: ['intake'], active: false, joinedOn: day(-220) },
    ],
    shifts: [
      { id: 'shift-701', title: 'Morning intake', startsAt: instant(0, 8), endsAt: instant(0, 12), capacity: 3, volunteerIds: ['vol-601', 'vol-603'], requiredSkills: ['intake'], notes: 'Receive market pickup at 9.' },
      { id: 'shift-702', title: 'Afternoon distribution', startsAt: instant(0, 12), endsAt: instant(0, 16), capacity: 4, volunteerIds: ['vol-602'], requiredSkills: ['distribution'], notes: '' },
      { id: 'shift-703', title: 'Mobile pickup route', startsAt: instant(1, 8), endsAt: instant(1, 11), capacity: 2, volunteerIds: ['vol-603'], requiredSkills: ['driver'], notes: 'Pantry vehicle reserved.' },
    ],
    hours: [
      { id: 'hours-801', volunteerId: 'vol-601', shiftId: 'shift-701', date: day(-7), hours: 4, approved: true, notes: '' },
      { id: 'hours-802', volunteerId: 'vol-602', shiftId: 'shift-702', date: day(-7), hours: 3.5, approved: true, notes: '' },
      { id: 'hours-803', volunteerId: 'vol-603', date: day(-3), hours: 2, approved: false, notes: 'Pickup route; awaiting approval.' },
    ],
    audit: [
      { id: 'audit-901', occurredAt: instant(0, 7), actor: 'System', action: 'EXPIRY_SCAN', entityType: 'inventory', entityId: 'lot-207', summary: 'Lot flagged for urgent FEFO use.' },
      { id: 'audit-902', occurredAt: instant(-1, 14), actor: 'Pantry coordinator', action: 'DONATION_RECEIVED', entityType: 'donation', entityId: 'don-101', summary: 'Recorded 184 lb donation from Cedar Street Market.' },
      { id: 'audit-903', occurredAt: instant(-2, 11), actor: 'Intake desk', action: 'HOUSEHOLD_UPDATED', entityType: 'household', entityId: 'hh-304', summary: 'Eligibility documents marked pending.' },
    ],
  }
}
