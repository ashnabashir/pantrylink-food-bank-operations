import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { PropsWithChildren } from 'react'
import { createSeedState } from './seed'
import { applyAllocations, householdEligibility, validateHousehold, validateHours, validateLot } from '../domain/rules'
import { validateBackupState } from '../domain/stateBackupService'
import {
  cancelScheduledShift,
  completeScheduledShift,
  createRecurringShifts,
  createScheduledShift,
  joinShift,
  recordShiftAttendance,
  reopenCancelledShift,
  updateShiftDetails,
  validateVolunteerAvailability,
  validateShiftSeriesOptions,
  withdrawFromShift,
  type ShiftDraft,
  type ShiftSeriesOptions,
} from '../domain/shiftScheduling'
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
  Volunteer,
  VolunteerAvailability,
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
type NewShift = ShiftDraft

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
  updateVolunteerAvailability(volunteerId: string, availability: VolunteerAvailability): void
  addShift(input: NewShift): void
  addShiftSeries(input: NewShift, options: ShiftSeriesOptions): void
  updateShift(id: string, input: ShiftDraft): void
  joinShift(shiftId: string, volunteerId: string): void
  withdrawFromShift(shiftId: string, volunteerId: string): void
  cancelShift(shiftId: string): void
  reopenShift(shiftId: string): void
  recordShiftAttendance(shiftId: string, volunteerId: string, status: 'attended' | 'no-show'): void
  completeShift(shiftId: string): void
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
    updateVolunteerAvailability(volunteerId, availability) {
      const issues = validateVolunteerAvailability(availability)
      if (issues.length) throw new Error(issues[0].message)
      mutate((current) => {
        const volunteer = current.volunteers.find((entry) => entry.id === volunteerId)
        if (!volunteer) throw new Error('Volunteer could not be found.')
        return {
          ...current,
          volunteers: current.volunteers.map((entry) => entry.id === volunteerId
            ? { ...entry, availability }
            : entry),
          audit: [audit(
            'VOLUNTEER_AVAILABILITY_UPDATED',
            'volunteer',
            volunteerId,
            `Updated weekly availability for ${volunteer.displayName}.`,
          ), ...current.audit],
        }
      })
    },
    addShift(input) {
      const shift = createScheduledShift([], input, Date.now(), id('shift'))[0]
      mutate((current) => ({
        ...current,
        shifts: [shift, ...current.shifts],
        audit: [audit('SHIFT_CREATED', 'shift', shift.id, `Scheduled ${shift.title}.`), ...current.audit],
      }))
    },
    addShiftSeries(input, options) {
      const optionIssues = validateShiftSeriesOptions(options)
      if (optionIssues.length) throw new Error(optionIssues[0].message)
      const seriesId = id('shift-series')
      const shiftIds = Array.from({ length: options.occurrences }, () => id('shift'))
      mutate((current) => {
        const shifts = createRecurringShifts(current.shifts, input, options, Date.now(), seriesId, shiftIds)
        return {
          ...current,
          shifts,
          audit: [audit(
            'SHIFT_SERIES_CREATED',
            'volunteer shift series',
            seriesId,
            `Scheduled ${options.occurrences} ${options.intervalWeeks === 1 ? 'weekly' : 'biweekly'} occurrences of ${input.title.trim()}.`,
          ), ...current.audit],
        }
      })
    },
    updateShift(shiftId, input) {
      mutate((current) => {
        const shifts = updateShiftDetails(current.shifts, current.volunteers, shiftId, input)
        const shift = shifts.find((entry) => entry.id === shiftId)
        return {
          ...current,
          shifts,
          audit: [audit('SHIFT_UPDATED', 'volunteer shift', shiftId, `Updated ${shift?.title ?? 'shift'} details.`), ...current.audit],
        }
      })
    },
    joinShift(shiftId, volunteerId) {
      mutate((current) => {
        const shifts = joinShift(current.shifts, current.volunteers, shiftId, volunteerId)
        const updated = shifts.find((entry) => entry.id === shiftId)
        const waiting = updated?.waitlistVolunteerIds?.includes(volunteerId)
        return {
          ...current,
          shifts,
          audit: [audit(
            waiting ? 'SHIFT_WAITLISTED' : 'SHIFT_VOLUNTEER_JOINED',
            'volunteer shift',
            shiftId,
            waiting ? `Added volunteer ${volunteerId} to the waitlist.` : `Added volunteer ${volunteerId} to the roster.`,
          ), ...current.audit],
        }
      })
    },
    withdrawFromShift(shiftId, volunteerId) {
      mutate((current) => {
        const before = current.shifts.find((entry) => entry.id === shiftId)
        const next = withdrawFromShift(current.shifts, current.volunteers, shiftId, volunteerId)
        const after = next.find((entry) => entry.id === shiftId)
        const promoted = after?.volunteerIds.find((id) => !before?.volunteerIds.includes(id))
        return {
          ...current,
          shifts: next,
          audit: [audit(
            'SHIFT_VOLUNTEER_WITHDREW',
            'volunteer shift',
            shiftId,
            promoted ? `Volunteer withdrew; waitlisted volunteer ${promoted} was promoted.` : `Volunteer ${volunteerId} withdrew.`,
          ), ...current.audit],
        }
      })
    },
    cancelShift(shiftId) {
      mutate((current) => ({
        ...current,
        shifts: cancelScheduledShift(current.shifts, shiftId, Date.now()),
        audit: [audit('SHIFT_CANCELLED', 'volunteer shift', shiftId, 'Cancelled the shift and released its roster.'), ...current.audit],
      }))
    },
    reopenShift(shiftId) {
      mutate((current) => ({
        ...current,
        shifts: reopenCancelledShift(current.shifts, shiftId),
        audit: [audit('SHIFT_REOPENED', 'volunteer shift', shiftId, 'Reopened the shift with an empty roster.'), ...current.audit],
      }))
    },
    recordShiftAttendance(shiftId, volunteerId, status) {
      mutate((current) => {
        const shift = current.shifts.find((entry) => entry.id === shiftId)
        if (!shift) throw new Error('Shift could not be found.')
        const updated = recordShiftAttendance(shift, volunteerId, status)
        return {
          ...current,
          shifts: current.shifts.map((entry) => entry.id === shiftId ? updated : entry),
          audit: [audit(
            'SHIFT_ATTENDANCE_RECORDED',
            'volunteer shift',
            shiftId,
            `Recorded ${status} for volunteer ${volunteerId}.`,
          ), ...current.audit],
        }
      })
    },
    completeShift(shiftId) {
      mutate((current) => {
        const shift = current.shifts.find((entry) => entry.id === shiftId)
        if (!shift) throw new Error('Shift could not be found.')
        const result = completeScheduledShift(shift)
        const hours = result.hours.map((entry) => ({
          ...entry,
          id: `hours-${shift.id}-${entry.volunteerId}`,
        }))
        return {
          ...current,
          shifts: current.shifts.map((entry) => entry.id === shiftId ? result.shift : entry),
          hours: [...hours, ...current.hours],
          audit: [audit(
            'SHIFT_COMPLETED',
            'volunteer shift',
            shiftId,
            `Completed ${shift.title}; ${hours.length} attendance entries await hours approval.`,
          ), ...current.audit],
        }
      })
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
