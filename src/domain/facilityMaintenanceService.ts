import type { ID, ISODate, ValidationIssue } from './types'
import type { EquipmentAsset, Facility, MaintenanceWorkOrder } from './continuityService'
import { maintenanceDue, triageWorkOrder, validateFacility, validateWorkOrderCompletion } from './continuityService'

export interface MeterReading {
  id: ID
  assetId: ID
  readAt: string
  value: number
  unit: 'hours' | 'miles' | 'cycles'
  recordedBy: string
}

export interface MaintenancePart {
  id: ID
  workOrderId: ID
  partNumber: string
  description: string
  quantity: number
  unitCost: number
  receivedOn?: ISODate
  installedAt?: string
}

export interface AssetDowntime {
  id: ID
  assetId: ID
  startedAt: string
  endedAt?: string
  reason: string
  affectedCapacityPercent: number
  foodSafetyImpact: boolean
  alternateAssetId?: ID
}

export interface MaintenanceBoard {
  dueAssets: Array<{ asset: EquipmentAsset; days: number; overdue: boolean }>
  overdueOrders: MaintenanceWorkOrder[]
  outOfServiceAssets: EquipmentAsset[]
  estimatedOpenCost: number
  capacityLossPercent: number
  issues: ValidationIssue[]
}

export function validateMeterReading(reading: MeterReading, previous?: MeterReading): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!Number.isFinite(reading.value) || reading.value < 0) issues.push({ field: 'value', message: 'Meter reading must be zero or greater.' })
  if (!reading.recordedBy.trim()) issues.push({ field: 'recordedBy', message: 'Meter reading requires a recorder.' })
  if (previous && previous.assetId === reading.assetId) {
    if (reading.unit !== previous.unit) issues.push({ field: 'unit', message: 'Meter unit differs from previous reading.' })
    if (reading.value < previous.value) issues.push({ field: 'value', message: 'Meter reading cannot decrease.' })
    if (reading.readAt <= previous.readAt) issues.push({ field: 'readAt', message: 'Meter reading must be later than the previous reading.' })
  }
  return issues
}

export function createMaintenanceOrder(
  facility: Facility,
  asset: EquipmentAsset | undefined,
  summary: string,
  reporter: string,
  foodSafetyImpact: boolean,
): MaintenanceWorkOrder {
  if (validateFacility(facility).length) throw new Error('Facility record has validation issues.')
  if (summary.trim().length < 8) throw new Error('Maintenance summary must contain at least eight characters.')
  if (!reporter.trim()) throw new Error('Maintenance reporter is required.')
  const draft: MaintenanceWorkOrder = {
    id: `work-${Date.now()}`,
    facilityId: facility.id,
    assetId: asset?.id,
    title: summary.trim(),
    description: summary.trim(),
    priority: 'routine',
    status: 'new',
    reportedAt: new Date().toISOString(),
    reportedBy: reporter,
    affectsFoodSafety: foodSafetyImpact,
    affectsPublicAccess: false,
    lockoutTagoutRequired: asset?.criticality === 'life-safety',
    resolution: '',
  }
  return triageWorkOrder(draft, asset)
}

export function maintenanceBoard(
  facility: Facility,
  assets: EquipmentAsset[],
  orders: MaintenanceWorkOrder[],
  downtime: AssetDowntime[],
  asOf: ISODate,
): MaintenanceBoard {
  const issues = validateFacility(facility)
  assets.filter((asset) => asset.facilityId !== facility.id).forEach((asset) => issues.push({ field: asset.id, message: 'Asset belongs to another facility.' }))
  orders.filter((order) => order.facilityId !== facility.id).forEach((order) => issues.push({ field: order.id, message: 'Work order belongs to another facility.' }))
  const open = orders.filter((order) => !['completed', 'cancelled'].includes(order.status))
  const overdueOrders = open.filter((order) => Boolean(order.dueAt && order.dueAt.slice(0, 10) < asOf))
  const activeDowntime = downtime.filter((entry) => !entry.endedAt)
  return {
    dueAssets: maintenanceDue(assets, asOf),
    overdueOrders,
    outOfServiceAssets: assets.filter((asset) => asset.status === 'out-of-service'),
    estimatedOpenCost: open.reduce((sum, order) => sum + (order.estimatedCost ?? 0), 0),
    capacityLossPercent: Math.min(100, activeDowntime.reduce((sum, entry) => sum + entry.affectedCapacityPercent, 0)),
    issues,
  }
}

export function completeMaintenanceOrder(
  order: MaintenanceWorkOrder,
  resolution: string,
  actualCost: number,
  parts: MaintenancePart[],
  verifier: string,
): MaintenanceWorkOrder {
  if (resolution.trim().length < 10) throw new Error('Maintenance resolution must explain completed work.')
  if (!Number.isFinite(actualCost) || actualCost < 0) throw new Error('Actual maintenance cost cannot be negative.')
  if (!verifier.trim() || verifier === order.reportedBy) throw new Error('Maintenance completion requires an independent verifier.')
  if (parts.some((part) => part.workOrderId !== order.id || !part.installedAt)) throw new Error('All listed parts must belong to and be installed on this work order.')
  const completed: MaintenanceWorkOrder = {
    ...order,
    status: 'completed',
    resolution: `${resolution.trim()} Verified by ${verifier}.`,
    actualCost,
    completedAt: new Date().toISOString(),
  }
  const issues = validateWorkOrderCompletion(completed)
  if (issues.length) throw new Error(issues.map((issue) => issue.message).join(' '))
  return completed
}

export function closeDowntime(record: AssetDowntime, alternateVerified: boolean): AssetDowntime {
  if (record.endedAt) throw new Error('Asset downtime is already closed.')
  if (record.foodSafetyImpact && !alternateVerified) throw new Error('Food-safety downtime requires alternate capacity verification.')
  return { ...record, endedAt: new Date().toISOString() }
}
