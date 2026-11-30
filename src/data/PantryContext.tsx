import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { PropsWithChildren } from 'react'
import { createSeedState } from './seed'
import { applyAllocations, householdEligibility, validateHousehold, validateHours, validateLot } from '../domain/rules'
import { validateBackupState } from '../domain/stateBackupService'
import type {
  Appointment,
  AuditEvent,
  Donation,
  Donor,
  Household,
  InventoryAllocation,
  InventoryLot,
  PantryState,
  Settings,
  Shift,
  Volunteer,
  VolunteerHours,
} from '../domain/types'

const STORAGE_KEY = 'pantrylink.state.v1'

function id(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function loadState(): PantryState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return createSeedState()
    return validateBackupState(JSON.parse(raw))
  } catch {
    return createSeedState()
  }
}

type NewLot = Omit<InventoryLot, 'id' | 'quantityAvailable' | 'status'>
type NewHousehold = Omit<Household, 'id' | 'eligibilityStatus'>
type NewHours = Omit<VolunteerHours, 'id'>

interface PantryActions {
  addLot(input: NewLot): void
  updateLot(id: string, patch: Partial<InventoryLot>): void
  addHousehold(input: NewHousehold): void
  updateHousehold(id: string, patch: Partial<Household>): void
  addDonor(input: Omit<Donor, 'id' | 'totalPounds'>): void
  addDonation(input: Omit<Donation, 'id'>): void
  addAppointment(input: Omit<Appointment, 'id'>): void
  updateAppointment(id: string, patch: Partial<Appointment>): void
  addVolunteer(input: Omit<Volunteer, 'id'>): void
  addShift(input: Omit<Shift, 'id'>): void
  addHours(input: NewHours): void
  approveHours(id: string): void
  consumeInventory(allocations: InventoryAllocation[]): void
  updateSettings(settings: Settings): void
  restoreBackup(state: PantryState): void
  resetDemo(): void
}

interface PantryContextValue {
  state: PantryState
  actions: PantryActions
  ready: boolean
}

const PantryContext = createContext<PantryContextValue | null>(null)

function audit(action: string, entityType: string, entityId: string, summary: string): AuditEvent {
  return {
    id: id('audit'),
    occurredAt: new Date().toISOString(),
    actor: 'Local operator',
    action,
    entityType,
    entityId,
    summary,
  }
}

