import type { ID, ValidationIssue } from './types'
import type { AppointmentSlot, WaitlistEntry } from './servicePlanningService'

export interface CapacityPolicy {
  siteId: ID
  maximumOverbookPercent: number
  protectedAccessSlots: number
  releaseProtectedMinutesBefore: number
  maximumWaitDays: number
  noShowPenaltyDays: number
}

export interface FairnessRequest {
  id: ID
  householdId: ID
  requestedAt: string
  preferredSlotIds: ID[]
  accessibilityNeeds: string[]
  transportationLimited: boolean
  interpreterLanguage?: string
  priorDeferrals: number
  lastServedOn?: string
  consentToText: boolean
}

export interface CapacityDecision {
  requestId: ID
  allowed: boolean
  slotId?: ID
  waitlistScore: number
  capacityBefore: number
  capacityAfter: number
  protectedCapacityUsed: boolean
  reasons: string[]
}

export interface WaitlistOffer {
  id: ID
  requestId: ID
  slotId: ID
  offeredAt: string
  expiresAt: string
  channel: 'sms' | 'phone' | 'email'
  status: 'pending' | 'accepted' | 'declined' | 'expired'
  responseAt?: string
}

export function validateCapacityPolicy(policy: CapacityPolicy): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!policy.siteId) issues.push({ field: 'siteId', message: 'Capacity policy requires a site.' })
  if (policy.maximumOverbookPercent < 0 || policy.maximumOverbookPercent > 25) issues.push({ field: 'maximumOverbookPercent', message: 'Overbooking must be between 0 and 25 percent.' })
  if (!Number.isInteger(policy.protectedAccessSlots) || policy.protectedAccessSlots < 0) issues.push({ field: 'protectedAccessSlots', message: 'Protected slots must be a nonnegative integer.' })
  if (policy.releaseProtectedMinutesBefore < 0) issues.push({ field: 'releaseProtectedMinutesBefore', message: 'Protected release time cannot be negative.' })
  return issues
}

export function waitlistPriority(request: FairnessRequest, now = new Date()): number {
  const waitedHours = Math.max(0, (now.getTime() - Date.parse(request.requestedAt)) / 3600000)
  const accessWeight = Math.min(20, request.accessibilityNeeds.length * 5 + (request.interpreterLanguage ? 4 : 0))
  const transportationWeight = request.transportationLimited ? 8 : 0
  const deferralWeight = Math.min(25, request.priorDeferrals * 6)
  const recencyWeight = request.lastServedOn
    ? Math.min(20, Math.max(0, (now.getTime() - Date.parse(request.lastServedOn)) / 86400000 / 7))
    : 20
  return Math.round((waitedHours / 24 * 3 + accessWeight + transportationWeight + deferralWeight + recencyWeight) * 100) / 100
}

export function availableAppointmentCapacity(
  slot: AppointmentSlot,
  policy: CapacityPolicy,
  accessRequest: boolean,
  now = new Date(),
): { available: number; protectedRemaining: number; overbookLimit: number } {
  const minutesUntil = (Date.parse(slot.startsAt) - now.getTime()) / 60000
  const protectedRemaining = minutesUntil > policy.releaseProtectedMinutesBefore ? policy.protectedAccessSlots : 0
  const overbookLimit = Math.floor(slot.appointmentCapacity * policy.maximumOverbookPercent / 100)
  const usable = slot.appointmentCapacity + overbookLimit - slot.bookedAppointments
  return {
    available: Math.max(0, usable - (accessRequest ? 0 : protectedRemaining)),
    protectedRemaining,
    overbookLimit,
  }
}

export function assignFairSlot(
  request: FairnessRequest,
  slots: AppointmentSlot[],
  policy: CapacityPolicy,
  now = new Date(),
): CapacityDecision {
  const issues = validateCapacityPolicy(policy)
  if (issues.length) throw new Error(issues.map((issue) => issue.message).join(' '))
  const needsAccess = request.accessibilityNeeds.length > 0 || Boolean(request.interpreterLanguage)
  const candidates = slots
    .filter((slot) => slot.siteId === policy.siteId && slot.status !== 'closed' && Date.parse(slot.startsAt) > now.getTime())
    .toSorted((a, b) => {
      const preferredA = request.preferredSlotIds.indexOf(a.id)
      const preferredB = request.preferredSlotIds.indexOf(b.id)
      if (preferredA >= 0 || preferredB >= 0) return (preferredA < 0 ? 999 : preferredA) - (preferredB < 0 ? 999 : preferredB)
      return a.startsAt.localeCompare(b.startsAt)
    })
  for (const slot of candidates) {
    const capacity = availableAppointmentCapacity(slot, policy, needsAccess, now)
    if (capacity.available < 1) continue
    return {
      requestId: request.id,
      allowed: true,
      slotId: slot.id,
      waitlistScore: waitlistPriority(request, now),
      capacityBefore: capacity.available,
      capacityAfter: capacity.available - 1,
      protectedCapacityUsed: needsAccess && capacity.protectedRemaining > 0,
      reasons: [request.preferredSlotIds.includes(slot.id) ? 'Preferred slot available.' : 'Earliest fair capacity selected.'],
    }
  }
  return {
    requestId: request.id,
    allowed: false,
    waitlistScore: waitlistPriority(request, now),
    capacityBefore: 0,
    capacityAfter: 0,
    protectedCapacityUsed: false,
    reasons: ['No eligible appointment capacity is currently available.'],
  }
}

export function orderWaitlist(requests: FairnessRequest[], now = new Date()): FairnessRequest[] {
  return requests.toSorted((a, b) => {
    const score = waitlistPriority(b, now) - waitlistPriority(a, now)
    return score || a.requestedAt.localeCompare(b.requestedAt) || a.id.localeCompare(b.id)
  })
}

export function createWaitlistOffer(request: FairnessRequest, slotId: ID, offeredAt = new Date()): WaitlistOffer {
  const channel = request.consentToText ? 'sms' : 'phone'
  return {
    id: `offer-${request.id}-${offeredAt.getTime()}`,
    requestId: request.id,
    slotId,
    offeredAt: offeredAt.toISOString(),
    expiresAt: new Date(offeredAt.getTime() + 2 * 3600000).toISOString(),
    channel,
    status: 'pending',
  }
}

export function expireWaitlistOffers(offers: WaitlistOffer[], now = new Date()): WaitlistOffer[] {
  return offers.map((offer) => offer.status === 'pending' && Date.parse(offer.expiresAt) <= now.getTime()
    ? { ...offer, status: 'expired', responseAt: now.toISOString() }
    : offer)
}

export function reconcileWaitlistEntries(entries: WaitlistEntry[], requests: FairnessRequest[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  for (const entry of entries) {
    if (!requests.some((request) => request.householdId === entry.request.householdId)) issues.push({ field: entry.id, message: 'Waitlist entry has no active request.' })
  }
  if (new Set(entries.map((entry) => entry.id)).size !== entries.length) issues.push({ field: 'waitlist', message: 'Waitlist identifiers must be unique.' })
  return issues
}
