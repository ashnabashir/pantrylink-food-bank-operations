import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { PropsWithChildren } from 'react'
import type {
  ApprovalRequest,
  CommunicationCampaign,
  DeliveryAttempt,
  Expense,
  FormDefinition,
  Grant,
  HouseholdGoal,
  HouseholdReferral,
  ImportJob,
  MobileRoute,
  MobileStop,
  NotificationTemplate,
  ProgramBudget,
  RetentionPolicy,
  Role,
  RouteManifestLine,
  SavedReport,
  UserAssignment,
  Vehicle,
} from '../domain/advancedTypes'
import type {
  AgencyTransfer,
  DonationAppointment,
  DonorCampaign,
  DonorContact,
  DonorPledge,
  PartnerAgency,
  PurchaseOrder,
  Vendor,
} from '../domain/supplyService'
import type {
  CorrectiveAction,
  SafetyIncident,
  SanitationInspection,
  TemperatureLog,
  VolunteerApplication,
  VolunteerSkill,
} from '../domain/workforceSafetyService'
import type { DisposalRecord, RecallNotice, StockAdjustment, StorageLocation, TemperatureReading, TrainingCourse, TrainingRecord } from '../domain/operations'

export interface AdvancedState {
  version: 1
  locations: StorageLocation[]
  recalls: RecallNotice[]
  disposals: DisposalRecord[]
  adjustments: StockAdjustment[]
  temperatureReadings: TemperatureReading[]
  vendors: Vendor[]
  purchaseOrders: PurchaseOrder[]
  agencies: PartnerAgency[]
  transfers: AgencyTransfer[]
  donorContacts: DonorContact[]
  donorCampaigns: DonorCampaign[]
  pledges: DonorPledge[]
  donationAppointments: DonationAppointment[]
  goals: HouseholdGoal[]
  referrals: HouseholdReferral[]
  retentionPolicies: RetentionPolicy[]
  vehicles: Vehicle[]
  routes: MobileRoute[]
  stops: MobileStop[]
  manifests: RouteManifestLine[]
  volunteerApplications: VolunteerApplication[]
  volunteerSkills: VolunteerSkill[]
  courses: TrainingCourse[]
  training: TrainingRecord[]
  incidents: SafetyIncident[]
  correctiveActions: CorrectiveAction[]
  inspections: SanitationInspection[]
  temperatureLogs: TemperatureLog[]
  grants: Grant[]
  budgets: ProgramBudget[]
  expenses: Expense[]
  templates: NotificationTemplate[]
  campaigns: CommunicationCampaign[]
  deliveries: DeliveryAttempt[]
  forms: FormDefinition[]
  importJobs: ImportJob[]
  reports: SavedReport[]
  roles: Role[]
  users: UserAssignment[]
  approvals: ApprovalRequest[]
}

type CollectionKey = {
  [K in keyof AdvancedState]: AdvancedState[K] extends Array<{ id: string }> ? K : never
}[keyof AdvancedState]

type EntityFor<K extends CollectionKey> = AdvancedState[K] extends Array<infer T> ? T : never

interface AdvancedActions {
  add<K extends CollectionKey>(collection: K, value: EntityFor<K>): void
  update<K extends CollectionKey>(collection: K, id: string, patch: Partial<EntityFor<K>>): void
  remove<K extends CollectionKey>(collection: K, id: string): void
  replace<K extends CollectionKey>(collection: K, values: EntityFor<K>[]): void
  reset(): void
  restore(state: AdvancedState): void
}

