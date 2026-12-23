/**
 * DB-backed data fetching.
 * All types are DB-driven — no enum mappings.
 */

import type { TripSummary, UserSummary, Expense, ExpenseCategory, ExpenseCategoryWithMeta, Location, UserPreferences, TripRole, PlacePrediction, PlaceDetails, SettlementRecord, SettlePlan } from '@/lib/types'
import type { TripMapResponse } from '@/lib/trip-map'
import type { ListInput, MediaTitle, TitleSearchResult, WatchData, WatchEntry, WatchRating, WatchState } from '@/lib/watch/types'
import { localDateString } from 'utils/time'

/** Thrown when a PUT/DELETE fails because the row's updated_at no longer
 *  matches the version the client read. Caller should refresh and retry. */
export class ConflictError extends Error {
    constructor(message: string) {
        super(message)
        this.name = 'ConflictError'
    }
}

/** Thrown when the record doesn't exist (deleted, or never did). */
export class NotFoundError extends Error {
    constructor(message: string) {
        super(message)
        this.name = 'NotFoundError'
    }
}

// ── Trips ──

export const fetchTrips = async (): Promise<TripSummary[]> => {
    // The device's date, for the per-trip "spent today" figure
    const res = await fetch(`/api/trips?today=${localDateString()}`)
    if (!res.ok) throw new Error(`Failed to fetch trips: ${res.status}`)
    return res.json()
}

export const fetchTripBySlug = async (slug: string): Promise<TripSummary> => {
    const res = await fetch(`/api/trips?slug=${encodeURIComponent(slug)}`)
    if (res.status === 404) throw new NotFoundError('Trip not found')
    if (!res.ok) throw new Error(`Failed to fetch trip: ${res.status}`)
    return res.json()
}

/** "Where we've been" — cities aggregated from the user's place-tagged expenses. */
export const fetchTripMap = async (): Promise<TripMapResponse> => {
    const res = await fetch('/api/trips/map')
    if (!res.ok) throw new Error(`Failed to fetch trip map: ${res.status}`)
    return res.json()
}

export type CreateTripData = {
    name: string
    slug?: string
    startDate: string
    /** YYYY-MM-DD, or null for an ongoing trip (no end date) */
    endDate: string | null
    description?: string
    participantIds?: number[]
    /** Create only: chosen roles by user id (admin/editor/viewer). */
    participantRoles?: Record<string, string>
    visibility?: 'participants' | 'all_users'
    /** ISO 3166-1 alpha-2 country codes. */
    countries?: string[]
    /** Full currency code list to persist. USD always included server-side. */
    currencies?: string[]
}

export const createTrip = async (data: CreateTripData): Promise<{ id: number; slug: string }> => {
    const res = await fetch('/api/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    })
    if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'Failed to create trip')
    }
    return res.json()
}

