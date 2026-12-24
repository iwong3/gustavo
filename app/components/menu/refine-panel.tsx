'use client'

import { Box } from '@mui/material'
import {
    IconCalendarEvent,
    IconCurrencyDollar,
    IconReceiptTax,
} from '@tabler/icons-react'
import { memo, useCallback, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { colors } from '@/lib/colors'
import {
    useFilterLocationStore,
    useFilterPaidByStore,
    useFilterSpendTypeStore,
    useFilterSplitBetweenStore,
    useFilterTaxRefundStore,
    type FilterStore,
} from 'components/menu/filter/filter-stores'
import {
    H_HEAD,
    H_PERSON,
    H_SORT,
    H_WORD,
    OptionCard,
    OptionRow,
    RefineSection,
    RefineShell,
    SortSection,
} from 'components/menu/refine-parts'
import {
    availableSortFields,
    sortSpec,
    useSortStore,
    type SortField,
} from 'components/menu/sort/sort-store'
import {
    expensesForOption,
    selectedOptions,
    taxRefundOptionLabel,
    type FacetKey,
    type FilterMaps,
} from 'utils/expense-filters'
import {
    categoryLooksFromExpenses,
    getColorForCategory,
    getIconFromCategory,
    InitialsIcon,
} from 'utils/icons'
import { personLabels } from 'utils/person-labels'

import type { Expense, ParticipantSummary } from '@/lib/types'

const AVATAR = 20

// ── Facet config ──────────────────────────────────────────────────────────────

type Facet = {
    key: FacetKey
    label: string
    store: typeof useFilterPaidByStore
    /** People get an avatar and a taller row; categories and places get a swatch. */
    kind: 'person' | 'category' | 'place'
}

const FACETS: Facet[] = [
    { key: 'paidBy', label: 'Paid by', store: useFilterPaidByStore, kind: 'person' },
    { key: 'split', label: 'Split between', store: useFilterSplitBetweenStore, kind: 'person' },
    { key: 'spendType', label: 'Category', store: useFilterSpendTypeStore, kind: 'category' },
    { key: 'location', label: 'Location', store: useFilterLocationStore, kind: 'place' },
    // Only appears once something on the trip is tax free (no options ⇒ hidden)
    { key: 'taxRefund', label: 'Tax refund', store: useFilterTaxRefundStore, kind: 'place' },
]

type Props = {
    /** All trip expenses — the panel counts options against these, not the
     *  already-filtered list, so a facet's own options stay live. */
    expenses: Expense[]
    participants: ParticipantSummary[]
    /** Spend value (useSpendData().getSpendValue) — option totals are spend
     *  summaries, so exchanged cash counts once. */
    getSpendValue: (exp: Expense) => number
    /** The page keeps the panel mounted for one frame while it plays its exit
     *  animation; this flips the animation from enter to exit. */
    closing?: boolean
}

// Natural height of a facet card, derived from its option count rather than
// measured. Lets the panel decide what to open before it has rendered anything,
// instead of expanding everything and measuring the overflow.
const SECTION_GAP = 12
const cardHeight = (optionCount: number, rowHeight: number) =>
    2 + // card top + bottom border
    H_WORD + // the All row
    1 + // the black rule under it
    optionCount * rowHeight +
    (optionCount - 1) // hairlines between rows
const sectionHeight = (bodyHeight: number) => H_HEAD + 2 + bodyHeight + SECTION_GAP

export function RefinePanel({ closing = false, ...bodyProps }: Props) {
    return (
        <RefineShell closing={closing}>
            <RefineBody {...bodyProps} />
        </RefineShell>
    )
}

// Memoized apart from the animated shell: tapping Done flips `closing`, and
// re-rendering every option row (each re-counting its expenses) just to swap
// in the exit animation cost a noticeable slice of that tap.
const RefineBody = memo(function RefineBody({
    expenses,
    participants,
    getSpendValue,
}: Omit<Props, 'closing'>) {
    // Paid by opens so the row anatomy is visible — an all-collapsed menu is
    // four mystery rows and teaches nothing. The rest depends on the room
    // available; see the measuring ref below.
    const [openSections, setOpenSections] = useState<Set<string>>(
        () => new Set(['paidBy'])
    )
    const toggleSection = (key: string) =>
        setOpenSections((prev) => {
            const next = new Set(prev)
            if (next.has(key)) next.delete(key)
            else next.add(key)
            return next
        })

    const paidBy = useFilterPaidByStore((s) => s.filters)
    const split = useFilterSplitBetweenStore((s) => s.filters)
    const spendType = useFilterSpendTypeStore((s) => s.filters)
    const location = useFilterLocationStore((s) => s.filters)
    const taxRefund = useFilterTaxRefundStore((s) => s.filters)

    const maps: FilterMaps = useMemo(
        () => ({ paidBy, split, spendType, location, taxRefund }),
        [paidBy, split, spendType, location, taxRefund]
    )

    // Person options are user ids; these give each one its avatar and a
    // display name that tells same-first-name people apart
    const participantById = useMemo(() => {
        const m = new Map<string, ParticipantSummary>()
        for (const p of participants) m.set(String(p.id), p)
        return m
    }, [participants])
    const personLabel = useMemo(() => personLabels(participants), [participants])

    // How tall the panel would be with every section open.
    const expandedHeight = useMemo(() => {
        let h = sectionHeight(H_SORT)
        for (const facet of FACETS) {
            const count = maps[facet.key].size
            if (count === 0) continue
            h += sectionHeight(
                cardHeight(count, facet.kind === 'person' ? H_PERSON : H_WORD)
            )
        }
        return h
    }, [maps])

    // The options arrive from the stores, which the trip layout seeds. Until at
    // least one has landed every facet looks empty, and an empty panel always
    // "fits" — so hold the decision rather than make the wrong one and cache it.
    const optionsReady = FACETS.some((facet) => maps[facet.key].size > 0)

    // Open everything, but only when everything fits — a short trip has room to
    // show its whole filter set at once, a long one doesn't and shouldn't
    // pretend to. Decided once, in a ref callback: that runs after layout but
    // before paint, so the panel arrives already in its final shape rather than
    // expanding a frame later. A layout effect would do the same but trips the
    // repo's set-state-in-effect rule. Changing `expandedHeight` re-creates the
    // callback, which is what re-runs it once the options do land.
    //
    // The Expenses page pre-mounts the panel hidden (display: none — no height
    // to measure), so then the decision waits for the first open: a
    // ResizeObserver fires after that layout but still before paint, and
    // flushSync applies the result in the same frame.
    const decided = useRef(false)
    const measureBody = useCallback(
        (el: HTMLDivElement | null) => {
            if (!el || decided.current || !optionsReady) return
            const decide = (sync: boolean) => {
                if (decided.current || el.clientHeight === 0) return false
                decided.current = true
                // Measured while collapsed, so clientHeight is the room
                // available rather than the room already taken.
                if (expandedHeight <= el.clientHeight) {
                    const openAll = () =>
                        setOpenSections(new Set(FACETS.map((f) => f.key)))
                    if (sync) flushSync(openAll)
                    else openAll()
                }
                return true
            }
            if (decide(false)) return
            const observer = new ResizeObserver(() => {
                if (decide(true)) observer.disconnect()
            })
            observer.observe(el)
            return () => observer.disconnect()
        },
        [expandedHeight, optionsReady]
    )

    return (
        <Box
            ref={measureBody}
            sx={{ flex: 1, minHeight: 0, paddingX: 2, paddingBottom: 1.5 }}>
            {/* No title row: the ⚙ that opened this closes it, and Reset /
                Done live in the app's action bar (the page mounts it, taking
                over the tab bar's slot while this is open). */}
            <ExpenseSort hasTaxFree={taxRefund.size > 0} />

            {FACETS.map((facet) => (
                <FacetSection
                    key={facet.key}
                    facet={facet}
                    maps={maps}
                    expenses={expenses}
                    getSpendValue={getSpendValue}
                    participantById={participantById}
                    personLabel={personLabel}
                    open={openSections.has(facet.key)}
                    onToggle={() => toggleSection(facet.key)}
                />
            ))}
        </Box>
    )
})

// ── Sort ──────────────────────────────────────────────────────────────────────

const SORT_GLYPH: Record<SortField, React.ReactNode> = {
    date: <IconCalendarEvent size={15} />,
    amount: <IconCurrencyDollar size={15} />,
    company: <IconReceiptTax size={15} />,
    name: (
        <Box
            component="span"
            sx={{
                fontFamily: 'ui-monospace, "Cascadia Mono", Consolas, monospace',
                fontSize: 13,
                fontWeight: 800,
                letterSpacing: '-0.5px',
                lineHeight: 1,
            }}>
            Az
        </Box>
    ),
}

function ExpenseSort({ hasTaxFree }: { hasTaxFree: boolean }) {
    const field = useSortStore((s) => s.field)
    const dir = useSortStore((s) => s.dir)
    const pick = useSortStore((s) => s.pick)
    const isDefault = useSortStore((s) => s.isDefault)()

    return (
        <SortSection
            options={availableSortFields(hasTaxFree).map((f) => ({
                field: f.field,
                label: f.label,
                glyph: SORT_GLYPH[f.field],
            }))}
            field={field}
            dir={dir}
            hint={sortSpec(field).hint[dir]}
            isDefault={isDefault}
            onPick={pick}
        />
    )
}

// ── Facet card ────────────────────────────────────────────────────────────────

function FacetSection({
    facet,
    maps,
    expenses,
    getSpendValue,
    participantById,
    personLabel,
    open,
    onToggle,
}: {
    facet: Facet
    maps: FilterMaps
    expenses: Expense[]
    getSpendValue: (exp: Expense) => number
    participantById: Map<string, ParticipantSummary>
    /** Person option id → display name (other facets' options are their
     *  own label). */
    personLabel: Map<string, string>
    open: boolean
    onToggle: () => void
}) {
    const filters = facet.store((s: FilterStore) => s.filters)
    const toggle = facet.store((s: FilterStore) => s.toggle)
    const clear = facet.store((s: FilterStore) => s.clear)

    const options = Array.from(filters.keys())
    const chosen = selectedOptions(filters)
    const labelOf = (option: string) =>
        facet.kind === 'person'
            ? (personLabel.get(option) ?? option)
            : facet.key === 'taxRefund'
              ? taxRefundOptionLabel(option)
              : option
    const summary = chosen.length
        ? `${labelOf(chosen[0])}${chosen.length > 1 ? ` +${chosen.length - 1}` : ''}`
        : 'All'

    // Category options are names; their icon + colour come off the expenses
    const categoryLooks = useMemo(
        () => (facet.kind === 'category' ? categoryLooksFromExpenses(expenses) : null),
        [facet.kind, expenses]
    )

    if (options.length === 0) return null

    return (
        <RefineSection
            label={facet.label}
            summary={summary}
            isSet={chosen.length > 0}
            open={open}
            onToggle={onToggle}>
            <OptionCard all={chosen.length === 0} onAll={clear}>
                {options.map((option, i) => {
                    const rows = expensesForOption(
                        expenses,
                        maps,
                        facet.key,
                        option
                    )
                    const amount = rows.reduce((t, e) => t + getSpendValue(e), 0)

                    return (
                        <OptionRow
                            key={option}
                            label={labelOf(option)}
                            // Locations get no lead. They have no visual
                            // identity here — getLocationColor is a hardcoded
                            // five-place map with one grey fallback, so off
                            // those places every swatch is the same colour and
                            // says nothing. An empty box in its place just read
                            // as a second checkbox. The name is the identity.
                            lead={
                                facet.kind === 'person' ? (
                                    <InitialsIcon
                                        name={labelOf(option)}
                                        initials={participantById.get(option)?.initials}
                                        iconColor={participantById.get(option)?.iconColor}
                                        sx={{
                                            width: AVATAR,
                                            height: AVATAR,
                                            fontSize: 8.5,
                                        }}
                                    />
                                ) : facet.kind === 'category' ? (
                                    <Box
                                        sx={{
                                            width: 16,
                                            height: 16,
                                            borderRadius: '3px',
                                            border: `1px solid ${colors.primaryBlack}`,
                                            backgroundColor: getColorForCategory(option, categoryLooks?.get(option)?.color),
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                        }}>
                                        {getIconFromCategory(option, 10, categoryLooks?.get(option)?.icon)}
                                    </Box>
                                ) : undefined
                            }
                            selected={filters.get(option) === true}
                            count={rows.length}
                            amount={`$${Math.round(amount).toLocaleString('en-US')}`}
                            tall={facet.kind === 'person'}
                            last={i === options.length - 1}
                            onToggle={() => toggle(option)}
                        />
                    )
                })}
            </OptionCard>
        </RefineSection>
    )
}
