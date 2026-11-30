import { describe, expect, it } from 'vitest'
import type { Shift, Volunteer } from './types'
import {
  assessVolunteerFit,
  buildShiftRosterCsv,
  buildStaffingReadinessCsv,
  cancelScheduledShift,
  completeScheduledShift,
  createRecurringShifts,
  createScheduledShift,
  dayGroups,
  filterShifts,
  joinShift,
  recommendVolunteers,
  recordShiftAttendance,
  reopenCancelledShift,
  shiftCoverage,
  shiftStaffingReadiness,
  shiftSummary,
  summarizeStaffingReadiness,
  updateShiftDetails,
  validateShiftDraft,
  validateVolunteerAvailability,
  withdrawFromShift,
} from './shiftScheduling'

const now = Date.parse('2026-12-01T12:00:00.000Z')

function volunteer(id: string, skills: string[] = ['Inventory']): Volunteer {
  return {
    id,
    displayName: `Volunteer ${id}`,
    email: `${id}@team.example`,
    phone: '(555) 010-0101',
    skills,
    active: true,
    joinedOn: '2026-01-01',
  }
}

function shift(overrides: Partial<Shift> = {}): Shift {
  return {
    id: 'shift-a',
    title: 'Produce receiving',
    startsAt: '2026-12-02T09:00:00.000Z',
    endsAt: '2026-12-02T12:00:00.000Z',
    capacity: 1,
    volunteerIds: [],
    waitlistVolunteerIds: [],
    requiredSkills: ['Inventory'],
    notes: '',
    ...overrides,
  }
}

