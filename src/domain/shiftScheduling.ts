import type { ID, Shift, ValidationIssue, Volunteer, VolunteerAvailability, VolunteerHours } from './types'

export type ShiftPhase = 'open' | 'full' | 'in-progress' | 'completed' | 'cancelled'
export type ShiftAttendance = NonNullable<Shift['attendance']>

export interface ShiftDraft {
  title: string
  startsAt: string
  endsAt: string
  capacity: number
  requiredSkills: string[]
  notes: string
}

export interface ShiftSeriesOptions {
  intervalWeeks: 1 | 2
  occurrences: number
}

export interface VolunteerFit {
  volunteerId: ID
  eligible: boolean
  missingSkills: string[]
  conflicts: Shift[]
  reasons: string[]
  score: number
}

export interface ShiftCoverage {
  assigned: number
  waiting: number
  capacity: number
  openSeats: number
  coveragePercent: number
  missingSkills: string[]
  phase: ShiftPhase
}

export interface ShiftStaffingReadiness {
  shiftId: ID
  title: string
  startsAt: string
  openSeats: number
  eligibleCandidateIds: ID[]
  missingSkills: string[]
}

export interface StaffingReadinessSummary {
  shiftsNeedingStaff: number
  openSeats: number
  eligibleAssignments: number
  seatsWithoutCandidates: number
}

export interface ShiftAttendanceResult {
  shift: Shift
  hours: Omit<VolunteerHours, 'id'>[]
}

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

function normalized(value: string): string {
  return value.trim().toLocaleLowerCase()
}

function validDateTime(value: string): number | undefined {
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function activeShift(shift: Shift): boolean {
  return shift.status !== 'cancelled' && shift.status !== 'completed'
}

function overlaps(start: number, end: number, otherStart: number, otherEnd: number): boolean {
  return start < otherEnd && end > otherStart
}

function volunteerSkills(volunteer: Volunteer): Set<string> {
  return new Set(volunteer.skills.map(normalized).filter(Boolean))
}

export function shiftPhase(shift: Shift, now = Date.now()): ShiftPhase {
  if (shift.status === 'cancelled') return 'cancelled'
  if (shift.status === 'completed') return 'completed'
  const start = validDateTime(shift.startsAt)
  const end = validDateTime(shift.endsAt)
  if (start === undefined || end === undefined) return 'open'
  if (now >= end) return 'completed'
  if (now >= start) return 'in-progress'
  return shift.volunteerIds.length >= shift.capacity ? 'full' : 'open'
}

export function shiftCoverage(
  shift: Shift,
  volunteers: Volunteer[],
  now = Date.now(),
): ShiftCoverage {
  const assigned = shift.volunteerIds.length
  const covered = new Set(
    shift.volunteerIds.flatMap((volunteerId) => {
      const volunteer = volunteers.find((entry) => entry.id === volunteerId)
      return volunteer?.skills.map(normalized) ?? []
    }),
  )
  const missingSkills = shift.requiredSkills.filter((skill) => !covered.has(normalized(skill)))
  const capacity = Math.max(0, shift.capacity)
  return {
    assigned,
    waiting: shift.waitlistVolunteerIds?.length ?? 0,
    capacity,
    openSeats: Math.max(0, capacity - assigned),
    coveragePercent: capacity ? Math.min(100, Math.round((assigned / capacity) * 100)) : 0,
    missingSkills,
    phase: shiftPhase(shift, now),
  }
}

export function validateShiftDraft(
  draft: ShiftDraft,
  options: { now?: number; allowStarted?: boolean } = {},
): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const startsAt = validDateTime(draft.startsAt)
  const endsAt = validDateTime(draft.endsAt)
  if (!draft.title.trim()) issues.push({ field: 'title', message: 'Give this shift a clear title.' })
  if (startsAt === undefined) issues.push({ field: 'startsAt', message: 'Choose a valid start date and time.' })
  if (endsAt === undefined) issues.push({ field: 'endsAt', message: 'Choose a valid end date and time.' })
  if (startsAt !== undefined && endsAt !== undefined && endsAt <= startsAt) {
    issues.push({ field: 'endsAt', message: 'Shift end must be after its start.' })
  }
  if (startsAt !== undefined && !options.allowStarted && startsAt < (options.now ?? Date.now())) {
    issues.push({ field: 'startsAt', message: 'New shifts must start in the future.' })
  }
  if (!Number.isInteger(draft.capacity) || draft.capacity < 1 || draft.capacity > 100) {
    issues.push({ field: 'capacity', message: 'Capacity must be a whole number from 1 to 100.' })
  }
  if (draft.requiredSkills.some((skill) => !skill.trim())) {
    issues.push({ field: 'requiredSkills', message: 'Required skill names cannot be blank.' })
  }
  if (new Set(draft.requiredSkills.map(normalized)).size !== draft.requiredSkills.length) {
    issues.push({ field: 'requiredSkills', message: 'Required skills must be unique.' })
  }
  if (draft.requiredSkills.length > 12) {
    issues.push({ field: 'requiredSkills', message: 'A shift can require at most 12 skills.' })
  }
  return issues
}

