'use client'

import {
    Box,
    ButtonBase,
    FormControl,
    InputAdornment,
    InputBase,
    Menu,
    MenuItem,
    Select,
    TextField,
    Typography,
} from '@mui/material'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import dayjs from 'dayjs'

import { fetchExpenseCategories } from 'utils/api'
import { queryKeys, staleTimes } from '@/lib/query-keys'

import { colors, pressIconSx, pressTextSx } from '@/lib/colors'
import { expenseShares, leftoverModeOf, type CustomLeftover } from '@/lib/expense-shares'
import { findPossibleDuplicates } from '@/lib/expense-duplicates'
import { derivePlaceCity } from '@/lib/place-display'
import type { PlaceDetails } from '@/lib/types'
import {
    adornedErrorFieldSx,
    adornedFieldSx,
    errorFieldSx,
    errorLabelSx,
    fieldShadow,
    fieldSx,
    labelSx,
    prefilledFieldSx,
    selectMenuProps,
} from '@/lib/form-styles'
import { IconCash, IconCheck, IconChevronDown, IconCopy, IconGift, IconX, type Icon } from '@tabler/icons-react'
import { CategoryPicker } from 'components/category-picker'
import { ConfirmDeleteDialog } from 'components/confirm-delete-dialog'
import { CustomSplitFooter } from 'components/custom-split-footer'
import { FormDateField } from 'components/form-date-field'
import { FormPage } from 'components/form-page'
import PlaceAutocomplete from 'components/place-autocomplete'
import { showToast } from 'components/toast-store'
import { TaxRefundCompanyField } from 'components/tax-refund-company-field'
import { useTripData } from 'providers/trip-data-provider'
import { addExpense, ConflictError, updateExpense } from 'utils/api'
import { FormattedMoney, formatCurrencyLabel, getCurrencyMeta } from 'utils/currency'
import { InitialsIcon } from 'utils/icons'
import { NIGHT_CUTOFF_HOUR } from 'utils/time'

import type { Expense } from '@/lib/types'

// Legacy trips that still use the manual Location dropdown.
// All other trips auto-derive location from Google Places.
// Ids are BIGINT strings at runtime — compare as strings
const LEGACY_TRIP_IDS = new Set(['1', '2', '3', '4'])

// Google Places type → app category name mapping.
// First match wins, so order matters (more specific types first).
const GOOGLE_TYPE_TO_CATEGORY: Record<string, string> = {
    // Food & drink
    restaurant: 'Food', cafe: 'Food', bakery: 'Food', bar: 'Food',
    meal_delivery: 'Food', meal_takeaway: 'Food', food: 'Food',
    coffee_shop: 'Food', ice_cream_shop: 'Food', pizza_restaurant: 'Food',
    seafood_restaurant: 'Food', steak_house: 'Food', sushi_restaurant: 'Food',
    ramen_restaurant: 'Food', sandwich_shop: 'Food', breakfast_restaurant: 'Food',
    brunch_restaurant: 'Food', fast_food_restaurant: 'Food',
    // Lodging
    lodging: 'Lodging', hotel: 'Lodging', motel: 'Lodging',
    resort_hotel: 'Lodging', guest_house: 'Lodging', hostel: 'Lodging',
    bed_and_breakfast: 'Lodging', campground: 'Lodging',
    // Transit
    transit_station: 'Transit', train_station: 'Transit',
    bus_station: 'Transit', subway_station: 'Transit', airport: 'Transit',
    light_rail_station: 'Transit', taxi_stand: 'Transit',
    car_rental: 'Transit', bus_stop: 'Transit',
    // Attraction
    tourist_attraction: 'Attraction', museum: 'Attraction',
    art_gallery: 'Attraction', amusement_park: 'Attraction',
    zoo: 'Attraction', aquarium: 'Attraction', park: 'Attraction',
    national_park: 'Attraction', historical_landmark: 'Attraction',
    performing_arts_theater: 'Attraction', stadium: 'Attraction',
    // Shopping
    store: 'Shopping', shopping_mall: 'Shopping',
    clothing_store: 'Shopping', electronics_store: 'Shopping',
    convenience_store: 'Shopping', supermarket: 'Shopping',
    department_store: 'Shopping', book_store: 'Shopping',
    gift_shop: 'Shopping', grocery_store: 'Shopping', market: 'Shopping',
}

// Substring patterns for fuzzy category matching when exact type lookup misses.
// Checked in order — first match wins.
const CATEGORY_PATTERNS: [string, string][] = [
    ['restaurant', 'Food'], ['cafe', 'Food'], ['bakery', 'Food'],
    ['bar', 'Food'], ['food', 'Food'], ['coffee', 'Food'],
    ['grill', 'Food'], ['diner', 'Food'], ['eatery', 'Food'],
    ['pub', 'Food'], ['bistro', 'Food'], ['tavern', 'Food'],
    ['hotel', 'Lodging'], ['hostel', 'Lodging'], ['motel', 'Lodging'],
    ['lodge', 'Lodging'], ['resort', 'Lodging'], ['inn', 'Lodging'],
    ['station', 'Transit'], ['airport', 'Transit'], ['terminal', 'Transit'],
    ['rental', 'Transit'], ['ferry', 'Transit'],
    ['museum', 'Attraction'], ['park', 'Attraction'], ['theater', 'Attraction'],
    ['theatre', 'Attraction'], ['gallery', 'Attraction'], ['zoo', 'Attraction'],
    ['store', 'Shopping'], ['shop', 'Shopping'], ['mall', 'Shopping'],
    ['market', 'Shopping'], ['supermarket', 'Shopping'],
]

const inferCategoryFromPlace = (types: string[], primaryType: string | null): string | null => {
    // 1. Exact match on primaryType
    if (primaryType && GOOGLE_TYPE_TO_CATEGORY[primaryType]) {
        return GOOGLE_TYPE_TO_CATEGORY[primaryType]
    }
    // 2. Exact match on any type
    for (const t of types) {
        if (GOOGLE_TYPE_TO_CATEGORY[t]) return GOOGLE_TYPE_TO_CATEGORY[t]
    }
    // 3. Substring match on primaryType + types
    const allTypes = primaryType ? [primaryType, ...types] : types
    for (const t of allTypes) {
        for (const [pattern, category] of CATEGORY_PATTERNS) {
            if (t.includes(pattern)) return category
        }
    }
    return null
}

type Category = { id: number; name: string; slug: string | null }

// Local date (not UTC) to avoid timezone shift around midnight
const isoDaysAgo = (days: number) =>
    dayjs().subtract(days, 'day').format('YYYY-MM-DD')

// Late-night guard: an expense logged between midnight and 6am is usually from
// the previous evening, so a NEW expense defaults to yesterday. A "Use today?"
// link in the date header explains the backdate and undoes it in one tap.
const defaultNewExpenseDate = () =>
    isoDaysAgo(dayjs().hour() < NIGHT_CUTOFF_HOUR ? 1 : 0)

// Map a stored expense's place back to the PlaceDetails shape the autocomplete
// uses. Carries every cached field through, so re-saving an unchanged place
// writes back what we already knew instead of a thinner version of it.
const toPlaceDetails = (expense: Expense | undefined): PlaceDetails | null =>
    expense?.place
        ? {
              placeId: expense.place.googlePlaceId,
              name: expense.place.name,
              address: expense.place.address ?? '',
              lat: expense.place.lat ?? 0,
              lng: expense.place.lng ?? 0,
              addressComponents: expense.place.addressComponents ?? [],
              types: expense.place.types ?? [],
              primaryType: expense.place.primaryType ?? null,
              priceLevel: expense.place.priceLevel ?? null,
              priceRange: expense.place.priceRange ?? null,
              rating: expense.place.rating ?? null,
              userRatingCount: expense.place.userRatingCount ?? null,
              website: expense.place.website ?? null,
              hoursJson: expense.place.hoursJson ?? null,
              photoRefs: expense.place.photoRefs ?? null,
          }
        : null

// Required inputs the submit check can flag, in on-screen order
type InvalidField = 'name' | 'cost' | 'localReceived' | 'exchangeFee' | 'taxCompany' | 'ownAmounts'

/** Custom split own amounts as the inputs hold them: id → typed text. */
const ownInputsFrom = (expense?: Expense): Record<string, string> =>
    Object.fromEntries(
        (expense?.ownAmounts ?? [])
            .filter((o) => Number.isFinite(o.amount) && o.amount > 0)
            .map((o) => [String(o.id), o.amount.toFixed(2)])
    )

/** Money typing: digits and one decimal point, at most 2 decimals. */
const sanitizeMoney = (raw: string): string => {
    const cleaned = raw.replace(/[^\d.]/g, '')
    const [whole, ...rest] = cleaned.split('.')
    return rest.length === 0 ? whole : `${whole}.${rest.join('').slice(0, 2)}`
}

type Props = {
    mode: 'add' | 'edit'
    expense?: Expense
    onCancel: () => void
    onSuccess: () => void
}

