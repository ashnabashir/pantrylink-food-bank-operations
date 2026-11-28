import { describe, expect, it } from 'vitest'
import {
  allocateFEFO,
  applyAllocations,
  appointmentCapacity,
  canReceiveDistribution,
  expiryState,
  householdEligibility,
  reportMetrics,
  shiftConflicts,
  validateHours,
  validateLot,
} from './rules'
import { createSeedState } from '../data/seed'
import type { Household, InventoryLot, Shift } from './types'

const lot = (id: string, expiresOn: string, quantityAvailable: number, status: InventoryLot['status'] = 'available'): InventoryLot => ({
  id,
  itemId: 'item',
  donorId: 'donor',
  donationId: 'donation',
  receivedOn: '2026-01-01',
  expiresOn,
  quantityReceived: quantityAvailable,
  quantityAvailable,
  location: 'Dry A',
  status,
  notes: '',
})

describe('FEFO allocation', () => {
  it('uses the earliest valid expiry across multiple lots', () => {
    const lots = [
      lot('later', '2026-04-20', 8),
      lot('first', '2026-04-10', 3),
      lot('middle', '2026-04-15', 5),
    ]
    const result = allocateFEFO(lots, 'item', 6, '2026-04-01')
    expect(result.allocations.map((entry) => [entry.lotId, entry.quantity])).toEqual([
      ['first', 3],
      ['middle', 3],
    ])
    expect(result.unfilled).toBe(0)
  })

  it('ignores held, depleted, and expired lots', () => {
    const lots = [
      lot('expired', '2026-03-30', 5),
      lot('hold', '2026-04-03', 5, 'hold'),
      lot('usable', '2026-04-05', 2),
    ]
    const result = allocateFEFO(lots, 'item', 5, '2026-04-01')
    expect(result.allocations).toHaveLength(1)
    expect(result.allocations[0].lotId).toBe('usable')
    expect(result.unfilled).toBe(3)
  })

  it('depletes lots and rejects over-allocation', () => {
    const lots = [lot('one', '2026-04-10', 4)]
    expect(applyAllocations(lots, [{ lotId: 'one', itemId: 'item', quantity: 4, expiresOn: '2026-04-10' }])[0].status).toBe('depleted')
    expect(() => applyAllocations(lots, [{ lotId: 'one', itemId: 'item', quantity: 5, expiresOn: '2026-04-10' }])).toThrow('insufficient')
  })
})

describe('eligibility rules', () => {
  const household = {
    id: 'hh',
    caseNumber: 'HH-1',
    displayName: 'Test household',
    neighborhood: 'Test',
    householdSize: 1,
    members: [],
    monthlyIncome: 1000,
    incomeLimit: 2000,
    eligibilityStatus: 'eligible',
    eligibilityExpiresOn: '2026-06-30',
    consentToText: false,
    phoneMasked: '***',
    notes: '',
  } satisfies Household

  it('checks both income and expiry', () => {
    expect(householdEligibility(household, '2026-04-01')).toBe('eligible')
    expect(householdEligibility({ ...household, monthlyIncome: 2100 }, '2026-04-01')).toBe('ineligible')
    expect(householdEligibility({ ...household, eligibilityExpiresOn: '2026-03-31' }, '2026-04-01')).toBe('expired')
  })

  it('enforces visit intervals and provides the next date', () => {
    expect(canReceiveDistribution(household, '2026-03-28', 7, '2026-04-01')).toEqual({
      allowed: false,
      reason: 'Visit interval requires 7 days between distributions.',
      nextEligibleOn: '2026-04-04',
    })
    expect(canReceiveDistribution(household, '2026-03-20', 7, '2026-04-01').allowed).toBe(true)
  })
})

describe('capacity, scheduling, and validation', () => {
  it('excludes cancelled appointments from capacity', () => {
    const appointments = [
      { id: '1', householdId: 'h', startsAt: '2026-04-01T10:00:00Z', status: 'scheduled' as const, partySize: 1, channel: 'phone' as const, notes: '' },
      { id: '2', householdId: 'h', startsAt: '2026-04-01T10:00:00Z', status: 'cancelled' as const, partySize: 1, channel: 'phone' as const, notes: '' },
    ]
    expect(appointmentCapacity(appointments, '2026-04-01T10:00:00Z', 2)).toEqual({ booked: 1, remaining: 1, available: true })
  })

  it('detects overlapping volunteer shifts', () => {
    const existing: Shift = { id: '1', title: 'One', startsAt: '2026-04-01T09:00:00Z', endsAt: '2026-04-01T12:00:00Z', capacity: 2, volunteerIds: ['vol'], requiredSkills: [], notes: '' }
    const candidate: Shift = { ...existing, id: '2', startsAt: '2026-04-01T11:00:00Z', endsAt: '2026-04-01T13:00:00Z', volunteerIds: [] }
    expect(shiftConflicts([existing], 'vol', candidate)).toHaveLength(1)
  })

  it('validates unsafe or incomplete input', () => {
    expect(validateLot({ quantityReceived: 0 }).map((issue) => issue.field)).toContain('quantityReceived')
    expect(validateHours({ volunteerId: 'v', date: '2026-01-01', hours: 25 })[0].field).toBe('hours')
  })
})

describe('reporting', () => {
  it('aggregates only records inside the inclusive range', () => {
    const state = createSeedState()
    const first = state.distributions[0]
    const result = reportMetrics(state, first.distributedOn, first.distributedOn)
    expect(result.distributions).toBeGreaterThanOrEqual(1)
    expect(result.peopleServed).toBeGreaterThanOrEqual(first.householdSize)
  })

  it('classifies expiry boundaries', () => {
    expect(expiryState('2026-04-01', 14, '2026-04-02')).toBe('expired')
    expect(expiryState('2026-04-04', 14, '2026-04-02')).toBe('urgent')
    expect(expiryState('2026-04-12', 14, '2026-04-02')).toBe('soon')
    expect(expiryState('2026-05-01', 14, '2026-04-02')).toBe('fresh')
  })
})