export function validateVolunteerAvailability(availability: VolunteerAvailability): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!['weekly', 'unrestricted'].includes(availability.mode)) {
    issues.push({ field: 'mode', message: 'Choose weekly availability or unrestricted availability.' })
  }
  const weekdays = new Set<number>()
  for (const [index, window] of availability.weeklyWindows.entries()) {
    if (!Number.isInteger(window.weekday) || window.weekday < 0 || window.weekday > 6) {
      issues.push({ field: `weeklyWindows[${index}].weekday`, message: 'Availability weekday must be between Sunday and Saturday.' })
    }
    if (weekdays.has(window.weekday)) {
      issues.push({ field: `weeklyWindows[${index}].weekday`, message: 'Only one weekly time window can be set for each day.' })
    }
    weekdays.add(window.weekday)
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(window.startsAt)
      || !/^([01]\d|2[0-3]):[0-5]\d$/.test(window.endsAt)
      || window.endsAt <= window.startsAt) {
      issues.push({ field: `weeklyWindows[${index}]`, message: 'Availability windows must use valid times and end after they start.' })
    }
  }
  if (availability.weeklyWindows.length > 7) {
    issues.push({ field: 'weeklyWindows', message: 'At most seven weekly availability windows are allowed.' })
  }
  const dates = new Set<string>()
  for (const date of availability.unavailableDates) {
    const parsedDate = new Date(`${date}T00:00:00.000Z`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)
      || Number.isNaN(parsedDate.getTime())
      || parsedDate.toISOString().slice(0, 10) !== date) {
      issues.push({ field: 'unavailableDates', message: 'Unavailable dates must use YYYY-MM-DD format.' })
    }
    if (dates.has(date)) issues.push({ field: 'unavailableDates', message: 'Unavailable dates must be unique.' })
    dates.add(date)
  }
  if (availability.mode === 'weekly' && availability.weeklyWindows.length === 0) {
    issues.push({ field: 'weeklyWindows', message: 'Add at least one weekly availability window.' })
  }
  return issues
}

export function validateShiftSeriesOptions(options: ShiftSeriesOptions): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!Number.isInteger(options.occurrences) || options.occurrences < 2 || options.occurrences > 12) {
    issues.push({ field: 'occurrences', message: 'A recurring series must contain between 2 and 12 shifts.' })
  }
  if (options.intervalWeeks !== 1 && options.intervalWeeks !== 2) {
    issues.push({ field: 'intervalWeeks', message: 'Choose a weekly or every-other-week schedule.' })
  }
  return issues
}

export function volunteerAvailabilityReasons(volunteer: Volunteer, shift: ShiftDraft): string[] {
  const availability = volunteer.availability
  if (!availability) return []
  const startsAt = validDateTime(shift.startsAt)
  const endsAt = validDateTime(shift.endsAt)
  if (startsAt === undefined || endsAt === undefined) return []
  if (endsAt - startsAt > 31 * DAY_MS) return ['Availability cannot be confirmed for shifts longer than 31 days.']

  const firstDay = new Date(startsAt)
  firstDay.setHours(0, 0, 0, 0)
  const lastDay = new Date(endsAt)
  lastDay.setHours(0, 0, 0, 0)
  const unavailable = new Set(availability.unavailableDates)
  const daySegments: Array<{ weekday: number; date: string; startsAt: number; endsAt: number }> = []
  for (const day = new Date(firstDay); day <= lastDay; day.setDate(day.getDate() + 1)) {
    const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
    if (unavailable.has(date)) return [`Unavailable on ${date}.`]
    const isFirstDay = day.getTime() === firstDay.getTime()
    const isLastDay = day.getTime() === lastDay.getTime()
    const segmentStart = isFirstDay ? new Date(startsAt) : day
    const segmentEnd = isLastDay ? new Date(endsAt) : new Date(day)
    if (!isLastDay) segmentEnd.setHours(23, 59, 0, 0)
    const startMinutes = segmentStart.getHours() * 60 + segmentStart.getMinutes()
    const endMinutes = segmentEnd.getHours() * 60 + segmentEnd.getMinutes()
    if (!isFirstDay && startMinutes === endMinutes) continue
    daySegments.push({
      weekday: day.getDay(),
      date,
      startsAt: startMinutes,
      endsAt: endMinutes,
    })
  }
  if (availability.mode === 'unrestricted') return []
  const windowsByWeekday = new Map(availability.weeklyWindows.map((window) => [
    window.weekday,
    {
      startsAt: Number(window.startsAt.slice(0, 2)) * 60 + Number(window.startsAt.slice(3)),
      endsAt: Number(window.endsAt.slice(0, 2)) * 60 + Number(window.endsAt.slice(3)),
    },
  ]))
  const outsideWindow = daySegments.find((segment) => {
    const window = windowsByWeekday.get(segment.weekday)
    return !window || window.startsAt > segment.startsAt || window.endsAt < segment.endsAt
  })
  return outsideWindow ? [`Outside weekly availability on ${outsideWindow.date}.`] : []
}