export function PantryProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<PantryState>(loadState)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }, [state])

  const mutate = useCallback((update: (current: PantryState) => PantryState) => {
    setState((current) => update(current))
  }, [])

  const actions = useMemo<PantryActions>(() => ({
    addLot(input) {
      const issues = validateLot(input)
      if (issues.length) throw new Error(issues[0].message)
      const lot: InventoryLot = {
        ...input,
        id: id('lot'),
        quantityAvailable: input.quantityReceived,
        status: 'available',
      }
      mutate((current) => ({
        ...current,
        lots: [lot, ...current.lots],
        audit: [audit('LOT_CREATED', 'inventory lot', lot.id, `Received ${lot.quantityReceived} units.`), ...current.audit],
      }))
    },
    updateLot(lotId, patch) {
      mutate((current) => ({
        ...current,
        lots: current.lots.map((lot) => lot.id === lotId ? { ...lot, ...patch } : lot),
        audit: [audit('LOT_UPDATED', 'inventory lot', lotId, 'Updated lot details or status.'), ...current.audit],
      }))
    },
    addHousehold(input) {
      const issues = validateHousehold(input)
      if (issues.length) throw new Error(issues[0].message)
      const household: Household = {
        ...input,
        id: id('hh'),
        eligibilityStatus: householdEligibility(input),
      }
      mutate((current) => ({
        ...current,
        households: [household, ...current.households],
        audit: [audit('HOUSEHOLD_CREATED', 'household', household.id, `Created ${household.caseNumber}.`), ...current.audit],
      }))
    },
    updateHousehold(householdId, patch) {
      mutate((current) => {
        const households = current.households.map((household) => {
          if (household.id !== householdId) return household
          const updated = { ...household, ...patch }
          return { ...updated, eligibilityStatus: householdEligibility(updated) }
        })
        return {
          ...current,
          households,
          audit: [audit('HOUSEHOLD_UPDATED', 'household', householdId, 'Updated household record.'), ...current.audit],
        }
      })
    },
    addDonor(input) {
      const donor: Donor = { ...input, id: id('donor'), totalPounds: 0 }
      mutate((current) => ({
        ...current,
        donors: [donor, ...current.donors],
        audit: [audit('DONOR_CREATED', 'donor', donor.id, `Added ${donor.organization}.`), ...current.audit],
      }))
    },
    addDonation(input) {
      const donation: Donation = { ...input, id: id('don') }
      mutate((current) => ({
        ...current,
        donations: [donation, ...current.donations],
        donors: current.donors.map((donor) => donor.id === donation.donorId && donation.status === 'received'
          ? { ...donor, totalPounds: donor.totalPounds + donation.totalPounds, lastDonationOn: donation.receivedOn }
          : donor),
        audit: [audit('DONATION_CREATED', 'donation', donation.id, `Recorded ${donation.totalPounds} lb.`), ...current.audit],
      }))
    },
    addAppointment(input) {
      const appointment: Appointment = { ...input, id: id('appt') }
      mutate((current) => ({
        ...current,
        appointments: [appointment, ...current.appointments],
        audit: [audit('APPOINTMENT_CREATED', 'appointment', appointment.id, 'Scheduled pantry appointment.'), ...current.audit],
      }))
    },
    updateAppointment(appointmentId, patch) {
      mutate((current) => ({
        ...current,
        appointments: current.appointments.map((appointment) =>
          appointment.id === appointmentId ? { ...appointment, ...patch } : appointment),
        audit: [audit('APPOINTMENT_UPDATED', 'appointment', appointmentId, `Status changed to ${patch.status ?? 'updated'}.`), ...current.audit],
      }))
    },
    addVolunteer(input) {
      const volunteer: Volunteer = { ...input, id: id('vol') }
      mutate((current) => ({
        ...current,
        volunteers: [volunteer, ...current.volunteers],
        audit: [audit('VOLUNTEER_CREATED', 'volunteer', volunteer.id, `Added ${volunteer.displayName}.`), ...current.audit],
      }))
    },
    addShift(input) {
      const shift: Shift = { ...input, id: id('shift') }
      mutate((current) => ({
        ...current,
        shifts: [shift, ...current.shifts],
        audit: [audit('SHIFT_CREATED', 'shift', shift.id, `Scheduled ${shift.title}.`), ...current.audit],
      }))
    },
    addHours(input) {
      const issues = validateHours(input)
      if (issues.length) throw new Error(issues[0].message)
      const entry: VolunteerHours = { ...input, id: id('hours') }
      mutate((current) => ({
        ...current,
        hours: [entry, ...current.hours],
        audit: [audit('HOURS_LOGGED', 'volunteer hours', entry.id, `Logged ${entry.hours} hours.`), ...current.audit],
      }))
    },
    approveHours(hoursId) {
      mutate((current) => ({
        ...current,
        hours: current.hours.map((entry) => entry.id === hoursId ? { ...entry, approved: true } : entry),
        audit: [audit('HOURS_APPROVED', 'volunteer hours', hoursId, 'Approved volunteer hours.'), ...current.audit],
      }))
    },
    consumeInventory(allocations) {
      mutate((current) => ({
        ...current,
        lots: applyAllocations(current.lots, allocations),
        audit: [audit('INVENTORY_ALLOCATED', 'inventory', 'fefo', `Allocated ${allocations.length} FEFO lots.`), ...current.audit],
      }))
    },
    updateSettings(settings) {
      mutate((current) => ({
        ...current,
        settings,
        audit: [audit('SETTINGS_UPDATED', 'settings', 'global', 'Updated pantry configuration.'), ...current.audit],
      }))
    },
    restoreBackup(backup) {
      setState({
        ...backup,
        audit: [audit('BACKUP_RESTORED', 'workspace', 'backup', 'Restored workspace from a local backup.'), ...backup.audit],
      })
    },
    resetDemo() {
      const fresh = createSeedState()
      localStorage.removeItem(STORAGE_KEY)
      setState(fresh)
    },
  }), [mutate])

  return <PantryContext.Provider value={{ state, actions, ready: true }}>{children}</PantryContext.Provider>
}

export function usePantry(): PantryContextValue {
  const value = useContext(PantryContext)
  if (!value) throw new Error('usePantry must be used within PantryProvider')
  return value
}