export const updateTrip = async (
    tripId: number,
    data: Partial<CreateTripData> & { visibility?: string; expectedUpdatedAt?: string }
): Promise<void> => {
    const res = await fetch(`/api/trips/${tripId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    })
    if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        if (res.status === 409) {
            throw new ConflictError(err.message || 'This trip was changed by someone else.')
        }
        throw new Error(err.error || 'Failed to update trip')
    }
}

export const deleteTrip = async (
    tripId: number,
    expectedUpdatedAt?: string
): Promise<void> => {
    const url = expectedUpdatedAt
        ? `/api/trips/${tripId}?expectedUpdatedAt=${encodeURIComponent(expectedUpdatedAt)}`
        : `/api/trips/${tripId}`
    const res = await fetch(url, { method: 'DELETE' })
    if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        if (res.status === 409) {
            throw new ConflictError(err.message || 'This trip was changed by someone else.')
        }
        throw new Error(err.error || 'Failed to delete trip')
    }
}

// ── Users ──

export const fetchUsers = async (): Promise<UserSummary[]> => {
    const res = await fetch('/api/users')
    if (!res.ok) throw new Error(`Failed to fetch users: ${res.status}`)
    return res.json()
}

// ── Expenses ──

export const fetchExpenses = async (tripId: number): Promise<Expense[]> => {
    const res = await fetch(`/api/trips/${tripId}/expenses`)
    if (!res.ok) throw new Error(`Failed to fetch expenses: ${res.status}`)
    return res.json()
}

export type AddExpenseData = {
    name: string
    date: string // YYYY-MM-DD
    cost: number
    currency: string
    category_id?: number | null // null clears it on update
    // People are user ids (strings — BIGINT), checked against the trip's
    // participants server-side (lib/expense-people.ts). Never first names:
    // two people can share one.
    paid_by_id: string
    /** Everyone on the trip; otherwise `split_between_ids`. */
    split_everyone?: boolean
    split_between_ids?: string[]
    /** Participants whose share the payer covers ("treat"). */
    covered_participant_ids?: string[]
    /** Who chips in for the treated shares; empty ⇒ the payer covers. */
    covering_participant_ids?: string[]
    /** Custom split (00050), USD only: own items per person. null clears
     *  them; leaving it out keeps what's stored. */
    own_amounts?: { id: string; amount: number }[] | null
    /** Who takes the leftover (00051); null with no amounts. */
    custom_leftover?: 'rest' | 'everyone' | null
    location?: string | null // location name; null clears it on update
    notes?: string
    local_currency_received?: number | null
    /** Currency exchanges only: the (refunded) ATM fee inside local_currency_received. */
    exchange_fee_local?: number | null
    /** Set = tax free; null clears both refund fields on update. */
    tax_refund_company?: string | null
    /** USD only; needs a company. */
    tax_refund_usd?: number | null
    google_place_id?: string | null // null clears the place on update
    google_place_name?: string
    google_place_address?: string
    google_place_lat?: number
    google_place_lng?: number
    google_place_price_level?: number | null
    google_place_rating?: number | null
    google_place_primary_type?: string | null
    google_place_types?: string[] | null
    google_place_website?: string | null
    google_place_hours_json?: Record<string, unknown> | null
    google_place_photo_refs?: string[] | null
}

/** The saved expense from a POST/PUT, when the response carries the full
 *  list shape (lib/expense-rows.ts) — null otherwise. */
const savedExpense = (body: unknown): Expense | null =>
    body && typeof body === 'object' && 'updatedAt' in body ? (body as Expense) : null

/** Returns the saved expense so callers can seed the cached list. */
export const addExpense = async (tripId: number, data: AddExpenseData): Promise<Expense | null> => {
    const res = await fetch(`/api/trips/${tripId}/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    })
    if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'Failed to add expense')
    }
    return savedExpense(await res.json().catch(() => null))
}

export type UpdateExpenseData = Partial<AddExpenseData> & {
    expectedUpdatedAt?: string
}

export const updateExpense = async (
    tripId: number,
    expenseId: number,
    data: UpdateExpenseData
): Promise<Expense | null> => {
    const res = await fetch(`/api/trips/${tripId}/expenses/${expenseId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    })
    if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        if (res.status === 409) {
            throw new ConflictError(err.message || 'This expense was changed by someone else.')
        }
        throw new Error(err.error || 'Failed to update expense')
    }
    return savedExpense(await res.json().catch(() => null))
}

export const deleteExpense = async (
    tripId: number,
    expenseId: number,
    expectedUpdatedAt?: string
): Promise<void> => {
    const url = expectedUpdatedAt
        ? `/api/trips/${tripId}/expenses/${expenseId}?expectedUpdatedAt=${encodeURIComponent(expectedUpdatedAt)}`
        : `/api/trips/${tripId}/expenses/${expenseId}`
    const res = await fetch(url, { method: 'DELETE' })
    if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        if (res.status === 409) {
            throw new ConflictError(err.message || 'This expense was changed by someone else.')
        }
        throw new Error(err.error || 'Failed to delete expense')
    }
}

// ── Settlements (recorded debt payments) ──

export const fetchSettlements = async (tripId: number): Promise<SettlementRecord[]> => {
    const res = await fetch(`/api/trips/${tripId}/settlements`)
    if (!res.ok) throw new Error(`Failed to fetch settlements: ${res.status}`)
    return res.json()
}

export type AddSettlementData = {
    fromUserId: number
    toUserId: number
    amountUsd: number
    /** The plan it's settled under — the API rejects mixing plans (409). */
    plan: SettlePlan
    /** Ids of the payments on screen that involve either person. The API
     *  refuses (409) if that has changed, so one debt isn't settled twice. */
    seenPaymentIds: string[]
    note?: string
    settledOn?: string // YYYY-MM-DD, defaults to today server-side
}

export const addSettlement = async (
    tripId: number,
    data: AddSettlementData
): Promise<{ id: number }> => {
    const res = await fetch(`/api/trips/${tripId}/settlements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    })
    if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'Failed to record payment')
    }
    return res.json()
}