function asShiftDraft(shift: Shift): ShiftDraft {
  return {
    title: shift.title,
    startsAt: shift.startsAt,
    endsAt: shift.endsAt,
    capacity: shift.capacity,
    requiredSkills: shift.requiredSkills,
    notes: shift.notes,
  }
}

function getVolunteerConflicts(
  shifts: Shift[],
  volunteerId: ID,
  candidate: ShiftDraft,
  excludeShiftId?: ID,
): Shift[] {
  const startsAt = validDateTime(candidate.startsAt)
  const endsAt = validDateTime(candidate.endsAt)
  if (startsAt === undefined || endsAt === undefined) return []
  return shifts.filter((shift) => {
    if (shift.id === excludeShiftId || !activeShift(shift) || !shift.volunteerIds.includes(volunteerId)) return false
    const otherStart = validDateTime(shift.startsAt)
    const otherEnd = validDateTime(shift.endsAt)
    return otherStart !== undefined && otherEnd !== undefined && overlaps(startsAt, endsAt, otherStart, otherEnd)
  })
}

export function assessVolunteerFit(
  volunteer: Volunteer,
  shift: ShiftDraft,
  shifts: Shift[],
  options: { excludeShiftId?: ID; now?: number } = {},
): VolunteerFit {
  const issues = validateShiftDraft(shift, { now: options.now, allowStarted: true })
  const skills = volunteerSkills(volunteer)
  const missingSkills = shift.requiredSkills.filter((skill) => !skills.has(normalized(skill)))
  const conflicts = getVolunteerConflicts(shifts, volunteer.id, shift, options.excludeShiftId)
  const availabilityReasons = volunteerAvailabilityReasons(volunteer, shift)
  const reasons = [
    ...(!volunteer.active ? ['Volunteer is inactive.'] : []),
    ...availabilityReasons,
    ...missingSkills.map((skill) => `Missing required skill: ${skill}.`),
    ...conflicts.map((conflict) => `Overlaps “${conflict.title}”.`),
    ...issues.map((issue) => issue.message),
  ]
  const now = options.now ?? Date.now()
  const shiftStart = validDateTime(shift.startsAt)
  if (shiftStart !== undefined && shiftStart <= now) reasons.push('This shift has already started.')
  const eligible = volunteer.active && reasons.length === 0
  return {
    volunteerId: volunteer.id,
    eligible,
    missingSkills,
    conflicts,
    reasons,
    score: Math.max(0, shift.requiredSkills.length - missingSkills.length) * 100 - conflicts.length * 1000,
  }
}

export function recommendVolunteers(
  shift: ShiftDraft,
  shifts: Shift[],
  volunteers: Volunteer[],
  options: { excludeShiftId?: ID; now?: number } = {},
): VolunteerFit[] {
  const activeIds = new Set(volunteers.filter((volunteer) => volunteer.active).map((volunteer) => volunteer.id))
  return volunteers
    .map((volunteer) => assessVolunteerFit(volunteer, shift, shifts, options))
    .toSorted((left, right) => Number(right.eligible) - Number(left.eligible)
      || Number(activeIds.has(right.volunteerId)) - Number(activeIds.has(left.volunteerId))
      || right.score - left.score
      || left.volunteerId.localeCompare(right.volunteerId))
}

