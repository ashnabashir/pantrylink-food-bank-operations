import { describe, expect, it } from 'vitest'
import type { InventoryLot } from './types'
import type { TemperatureExcursion } from './assuranceService'
import { applyExcursionAssessment } from './coldChainRecallService'
import type { DeliveryAttemptRecord, DeliveryRoutePlan, DeliveryStopPlan } from './assuranceService'
import { validateRecovery } from './assuranceService'
import { openRecoveryCase } from './deliveryRecoveryService'

const lot: InventoryLot = {
  id: 'lot-a',
  itemId: 'item-a',
  donorId: 'donor-a',
  donationId: 'donation-a',
  receivedOn: '2026-10-01',
  expiresOn: '2026-12-01',
  quantityReceived: 12,
  quantityAvailable: 7,
  location: 'Cold room',
  status: 'hold',
  notes: '',
}

describe('safety dispositions and failed-delivery recovery', () => {
  it('disposal removes the affected lot from available inventory', () => {
    const excursion: TemperatureExcursion = {
      id: 'excursion-a',
      source: 'storage',
      sourceId: 'cold-room',
      zone: 'refrigerated',
      detectedAt: '2026-11-30T09:00:00Z',
      detectedBy: 'Operator',
      minimumObservedC: 4,
      maximumObservedC: 11,
      safeMinimumC: 0,
      safeMaximumC: 5,
      affectedLotIds: [lot.id],
      immediateActions: ['Hold affected inventory'],
      disposition: 'pending',
    }
    const result = applyExcursionAssessment([lot], excursion, {
      excursionId: excursion.id,
      assessedAt: '2026-11-30T10:00:00Z',
      assessedBy: 'Safety lead',
      decision: 'dispose',
      rationale: 'Temperature exposure exceeded approved limits.',
      observations: [],
      affectedLotIds: [lot.id],
    })

    expect(result[0].status).toBe('depleted')
    expect(result[0].quantityAvailable).toBe(0)
  })

  it('opens a failed delivery as pending review without assuming recovery or contact consent', () => {
    const route: DeliveryRoutePlan = {
      id: 'route-a',
      routeCode: 'R-100',
      serviceDate: '2026-11-30',
      vehicleId: 'vehicle-a',
      driverId: 'driver-a',
      dispatcher: 'Dispatcher',
      startsAt: '2026-11-30T09:00:00Z',
      mustReturnAt: '2026-11-30T17:00:00Z',
      maximumWeight: 500,
      maximumStops: 10,
      status: 'dispatched',
      stops: [],
      notes: '',
    }
    const stop: DeliveryStopPlan = {
      id: 'stop-a',
      routeId: route.id,
      sequence: 1,
      addressAlias: 'North site',
      serviceWindowStartsAt: '2026-11-30T10:00:00Z',
      serviceWindowEndsAt: '2026-11-30T11:00:00Z',
      estimatedServiceMinutes: 10,
      estimatedTravelMinutes: 20,
      packageCount: 1,
      estimatedWeight: 20,
      storageZones: ['refrigerated'],
      accessibilityInstructions: [],
      contactInstruction: 'Use approved contact preference.',
      state: 'failed',
    }
    const attempt: DeliveryAttemptRecord = {
      id: 'attempt-a',
      stopId: stop.id,
      routeId: route.id,
      attemptNumber: 1,
      arrivedAt: '2026-11-30T10:00:00Z',
      completedAt: '2026-11-30T10:10:00Z',
      state: 'failed',
      failureReason: 'no-answer',
      contactAttempted: true,
      recordedBy: 'Driver',
    }

    const recoveryCase = openRecoveryCase(route, stop, attempt, 'Case reviewer')
    expect(recoveryCase.recovery).toMatchObject({
      foodRecovered: false,
      stockDisposition: 'pending',
      householdContactAllowed: false,
      nextAction: 'case-review',
    })
    expect(validateRecovery(recoveryCase.recovery, attempt)).toEqual([])
  })
})