const key = 'pantrylink.advanced.v1'
const day = new Date().toISOString().slice(0, 10)
const later = (days: number) => {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function seed(): AdvancedState {
  return {
    version: 1,
    locations: [
      { id: 'loc-dry-a', name: 'Dry A / 01', zone: 'ambient', capacity: 500, active: true },
      { id: 'loc-cooler-a', name: 'Cooler A / 01', zone: 'refrigerated', capacity: 220, active: true, temperatureMinimum: 0, temperatureMaximum: 5 },
      { id: 'loc-freezer-a', name: 'Freezer A / 01', zone: 'frozen', capacity: 180, active: true, temperatureMinimum: -24, temperatureMaximum: -18 },
      { id: 'loc-hold', name: 'Quarantine / 01', zone: 'ambient', capacity: 80, active: true },
    ],
    recalls: [],
    disposals: [],
    adjustments: [],
    temperatureReadings: [],
    vendors: [{ id: 'vendor-demo', name: 'Community Supply Cooperative', accountReference: 'ACCT-DEMO', contactRole: 'Ordering desk', email: 'orders@supply.example', phone: '(555) 010-0700', paymentTermsDays: 30, active: true, approvedCategories: ['grains', 'canned', 'hygiene'], notes: '' }],
    purchaseOrders: [],
    agencies: [{ id: 'agency-demo', name: 'North Neighborhood Center', agencyCode: 'NNC-01', serviceArea: 'North', contactRole: 'Program desk', email: 'programs@north-center.example', phone: '(555) 010-0701', active: true, storageCapabilities: ['ambient', 'refrigerated'], monthlyHouseholds: 75, complianceExpiresOn: later(120), notes: '' }],
    transfers: [],
    donorContacts: [],
    donorCampaigns: [],
    pledges: [],
    donationAppointments: [],
    goals: [],
    referrals: [],
    retentionPolicies: [
      { id: 'retention-household', recordType: 'household', retentionDays: 2555, legalHold: false, anonymizeAfterExpiry: true, active: true },
      { id: 'retention-note', recordType: 'case-note', retentionDays: 1095, legalHold: false, anonymizeAfterExpiry: true, active: true },
      { id: 'retention-consent', recordType: 'consent', retentionDays: 2555, legalHold: false, anonymizeAfterExpiry: false, active: true },
    ],
    vehicles: [{ id: 'vehicle-demo', name: 'Cold-chain truck', vehicleType: 'refrigerated-truck', plateAlias: 'COLD-01', maximumWeight: 6000, ambientCapacity: 1500, refrigeratedCapacity: 2500, frozenCapacity: 1000, active: true, inspectionDueOn: later(90), mileage: 28400 }],
    routes: [],
    stops: [],
    manifests: [],
    volunteerApplications: [],
    volunteerSkills: [],
    courses: [
      { id: 'course-food-safety', title: 'Food safety basics', description: 'Receiving, storage, allergens, and sanitation.', validityDays: 365, requiredForSkills: ['inventory', 'distribution'], active: true },
      { id: 'course-driver', title: 'Mobile route safety', description: 'Vehicle, load, route, and incident procedures.', validityDays: 365, requiredForSkills: ['driver'], active: true },
    ],
    training: [],
    incidents: [],
    correctiveActions: [],
    inspections: [],
    temperatureLogs: [],
    grants: [{ id: 'grant-demo', name: 'Community Food Access Award', funder: 'Fictional Community Foundation', reference: 'G-DEMO-01', startsOn: day, endsOn: later(365), awardAmount: 50000, restricted: true, allowedCategories: ['food', 'transportation', 'outreach'], programIds: ['general-pantry'], status: 'active', reportingFrequency: 'quarterly' }],
    budgets: [],
    expenses: [],
    templates: [{ id: 'template-reminder', name: 'Appointment reminder', channel: 'sms', body: 'Reminder: your pantry pickup is {{appointment_time}}. Call {{pantry_phone}} to make a change.', allowedVariables: ['appointment_time', 'pantry_phone'], language: 'English', active: true, category: 'appointment' }],
    campaigns: [],
    deliveries: [],
    forms: [],
    importJobs: [],
    reports: [],
    roles: [
      { id: 'role-operator', name: 'Operator', permissions: ['read:*', 'write:inventory', 'write:household'], description: 'Daily operations', active: true },
      { id: 'role-supervisor', name: 'Supervisor', permissions: ['read:*', 'approve:expense', 'approve:adjustment', 'approve:incident', 'write:*'], description: 'Operational approvals', active: true },
      { id: 'role-auditor', name: 'Auditor', permissions: ['read:*', 'read:audit'], description: 'Read-only oversight', active: true },
    ],
    users: [{ actorId: 'local-operator', displayName: 'Local operator', roleIds: ['role-operator'], active: true }],
    approvals: [],
  }
}

function load(): AdvancedState {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return seed()
    const parsed = JSON.parse(raw) as AdvancedState
    if (parsed.version !== 1 || !Array.isArray(parsed.locations) || !Array.isArray(parsed.roles)) throw new Error('Unsupported advanced state.')
    return parsed
  } catch {
    return seed()
  }
}

const AdvancedContext = createContext<{ state: AdvancedState; actions: AdvancedActions } | null>(null)

export function AdvancedProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<AdvancedState>(load)
  useEffect(() => localStorage.setItem(key, JSON.stringify(state)), [state])
  const mutate = useCallback((update: (current: AdvancedState) => AdvancedState) => setState((current) => update(current)), [])
  const actions = useMemo<AdvancedActions>(() => ({
    add(collection, value) {
      mutate((current) => {
        const values = current[collection] as Array<{ id: string }>
        if (values.some((entry) => entry.id === (value as { id: string }).id)) throw new Error(`Duplicate ${collection} identifier.`)
        return { ...current, [collection]: [value, ...values] } as AdvancedState
      })
    },
    update(collection, entityId, patch) {
      mutate((current) => {
        const values = current[collection] as Array<{ id: string }>
        if (!values.some((entry) => entry.id === entityId)) throw new Error(`${collection} record not found.`)
        return { ...current, [collection]: values.map((entry) => entry.id === entityId ? { ...entry, ...patch } : entry) } as AdvancedState
      })
    },
    remove(collection, entityId) {
      mutate((current) => ({ ...current, [collection]: (current[collection] as Array<{ id: string }>).filter((entry) => entry.id !== entityId) }) as AdvancedState)
    },
    replace(collection, values) {
      const identifiers = values.map((entry) => (entry as { id: string }).id)
      if (new Set(identifiers).size !== identifiers.length) throw new Error(`Replacement ${collection} contains duplicate identifiers.`)
      mutate((current) => ({ ...current, [collection]: values }) as AdvancedState)
    },
    reset() {
      localStorage.removeItem(key)
      setState(seed())
    },
    restore(restored) {
      if (restored.version !== 1) throw new Error('Unsupported advanced state version.')
      setState(structuredClone(restored))
    },
  }), [mutate])
  return <AdvancedContext.Provider value={{ state, actions }}>{children}</AdvancedContext.Provider>
}

export function useAdvanced() {
  const value = useContext(AdvancedContext)
  if (!value) throw new Error('useAdvanced must be used within AdvancedProvider')
  return value
}