export function shiftStaffingReadiness(
  shifts: Shift[],
  volunteers: Volunteer[],
  now = Date.now(),
): ShiftStaffingReadiness[] {
  return shifts
    .filter((shift) => shiftPhase(shift, now) === 'open')
    .map((shift) => {
      const currentRoster = new Set([
        ...shift.volunteerIds,
        ...(shift.waitlistVolunteerIds ?? []),
      ])
      const eligibleCandidateIds = recommendVolunteers(
        asShiftDraft(shift),
        shifts,
        volunteers,
        { excludeShiftId: shift.id, now },
      )
        .filter((fit) => fit.eligible && !currentRoster.has(fit.volunteerId))
        .map((fit) => fit.volunteerId)
      return {
        shiftId: shift.id,
        title: shift.title,
        startsAt: shift.startsAt,
        openSeats: Math.max(0, shift.capacity - shift.volunteerIds.length),
        eligibleCandidateIds,
        missingSkills: shiftCoverage(shift, volunteers, now).missingSkills,
      }
    })
    .filter((entry) => entry.openSeats > 0)
    .toSorted((left, right) => left.startsAt.localeCompare(right.startsAt) || left.shiftId.localeCompare(right.shiftId))
}

export function summarizeStaffingReadiness(readiness: ShiftStaffingReadiness[]): StaffingReadinessSummary {
  return {
    shiftsNeedingStaff: readiness.length,
    openSeats: readiness.reduce((total, entry) => total + entry.openSeats, 0),
    eligibleAssignments: readiness.reduce(
      (total, entry) => total + Math.min(entry.openSeats, entry.eligibleCandidateIds.length),
      0,
    ),
    seatsWithoutCandidates: readiness.reduce(
      (total, entry) => total + Math.max(0, entry.openSeats - entry.eligibleCandidateIds.length),
      0,
    ),
  }
}

export function validateShiftEdit(
  existing: Shift,
  draft: ShiftDraft,
  shifts: Shift[],
  volunteers: Volunteer[],
  now = Date.now(),
): ValidationIssue[] {
  const issues = validateShiftDraft(draft, { now, allowStarted: true })
  if (draft.capacity < existing.volunteerIds.length) {
    issues.push({
      field: 'capacity',
      message: `Capacity cannot be below the ${existing.volunteerIds.length} volunteers already assigned.`,
    })
  }
  for (const volunteerId of existing.volunteerIds) {
    const volunteer = volunteers.find((entry) => entry.id === volunteerId)
    if (!volunteer) {
      issues.push({ field: 'volunteerIds', message: `Assigned volunteer ${volunteerId} no longer exists.` })
      continue
    }
    const fit = assessVolunteerFit(volunteer, draft, shifts, { excludeShiftId: existing.id, now })
    if (fit.conflicts.length) {
      issues.push({ field: 'startsAt', message: `${volunteer.displayName} would overlap another assigned shift.` })
    }
    if (fit.missingSkills.length) {
      issues.push({ field: 'requiredSkills', message: `${volunteer.displayName} would not meet the updated skill requirements.` })
    }
  }
  return issues
}

export function updateShiftDetails(
  shifts: Shift[],
  volunteers: Volunteer[],
  shiftId: ID,
  draft: ShiftDraft,
  now = Date.now(),
): Shift[] {
  const existing = shifts.find((entry) => entry.id === shiftId)
  if (!existing) throw new Error('Shift could not be found.')
  if (existing.status === 'cancelled' || existing.status === 'completed') {
    throw new Error('Cancelled or completed shifts cannot be edited.')
  }
  const startsAt = validDateTime(existing.startsAt)
  if (startsAt !== undefined && startsAt <= now) throw new Error('A shift cannot be edited after it has started.')
  const normalizedDraft = {
    ...draft,
    requiredSkills: [...new Set(draft.requiredSkills.map((skill) => skill.trim()))],
  }
  const issues = validateShiftEdit(existing, normalizedDraft, shifts, volunteers, now)
  if (issues.length) throw new Error(issues[0].message)
  const updated: Shift = {
    ...existing,
    ...normalizedDraft,
    title: normalizedDraft.title.trim(),
    notes: normalizedDraft.notes.trim(),
  }
  return shifts.map((entry) => entry.id === shiftId ? updated : entry)
}

