import type { ID, ISODate, ValidationIssue } from './types'
import type { PurchaseOrder, PurchaseReceipt, Vendor } from './supplyService'
import type { InvoiceRecord, ReceiptSummaryLine, ThreeWayMatch } from './assuranceService'
import { applyPurchaseReceipt, validatePurchaseOrder } from './supplyService'
import { threeWayMatch, validateInvoiceApproval } from './assuranceService'

export interface ReceivingInspection {
  id: ID
  receiptId: ID
  purchaseOrderId: ID
  arrivedAt: string
  inspectedBy: string
  sealIntact: boolean
  vehicleClean: boolean
  temperatureC?: number
  temperatureRange?: { minimum: number; maximum: number }
  allergenLabelsPresent: boolean
  lotCodesCaptured: boolean
  exceptions: string[]
}

export interface InvoiceReview {
  id: ID
  invoiceId: ID
  reviewedAt: string
  reviewedBy: string
  match: ThreeWayMatch
  status: 'matched' | 'variance' | 'approved' | 'rejected'
  resolutionNotes: string[]
  approvedBy?: string
}

export function validateReceivingInspection(inspection: ReceivingInspection): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!inspection.inspectedBy.trim()) issues.push({ field: 'inspectedBy', message: 'Receiving inspection requires an inspector.' })
  if (!inspection.sealIntact) issues.push({ field: 'sealIntact', message: 'Broken seal requires receiving exception and hold.' })
  if (!inspection.vehicleClean) issues.push({ field: 'vehicleClean', message: 'Unclean vehicle requires receiving exception.' })
  if (!inspection.allergenLabelsPresent) issues.push({ field: 'allergenLabelsPresent', message: 'Allergen labeling must be verified.' })
  if (!inspection.lotCodesCaptured) issues.push({ field: 'lotCodesCaptured', message: 'Lot codes are required for traceability.' })
  if (inspection.temperatureRange) {
    if (inspection.temperatureC === undefined) issues.push({ field: 'temperatureC', message: 'Temperature-controlled receipt requires a reading.' })
    else if (inspection.temperatureC < inspection.temperatureRange.minimum || inspection.temperatureC > inspection.temperatureRange.maximum) issues.push({ field: 'temperatureC', message: 'Receiving temperature is outside the accepted range.' })
  }
  return issues
}

export function receiveVendorOrder(
  order: PurchaseOrder,
  receipt: PurchaseReceipt,
  inspection: ReceivingInspection,
  vendors: Vendor[],
  items: Parameters<typeof validatePurchaseOrder>[2],
): PurchaseOrder {
  const orderIssues = validatePurchaseOrder(order, vendors, items)
  if (orderIssues.length) throw new Error(orderIssues.map((issue) => issue.message).join(' '))
  if (receipt.purchaseOrderId !== order.id || inspection.purchaseOrderId !== order.id || inspection.receiptId !== receipt.id) throw new Error('Order, receipt, and inspection references do not align.')
  const inspectionIssues = validateReceivingInspection(inspection)
  if (inspectionIssues.length && !inspection.exceptions.length) throw new Error('Inspection failures require documented receiving exceptions.')
  return applyPurchaseReceipt(order, receipt)
}

export function summarizeReceipts(receipts: PurchaseReceipt[]): ReceiptSummaryLine[] {
  const summary = new Map<ID, ReceiptSummaryLine>()
  for (const receipt of receipts.toSorted((a, b) => a.receivedAt.localeCompare(b.receivedAt))) {
    for (const line of receipt.lines) {
      const current = summary.get(line.purchaseOrderLineId)
      summary.set(line.purchaseOrderLineId, {
        purchaseOrderLineId: line.purchaseOrderLineId,
        acceptedQuantity: (current?.acceptedQuantity ?? 0) + line.acceptedQuantity,
        rejectedQuantity: (current?.rejectedQuantity ?? 0) + line.rejectedQuantity,
        lastReceivedAt: receipt.receivedAt,
      })
    }
  }
  return [...summary.values()]
}

export function reviewVendorInvoice(
  invoice: InvoiceRecord,
  order: PurchaseOrder,
  receipts: PurchaseReceipt[],
  tolerance = { quantity: 0, price: 0.01, total: 0.01 },
): InvoiceReview {
  const match = threeWayMatch(invoice, order, summarizeReceipts(receipts), [], tolerance.price * 100)
  return {
    id: `review-${invoice.id}`,
    invoiceId: invoice.id,
    reviewedAt: new Date().toISOString(),
    reviewedBy: 'Accounts payable reviewer',
    match,
    status: match.matched ? 'matched' : 'variance',
    resolutionNotes: match.variances.map((variance) => variance.message),
  }
}

export function approveVendorInvoice(review: InvoiceReview, invoice: InvoiceRecord, approver: string): InvoiceReview {
  if (review.invoiceId !== invoice.id) throw new Error('Invoice review reference does not match.')
  if (review.reviewedBy === approver) throw new Error('Invoice reviewer cannot approve the same invoice.')
  if (review.status !== 'matched' || validateInvoiceApproval(invoice, review.match).length) throw new Error('Only a valid matched invoice may be approved.')
  return { ...review, status: 'approved', approvedBy: approver }
}

export function vendorReceivingMetrics(
  inspections: ReceivingInspection[],
  reviews: InvoiceReview[],
  from: ISODate,
): { receipts: number; cleanReceipts: number; temperatureExceptions: number; invoiceMatchPercent: number } {
  const scoped = inspections.filter((inspection) => inspection.arrivedAt.slice(0, 10) >= from)
  const matched = reviews.filter((review) => review.status === 'matched' || review.status === 'approved').length
  return {
    receipts: scoped.length,
    cleanReceipts: scoped.filter((inspection) => validateReceivingInspection(inspection).length === 0).length,
    temperatureExceptions: scoped.filter((inspection) => validateReceivingInspection(inspection).some((issue) => issue.field === 'temperatureC')).length,
    invoiceMatchPercent: reviews.length ? Math.round(matched / reviews.length * 100) : 0,
  }
}