export default function ExpenseForm({
    mode,
    expense,
    onCancel,
    onSuccess,
}: Props) {
    const { trip, expenses } = useTripData()

    // People are tracked by user id (as a string — BIGINT ids arrive as
    // strings), never by first name: two people can share one. Names are
    // only for display.
    const people = trip.participants.map((p) => String(p.id))
    const currentUserKey = people.includes(String(trip.currentUserId))
        ? String(trip.currentUserId)
        : ''

    const queryClient = useQueryClient()

    const { data: categories = [], isPending: categoriesPending } = useQuery<Category[]>({
        queryKey: queryKeys.expenseCategories.list(),
        queryFn: fetchExpenseCategories,
        staleTime: staleTimes.medium,
    })

    const { data: tripLocationItems = [] } = useQuery<{ id: number; name: string }[]>({
        queryKey: queryKeys.trips.locations(trip.id),
        queryFn: async () => {
            const res = await fetch(`/api/trips/${trip.id}/locations`)
            if (!res.ok) throw new Error('Failed to fetch locations')
            return res.json()
        },
    })
    const tripLocations = useMemo(
        () => tripLocationItems.map((l) => l.name),
        [tripLocationItems]
    )

    const isEdit = mode === 'edit'

    const [name, setName] = useState(expense?.name ?? '')
    const [date, setDate] = useState(expense?.date ?? defaultNewExpenseDate())
    // True while the late-night default is in effect; any manual pick clears it.
    const [nightGuardActive, setNightGuardActive] = useState(
        () => !expense && dayjs().hour() < NIGHT_CUTOFF_HOUR
    )
    const [cost, setCost] = useState(expense?.costOriginal.toFixed(2) ?? '')
    const [currency, setCurrency] = useState<string>(expense?.currency ?? 'USD')
    const [categoryId, setCategoryId] = useState<number | ''>(
        expense?.categoryId ?? ''
    )
    const [paidBy, setPaidBy] = useState(
        expense ? String(expense.paidBy.id) : currentUserKey
    )
    // New expenses default to just the payer — most entries are personal, so
    // the user taps in whoever shared it instead of tapping everyone else out
    const soloSplit = (payer: string) =>
        payer && people.length > 1 ? [payer] : ['Everyone']
    const [splitBetween, setSplitBetween] = useState<string[]>(
        expense
            ? expense.isEveryone
                ? ['Everyone']
                : expense.splitBetween.map((u) => String(u.id))
            : soloSplit(currentUserKey)
    )
    // Until the user edits the split on a new expense, it tracks the payer
    const [splitTouched, setSplitTouched] = useState(false)
    const changePaidBy = (next: string) => {
        if (!isEdit && !splitTouched) setSplitBetween(soloSplit(next))
        setPaidBy(next)
    }
    const [location, setLocation] = useState(expense?.locationName ?? '')
    const [notes, setNotes] = useState(expense?.notes ?? '')
    const [localCurrencyReceived, setLocalCurrencyReceived] = useState(
        expense?.localCurrencyReceived?.toFixed(2) ?? ''
    )
    // Refunded ATM fee inside the amount charged (exchanges only, 00048).
    // null = untouched on a new exchange ⇒ shows the suggested fee (the
    // payer's last one in this currency); an edit starts from the saved fee.
    const [exchangeFee, setExchangeFee] = useState<string | null>(
        expense ? (expense.exchangeFeeLocal?.toString() ?? '') : null
    )
    // Tax free (00049): company set ⇒ tax free; refund is USD only
    const [taxRefundCompany, setTaxRefundCompany] = useState(
        expense?.taxRefundCompany ?? ''
    )
    const [taxRefund, setTaxRefund] = useState(
        Number.isFinite(expense?.taxRefundUsd)
            ? (expense!.taxRefundUsd as number).toFixed(2)
            : ''
    )
    const [coveredParticipants, setCoveredParticipants] = useState<string[]>(
        expense?.coveredParticipants.map((u) => String(u.id)) ?? []
    )
    // Who chips in for the treated shares; empty ⇒ the payer (00047)
    const [coveringParticipants, setCoveringParticipants] = useState<string[]>(
        expense?.coveringParticipants?.map((u) => String(u.id)) ?? []
    )
    // Custom split (00050/00051): the amount typed into someone's Pays cell
    // (text, as typed). USD-only for now.
    const [ownInputs, setOwnInputs] = useState<Record<string, string>>(() =>
        ownInputsFrom(expense)
    )
    // Who takes what the amounts don't cover: the people left blank (new
    // splits) or everyone on top of their amounts (00050 splits read so)
    const [leftoverTo, setLeftoverTo] = useState<CustomLeftover>(() =>
        expense && (expense.ownAmounts?.length ?? 0) > 0 ? leftoverModeOf(expense) : 'rest'
    )
    // The Pays input being typed in — it can offer "Fill" with what's left
    const [focusedOwn, setFocusedOwn] = useState<string | null>(null)
    // A non-USD currency picked while custom amounts are set: confirm first
    const [pendingCurrency, setPendingCurrency] = useState<string | null>(null)
    const [googlePlace, setGooglePlace] = useState<PlaceDetails | null>(() =>
        toPlaceDetails(expense)
    )
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState('')
    // Required fields that failed the last submit — outlined red until edited
    const [fieldErrors, setFieldErrors] = useState<
        Partial<Record<InvalidField, boolean>>
    >({})
    const nameInputRef = useRef<HTMLInputElement>(null)
    const costInputRef = useRef<HTMLInputElement>(null)
    const localReceivedInputRef = useRef<HTMLInputElement>(null)
    const exchangeFeeInputRef = useRef<HTMLInputElement>(null)
    const taxCompanyInputRef = useRef<HTMLInputElement>(null)
    const ownFirstInputRef = useRef<HTMLInputElement>(null)
    const [currencyMenuAnchor, setCurrencyMenuAnchor] =
        useState<HTMLElement | null>(null)

    const clearFieldError = (field: InvalidField) => {
        if (!fieldErrors[field]) return
        setFieldErrors((prev) => ({ ...prev, [field]: false }))
        setError('')
    }
    // Track which fields were auto-filled from Google Place (blue highlight until edited)
    const [prefilled, setPrefilled] = useState<{ name: boolean; category: boolean }>({ name: false, category: false })

    const isLegacyTrip = LEGACY_TRIP_IDS.has(String(trip.id))

    // Handle Google Place selection — auto-derive location, pre-fill name + category
    const handlePlaceChange = async (place: PlaceDetails | null) => {
        setGooglePlace(place)

        if (place) {
            const newPrefill = { name: false, category: false }

            // Pre-fill expense name if empty
            if (!name.trim()) {
                setName(place.name)
                newPrefill.name = true
            }

            // Pre-fill category if not set
            if (categoryId === '') {
                const inferred = inferCategoryFromPlace(place.types, place.primaryType)
                if (inferred) {
                    const match = categories.find(
                        (c) => c.name.toLowerCase() === inferred.toLowerCase()
                    )
                    if (match) {
                        setCategoryId(match.id)
                        newPrefill.category = true
                    }
                }
            }

            setPrefilled(newPrefill)

            // Auto-derive location for non-legacy trips. Locations stay
            // city-level ("Tokyo"), not neighborhood-level, so filters don't
            // fragment into wards — the ward only shows as display text.
            if (!isLegacyTrip) {
                const city = derivePlaceCity(place.addressComponents)
                if (city) {
                    const existingLoc = tripLocations.find(
                        (l) => l.toLowerCase() === city.toLowerCase()
                    )
                    if (existingLoc) {
                        setLocation(existingLoc)
                    } else {
                        try {
                            await fetch(`/api/trips/${trip.id}/locations`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ name: city }),
                            })
                            queryClient.invalidateQueries({
                                queryKey: queryKeys.trips.locations(trip.id),
                            })
                            setLocation(city)
                        } catch {
                            setLocation(city)
                        }
                    }
                }
            }
        } else {
            // Clear fields that were auto-filled from the place
            if (prefilled.name) setName('')
            if (prefilled.category) setCategoryId('')
            setPrefilled({ name: false, category: false })
            if (!isLegacyTrip) {
                setLocation('')
            }
        }
    }

    // Count category usage from trip expenses to rank options
    const categoryUsage = useMemo(() => {
        const counts = new Map<number, number>()
        for (const e of expenses) {
            if (e.categoryId != null) {
                counts.set(e.categoryId, (counts.get(e.categoryId) ?? 0) + 1)
            }
        }
        return counts
    }, [expenses])

    // Sort categories by usage desc, alphabetical for ties, "Other" last
    const sortedCategories = useMemo(() => {
        if (categories.length === 0) return []
        const withCount = categories.map((c) => ({
            ...c,
            count: categoryUsage.get(c.id) ?? 0,
        }))
        withCount.sort((a, b) => {
            const aOther = a.name.toLowerCase() === 'other'
            const bOther = b.name.toLowerCase() === 'other'
            if (aOther && !bOther) return 1
            if (!aOther && bOther) return -1
            if (b.count !== a.count) return b.count - a.count
            return a.name.localeCompare(b.name)
        })
        return withCount
    }, [categories, categoryUsage])

    // Repopulate when the expense refreshes under us (e.g. after an OCC
    // conflict invalidates the expenses query) so the form shows the latest
    // saved values — mirrors the old drawer behavior.
    useEffect(() => {
        if (mode === 'edit' && expense) {
            setName(expense.name)
            setDate(expense.date)
            setCost(expense.costOriginal.toFixed(2))
            setCurrency(expense.currency)
            setCategoryId(expense.categoryId ?? '')
            setPaidBy(String(expense.paidBy.id))
            if (expense.isEveryone) {
                setSplitBetween(['Everyone'])
            } else {
                setSplitBetween(expense.splitBetween.map((u) => String(u.id)))
            }
            setCoveredParticipants(
                expense.coveredParticipants.map((u) => String(u.id))
            )
            setCoveringParticipants(
                expense.coveringParticipants?.map((u) => String(u.id)) ?? []
            )
            setLeftoverTo((expense.ownAmounts?.length ?? 0) > 0 ? leftoverModeOf(expense) : 'rest')
            setOwnInputs(ownInputsFrom(expense))
            setLocation(expense.locationName ?? '')
            setGooglePlace(toPlaceDetails(expense))
            setNotes(expense.notes ?? '')
            setLocalCurrencyReceived(
                expense.localCurrencyReceived?.toFixed(2) ?? ''
            )
            setExchangeFee(expense.exchangeFeeLocal?.toString() ?? '')
            setTaxRefundCompany(expense.taxRefundCompany ?? '')
            setTaxRefund(
                Number.isFinite(expense.taxRefundUsd)
                    ? (expense.taxRefundUsd as number).toFixed(2)
                    : ''
            )
        }
    }, [mode, expense])

    // Trip currencies (USD always included). Falls back to legacy single
    // `currency` field for safety when API hasn't been redeployed yet.
    const availableCurrencies = useMemo(() => {
        const list = trip.currencies && trip.currencies.length > 0
            ? trip.currencies
            : [trip.currency ?? 'USD']
        const set = new Set(list)
        set.add('USD')
        // USD first, then alphabetical
        return ['USD', ...Array.from(set).filter((c) => c !== 'USD').sort()]
    }, [trip.currencies, trip.currency])

    // Foreign currencies on this trip (used when Currency Exchange is selected
    // — that category's local currency must be one of these, never USD).
    const foreignCurrencies = useMemo(
        () => availableCurrencies.filter((c) => c !== 'USD'),
        [availableCurrencies]
    )

    const selectedCategory = categories.find((c) => c.id === categoryId)
    const isCurrencyExchange = selectedCategory?.slug === 'currency_exchange'
    const isEveryone = splitBetween.includes('Everyone')

    // ATM fees repeat (same bank, same ATM network), so a new exchange
    // suggests the payer's most recent fee in this currency
    const suggestedFee = useMemo(() => {
        if (!isCurrencyExchange) return ''
        let best: Expense | null = null
        for (const e of expenses) {
            if (e.categorySlug !== 'currency_exchange') continue
            if (String(e.paidBy.id) !== paidBy || e.currency !== currency) continue
            if (!(Number(e.exchangeFeeLocal) > 0)) continue
            if (!best || e.date > best.date || (e.date === best.date && Number(e.id) > Number(best.id))) best = e
        }
        return best ? String(best.exchangeFeeLocal) : ''
    }, [expenses, isCurrencyExchange, paidBy, currency])
    const feeValue = exchangeFee ?? suggestedFee

    // When currency exchange is selected, force the currency away from USD
    // (currency exchanges record "USD paid → local received", so the local
    // currency must be a foreign currency) and force split to paidBy.
    useEffect(() => {
        if (isCurrencyExchange) {
            setCurrency((cur) =>
                cur === 'USD' || !foreignCurrencies.includes(cur)
                    ? (foreignCurrencies[0] ?? cur)
                    : cur
            )
            if (paidBy) {
                setSplitBetween([paidBy])
            }
            setCoveredParticipants([])
            setCoveringParticipants([])
            // An exchange isn't split, so it has no custom amounts
            setOwnInputs({})
        }
    }, [isCurrencyExchange, paidBy, foreignCurrencies])

    // Leaving the split drops a person's own amount (back into shared)
    const clearOwn = (keep: (person: string) => boolean) =>
        setOwnInputs((prev) =>
            Object.fromEntries(Object.entries(prev).filter(([person]) => keep(person)))
        )

    // Remove payer from covered if they become the payer
    useEffect(() => {
        setCoveredParticipants((prev) => prev.filter((p) => p !== paidBy))
    }, [paidBy])

    const toggleRow = (person: string) => {
        setSplitTouched(true)
        const current = isEveryone ? people : splitBetween
        let next: string[]
        if (current.includes(person)) {
            // A split needs at least one person
            if (current.length === 1) return
            next = current.filter((p) => p !== person)
            // Remove from treated/covering if no longer in split
            setCoveredParticipants((prev) => prev.filter((p) => p !== person))
            setCoveringParticipants((prev) => prev.filter((p) => p !== person))
            clearOwn((p) => p !== person)
        } else {
            next = [...current, person]
        }
        setSplitBetween(next.length === people.length ? ['Everyone'] : next)
    }

    // Header toggle: on = everyone, off = collapse to just the payer
    const toggleEveryone = () => {
        setSplitTouched(true)
        if (isEveryone) {
            const keep = paidBy || people[0]
            setSplitBetween([keep])
            setCoveredParticipants([])
            setCoveringParticipants([])
            clearOwn((p) => p === keep)
        } else {
            setSplitBetween(['Everyone'])
        }
    }

    // Treating or covering someone implies they're on the expense: a tap on
    // an excluded row's toggle adds them to the split too
    const includeInSplit = (person: string) => {
        const current = isEveryone ? people : splitBetween
        if (current.includes(person)) return
        setSplitTouched(true)
        const next = [...current, person]
        setSplitBetween(next.length === people.length ? ['Everyone'] : next)
    }

    const toggleCovered = (person: string) => {
        includeInSplit(person)
        if (!coveredParticipants.includes(person)) {
            // Treated people can't also be covering
            setCoveringParticipants((prev) => prev.filter((p) => p !== person))
        }
        setCoveredParticipants((prev) =>
            prev.includes(person)
                ? prev.filter((p) => p !== person)
                : [...prev, person]
        )
    }

    // Participants eligible for covering: in the split, not the payer. No
    // manual useMemo — the React Compiler memoizes it (a manual one here made
    // it skip the whole component: "existing memoization could not be
    // preserved")
    const coverableSplit = isEveryone ? new Set(people) : new Set(splitBetween)
    const coverableParticipants = trip.participants.filter(
        (p) => String(p.id) !== paidBy && coverableSplit.has(String(p.id))
    )

    const allCovered =
        coverableParticipants.length > 0 &&
        coverableParticipants.every((p) =>
            coveredParticipants.includes(String(p.id))
        )

    const toggleTreatAll = () => {
        setCoveredParticipants(
            allCovered ? [] : coverableParticipants.map((p) => String(p.id))
        )
        if (!allCovered) setCoveringParticipants([])
    }

    // Who covers the treated shares — mirrors lib/expense-shares: the marked
    // people still in the split and not treated, else the payer (shown on
    // when they're in the split; otherwise they cover off-screen).
    const includedIds = isEveryone ? people : splitBetween
    const hasTreats = coveredParticipants.length > 0
    const payerInSplit = includedIds.includes(paidBy)
    const markedCovering = coveringParticipants.filter(
        (p) => includedIds.includes(p) && !coveredParticipants.includes(p)
    )
    const coveringIds =
        markedCovering.length > 0 ? markedCovering : payerInSplit ? [paidBy] : []

    const toggleCovering = (person: string) => {
        includeInSplit(person)
        const next = coveringIds.includes(person)
            ? coveringIds.filter((p) => p !== person)
            : [...coveringIds, person]
        // Someone has to cover — unchecking the last one would silently fall
        // back to the payer, so it's a no-op instead
        if (next.length === 0 && payerInSplit) return
        setCoveringParticipants(next)
    }

    // Custom split amounts (00050/00051): tap a Pays amount to set it. USD
    // only for now, never on an exchange. Typing any amount makes it custom.
    const customAvailable = currency === 'USD' && !isCurrencyExchange
    // Typed amounts that count: in the split and above zero
    const ownAmounts = customAvailable
        ? includedIds
              .map((id) => ({ id, amount: parseFloat(ownInputs[id] ?? '') }))
              .filter((o) => Number.isFinite(o.amount) && o.amount > 0)
        : []
    const customActive = ownAmounts.length > 0
    // People in the split without an amount — who take the rest ('rest')
    const blankIds = includedIds.filter((id) => !ownAmounts.some((o) => o.id === id))

    // Header summary: headcount + per-person share (shown once, not per row)
    const includedCount = isEveryone ? people.length : splitBetween.length
    const costNum = parseFloat(cost)
    const currencyMeta = getCurrencyMeta(currency)
    const splitSummary =
        `${includedCount} ${includedCount === 1 ? 'person' : 'people'}` +
        (customActive
            ? ' · custom'
            : !isNaN(costNum) && costNum > 0 && includedCount > 0
              ? ` · ${currencyMeta.symbol}${(costNum / includedCount).toFixed(currencyMeta.decimals)}${includedCount > 1 ? ' each' : ''}`
              : '')
    // In cents, so 0.1 + 0.2 never reads as over 0.30
    const ownTotalCents = ownAmounts.reduce((sum, o) => sum + Math.round(o.amount * 100), 0)
    const costCents = Math.round(costNum * 100)
    const ownOver = customActive && costNum > 0 && ownTotalCents > costCents
    // Leftover to the people left blank, but nobody is: they must add up
    const ownShort =
        customActive && costNum > 0 && leftoverTo === 'rest' && blankIds.length === 0 && ownTotalCents < costCents
    const ownInvalid = ownOver || ownShort
    // What "Fill" puts in a blank box when everyone shares the leftover:
    // everything not yet in someone's amount (with 'rest' the blanks already
    // take it, so there's nothing to fill)
    const fillAmount =
        customActive && leftoverTo === 'everyone' && costNum > 0 ? costCents - ownTotalCents : 0

    // "Pays" column: each person's share in the expense's currency, live
    const showPays = !isNaN(costNum) && costNum > 0 && !isCurrencyExchange
    const paysById = new Map(
        showPays
            ? expenseShares(
                  {
                      paidBy: { id: paidBy as unknown as number },
                      isEveryone: false,
                      splitBetween: includedIds.map((id) => ({ id: id as unknown as number })),
                      coveredParticipants: coveredParticipants.map((id) => ({ id: id as unknown as number })),
                      coveringParticipants: coveringIds.map((id) => ({ id: id as unknown as number })),
                      ownAmounts: ownAmounts.map((o) => ({ id: o.id as unknown as number, amount: o.amount })),
                      customLeftover: leftoverTo,
                      costOriginal: costNum,
                  },
                  costNum,
                  includedIds.length
              ).map((s) => [String(s.id), s.share])
            : []
    )
    const formatPays = (amount: number) =>
        `${currencyMeta.symbol}${amount.toFixed(currencyMeta.decimals)}`
    // Under each Pays amount: the difference from an even split, so a treat's
    // effect reads at a glance. Null when it rounds to zero (plain splits
    // look exactly as before).
    const evenShare = includedIds.length > 0 ? costNum / includedIds.length : 0
    const formatDiff = (amount: number): string | null => {
        const diff = amount - evenShare
        if (Number(Math.abs(diff).toFixed(currencyMeta.decimals)) === 0) return null
        return `${diff > 0 ? '+' : '−'}${formatPays(Math.abs(diff))}`
    }

    // Same amount + currency within a day of an existing expense — someone
    // may have logged this bill already. A hint only; never blocks saving.
    const possibleDuplicates = useMemo(
        () =>
            isCurrencyExchange
                ? []
                : findPossibleDuplicates(expenses, {
                      cost: parseFloat(cost),
                      currency,
                      date,
                      excludeId: expense?.id,
                  }),
        [expenses, cost, currency, date, expense?.id, isCurrencyExchange]
    )

    // Currency lives in the cost field's symbol (tap to switch) — most
    // expenses are card charges in USD, so a full picker is wasted space.
    // Currency Exchange keeps its explicit "To currency" picker instead.
    const canPickCurrency =
        !isCurrencyExchange && availableCurrencies.length > 1
    // Tax free doesn't apply to buying currency
    const hasTaxRefundFields = !isCurrencyExchange

    const handleSubmit = async () => {
        const costNum = parseFloat(cost)
        const localReceivedNum = localCurrencyReceived
            ? parseFloat(localCurrencyReceived)
            : undefined
        const feeNum = feeValue ? parseFloat(feeValue) : null
        const taxCompany = hasTaxRefundFields ? taxRefundCompany.trim() : ''
        const taxRefundNum = taxRefund ? parseFloat(taxRefund) : 0

        // Flag every bad required field, then jump to the first one. Focus
        // runs synchronously inside the Add tap, so iOS raises the keyboard.
        const invalid: Record<InvalidField, boolean> = {
            name: !name.trim(),
            cost: !(costNum > 0),
            localReceived: isCurrencyExchange && !(localReceivedNum! > 0),
            exchangeFee:
                isCurrencyExchange &&
                feeNum !== null &&
                !(feeNum >= 0 && (!(localReceivedNum! > 0) || feeNum < localReceivedNum!)),
            // A refund needs a company to file it under
            taxCompany: hasTaxRefundFields && taxRefundNum > 0 && !taxCompany,
            // Amounts can't go over the cost, and must add up to it when
            // nobody's left blank to take the rest
            ownAmounts: ownInvalid,
        }
        const messages: Record<InvalidField, string> = {
            name: 'Add a name for this expense.',
            cost: cost ? 'Enter a valid cost.' : 'Enter the cost.',
            localReceived: 'Enter the local currency amount charged.',
            exchangeFee: 'The ATM fee must be less than the amount charged.',
            taxCompany: 'Pick the tax-free company for this refund.',
            ownAmounts: ownOver
                ? 'The amounts add up to more than the cost. Lower one, or fix the cost.'
                : 'The amounts don’t add up to the cost. Leave someone blank to take the rest, or fix one.',
        }
        const refs: Record<InvalidField, RefObject<HTMLInputElement | null>> = {
            name: nameInputRef,
            cost: costInputRef,
            localReceived: localReceivedInputRef,
            exchangeFee: exchangeFeeInputRef,
            taxCompany: taxCompanyInputRef,
            ownAmounts: ownFirstInputRef,
        }
        const firstInvalid = (Object.keys(invalid) as InvalidField[]).find(
            (f) => invalid[f]
        )
        setFieldErrors(invalid)
        if (firstInvalid) {
            setError(messages[firstInvalid])
            const input = refs[firstInvalid].current
            input?.focus({ preventScroll: true })
            input?.scrollIntoView({ behavior: 'smooth', block: 'center' })
            return
        }
        // Always set in practice (date defaults, payer defaults to you)
        if (!date || !paidBy) {
            setError('Please fill in all required fields.')
            return
        }

        setSubmitting(true)
        setError('')

        const payload = {
            name: name.trim(),
            date,
            cost: costNum,
            currency,
            category_id: categoryId || undefined,
            // Ids, resolved against this trip's participants server-side
            paid_by_id: paidBy,
            split_everyone: isEveryone || undefined,
            split_between_ids: isEveryone ? undefined : splitBetween,
            covered_participant_ids:
                coveredParticipants.length > 0
                    ? coveredParticipants
                    : undefined,
            covering_participant_ids: hasTreats ? coveringIds : undefined,
            // Custom split: own items per person; null clears them (an even
            // split) — never undefined, which the PUT reads as "keep"
            own_amounts: customActive ? ownAmounts : null,
            custom_leftover: customActive ? leftoverTo : null,
            // Cleared fields go as null/'' (not undefined) — the PUT only
            // writes fields present in the body, so undefined would keep the
            // old value and an edit could never clear them
            location: location || null,
            notes: notes.trim(),
            local_currency_received: isCurrencyExchange ? localReceivedNum : null,
            exchange_fee_local: isCurrencyExchange && feeNum ? feeNum : null,
            // Null (not undefined) clears them on edit — see above
            tax_refund_company: taxCompany || null,
            tax_refund_usd: taxCompany && taxRefundNum > 0 ? taxRefundNum : null,
            google_place_id: googlePlace?.placeId ?? null,
            google_place_name: googlePlace?.name || undefined,
            google_place_address: googlePlace?.address || undefined,
            google_place_lat: googlePlace?.lat || undefined,
            google_place_lng: googlePlace?.lng || undefined,
            google_place_price_level: googlePlace?.priceLevel ?? undefined,
            google_place_price_range: googlePlace?.priceRange ?? undefined,
            google_place_rating: googlePlace?.rating ?? undefined,
            google_place_user_rating_count: googlePlace?.userRatingCount ?? undefined,
            google_place_primary_type: googlePlace?.primaryType ?? undefined,
            google_place_types: googlePlace?.types ?? undefined,
            google_place_website: googlePlace?.website ?? undefined,
            google_place_hours_json: googlePlace?.hoursJson ?? undefined,
            google_place_photo_refs: googlePlace?.photoRefs ?? undefined,
            // Raw components — the area display ("Shibuya, Tokyo") is derived
            // from these at render time, not baked in here.
            google_place_address_components: googlePlace?.addressComponents ?? undefined,
        }

        try {
            const saved =
                mode === 'edit' && expense
                    ? await updateExpense(trip.id, expense.id, {
                          ...payload,
                          expectedUpdatedAt: expense.updatedAt,
                      })
                    : await addExpense(trip.id, payload)
            // Seed the cached list with the saved row before navigating, so the
            // list/detail shows it immediately instead of stale data that pops
            // in when the background refetch lands
            if (saved) {
                queryClient.setQueryData<Expense[]>(
                    queryKeys.trips.expenses(trip.id),
                    (old) =>
                        old &&
                        (old.some((e) => String(e.id) === String(saved.id))
                            ? old.map((e) =>
                                  String(e.id) === String(saved.id) ? saved : e
                              )
                            : [...old, saved])
                )
            }
            // A new company should be in the dropdown next time
            if (taxCompany) {
                queryClient.invalidateQueries({
                    queryKey: queryKeys.taxRefundCompanies.list(),
                })
            }
            onSuccess()
        } catch (err) {
            if (err instanceof ConflictError) {
                queryClient.invalidateQueries({
                    queryKey: queryKeys.trips.expenses(trip.id),
                })
                setError('This expense was changed by someone else. The form has been refreshed — please review and try again.')
                setSubmitting(false)
                return
            }
            setError(
                err instanceof Error
                    ? err.message
                    : mode === 'edit'
                      ? 'Failed to update expense'
                      : 'Failed to add expense'
            )
            setSubmitting(false)
        }
        // No reset on success: the page is navigating away, and re-enabling
        // the button in the meantime lets a second tap save a duplicate.
    }

    // Any manual pick clears the late-night default.
    const pickDate = (value: string) => {
        setNightGuardActive(false)
        setDate(value)
    }

    // Include-checkbox for the split rows
    const includeCheckbox = (on: boolean) => (
        <Box
            sx={{
                width: 18,
                height: 18,
                flexShrink: 0,
                border: `1px solid ${colors.primaryBlack}`,
                borderRadius: '4px',
                backgroundColor: on
                    ? colors.primaryYellow
                    : colors.primaryWhite,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
            }}>
            {on && <IconCheck size={13} color={colors.primaryBlack} />}
        </Box>
    )

    // Treat / Cover toggles: a round icon button per column. State is fill
    // only, and every column is always laid out, so nothing ever moves under
    // a finger mid-tap; the column header names the icon. Disabled = dimmed
    // and inert (the tap is swallowed so it can't toggle the row either).
    const iconToggle = (
        on: boolean,
        Glyph: Icon,
        label: string,
        onToggle: () => void,
        disabled = false
    ) => (
        <Box
            component="button"
            type="button"
            aria-pressed={on}
            aria-label={label}
            aria-disabled={disabled || undefined}
            onClick={(e: { stopPropagation: () => void }) => {
                e.stopPropagation()
                if (!disabled) onToggle()
            }}
            sx={{
                opacity: disabled ? 0.35 : 1,
                width: 34,
                height: 34,
                padding: 0,
                flexShrink: 0,
                borderRadius: '50%',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: `1px solid ${on ? colors.primaryBlack : `${colors.primaryBlack}40`}`,
                backgroundColor: on ? colors.primaryYellow : colors.primaryWhite,
                boxShadow: on ? `1px 1px 0px ${colors.primaryBlack}` : 'none',
                ...(disabled ? { cursor: 'default' } : pressIconSx),
            }}>
            <Glyph
                size={17}
                stroke={2}
                color={on ? colors.primaryBlack : `${colors.primaryBlack}66`}
            />
        </Box>
    )

    // One style for every label in the split header row (Everyone + columns)
    const legendTextSx = {
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: '0.04em',
        textTransform: 'uppercase',
        color: colors.primaryBlack,
        lineHeight: 1,
    } as const
    const splitCellsSx = {
        marginLeft: 'auto',
        display: 'flex',
        alignItems: 'center',
        flexShrink: 0,
    } as const
    // Treat / Cover / Pays: contents centered, so the header labels and the
    // row contents share one axis per column. Where amounts can be typed
    // (USD) Pays is an input, so it's wider and Treat / Cover tighten to
    // just fit their 34px buttons
    const splitColSx = {
        width: customAvailable ? 44 : 60,
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
    } as const
    const lastColSx = { ...splitColSx, width: customAvailable ? 84 : 60 } as const

    // The person whose amount a failed save focuses
    const firstIncludedId = trip.participants
        .map((p) => String(p.id))
        .find((id) => includedIds.includes(id))

    // An included person's Pays cell where amounts can be typed: an input
    // whose placeholder is what they pay now, so a tap + typing sets it.
    // Under it: what they really pay when that differs from the amount (a
    // treat they cover, or everyone sharing the leftover), "treated", the
    // even-split diff — or, while typing in a blank one, "Fill" with what's left
    const payCell = (id: string, firstName: string, pays: number, isCovered: boolean) => {
        const value = ownInputs[id] ?? ''
        const typed = parseFloat(value) > 0
        const focused = focusedOwn === id
        const showFill = focused && !typed && fillAmount > 0
        const payKnown = showPays && !ownInvalid
        // Keep the input focused through the tap (no blur → no keyboard flicker)
        const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault()
        let note: string | null = null
        if (isCovered) note = 'treated'
        else if (typed && payKnown && Math.abs(pays - parseFloat(value)) >= 0.005) note = `pays ${formatPays(pays)}`
        else if (!typed && !customActive && payKnown) note = formatDiff(pays)
        return (
            <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                <InputBase
                    inputRef={id === firstIncludedId ? ownFirstInputRef : undefined}
                    value={value}
                    placeholder={payKnown ? pays.toFixed(2) : '—'}
                    onClick={(e) => e.stopPropagation()}
                    onFocus={() => setFocusedOwn(id)}
                    onBlur={() => setFocusedOwn((f) => (f === id ? null : f))}
                    onChange={(e) => {
                        clearFieldError('ownAmounts')
                        setOwnInputs((prev) => ({ ...prev, [id]: sanitizeMoney(e.target.value) }))
                    }}
                    startAdornment={
                        <Box
                            component="span"
                            sx={{
                                fontSize: 13,
                                fontWeight: 700,
                                marginRight: '1px',
                                color: typed || !focused ? colors.primaryBlack : 'text.secondary',
                            }}>
                            $
                        </Box>
                    }
                    inputProps={{
                        inputMode: 'decimal',
                        enterKeyHint: 'done',
                        'aria-label': `${firstName} pays`,
                    }}
                    sx={{
                        width: 80,
                        height: 28,
                        paddingX: '6px',
                        // Typed: a filled box (custom). Untouched: reads as the
                        // amount, with a dashed underline saying it's tappable
                        backgroundColor: typed ? colors.primaryWhite : 'transparent',
                        border: `1px solid ${
                            typed
                                ? fieldErrors.ownAmounts
                                    ? colors.primaryRed
                                    : colors.primaryBlack
                                : 'transparent'
                        }`,
                        borderBottom: typed ? undefined : `1px dashed ${colors.primaryBlack}66`,
                        borderRadius: typed ? '4px' : 0,
                        boxShadow: typed ? `1px 1px 0px ${colors.primaryBlack}` : 'none',
                        '&.Mui-focused': {
                            backgroundColor: colors.primaryWhite,
                            border: `1px solid ${colors.primaryYellow}`,
                            borderRadius: '4px',
                            boxShadow: `2px 2px 0px ${colors.primaryYellow}`,
                        },
                        '& input': {
                            // 16px: smaller makes iOS zoom the page on focus
                            fontSize: 16,
                            fontWeight: 700,
                            textAlign: 'right',
                            padding: 0,
                            color: colors.primaryBlack,
                        },
                        // Untouched, the placeholder IS the amount; once
                        // focused it dims to say "type to set it"
                        '& input::placeholder': {
                            color: focused ? `${colors.primaryBlack}59` : colors.primaryBlack,
                            opacity: 1,
                        },
                    }}
                />
                {showFill ? (
                    <ButtonBase
                        onPointerDown={keepFocus}
                        onMouseDown={keepFocus}
                        onClick={(e) => {
                            e.stopPropagation()
                            setOwnInputs((prev) => ({ ...prev, [id]: (fillAmount / 100).toFixed(2) }))
                        }}
                        sx={{
                            ...pressIconSx,
                            height: 18,
                            paddingX: '7px',
                            borderRadius: '9px',
                            border: `1px solid ${colors.primaryBlack}`,
                            backgroundColor: colors.primaryYellow,
                            fontFamily: 'inherit',
                            fontSize: 10.5,
                            fontWeight: 700,
                            lineHeight: 1,
                            whiteSpace: 'nowrap',
                            color: colors.primaryBlack,
                        }}>
                        {`Fill ${formatPays(fillAmount / 100)}`}
                    </ButtonBase>
                ) : (
                    note && (
                        <Typography
                            sx={{
                                fontSize: 10,
                                fontWeight: 600,
                                lineHeight: 1,
                                whiteSpace: 'nowrap',
                                color: colors.primaryBrown,
                            }}>
                            {note}
                        </Typography>
                    )
                )}
            </Box>
        )
    }

    const columnLegend = (label: string, onTap?: () => void, last = false) => (
        <Box
            component={onTap ? 'button' : 'div'}
            type={onTap ? 'button' : undefined}
            aria-label={onTap ? label + ' everyone' : undefined}
            onClick={(e: { stopPropagation: () => void }) => {
                e.stopPropagation()
                onTap?.()
            }}
            sx={{
                ...(last ? lastColSx : splitColSx),
                height: 34,
                padding: 0,
                border: 'none',
                background: 'none',
                cursor: onTap ? 'pointer' : 'default',
                ...(onTap ? pressTextSx : {}),
            }}>
            <Typography sx={legendTextSx}>{label}</Typography>
        </Box>
    )

    return (
        <FormPage
            title={isEdit ? 'Edit Expense' : 'Add Expense'}
            error={error}
            onCancel={onCancel}
            onSubmit={handleSubmit}
            busy={submitting}
            submitLabel={
                submitting
                    ? isEdit
                        ? 'Saving...'
                        : 'Adding...'
                    : isEdit
                      ? 'Save'
                      : 'Add'
            }>
            {/* 1. Date — week strip: one tap for nearby dates, native
                calendar (via the header summary) for anything else */}
            <FormDateField
                value={date}
                onChange={pickDate}
                required
                headerExtra={
                    // Late-night guard: the form opened between midnight
                    // and 6am, so the date defaulted to yesterday — this
                    // link explains the backdate and flips to today in
                    // one tap. Blue = "the app filled this", same as
                    // place prefills.
                    nightGuardActive ? (
                        <Typography
                            onClick={() => pickDate(isoDaysAgo(0))}
                            role="button"
                            sx={{
                                fontSize: 13,
                                fontWeight: 600,
                                color: colors.primaryBlue,
                                textDecoration: 'underline',
                                lineHeight: 1,
                                cursor: 'pointer',
                                userSelect: 'none',
                            }}>
                            Use today?
                        </Typography>
                    ) : undefined
                }
            />

            {/* 2. Place (Google Places autocomplete) */}
            <Box>
                <Typography sx={labelSx}>Place</Typography>
                <PlaceAutocomplete
                    value={googlePlace}
                    onChange={handlePlaceChange}
                    fallbackRegionCode={trip.countries?.[0]}
                    // The place fills name + category, so cost is usually
                    // the only thing left to type — go straight to it
                    onPick={() => {
                        if (!cost) costInputRef.current?.focus()
                    }}
                />
            </Box>

            {/* 3. Expense name */}
            <Box>
                <Typography sx={fieldErrors.name ? errorLabelSx : labelSx}>
                    Expense name *
                </Typography>
                <TextField
                    placeholder="e.g. Lunch at cafe"
                    value={name}
                    onChange={(e) => {
                        setName(e.target.value)
                        clearFieldError('name')
                        if (prefilled.name) setPrefilled((p) => ({ ...p, name: false }))
                    }}
                    required
                    fullWidth
                    size="small"
                    inputRef={nameInputRef}
                    slotProps={{
                        htmlInput: { maxLength: 200 },
                        input: {
                            // Quick reset when the place's autofilled name
                            // isn't what you want — focuses for retyping
                            endAdornment: name ? (
                                <InputAdornment position="end">
                                    <ButtonBase
                                        aria-label="Clear expense name"
                                        // Keep focus (and the keyboard) in the field
                                        onMouseDown={(e) => e.preventDefault()}
                                        onClick={() => {
                                            setName('')
                                            if (prefilled.name)
                                                setPrefilled((p) => ({ ...p, name: false }))
                                            nameInputRef.current?.focus()
                                        }}
                                        sx={{
                                            ...pressIconSx,
                                            // Bigger tap target than the icon
                                            p: '6px',
                                            m: '-6px',
                                            borderRadius: '4px',
                                        }}>
                                        <IconX size={16} color={colors.primaryBlack} />
                                    </ButtonBase>
                                </InputAdornment>
                            ) : undefined,
                        },
                    }}
                    sx={
                        fieldErrors.name
                            ? errorFieldSx
                            : prefilled.name
                              ? prefilledFieldSx
                              : fieldSx
                    }
                />
            </Box>

            {/* 4. Cost (currency in its symbol) + Paid by. Currency
                Exchange adds an explicit "To currency" picker. */}
            <Box>
                <Box sx={{ display: 'flex', gap: 1 }}>
                    <Box sx={{ flex: 1 }}>
                        <Typography
                            sx={fieldErrors.cost ? errorLabelSx : labelSx}>
                            {isCurrencyExchange ? 'USD paid *' : 'Cost *'}
                        </Typography>
                        <TextField
                            value={cost}
                            inputRef={costInputRef}
                            onChange={(e) => {
                                const v = e.target.value
                                if (v === '' || /^\d*\.?\d*$/.test(v)) {
                                    setCost(v)
                                    clearFieldError('cost')
                                }
                            }}
                            onBlur={() => {
                                const n = parseFloat(cost)
                                if (!isNaN(n))
                                    setCost(
                                        n.toFixed(
                                            isCurrencyExchange
                                                ? 2
                                                : getCurrencyMeta(currency)
                                                      .decimals
                                        )
                                    )
                            }}
                            required
                            fullWidth
                            size="small"
                            slotProps={{
                                htmlInput: {
                                    inputMode: 'decimal',
                                },
                                input: {
                                    startAdornment: canPickCurrency ? (
                                        // Tap the symbol to switch currency.
                                        // Stretches to the field's full
                                        // height (negative margins eat the
                                        // root padding) for a real tap target;
                                        // mousedown is swallowed so it doesn't
                                        // focus the input and raise the keyboard.
                                        <ButtonBase
                                            aria-label={`Currency: ${currency}. Change`}
                                            onMouseDown={(e) =>
                                                e.preventDefault()
                                            }
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                setCurrencyMenuAnchor(
                                                    e.currentTarget
                                                )
                                            }}
                                            sx={{
                                                ...pressTextSx,
                                                alignSelf: 'stretch',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '2px',
                                                flexShrink: 0,
                                                margin: '-8.5px 0 -8.5px -14px',
                                                paddingLeft: '14px',
                                                paddingRight: '8px',
                                                borderRight: `1px solid ${colors.primaryBlack}22`,
                                                fontSize: 'inherit',
                                                fontWeight: 600,
                                                color: colors.primaryBlack,
                                            }}>
                                            {currencyMeta.symbol}
                                            <IconChevronDown size={12} />
                                        </ButtonBase>
                                    ) : (
                                        <Box
                                            component="span"
                                            sx={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                color: 'text.secondary',
                                                flexShrink: 0,
                                                userSelect: 'none',
                                            }}>
                                            {isCurrencyExchange
                                                ? '$'
                                                : currencyMeta.symbol}
                                        </Box>
                                    ),
                                },
                            }}
                            sx={
                                fieldErrors.cost
                                    ? adornedErrorFieldSx
                                    : adornedFieldSx
                            }
                        />
                        <Menu
                            {...selectMenuProps}
                            anchorEl={currencyMenuAnchor}
                            open={currencyMenuAnchor !== null}
                            onClose={() => setCurrencyMenuAnchor(null)}>
                            {availableCurrencies.map((c) => (
                                <MenuItem
                                    key={c}
                                    selected={c === currency}
                                    onClick={() => {
                                        setCurrencyMenuAnchor(null)
                                        // Custom amounts are USD-only: ask
                                        // before a switch clears them
                                        if (c !== 'USD' && customActive) {
                                            setPendingCurrency(c)
                                            return
                                        }
                                        setCurrency(c)
                                    }}>
                                    {formatCurrencyLabel(c)}
                                </MenuItem>
                            ))}
                        </Menu>
                        <ConfirmDeleteDialog
                            open={pendingCurrency !== null}
                            title={`Switch to ${pendingCurrency ?? ''}?`}
                            tone="constructive"
                            confirmLabel="Switch & clear"
                            onClose={() => setPendingCurrency(null)}
                            onConfirm={() => {
                                if (pendingCurrency) setCurrency(pendingCurrency)
                                setOwnInputs({})
                                setPendingCurrency(null)
                            }}>
                            Custom amounts are USD-only for now. Switching
                            clears them and splits the cost evenly.
                        </ConfirmDeleteDialog>
                    </Box>
                    {/* Currency Exchange: the local-received side — only
                      * foreign currencies. */}
                    {isCurrencyExchange && (
                        <Box sx={{ minWidth: 100 }}>
                            <Typography sx={labelSx}>To currency *</Typography>
                            <FormControl size="small" fullWidth>
                                <Select
                                    value={currency}
                                    onChange={(e) =>
                                        setCurrency(e.target.value)
                                    }
                                    MenuProps={selectMenuProps}
                                    sx={fieldSx}>
                                    {foreignCurrencies.map((c) => (
                                        <MenuItem key={c} value={c}>
                                            {formatCurrencyLabel(c)}
                                        </MenuItem>
                                    ))}
                                </Select>
                            </FormControl>
                        </Box>
                    )}
                    <Box>
                        <Typography sx={labelSx}>Paid by *</Typography>
                        <FormControl size="small">
                            <Select
                                value={paidBy}
                                onChange={(e) => changePaidBy(e.target.value)}
                                MenuProps={{
                                    ...selectMenuProps,
                                    anchorOrigin: {
                                        vertical: 'bottom',
                                        horizontal: 'right',
                                    },
                                    transformOrigin: {
                                        vertical: 'top',
                                        horizontal: 'right',
                                    },
                                }}
                                renderValue={(val) => {
                                    const p = trip.participants.find(
                                        (u) => String(u.id) === val
                                    )
                                    return p ? (
                                        <InitialsIcon
                                            name={p.firstName}
                                            initials={p.initials}
                                            iconColor={p.iconColor}
                                            sx={{
                                                width: 24,
                                                height: 24,
                                                fontSize: 10,
                                            }}
                                        />
                                    ) : (
                                        val
                                    )
                                }}
                                sx={{
                                    ...fieldSx,
                                    'height': 40,
                                    '& .MuiSelect-select': {
                                        display: 'flex',
                                        alignItems: 'center',
                                    },
                                }}>
                                {trip.participants.map((p) => (
                                    <MenuItem
                                        key={p.id}
                                        value={String(p.id)}
                                        sx={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 1,
                                        }}>
                                        <InitialsIcon
                                            name={p.firstName}
                                            initials={p.initials}
                                            iconColor={p.iconColor}
                                            sx={{
                                                width: 24,
                                                height: 24,
                                                fontSize: 10,
                                            }}
                                        />
                                        {p.firstName}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                    </Box>
                </Box>
            </Box>

            {/* 4b. Tax free — company + refund (USD only: refunds land on a
                card). Always shown, right under cost; a company makes the
                expense tax free. */}
            {hasTaxRefundFields && (
                <Box sx={{ display: 'flex', gap: 1 }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography
                            sx={fieldErrors.taxCompany ? errorLabelSx : labelSx}>
                            Tax-free company
                        </Typography>
                        <TaxRefundCompanyField
                            value={taxRefundCompany}
                            inputRef={taxCompanyInputRef}
                            error={!!fieldErrors.taxCompany}
                            onChange={(v) => {
                                setTaxRefundCompany(v)
                                clearFieldError('taxCompany')
                            }}
                        />
                    </Box>
                    <Box sx={{ width: 120, flexShrink: 0 }}>
                        <Typography sx={labelSx}>Refund</Typography>
                        <TextField
                            value={taxRefund}
                            onChange={(e) => {
                                const v = e.target.value
                                if (v === '' || /^\d*\.?\d*$/.test(v)) {
                                    setTaxRefund(v)
                                    clearFieldError('taxCompany')
                                }
                            }}
                            onBlur={() => {
                                const n = parseFloat(taxRefund)
                                if (!isNaN(n)) setTaxRefund(n.toFixed(2))
                            }}
                            placeholder="0.00"
                            fullWidth
                            size="small"
                            slotProps={{
                                htmlInput: {
                                    'inputMode': 'decimal',
                                    'aria-label': 'Tax refund in USD',
                                },
                                input: {
                                    startAdornment: (
                                        <Box
                                            component="span"
                                            sx={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                color: 'text.secondary',
                                                flexShrink: 0,
                                                userSelect: 'none',
                                            }}>
                                            $
                                        </Box>
                                    ),
                                },
                            }}
                            sx={adornedFieldSx}
                        />
                    </Box>
                </Box>
            )}

            {/* Possible duplicate — informational, never blocks: two equal
                charges can be legit, so adding stays one tap */}
            {possibleDuplicates.length > 0 &&
                (() => {
                    const [first] = possibleDuplicates
                    const more = possibleDuplicates.length - 1
                    return (
                        <Box
                            role="status"
                            sx={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: 1,
                                paddingX: '10px',
                                paddingY: 1,
                                backgroundColor: colors.secondaryYellow,
                                border: `1px solid ${colors.primaryBlack}`,
                                borderRadius: '4px',
                            }}>
                            <IconCopy
                                size={16}
                                color={colors.primaryBlack}
                                style={{ flexShrink: 0, marginTop: 1 }}
                            />
                            <Typography
                                sx={{
                                    fontSize: 12,
                                    lineHeight: 1.4,
                                    color: colors.primaryBlack,
                                    minWidth: 0,
                                }}>
                                Same amount as{' '}
                                <Box component="span" sx={{ fontWeight: 600 }}>
                                    {first.name}
                                </Box>{' '}
                                ({first.paidBy.firstName},{' '}
                                {dayjs(first.date).format('MMM D')})
                                {more > 0 && ` and ${more} more`}. Already
                                logged?
                            </Typography>
                        </Box>
                    )
                })()}

            {/* 5. Local amount charged + refunded ATM fee (currency exchange
                only). Charged ÷ USD paid is the rate; charged − fee is the
                cash in hand (lib/spend.ts computeSpendAttribution) */}
            {isCurrencyExchange &&
                (() => {
                    const localMeta = getCurrencyMeta(currency)
                    const chargedNum = parseFloat(localCurrencyReceived)
                    const feeHintNum = parseFloat(feeValue) || 0
                    const cashNum = chargedNum - feeHintNum
                    const money = FormattedMoney(currency)
                    const symbolAdornment = (
                        <Box
                            component="span"
                            sx={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: 'text.secondary',
                                flexShrink: 0,
                                userSelect: 'none',
                            }}>
                            {localMeta.symbol}
                        </Box>
                    )
                    return (
                        <Box>
                            <Box sx={{ display: 'flex', gap: 1.5 }}>
                                <Box sx={{ flex: 3, minWidth: 0 }}>
                                    <Typography
                                        sx={
                                            fieldErrors.localReceived
                                                ? errorLabelSx
                                                : labelSx
                                        }>{`Amount charged (${currency}) *`}</Typography>
                                    <TextField
                                        value={localCurrencyReceived}
                                        inputRef={localReceivedInputRef}
                                        onChange={(e) => {
                                            const v = e.target.value
                                            if (v === '' || /^\d*\.?\d*$/.test(v)) {
                                                setLocalCurrencyReceived(v)
                                                clearFieldError('localReceived')
                                            }
                                        }}
                                        onBlur={() => {
                                            const n = parseFloat(
                                                localCurrencyReceived
                                            )
                                            if (!isNaN(n))
                                                setLocalCurrencyReceived(
                                                    n.toFixed(localMeta.decimals)
                                                )
                                        }}
                                        required
                                        fullWidth
                                        size="small"
                                        slotProps={{
                                            htmlInput: {
                                                inputMode: 'decimal',
                                            },
                                            input: { startAdornment: symbolAdornment },
                                        }}
                                        sx={
                                            fieldErrors.localReceived
                                                ? adornedErrorFieldSx
                                                : adornedFieldSx
                                        }
                                    />
                                </Box>
                                <Box sx={{ flex: 2, minWidth: 0 }}>
                                    <Typography
                                        sx={
                                            fieldErrors.exchangeFee
                                                ? errorLabelSx
                                                : labelSx
                                        }>
                                        ATM fee
                                    </Typography>
                                    <TextField
                                        value={feeValue}
                                        inputRef={exchangeFeeInputRef}
                                        placeholder="0"
                                        onChange={(e) => {
                                            const v = e.target.value
                                            if (v === '' || /^\d*\.?\d*$/.test(v)) {
                                                setExchangeFee(v)
                                                clearFieldError('exchangeFee')
                                            }
                                        }}
                                        fullWidth
                                        size="small"
                                        slotProps={{
                                            htmlInput: { inputMode: 'decimal' },
                                            input: { startAdornment: symbolAdornment },
                                        }}
                                        sx={
                                            fieldErrors.exchangeFee
                                                ? adornedErrorFieldSx
                                                : adornedFieldSx
                                        }
                                    />
                                </Box>
                            </Box>
                            {chargedNum > 0 && feeHintNum > 0 && cashNum > 0 && (
                                <Typography
                                    sx={{
                                        fontSize: 12,
                                        color: colors.primaryBrown,
                                        marginTop: 0.75,
                                    }}>
                                    {`${money.format(cashNum)} cash received · the fee is refunded, so it's left out of spend`}
                                </Typography>
                            )}
                        </Box>
                    )
                })()}

            {/* 6. Split between — a small table: tap a row to include, the
                gift column treats someone, the cash column picks who covers
                them (inert until someone's treated), and Pays shows each
                share live. Every column is always there — nothing shifts */}
            <Box sx={{ opacity: isCurrencyExchange ? 0.5 : 1 }}>
                <Box
                    sx={{
                        display: 'flex',
                        alignItems: 'baseline',
                        justifyContent: 'space-between',
                        marginBottom: 1,
                    }}>
                    <Typography sx={{ ...labelSx, marginBottom: 0 }}>
                        Split between *
                    </Typography>
                    <Typography
                        sx={{
                            fontSize: 12,
                            fontWeight: 600,
                            color: colors.primaryBlack,
                            lineHeight: 1,
                        }}>
                        {splitSummary}
                    </Typography>
                </Box>
                <Box
                    sx={{
                        backgroundColor: colors.primaryWhite,
                        border: `1px solid ${fieldErrors.ownAmounts ? colors.primaryRed : colors.primaryBlack}`,
                        borderRadius: '4px',
                        boxShadow: fieldErrors.ownAmounts ? `2px 2px 0px ${colors.primaryRed}` : fieldShadow,
                        overflow: 'hidden',
                        pointerEvents: isCurrencyExchange ? 'none' : 'auto',
                    }}>
                    {/* Header row: Everyone toggle + column legend (tap the
                        gift legend to treat everyone) */}
                    <Box
                        onClick={toggleEveryone}
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1,
                            height: 46,
                            paddingX: '10px',
                            cursor: 'pointer',
                            userSelect: 'none',
                            backgroundColor: colors.primaryWhite,
                            // Dividers are inset shadows, not borders: a
                            // border eats 1px of the 46, leaving an odd
                            // content height that puts the 18px checkbox on
                            // a half pixel (renders a pixel low)
                            boxShadow: `inset 0 -1px 0 ${colors.primaryBlack}`,
                        }}>
                        {includeCheckbox(isEveryone)}
                        <Typography sx={legendTextSx}>Everyone</Typography>
                        <Box sx={splitCellsSx}>
                            {columnLegend(
                                'Treat',
                                coverableParticipants.length > 1
                                    ? toggleTreatAll
                                    : undefined
                            )}
                            {columnLegend('Cover')}
                            {columnLegend('Pays', undefined, true)}
                        </Box>
                    </Box>
                    {trip.participants.map((p, i) => {
                        const id = String(p.id)
                        const included = isEveryone || splitBetween.includes(id)
                        const isPayer = id === paidBy
                        const isCovered = coveredParticipants.includes(id)
                        const pays = paysById.get(id) ?? 0
                        return (
                            <Box
                                key={p.id}
                                onClick={() => toggleRow(id)}
                                sx={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 1,
                                    // Room for the amount + its line under it
                                    height: customActive ? 52 : 46,
                                    paddingX: '10px',
                                    cursor: 'pointer',
                                    userSelect: 'none',
                                    backgroundColor: !included
                                        ? `${colors.primaryBlack}08`
                                        : isCovered
                                          ? `${colors.primaryYellow}26`
                                          : colors.primaryWhite,
                                    boxShadow:
                                        i < trip.participants.length - 1
                                            ? `inset 0 -1px 0 ${colors.primaryBlack}15`
                                            : 'none',
                                    transition: 'background-color 0.15s',
                                }}>
                                {includeCheckbox(included)}
                                <Box
                                    sx={{
                                        opacity: included ? 1 : 0.4,
                                        display: 'flex',
                                    }}>
                                    <InitialsIcon
                                        name={p.firstName}
                                        initials={p.initials}
                                        iconColor={p.iconColor}
                                        sx={{
                                            width: 24,
                                            height: 24,
                                            fontSize: 10,
                                        }}
                                    />
                                </Box>
                                <Typography
                                    noWrap
                                    sx={{
                                        fontSize: 13,
                                        minWidth: 0,
                                        color: included
                                            ? colors.primaryBlack
                                            : 'text.secondary',
                                    }}>
                                    {p.firstName}
                                </Typography>
                                {isPayer && (
                                    <Box
                                        sx={{
                                            fontSize: 10,
                                            lineHeight: 1,
                                            padding: '3px 7px',
                                            borderRadius: '10px',
                                            border: `1px solid ${colors.primaryBlack}`,
                                            backgroundColor:
                                                colors.primaryYellow,
                                            color: colors.primaryBlack,
                                            flexShrink: 0,
                                        }}>
                                        paid
                                    </Box>
                                )}
                                <Box sx={splitCellsSx}>
                                    <Box sx={splitColSx}>
                                        {!isPayer &&
                                            iconToggle(
                                                isCovered,
                                                IconGift,
                                                `Treat ${p.firstName}`,
                                                () => toggleCovered(id)
                                            )}
                                    </Box>
                                    <Box sx={splitColSx}>
                                        {!isCovered &&
                                            iconToggle(
                                                hasTreats && included && coveringIds.includes(id),
                                                IconCash,
                                                `${p.firstName} covers the treat`,
                                                () => toggleCovering(id),
                                                !hasTreats
                                            )}
                                    </Box>
                                    {customAvailable ? (
                                        <Box sx={lastColSx}>
                                            {included ? (
                                                payCell(id, p.firstName, pays, isCovered)
                                            ) : (
                                                <Typography sx={{ fontSize: 13, color: 'text.secondary', width: '100%', textAlign: 'right' }}>
                                                    —
                                                </Typography>
                                            )}
                                        </Box>
                                    ) : (
                                    <Box
                                        onClick={(e: { stopPropagation: () => void }) => {
                                            // Amounts can only be set on USD expenses for now
                                            if (!included || isCurrencyExchange) return
                                            e.stopPropagation()
                                            showToast('Custom amounts are for USD expenses only, for now')
                                        }}
                                        sx={{ ...splitColSx, flexDirection: 'column', gap: '3px' }}>
                                        <Typography
                                            sx={{
                                                fontSize: 13,
                                                fontWeight: 700,
                                                lineHeight: 1,
                                                whiteSpace: 'nowrap',
                                                color:
                                                    showPays && included && pays > 0
                                                        ? colors.primaryBlack
                                                        : 'text.secondary',
                                            }}>
                                            {showPays && included ? formatPays(pays) : '—'}
                                        </Typography>
                                        {showPays && included && formatDiff(pays) && (
                                            <Typography
                                                sx={{
                                                    fontSize: 10,
                                                    fontWeight: 600,
                                                    lineHeight: 1,
                                                    whiteSpace: 'nowrap',
                                                    color: colors.primaryBrown,
                                                }}>
                                                {formatDiff(pays)}
                                            </Typography>
                                        )}
                                    </Box>
                                    )}
                                </Box>
                            </Box>
                        )
                    })}
                    {customActive && (
                        <CustomSplitFooter
                            segments={trip.participants.flatMap((p) => {
                                const own = ownAmounts.find((o) => o.id === String(p.id))
                                return own
                                    ? [{ id: own.id, amount: own.amount, color: p.iconColor ?? colors.primaryBlue }]
                                    : []
                            })}
                            cost={costNum}
                            splitCount={includedCount}
                            leftoverTo={leftoverTo}
                            onLeftoverToChange={(next) => {
                                clearFieldError('ownAmounts')
                                setLeftoverTo(next)
                            }}
                            blankNames={trip.participants
                                .filter((p) => blankIds.includes(String(p.id)))
                                .map((p) => p.firstName)}
                            format={formatPays}
                            onReset={() => {
                                setOwnInputs({})
                                clearFieldError('ownAmounts')
                            }}
                        />
                    )}
                </Box>
            </Box>

            {/* 7. Category */}
            <Box>
                <Typography sx={labelSx}>Category</Typography>
                <CategoryPicker
                    categories={sortedCategories}
                    value={categoryId}
                    onChange={(id) => {
                        setCategoryId(id)
                        if (prefilled.category)
                            setPrefilled((p) => ({ ...p, category: false }))
                    }}
                    isPending={categoriesPending}
                    isAutoFilled={prefilled.category}
                />
            </Box>

            {/* 8. Location (legacy trips only) */}
            {isLegacyTrip && (
                <Box>
                    <Typography sx={labelSx}>Location</Typography>
                    <FormControl size="small" fullWidth>
                        <Select
                            value={location}
                            onChange={(e) => setLocation(e.target.value)}
                            displayEmpty
                            MenuProps={selectMenuProps}
                            sx={fieldSx}>
                            <MenuItem value="">
                                <em>None</em>
                            </MenuItem>
                            {tripLocations.map((l) => (
                                <MenuItem key={l} value={l}>
                                    {l}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                </Box>
            )}

            {/* 9. Notes */}
            <Box>
                <Typography sx={labelSx}>Notes</Typography>
                <TextField
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional"
                    multiline
                    rows={2}
                    fullWidth
                    size="small"
                    slotProps={{ htmlInput: { maxLength: 2000 } }}
                    sx={fieldSx}
                />
            </Box>

            </FormPage>
    )
}