export function createScheduledShift(
  shifts: Shift[],
  draft: ShiftDraft,
  now = Date.now(),
  newId = `shift-${now.toString(36)}`,
): Shift[] {
  const normalizedDraft = {
    ...draft,
    requiredSkills: [...new Set(draft.requiredSkills.map((skill) => skill.trim()))],
  }
  const issues = validateShiftDraft(normalizedDraft, { now })
  if (issues.length) throw new Error(issues[0].message)
  const candidate: Shift = {
    ...normalizedDraft,
    id: newId,
    title: normalizedDraft.title.trim(),
    volunteerIds: [],
    waitlistVolunteerIds: [],
    attendance: {},
    status: 'open',
    notes: normalizedDraft.notes.trim(),
  }
  return [candidate, ...shifts]
}

export function createRecurringShifts(
  shifts: Shift[],
  draft: ShiftDraft,
  options: ShiftSeriesOptions,
  now: number,
  seriesId: ID,
  shiftIds: ID[],
): Shift[] {
  const optionIssues = validateShiftSeriesOptions(options)
  if (optionIssues.length) throw new Error(optionIssues[0].message)
  if (!seriesId.trim() || shiftIds.length !== options.occurrences || new Set(shiftIds).size !== shiftIds.length) {
    throw new Error('A unique identifier is required for every shift in the series.')
  }
  if (shifts.some((shift) => shift.seriesId === seriesId || shiftIds.includes(shift.id))) {
    throw new Error('Shift series and occurrence identifiers must be unique.')
  }

  const start = new Date(draft.startsAt)
  const end = new Date(draft.endsAt)
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) {
    throw new Error(validateShiftDraft(draft, { now })[0]?.message ?? 'Choose valid shift times.')
  }
  const occurrences = Array.from({ length: options.occurrences }, (_, index) => {
    const offsetDays = index * options.intervalWeeks * 7
    const occurrenceStart = new Date(start)
    const occurrenceEnd = new Date(end)
    occurrenceStart.setDate(occurrenceStart.getDate() + offsetDays)
    occurrenceEnd.setDate(occurrenceEnd.getDate() + offsetDays)
    return createScheduledShift(shifts, {
      ...draft,
      startsAt: occurrenceStart.toISOString(),
      endsAt: occurrenceEnd.toISOString(),
    }, now, shiftIds[index])[0]
  })

  const identified = occurrences.map((shift, index) => ({
    ...shift,
    seriesId,
    seriesOccurrence: index + 1,
    seriesLength: occurrences.length,
  }))
  return [...identified.reverse(), ...shifts]
}

export function joinShift(
  shifts: Shift[],
  volunteers: Volunteer[],
  shiftId: ID,
  volunteerId: ID,
  now = Date.now(),
): Shift[] {
  const shift = shifts.find((entry) => entry.id === shiftId)
  const volunteer = volunteers.find((entry) => entry.id === volunteerId)
  if (!shift) throw new Error('Shift could not be found.')
  if (!volunteer) throw new Error('Volunteer could not be found.')
  if (shift.status === 'cancelled' || shift.status === 'completed') throw new Error('This shift is no longer accepting volunteers.')
  const fit = assessVolunteerFit(volunteer, asShiftDraft(shift), shifts, { excludeShiftId: shift.id, now })
  if (!fit.eligible) throw new Error(fit.reasons[0] ?? 'This volunteer is not eligible for the shift.')
  if (shift.volunteerIds.includes(volunteerId) || shift.waitlistVolunteerIds?.includes(volunteerId)) {
    throw new Error('This volunteer is already assigned or waitlisted.')
  }
  const assigned = shift.volunteerIds.length >= shift.capacity
  const nextShift: Shift = assigned
    ? { ...shift, waitlistVolunteerIds: [...(shift.waitlistVolunteerIds ?? []), volunteerId] }
    : { ...shift, volunteerIds: [...shift.volunteerIds, volunteerId] }
  return shifts.map((entry) => entry.id === shiftId ? nextShift : entry)
}

function promoteWaitlistedVolunteer(
  shift: Shift,
  shifts: Shift[],
  volunteers: Volunteer[],
  now: number,
): Shift {
  const waiting = shift.waitlistVolunteerIds ?? []
  const draft = asShiftDraft(shift)
  for (const volunteerId of waiting) {
    const volunteer = volunteers.find((entry) => entry.id === volunteerId)
    if (!volunteer) continue
    const fit = assessVolunteerFit(volunteer, draft, shifts, { excludeShiftId: shift.id, now })
    if (!fit.eligible) continue
    return {
      ...shift,
      volunteerIds: [...shift.volunteerIds, volunteerId],
      waitlistVolunteerIds: waiting.filter((id) => id !== volunteerId),
    }
  }
  return shift
}