export const deleteSettlement = async (
    tripId: number,
    settlementId: number
): Promise<void> => {
    const res = await fetch(`/api/trips/${tripId}/settlements/${settlementId}`, {
        method: 'DELETE',
    })
    if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'Failed to remove payment')
    }
}

// ── Google Places ──

/** Ranking hint for place search: device position, or a country fallback. */
export type PlaceSearchBias = { lat?: number; lng?: number; regionCode?: string }

export const searchPlaces = async (
    query: string,
    sessionToken?: string,
    bias?: PlaceSearchBias
): Promise<PlacePrediction[]> => {
    const res = await fetch('/api/places/autocomplete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, sessionToken, ...bias }),
    })
    if (!res.ok) return []
    const data = await res.json()
    return data.predictions ?? []
}

export const getPlaceDetails = async (placeId: string): Promise<PlaceDetails | null> => {
    const res = await fetch(`/api/places/${encodeURIComponent(placeId)}`)
    if (!res.ok) return null
    return res.json()
}

// ── Categories ──

export const fetchExpenseCategories = async (): Promise<ExpenseCategory[]> => {
    const res = await fetch('/api/expense-categories')
    if (!res.ok) throw new Error(`Failed to fetch categories: ${res.status}`)
    return res.json()
}

export const fetchExpenseCategoriesWithMeta = async (): Promise<ExpenseCategoryWithMeta[]> => {
    const res = await fetch('/api/expense-categories?includeCount=true')
    if (!res.ok) throw new Error(`Failed to fetch categories: ${res.status}`)
    return res.json()
}

export const fetchTaxRefundCompanies = async (): Promise<string[]> => {
    const res = await fetch('/api/tax-refund-companies')
    if (!res.ok) throw new Error(`Failed to fetch tax-free companies: ${res.status}`)
    return res.json()
}

// ── Locations ──

export const fetchLocations = async (tripId: number): Promise<Location[]> => {
    const res = await fetch(`/api/trips/${tripId}/locations`)
    if (!res.ok) throw new Error(`Failed to fetch locations: ${res.status}`)
    return res.json()
}

// ── Participant Roles ──

