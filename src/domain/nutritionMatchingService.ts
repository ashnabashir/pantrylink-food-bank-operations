import type { FoodItem, ID, InventoryLot, ISODate, ValidationIssue } from './types'
import type { HouseholdFoodProfile, NutrientProfile, NutritionPolicy } from './continuityService'
import { rankNutritionCandidates, summarizeNutritionBasket } from './continuityService'

export type MatchDisposition = 'recommended' | 'consent-required' | 'blocked' | 'unavailable'

export interface NutritionRequest {
  id: ID
  householdId: ID
  requestedOn: ISODate
  people: number
  days: number
  profile: HouseholdFoodProfile
  requiredCategories: FoodItem['category'][]
  excludedItemIds: ID[]
  minimumShelfLifeDays: number
  notes: string
}

export interface NutritionCandidate {
  item: FoodItem
  lot: InventoryLot
  nutrient?: NutrientProfile
  requestedQuantity: number
}

export interface NutritionSelection {
  id: ID
  requestId: ID
  itemId: ID
  lotId: ID
  quantity: number
  disposition: MatchDisposition
  nutritionScore: number
  reasons: string[]
  cautions: string[]
  consentRecorded: boolean
  selectedBy: string
  selectedAt: string
}

export interface NutritionPlan {
  requestId: ID
  selections: NutritionSelection[]
  score: number
  categoryCoverage: Record<string, number>
  unmetTargets: string[]
  blockedCount: number
  warnings: string[]
}

function daysUntil(date: ISODate, asOf: ISODate): number {
  return Math.floor((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${asOf}T00:00:00Z`)) / 86400000)
}

export function validateNutritionRequest(request: NutritionRequest): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!request.householdId) issues.push({ field: 'householdId', message: 'Select a household.' })
  if (!Number.isInteger(request.people) || request.people < 1 || request.people > 30) {
    issues.push({ field: 'people', message: 'People must be between 1 and 30.' })
  }
  if (!Number.isInteger(request.days) || request.days < 1 || request.days > 31) {
    issues.push({ field: 'days', message: 'Plan length must be between 1 and 31 days.' })
  }
  if (!request.requiredCategories.length) issues.push({ field: 'requiredCategories', message: 'Select at least one food category.' })
  if (request.profile.householdId !== request.householdId) issues.push({ field: 'profile', message: 'Food profile belongs to another household.' })
  if (request.minimumShelfLifeDays < 0) issues.push({ field: 'minimumShelfLifeDays', message: 'Shelf-life minimum cannot be negative.' })
  return issues
}

export function buildNutritionPlan(
  request: NutritionRequest,
  candidates: NutritionCandidate[],
  policy: NutritionPolicy,
  asOf: ISODate,
): NutritionPlan {
  const issues = validateNutritionRequest(request)
  if (issues.length) throw new Error(issues.map((issue) => issue.message).join(' '))
  const eligible = candidates.filter(({ item, lot }) =>
    lot.status === 'available'
    && lot.quantityAvailable > 0
    && !request.excludedItemIds.includes(item.id)
    && item.id === lot.itemId
    && daysUntil(lot.expiresOn, asOf) >= request.minimumShelfLifeDays)
  const ranked = rankNutritionCandidates(
    eligible.map(({ item, lot, nutrient, requestedQuantity }) => ({
      item,
      lot,
      profile: nutrient,
      quantity: Math.min(requestedQuantity, lot.quantityAvailable),
    })),
    request.profile,
  )
  const selected: NutritionCandidate[] = []
  const selections: NutritionSelection[] = ranked.map((match, index) => {
    const candidate = eligible.find((entry) => entry.lot.id === match.lotId)!
    const categoryNeeded = request.requiredCategories.includes(candidate.item.category)
    const alreadyCovered = selected.some((entry) => entry.item.category === candidate.item.category)
    const choose = match.safe && (categoryNeeded && !alreadyCovered || selected.length < request.requiredCategories.length)
    if (choose) selected.push(candidate)
    const disposition: MatchDisposition = !match.safe
      ? 'blocked'
      : choose && match.cautions.length
        ? 'consent-required'
        : choose
          ? 'recommended'
          : 'unavailable'
    return {
      id: `selection-${request.id}-${index + 1}`,
      requestId: request.id,
      itemId: match.itemId,
      lotId: match.lotId,
      quantity: Math.min(candidate.requestedQuantity, candidate.lot.quantityAvailable),
      disposition,
      nutritionScore: match.score,
      reasons: match.reasons,
      cautions: match.cautions,
      consentRecorded: disposition === 'recommended',
      selectedBy: 'Nutrition matching service',
      selectedAt: new Date().toISOString(),
    }
  })
  const basket = summarizeNutritionBasket(
    selected.map((candidate) => ({
      item: candidate.item,
      lot: candidate.lot,
      profile: candidate.nutrient,
      quantity: Math.min(candidate.requestedQuantity, candidate.lot.quantityAvailable),
    })),
    request.profile,
    policy,
    request.people,
  )
  const categoryCoverage = Object.fromEntries(request.requiredCategories.map((category) => [
    category,
    selected.filter((entry) => entry.item.category === category).length,
  ]))
  const warnings = Object.entries(categoryCoverage)
    .filter(([, count]) => count === 0)
    .map(([category]) => `No safe available ${category} selection covers the request.`)
  return {
    requestId: request.id,
    selections,
    score: basket.score,
    categoryCoverage,
    unmetTargets: basket.unmetTargets,
    blockedCount: selections.filter((entry) => entry.disposition === 'blocked').length,
    warnings,
  }
}

export function recordNutritionConsent(
  plan: NutritionPlan,
  selectionId: ID,
  accepted: boolean,
  actor: string,
): NutritionPlan {
  if (!actor.trim()) throw new Error('Consent recorder is required.')
  const selection = plan.selections.find((entry) => entry.id === selectionId)
  if (!selection) throw new Error('Nutrition selection was not found.')
  if (selection.disposition !== 'consent-required') throw new Error('Selection does not require consent.')
  return {
    ...plan,
    selections: plan.selections.map((entry) => entry.id === selectionId
      ? { ...entry, consentRecorded: true, disposition: accepted ? 'recommended' : 'blocked', selectedBy: actor }
      : entry),
  }
}

export function nutritionPickList(plan: NutritionPlan): Array<{ lotId: ID; itemId: ID; quantity: number }> {
  return plan.selections
    .filter((entry) => entry.disposition === 'recommended' && entry.consentRecorded)
    .map(({ lotId, itemId, quantity }) => ({ lotId, itemId, quantity }))
}

export function nutritionCoverage(plan: NutritionPlan): number {
  const categories = Object.values(plan.categoryCoverage)
  if (!categories.length) return 0
  return Math.round(categories.filter((count) => count > 0).length / categories.length * 100)
}