export function withdrawFromShift(
  shifts: Shift[],
  volunteers: Volunteer[],
  shiftId: ID,
  volunteerId: ID,
  now = Date.now(),
): Shift[] {
  const shift = shifts.find((entry) => entry.id === shiftId)
  if (!shift) throw new Error('Shift could not be found.')
  const isAssigned = shift.volunteerIds.includes(volunteerId)
  const isWaiting = shift.waitlistVolunteerIds?.includes(volunteerId) ?? false
  if (!isAssigned && !isWaiting) throw new Error('Volunteer is not assigned or waitlisted for this shift.')
  const startsAt = validDateTime(shift.startsAt)
  if (isAssigned && startsAt !== undefined && now >= startsAt) {
    throw new Error('A volunteer cannot withdraw after the shift has started; record attendance instead.')
  }
  const updated: Shift = {
    ...shift,
    volunteerIds: shift.volunteerIds.filter((id) => id !== volunteerId),
    waitlistVolunteerIds: (shift.waitlistVolunteerIds ?? []).filter((id) => id !== volunteerId),
  }
  const replacements = isAssigned && activeShift(shift)
    ? promoteWaitlistedVolunteer(updated, shifts, volunteers, now)
    : updated
  return shifts.map((entry) => entry.id === shiftId ? replacements : entry)
}

export function cancelScheduledShift(shifts: Shift[], shiftId: ID, now = Date.now()): Shift[] {
  const shift = shifts.find((entry) => entry.id === shiftId)
  if (!shift) throw new Error('Shift could not be found.')
  if (shift.status === 'completed') throw new Error('Completed shifts cannot be cancelled.')
  if (shift.status === 'cancelled') throw new Error('Shift is already cancelled.')
  const startsAt = validDateTime(shift.startsAt)
  if (startsAt !== undefined && startsAt <= now) throw new Error('A shift cannot be cancelled after it has started.')
  return shifts.map((entry) => entry.id === shiftId
    ? { ...entry, status: 'cancelled', volunteerIds: [], waitlistVolunteerIds: [], attendance: {} }
    : entry)
}

export function reopenCancelledShift(
  shifts: Shift[],
  shiftId: ID,
  now = Date.now(),
): Shift[] {
  const shift = shifts.find((entry) => entry.id === shiftId)
  if (!shift) throw new Error('Shift could not be found.')
  if (shift.status !== 'cancelled') throw new Error('Only cancelled shifts can be reopened.')
  if (Date.parse(shift.endsAt) <= now) throw new Error('A past shift cannot be reopened.')
  return shifts.map((entry) => entry.id === shiftId
    ? { ...entry, status: 'open', volunteerIds: [], waitlistVolunteerIds: [], attendance: {} }
    : entry)
}

export function recordShiftAttendance(
  shift: Shift,
  volunteerId: ID,
  status: 'attended' | 'no-show',
  now = Date.now(),
): Shift {
  if (!shift.volunteerIds.includes(volunteerId)) throw new Error('Attendance can only be recorded for an assigned volunteer.')
  if (shift.status === 'cancelled' || shift.status === 'completed') throw new Error('Attendance is closed for this shift.')
  const startsAt = validDateTime(shift.startsAt)
  if (startsAt === undefined || now < startsAt) throw new Error('Attendance can be recorded when the shift starts.')
  return {
    ...shift,
    attendance: { ...shift.attendance, [volunteerId]: status },
  }
}

export function completeScheduledShift(
  shift: Shift,
  now = Date.now(),
): ShiftAttendanceResult {
  if (shift.status === 'cancelled') throw new Error('Cancelled shifts cannot be completed.')
  if (shift.status === 'completed') throw new Error('Shift is already completed.')
  const startsAt = validDateTime(shift.startsAt)
  const endsAt = validDateTime(shift.endsAt)
  if (startsAt === undefined || endsAt === undefined || endsAt > now) {
    throw new Error('A shift can be completed only after its scheduled end.')
  }
  if (endsAt <= startsAt) throw new Error('Shift time range is invalid.')
  const hours = Number(((endsAt - startsAt) / HOUR_MS).toFixed(2))
  const attendance = { ...shift.attendance }
  const entries = shift.volunteerIds.map((volunteerId) => ({
    volunteerId,
    shiftId: shift.id,
    date: shift.startsAt.slice(0, 10),
    hours,
    approved: false,
    notes: attendance[volunteerId] === 'attended'
      ? 'Scheduled shift attendance; pending independent approval.'
      : 'Attendance was not confirmed before shift completion.',
  }))
  const hoursToLog = entries.filter((entry) => attendance[entry.volunteerId] === 'attended')
  for (const volunteerId of shift.volunteerIds) {
    if (!attendance[volunteerId]) attendance[volunteerId] = 'no-show'
  }
  return {
    shift: { ...shift, status: 'completed', attendance, waitlistVolunteerIds: [] },
    hours: hoursToLog,
  }
}