describe('volunteer shift scheduling', () => {
  it('validates shift time, capacity, and skill requirements', () => {
    expect(validateShiftDraft({
      title: ' ',
      startsAt: 'not a date',
      endsAt: '2026-12-01T11:00:00.000Z',
      capacity: 0,
      requiredSkills: ['Food safety', ' food safety '],
      notes: '',
    }, { now })).toMatchObject([
      { field: 'title' },
      { field: 'startsAt' },
      { field: 'capacity' },
      { field: 'requiredSkills' },
    ])
  })

  it('creates a normalized empty roster and rejects past starts', () => {
    const created = createScheduledShift([], {
      title: '  Sort produce  ',
      startsAt: '2026-12-03T09:00:00.000Z',
      endsAt: '2026-12-03T12:00:00.000Z',
      capacity: 4,
      requiredSkills: ['Inventory', ' Inventory '],
      notes: '  Rotate stock  ',
    }, now, 'shift-new')[0]

    expect(created).toMatchObject({
      id: 'shift-new',
      title: 'Sort produce',
      capacity: 4,
      requiredSkills: ['Inventory'],
      volunteerIds: [],
      waitlistVolunteerIds: [],
      status: 'open',
      notes: 'Rotate stock',
    })
    expect(() => createScheduledShift([], {
      title: 'Past shift',
      startsAt: '2026-12-01T11:00:00.000Z',
      endsAt: '2026-12-01T12:00:00.000Z',
      capacity: 1,
      requiredSkills: [],
      notes: '',
    }, now)).toThrow('future')
  })

  it('creates bounded weekly and biweekly series while preserving local wall-clock time', () => {
    const draft = {
      title: 'Food bank intake',
      startsAt: '2026-12-03T09:00:00.000Z',
      endsAt: '2026-12-03T12:00:00.000Z',
      capacity: 4,
      requiredSkills: ['Inventory'],
      notes: '',
    }
    const series = createRecurringShifts([], draft, {
      intervalWeeks: 2,
      occurrences: 3,
    }, now, 'series-one', ['shift-one', 'shift-two', 'shift-three'])

    expect(series.map((entry) => entry.startsAt)).toEqual([
      '2026-12-31T09:00:00.000Z',
      '2026-12-17T09:00:00.000Z',
      '2026-12-03T09:00:00.000Z',
    ])
    expect(series.map((entry) => [entry.seriesOccurrence, entry.seriesLength]))
      .toEqual([[3, 3], [2, 3], [1, 3]])
    expect(() => createRecurringShifts([], draft, {
      intervalWeeks: 1,
      occurrences: 13,
    }, now, 'series-invalid', Array.from({ length: 13 }, (_, index) => `shift-${index}`)))
      .toThrow('between 2 and 12')
    expect(() => createRecurringShifts([], { ...draft, startsAt: '2026-12-01T10:00:00.000Z' }, {
      intervalWeeks: 1,
      occurrences: 2,
    }, now, 'series-past', ['past-one', 'past-two'])).toThrow('future')
  })

  it('requires active volunteers with matching skills and no overlapping assignment', () => {
    const existing = shift({
      id: 'existing',
      startsAt: '2026-12-02T09:00:00.000Z',
      endsAt: '2026-12-02T10:00:00.000Z',
      volunteerIds: ['vol-a'],
    })
    const candidate = shift({
      id: 'candidate',
      startsAt: '2026-12-02T09:30:00.000Z',
      endsAt: '2026-12-02T11:00:00.000Z',
    })
    expect(assessVolunteerFit(volunteer('vol-a'), candidate, [existing], { now }))
      .toMatchObject({ eligible: false, reasons: ['Overlaps “Produce receiving”.'] })
    expect(assessVolunteerFit(volunteer('vol-b', ['Driving']), candidate, [], { now }))
      .toMatchObject({ eligible: false, missingSkills: ['Inventory'] })
    expect(assessVolunteerFit({ ...volunteer('vol-c'), active: false }, candidate, [], { now }).eligible).toBe(false)
  })

  it('uses weekly availability and exception dates in volunteer recommendations', () => {
    const localDateTime = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString()
    const available = {
      mode: 'weekly' as const,
      weeklyWindows: [{ weekday: 1, startsAt: '08:00', endsAt: '13:00' }],
      unavailableDates: [],
    }
    const monday = shift({
      startsAt: localDateTime(7, 9),
      endsAt: localDateTime(7, 12),
    })
    const tuesday = shift({
      startsAt: localDateTime(8, 9),
      endsAt: localDateTime(8, 12),
    })
    expect(assessVolunteerFit({ ...volunteer('vol-a'), availability: available }, monday, [], { now }).eligible).toBe(true)
    expect(assessVolunteerFit({ ...volunteer('vol-a'), availability: available }, tuesday, [], { now }).reasons)
      .toContain('Outside weekly availability on 2026-12-08.')
    expect(assessVolunteerFit({
      ...volunteer('vol-a'),
      availability: { ...available, unavailableDates: ['2026-12-07'] },
    }, monday, [], { now }).reasons).toContain('Unavailable on 2026-12-07.')
    expect(assessVolunteerFit(volunteer('legacy-volunteer'), monday, [], { now }).eligible).toBe(true)
  })

  it('reports upcoming open shifts with only eligible, not-yet-rostered candidates', () => {
    const target = shift({
      id: 'target',
      startsAt: '2026-12-07T09:00:00.000Z',
      endsAt: '2026-12-07T12:00:00.000Z',
      capacity: 3,
      volunteerIds: ['assigned'],
      waitlistVolunteerIds: ['waiting'],
      requiredSkills: ['Inventory', 'Food safety'],
    })
    const alreadyStarted = shift({
      id: 'started',
      startsAt: '2026-12-01T11:00:00.000Z',
      endsAt: '2026-12-01T13:00:00.000Z',
    })
    const candidates = [
      volunteer('assigned', ['Inventory', 'Food safety']),
      volunteer('waiting', ['Inventory', 'Food safety']),
      volunteer('qualified', ['Inventory', 'Food safety']),
      volunteer('partial', ['Inventory']),
    ]
    expect(shiftStaffingReadiness([target, alreadyStarted], candidates, now)).toEqual([{
      shiftId: 'target',
      title: 'Produce receiving',
      startsAt: '2026-12-07T09:00:00.000Z',
      openSeats: 2,
      eligibleCandidateIds: ['qualified'],
      missingSkills: [],
    }])
    const readiness = shiftStaffingReadiness([target], candidates, now)
    expect(summarizeStaffingReadiness(readiness)).toEqual({
      shiftsNeedingStaff: 1,
      openSeats: 2,
      eligibleAssignments: 1,
      seatsWithoutCandidates: 1,
    })
    expect(buildStaffingReadinessCsv([target], candidates, now)).toContain('"1","Volunteer qualified"')
  })

  it('validates availability windows, unique weekdays, and explicit weekly coverage', () => {
    expect(validateVolunteerAvailability({
      mode: 'weekly',
      weeklyWindows: [
        { weekday: 2, startsAt: '13:00', endsAt: '12:00' },
        { weekday: 2, startsAt: '09:00', endsAt: '17:00' },
      ],
      unavailableDates: ['2026-12-01', '2026-12-01'],
    })).toMatchObject([
      { field: 'weeklyWindows[0]' },
      { field: 'weeklyWindows[1].weekday' },
      { field: 'unavailableDates' },
    ])
    expect(validateVolunteerAvailability({
      mode: 'weekly',
      weeklyWindows: [],
      unavailableDates: [],
    })).toContainEqual(expect.objectContaining({ field: 'weeklyWindows' }))
  })

  it('ranks eligible volunteers before unavailable people and then by skill match', () => {
    const candidate = shift({ requiredSkills: ['Inventory', 'Food safety'] })
    const results = recommendVolunteers(candidate, [], [
      volunteer('partial', ['Inventory']),
      volunteer('best', ['Inventory', 'Food safety']),
      volunteer('inactive', ['Inventory', 'Food safety']).active
        ? { ...volunteer('inactive', ['Inventory', 'Food safety']), active: false }
        : volunteer('inactive'),
    ], { now })

    expect(results.map((entry) => entry.volunteerId)).toEqual(['best', 'partial', 'inactive'])
  })

  it('assigns eligible volunteers and queues overflow in FIFO order', () => {
    const first = volunteer('vol-a')
    const second = volunteer('vol-b')
    const original = shift()
    const assigned = joinShift([original], [first, second], original.id, first.id, now)
    const waitlisted = joinShift(assigned, [first, second], original.id, second.id, now)[0]

    expect(waitlisted.volunteerIds).toEqual(['vol-a'])
    expect(waitlisted.waitlistVolunteerIds).toEqual(['vol-b'])
    expect(() => joinShift(waitlisted ? [waitlisted] : [], [first], original.id, first.id, now))
      .toThrow('already assigned or waitlisted')
  })

  it('rejects signups for a volunteer who lacks skills or has another shift conflict', () => {
    const existing = shift({ id: 'assigned', volunteerIds: ['vol-a'] })
    const candidate = shift({ id: 'new', startsAt: '2026-12-02T10:00:00.000Z' })
    expect(() => joinShift([existing, candidate], [volunteer('vol-a')], candidate.id, 'vol-a', now))
      .toThrow('Overlaps')
    expect(() => joinShift([candidate], [volunteer('vol-b', ['Driver'])], candidate.id, 'vol-b', now))
      .toThrow('Missing required skill')
  })

  it('promotes the first eligible waitlisted volunteer after an assigned volunteer withdraws', () => {
    const candidate = shift({
      volunteerIds: ['vol-a'],
      waitlistVolunteerIds: ['inactive', 'vol-b', 'vol-c'],
    })
    const volunteers = [
      volunteer('vol-a'),
      { ...volunteer('inactive'), active: false },
      volunteer('vol-b'),
      volunteer('vol-c'),
    ]
    const result = withdrawFromShift([candidate], volunteers, candidate.id, 'vol-a', now)[0]
    expect(result.volunteerIds).toEqual(['vol-b'])
    expect(result.waitlistVolunteerIds).toEqual(['inactive', 'vol-c'])
  })

  it('does not permit an assigned volunteer to leave an in-progress shift', () => {
    const underway = shift({
      startsAt: '2026-12-01T11:00:00.000Z',
      endsAt: '2026-12-01T13:00:00.000Z',
      volunteerIds: ['vol-a'],
    })
    expect(() => withdrawFromShift([underway], [volunteer('vol-a')], underway.id, 'vol-a', now))
      .toThrow('after the shift has started')
  })

  it('validates shift edits against capacity and existing volunteer conflicts', () => {
    const assigned = shift({ volunteerIds: ['vol-a'] })
    const conflict = shift({
      id: 'other',
      startsAt: '2026-12-03T10:00:00.000Z',
      endsAt: '2026-12-03T11:00:00.000Z',
      volunteerIds: ['vol-a'],
    })
    expect(() => updateShiftDetails([assigned, conflict], [volunteer('vol-a')], assigned.id, {
      title: assigned.title,
      startsAt: '2026-12-03T09:30:00.000Z',
      endsAt: '2026-12-03T10:30:00.000Z',
      capacity: 1,
      requiredSkills: ['Inventory'],
      notes: '',
    }, now)).toThrow('overlap')
    expect(() => updateShiftDetails([assigned], [volunteer('vol-a')], assigned.id, {
      title: assigned.title,
      startsAt: assigned.startsAt,
      endsAt: assigned.endsAt,
      capacity: 0,
      requiredSkills: ['Inventory'],
      notes: '',
    }, now)).toThrow('whole number')
  })

  it('cancels and reopens shifts without carrying stale roster members forward', () => {
    const occupied = shift({ volunteerIds: ['vol-a'], waitlistVolunteerIds: ['vol-b'] })
    const cancelled = cancelScheduledShift([occupied], occupied.id, now)[0]
    expect(cancelled).toMatchObject({ status: 'cancelled', volunteerIds: [], waitlistVolunteerIds: [], attendance: {} })
    const reopened = reopenCancelledShift([cancelled], cancelled.id, now)[0]
    expect(reopened).toMatchObject({ status: 'open', volunteerIds: [], waitlistVolunteerIds: [] })
  })

  it('records attendance only for assigned volunteers after the shift starts', () => {
    const underway = shift({
      startsAt: '2026-12-01T11:00:00.000Z',
      endsAt: '2026-12-01T13:00:00.000Z',
      volunteerIds: ['vol-a'],
    })
    expect(() => recordShiftAttendance(underway, 'vol-b', 'attended', now))
      .toThrow('assigned volunteer')
    expect(recordShiftAttendance(underway, 'vol-a', 'attended', now).attendance)
      .toEqual({ 'vol-a': 'attended' })
    expect(() => recordShiftAttendance(underway, 'vol-a', 'attended', Date.parse('2026-12-01T10:00:00Z')))
      .toThrow('when the shift starts')
  })

  it('completes ended shifts and creates pending hours only for confirmed attendance', () => {
    const ended = shift({
      startsAt: '2026-12-01T08:00:00.000Z',
      endsAt: '2026-12-01T11:00:00.000Z',
      volunteerIds: ['vol-a', 'vol-b'],
      attendance: { 'vol-a': 'attended' },
    })
    const result = completeScheduledShift(ended, now)
    expect(result.shift).toMatchObject({ status: 'completed', attendance: { 'vol-a': 'attended', 'vol-b': 'no-show' } })
    expect(result.hours).toEqual([{
      volunteerId: 'vol-a',
      shiftId: ended.id,
      date: '2026-12-01',
      hours: 3,
      approved: false,
      notes: expect.stringContaining('pending independent approval'),
    }])
    expect(() => completeScheduledShift(ended, Date.parse('2026-12-01T10:00:00Z'))).toThrow('after its scheduled end')
  })

  it('filters and groups schedules deterministically and reports skill gaps', () => {
    const first = shift({ id: 'first', startsAt: '2026-12-03T09:00:00.000Z', requiredSkills: ['Inventory', 'Driver'], volunteerIds: ['vol-a'] })
    const second = shift({ id: 'second', startsAt: '2026-12-04T09:00:00.000Z', status: 'cancelled' })
    expect(filterShifts([second, first], { query: 'driver', from: '2026-12-03', through: '2026-12-03', now }).map((entry) => entry.id))
      .toEqual(['first'])
    expect(dayGroups([second, first]).map((entry) => entry.date)).toEqual(['2026-12-03', '2026-12-04'])
    expect(shiftCoverage(first, [volunteer('vol-a')], now).missingSkills).toEqual(['Driver'])
    expect(shiftSummary([first, second], [volunteer('vol-a')], now)).toMatchObject({
      upcoming: 1,
      openSeats: 0,
      skillGaps: 1,
      assigned: 1,
    })
  })

  it('exports quoted, formula-safe roster rows, including waitlisted volunteers', () => {
    const assigned = shift({
      title: '=Follow up, "carefully"',
      volunteerIds: ['vol-a'],
      waitlistVolunteerIds: ['vol-b'],
      seriesId: 'series-a',
      seriesOccurrence: 2,
      seriesLength: 3,
      notes: 'Ask, then confirm',
    })
    const csv = buildShiftRosterCsv([assigned], [volunteer('vol-a'), volunteer('vol-b')])
    expect(csv).toContain(`"'=Follow up, ""carefully"""`)
    expect(csv).toContain('waitlisted')
    expect(csv).toContain('2 of 3')
    expect(csv.split('\r\n')).toHaveLength(3)
  })
})
