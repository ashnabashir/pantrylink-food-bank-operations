export type ID = string
export type ISODate = string
export type InventoryCategory =
  | 'produce' | 'protein' | 'dairy' | 'grains' | 'canned' | 'prepared' | 'hygiene'
export type StorageZone = 'ambient' | 'refrigerated' | 'frozen'
export type LotStatus = 'available' | 'hold' | 'recalled' | 'depleted'
export type AppointmentStatus = 'scheduled' | 'checked-in' | 'completed' | 'no-show' | 'cancelled'
export type EligibilityStatus = 'eligible' | 'pending' | 'expired' | 'ineligible'

export interface FoodItem {
  id: ID
  name: string
  category: InventoryCategory
  unit: 'lb' | 'each' | 'case' | 'box'
  storage: StorageZone
  allergens: string[]
  lowStockThreshold: number
}

export interface InventoryLot {
  id: ID
  itemId: ID
  donorId: ID
  donationId: ID
  receivedOn: ISODate
  expiresOn: ISODate
  quantityReceived: number
  quantityAvailable: number
  location: string
  status: LotStatus
  temperatureC?: number
  notes: string
}

export interface Donor {
  id: ID
  organization: string
  contactAlias: string
  email: string
  phone: string
  donorType: 'grocery' | 'farm' | 'business' | 'community' | 'individual'
  active: boolean
  totalPounds: number
  lastDonationOn?: ISODate
  notes: string
}

export interface Donation {
  id: ID
  donorId: ID
  receivedOn: ISODate
  reference: string
  totalPounds: number
  status: 'expected' | 'received' | 'cancelled'
  acknowledged: boolean
  notes: string
}

export interface HouseholdMember {
  id: ID
  ageBand: 'child' | 'adult' | 'senior'
  dietaryNeeds: string[]
}

export interface Household {
  id: ID
  caseNumber: string
  displayName: string
  neighborhood: string
  householdSize: number
  members: HouseholdMember[]
  monthlyIncome: number
  incomeLimit: number
  eligibilityStatus: EligibilityStatus
  eligibilityExpiresOn: ISODate
  consentToText: boolean
  phoneMasked: string
  lastVisitOn?: ISODate
  notes: string
}

export interface DistributionLine {
  id: ID
  lotId: ID
  itemId: ID
  quantity: number
}

export interface Distribution {
  id: ID
  householdId: ID
  appointmentId?: ID
  distributedOn: ISODate
  householdSize: number
  pounds: number
  lines: DistributionLine[]
  volunteerId?: ID
  notes: string
}

export interface Appointment {
  id: ID
  householdId: ID
  startsAt: string
  status: AppointmentStatus
  partySize: number
  channel: 'walk-in' | 'phone' | 'online'
  notes: string
}

export interface Volunteer {
  id: ID
  displayName: string
  email: string
  phone: string
  skills: string[]
  active: boolean
  joinedOn: ISODate
  availability?: VolunteerAvailability
}

export interface VolunteerAvailabilityWindow {
  weekday: number
  startsAt: string
  endsAt: string
}

export interface VolunteerAvailability {
  mode: 'weekly' | 'unrestricted'
  weeklyWindows: VolunteerAvailabilityWindow[]
  unavailableDates: ISODate[]
}

export interface Shift {
  id: ID
  title: string
  startsAt: string
  endsAt: string
  capacity: number
  volunteerIds: ID[]
  waitlistVolunteerIds?: ID[]
  attendance?: Record<ID, 'expected' | 'attended' | 'no-show'>
  status?: 'open' | 'completed' | 'cancelled'
  seriesId?: ID
  seriesOccurrence?: number
  seriesLength?: number
  requiredSkills: string[]
  notes: string
}

export interface VolunteerHours {
  id: ID
  volunteerId: ID
  shiftId?: ID
  date: ISODate
  hours: number
  approved: boolean
  notes: string
}

export interface AuditEvent {
  id: ID
  occurredAt: string
  actor: string
  action: string
  entityType: string
  entityId: ID
  summary: string
}

export interface Settings {
  pantryName: string
  timezone: string
  expiryWarningDays: number
  appointmentSlotMinutes: number
  appointmentCapacity: number
  defaultVisitIntervalDays: number
  theme: 'light' | 'dark' | 'system'
}

export interface PantryState {
  version: number
  items: FoodItem[]
  lots: InventoryLot[]
  donors: Donor[]
  donations: Donation[]
  households: Household[]
  distributions: Distribution[]
  appointments: Appointment[]
  volunteers: Volunteer[]
  shifts: Shift[]
  hours: VolunteerHours[]
  audit: AuditEvent[]
  settings: Settings
}

export interface InventoryAllocation {
  lotId: ID
  itemId: ID
  quantity: number
  expiresOn: ISODate
}

export interface ValidationIssue {
  field: string
  message: string
}