export function filterShifts(
  shifts: Shift[],
  options: {
    query?: string
    phase?: ShiftPhase | 'all'
    from?: string
    through?: string
    volunteerId?: ID
    now?: number
  } = {},
): Shift[] {
  const query = normalized(options.query ?? '')
  return shifts.filter((shift) => {
    const phase = shiftPhase(shift, options.now)
    if (options.phase && options.phase !== 'all' && phase !== options.phase) return false
    if (options.volunteerId
      && !shift.volunteerIds.includes(options.volunteerId)
      && !shift.waitlistVolunteerIds?.includes(options.volunteerId)) return false
    const startDate = shift.startsAt.slice(0, 10)
    if (options.from && startDate < options.from) return false
    if (options.through && startDate > options.through) return false
    if (query && ![
      shift.title,
      shift.notes,
      ...shift.requiredSkills,
      ...shift.volunteerIds,
      ...(shift.waitlistVolunteerIds ?? []),
    ].some((value) => normalized(value).includes(query))) return false
    return true
  }).toSorted((left, right) => left.startsAt.localeCompare(right.startsAt) || left.id.localeCompare(right.id))
}

export function shiftWeekStart(date = new Date()): string {
  const day = new Date(date)
  day.setHours(0, 0, 0, 0)
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7))
  return day.toISOString().slice(0, 10)
}

export function addDays(date: string, days: number): string {
  const parsed = new Date(`${date}T12:00:00`)
  parsed.setDate(parsed.getDate() + days)
  return parsed.toISOString().slice(0, 10)
}

export function shiftWeekRange(weekStart = shiftWeekStart(), weeks = 1): { from: string; through: string } {
  return { from: weekStart, through: addDays(weekStart, Math.max(1, weeks) * 7 - 1) }
}

export function scheduledHours(shifts: Shift[], volunteerId?: ID, from?: string, through?: string): number {
  return shifts
    .filter((shift) => activeShift(shift)
      && (!volunteerId || shift.volunteerIds.includes(volunteerId))
      && (!from || shift.startsAt.slice(0, 10) >= from)
      && (!through || shift.startsAt.slice(0, 10) <= through))
    .reduce((sum, shift) => {
      const start = validDateTime(shift.startsAt)
      const end = validDateTime(shift.endsAt)
      return start !== undefined && end !== undefined && end > start
        ? sum + (end - start) / HOUR_MS
        : sum
    }, 0)
}

export function shiftSummary(
  shifts: Shift[],
  volunteers: Volunteer[],
  now = Date.now(),
): {
  upcoming: number
  openSeats: number
  waiting: number
  skillGaps: number
  assigned: number
  hoursThisWeek: number
} {
  const week = shiftWeekRange(shiftWeekStart(new Date(now)))
  const upcoming = shifts.filter((shift) => shiftPhase(shift, now) === 'open' || shiftPhase(shift, now) === 'full')
  return {
    upcoming: upcoming.length,
    openSeats: upcoming.reduce((sum, shift) => sum + shiftCoverage(shift, volunteers, now).openSeats, 0),
    waiting: upcoming.reduce((sum, shift) => sum + (shift.waitlistVolunteerIds?.length ?? 0), 0),
    skillGaps: upcoming.reduce((sum, shift) => sum + shiftCoverage(shift, volunteers, now).missingSkills.length, 0),
    assigned: upcoming.reduce((sum, shift) => sum + shift.volunteerIds.length, 0),
    hoursThisWeek: scheduledHours(shifts, undefined, week.from, week.through),
  }
}

export function dayGroups(shifts: Shift[]): Array<{ date: string; shifts: Shift[] }> {
  const groups = new Map<string, Shift[]>()
  for (const shift of shifts) {
    const date = shift.startsAt.slice(0, 10)
    groups.set(date, [...(groups.get(date) ?? []), shift])
  }
  return [...groups.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, entries]) => ({ date, shifts: entries }))
}