export const updateParticipantRole = async (
    tripId: number,
    userId: number,
    role: TripRole
): Promise<void> => {
    const res = await fetch(`/api/trips/${tripId}/participants/${userId}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
    })
    if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'Failed to update role')
    }
}

// ── User Preferences ──

export const fetchUserPreferences = async (): Promise<UserPreferences> => {
    const res = await fetch('/api/users/me/preferences')
    if (!res.ok) throw new Error(`Failed to fetch preferences: ${res.status}`)
    return res.json()
}

export const updateUserPreferences = async (data: Partial<UserPreferences>): Promise<void> => {
    const res = await fetch('/api/users/me/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    })
    if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'Failed to update preferences')
    }
}

// ── Activity Log ──

export type ActivityResponse = {
    entries: import('@/lib/types').ActivityEntry[]
    fieldLabels: Record<string, string>
    ignoredFields: string[]
}

/** The trip's activity feed, or with `expenseId` just that expense's history. */
export const fetchActivity = async (
    tripId: number,
    expenseId?: number | string
): Promise<ActivityResponse> => {
    const qs = expenseId != null ? `?expenseId=${encodeURIComponent(String(expenseId))}` : ''
    const res = await fetch(`/api/trips/${tripId}/activity${qs}`)
    if (!res.ok) throw new Error(`Failed to fetch activity: ${res.status}`)
    return res.json()
}

/** Undo a soft delete — the Activity page's Restore. */
export const restoreExpense = async (
    tripId: number,
    expenseId: number | string
): Promise<void> => {
    const res = await fetch(`/api/trips/${tripId}/expenses/${expenseId}/restore`, {
        method: 'POST',
    })
    if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'Failed to restore expense')
    }
}

// ── Allowed Emails (admin) ──

export type AllowedEmail = {
    id: number
    email: string
    createdAt: string
    addedByName: string | null
    hasAccount: boolean
    userName: string | null
    /** The signed-up user's custom icon (null while waiting, or if unset). */
    userInitials: string | null
    userIconColor: string | null
    /** When their account was created — null while the invite is waiting. */
    joinedAt: string | null
}

export const fetchAllowedEmails = async (): Promise<AllowedEmail[]> => {
    const res = await fetch('/api/allowed-emails')
    if (!res.ok) throw new Error(`Failed to fetch allowed emails: ${res.status}`)
    return res.json()
}

export const addAllowedEmail = async (email: string): Promise<AllowedEmail> => {
    const res = await fetch('/api/allowed-emails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
    })
    if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'Failed to add email')
    }
    return res.json()
}

export const removeAllowedEmail = async (id: number): Promise<void> => {
    const res = await fetch(`/api/allowed-emails/${id}`, { method: 'DELETE' })
    if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'Failed to remove email')
    }
}

// ── Watch ──

/** The API's own message when it sent one. */
const apiError = async (res: Response, fallback: string) => {
    const body = await res.json().catch(() => null)
    return new Error(typeof body?.error === 'string' ? body.error : fallback)
}

export const fetchWatchData = async (): Promise<WatchData> => {
    const res = await fetch('/api/watch')
    if (!res.ok) throw new Error(`Failed to fetch watch lists: ${res.status}`)
    return res.json()
}

export const searchTitles = async (query: string, signal?: AbortSignal): Promise<TitleSearchResult[]> => {
    const res = await fetch(`/api/watch/search?q=${encodeURIComponent(query)}`, { signal })
    if (!res.ok) throw await apiError(res, "Couldn't search right now")
    return res.json()
}

export const fetchTitle = async (slug: string): Promise<MediaTitle> => {
    const res = await fetch(`/api/watch/titles/${encodeURIComponent(slug)}`)
    if (res.status === 404) throw new NotFoundError('Title not found')
    if (!res.ok) throw await apiError(res, "Couldn't load that title")
    return res.json()
}

/** Streaming services' logos: TMDB image paths, by service name. */
export const fetchProviderLogos = async (): Promise<Record<string, string>> => {
    const res = await fetch('/api/watch/providers')
    if (!res.ok) throw new Error(`Failed to fetch service logos: ${res.status}`)
    return res.json()
}

/** Missing scores and new episodes for the lists; the titles that changed. */
export const refreshWatchTitles = async (): Promise<WatchData['titles']> => {
    const res = await fetch('/api/watch/refresh', { method: 'POST' })
    if (!res.ok) throw new Error(`Failed to refresh titles: ${res.status}`)
    return res.json()
}

export const saveTitle = async (
    listId: string,
    title: Pick<TitleSearchResult, 'mediaType' | 'tmdbId'>,
    state: WatchState
): Promise<{ entry: WatchEntry; title: MediaTitle }> => {
    const res = await fetch('/api/watch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listId, mediaType: title.mediaType, tmdbId: title.tmdbId, state }),
    })
    if (!res.ok) throw await apiError(res, "Couldn't save that title")
    return res.json()
}

export const updateWatchItem = async (id: string, state: WatchState, onlyHere = false): Promise<void> => {
    const res = await fetch(`/api/watch/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...state, onlyHere }),
    })
    if (!res.ok) throw await apiError(res, "Couldn't save that change")
}

export const rateTitle = async (
    title: Pick<TitleSearchResult, 'mediaType' | 'tmdbId'>,
    rating: WatchRating | null
): Promise<void> => {
    const res = await fetch('/api/watch/ratings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mediaType: title.mediaType, tmdbId: title.tmdbId, rating }),
    })
    if (!res.ok) throw await apiError(res, "Couldn't save that rating")
}

export const pinWatchList = async (listId: string | null): Promise<void> => {
    const res = await fetch('/api/watch/pin', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listId }),
    })
    if (!res.ok) throw await apiError(res, "Couldn't pin that list")
}

export const createWatchList = async (input: ListInput): Promise<{ id: string }> => {
    const res = await fetch('/api/watch/lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
    })
    if (!res.ok) throw await apiError(res, 'Failed to create list')
    return res.json()
}

export const updateWatchList = async (id: string, input: ListInput, expectedUpdatedAt: string): Promise<void> => {
    const res = await fetch(`/api/watch/lists/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, expectedUpdatedAt }),
    })
    if (res.status === 409) throw new ConflictError('This list was changed by someone else.')
    if (!res.ok) throw await apiError(res, 'Failed to update list')
}

export const deleteWatchList = async (id: string): Promise<void> => {
    const res = await fetch(`/api/watch/lists/${id}`, { method: 'DELETE' })
    if (!res.ok) throw await apiError(res, 'Failed to delete list')
}

export const deleteWatchItem = async (id: string): Promise<void> => {
    const res = await fetch(`/api/watch/${id}`, { method: 'DELETE' })
    if (!res.ok) throw await apiError(res, "Couldn't remove that title")
}