export function buildShiftRosterCsv(
  shifts: Shift[],
  volunteers: Volunteer[],
): string {
  const volunteerById = new Map(volunteers.map((volunteer) => [volunteer.id, volunteer]))
  const rows = [
    ['Shift', 'Start', 'End', 'Status', 'Series occurrence', 'Volunteer', 'Roster status', 'Required skills', 'Notes'],
  ]
  for (const shift of shifts.toSorted((left, right) => left.startsAt.localeCompare(right.startsAt))) {
    const phase = shiftPhase(shift)
    const assigned = shift.volunteerIds.length ? shift.volunteerIds : ['']
    for (const volunteerId of assigned) {
      const volunteer = volunteerById.get(volunteerId)
      rows.push([
        shift.title,
        shift.startsAt,
        shift.endsAt,
        phase,
        shift.seriesOccurrence && shift.seriesLength ? `${shift.seriesOccurrence} of ${shift.seriesLength}` : '',
        volunteer?.displayName ?? 'Open position',
        volunteerId ? shift.attendance?.[volunteerId] ?? 'expected' : '',
        shift.requiredSkills.join('; '),
        shift.notes,
      ])
    }
    for (const volunteerId of shift.waitlistVolunteerIds ?? []) {
      rows.push([
        shift.title,
        shift.startsAt,
        shift.endsAt,
        phase,
        shift.seriesOccurrence && shift.seriesLength ? `${shift.seriesOccurrence} of ${shift.seriesLength}` : '',
        volunteerById.get(volunteerId)?.displayName ?? 'Unknown volunteer',
        'waitlisted',
        shift.requiredSkills.join('; '),
        shift.notes,
      ])
    }
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
}

export function buildStaffingReadinessCsv(
  shifts: Shift[],
  volunteers: Volunteer[],
  now = Date.now(),
): string {
  const volunteerById = new Map(volunteers.map((volunteer) => [volunteer.id, volunteer]))
  const rows = [[
    'Shift',
    'Start',
    'Open seats',
    'Eligible candidate count',
    'Candidate names',
    'Uncovered seats after eligible assignments',
    'Missing skills',
  ]]
  for (const entry of shiftStaffingReadiness(shifts, volunteers, now)) {
    const candidates = entry.eligibleCandidateIds
      .map((volunteerId) => volunteerById.get(volunteerId)?.displayName ?? 'Unknown volunteer')
    const summary = summarizeStaffingReadiness([entry])
    rows.push([
      entry.title,
      entry.startsAt,
      String(entry.openSeats),
      String(candidates.length),
      candidates.join('; ') || 'No eligible candidates',
      String(summary.seatsWithoutCandidates),
      entry.missingSkills.join('; '),
    ])
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
}

function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value
  return `"${safe.replaceAll('"', '""')}"`
}

export function upcomingShiftWindow(now = Date.now(), days = 30): { from: string; through: string } {
  const from = new Date(now).toISOString().slice(0, 10)
  return { from, through: addDays(from, days) }
}

export function skillCoverageByName(shifts: Shift[], volunteers: Volunteer[]): Array<{
  skill: string
  required: number
  covered: number
  gap: number
}> {
  const values = new Map<string, { skill: string; required: number; covered: number }>()
  for (const shift of shifts.filter(activeShift)) {
    const skills = new Set(shift.volunteerIds.flatMap((volunteerId) =>
      volunteers.find((entry) => entry.id === volunteerId)?.skills.map(normalized) ?? []))
    for (const skill of shift.requiredSkills) {
      const key = normalized(skill)
      const row = values.get(key) ?? { skill, required: 0, covered: 0 }
      row.required += 1
      if (skills.has(key)) row.covered += 1
      values.set(key, row)
    }
  }
  return [...values.values()]
    .map((row) => ({ ...row, gap: row.required - row.covered }))
    .toSorted((left, right) => right.gap - left.gap || left.skill.localeCompare(right.skill))
}

export function shiftWaitlistPosition(shift: Shift, volunteerId: ID): number | undefined {
  const index = shift.waitlistVolunteerIds?.indexOf(volunteerId) ?? -1
  return index < 0 ? undefined : index + 1
}

export function shiftTimeRange(shift: Pick<Shift, 'startsAt' | 'endsAt'>): number {
  const start = validDateTime(shift.startsAt)
  const end = validDateTime(shift.endsAt)
  if (start === undefined || end === undefined || end <= start) return 0
  return Number(((end - start) / HOUR_MS).toFixed(2))
}

export function shiftIsWithinDays(shift: Shift, now = Date.now(), days = 7): boolean {
  const start = validDateTime(shift.startsAt)
  return start !== undefined && start >= now && start < now + days * DAY_MS
}
