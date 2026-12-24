'use client'

import { Box } from '@mui/material'
import { useEffect, useMemo } from 'react'

import { colors } from '@/lib/colors'
import { ActiveFilterLine } from 'components/menu/active-filter-line'
import { syncAllFilterStores } from 'components/menu/filter/filter-stores'
import { RefineButton } from 'components/menu/refine-parts'
import { useRefineCount, useRefineStore } from 'components/menu/refine-store'
import { SearchBar } from 'components/menu/search/search-bar'
import { useTripData } from 'providers/trip-data-provider'
import { taxRefundFilterOptions } from 'utils/expense-filters'

export const TripToolbar = () => {
    const { trip, expenses } = useTripData()

    const participantIds = useMemo(
        () => trip.participants.map((p) => String(p.id)),
        [trip.participants]
    )
    const categoryNames = useMemo(
        () => Array.from(new Set(expenses.map((e) => e.categoryName ?? 'Other'))),
        [expenses]
    )
    const locationNames = useMemo(
        () =>
            Array.from(
                new Set(
                    expenses
                        .map((e) => e.locationName)
                        .filter((l): l is string => l != null)
                )
            ),
        [expenses]
    )

    // Keep the filter options in step with the data (a new expense can introduce
    // a category or location), preserving what's already selected. The layout
    // does the hard reset when the trip itself changes.
    // Sorted + joined so an unrelated refetch keeps the same identity
    const taxRefundKey = taxRefundFilterOptions(expenses).join('\n')
    const taxRefundOptions = useMemo(
        () => (taxRefundKey ? taxRefundKey.split('\n') : []),
        [taxRefundKey]
    )

    useEffect(() => {
        syncAllFilterStores({ participantIds, categoryNames, locationNames, taxRefundOptions })
    }, [participantIds, categoryNames, locationNames, taxRefundOptions])

    const refineCount = useRefineCount()
    const refineOpen = useRefineStore((s) => s.open)

    // ActiveFilterLine renders exactly when something is refined, so this
    // predicts it without the toolbar having to reach inside.
    const showFilterLine = !refineOpen && refineCount > 0
    const toggleRefine = useRefineStore((s) => s.toggle)

    return (
        <Box
            sx={{
                position: 'sticky',
                top: 0,
                zIndex: 4,
                backgroundColor: colors.secondaryYellow,
                paddingTop: 1,
                // 16px below the search field on its own; 10px once the filter
                // line is between them, so the line gets equal air above and
                // below rather than 6 / 16. Animated in step with the line's
                // own collapse so the toolbar never jumps mid refine open/close.
                paddingBottom: showFilterLine ? 1.25 : 2,
                transition: 'padding-bottom 100ms cubic-bezier(0.2, 0, 0, 1)',
            }}>
            {/* Row 1: search + refine button */}
            <Box
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    paddingX: 2,
                }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <SearchBar />
                </Box>
                <RefineButton
                    count={refineCount}
                    open={refineOpen}
                    label="Refine expenses"
                    onClick={toggleRefine}
                />
            </Box>

            {/* Row 2: what's active (collapses when nothing is, hidden while
                refining — the panel already shows every selection in full).
                Grid-rows collapse instead of mount/unmount so opening/closing
                the refine panel doesn't jump the toolbar's height mid
                animation — the same trick the panel's own sections use. */}
            {refineCount > 0 && (
                <Box
                    sx={{
                        display: 'grid',
                        gridTemplateRows: showFilterLine ? '1fr' : '0fr',
                        transition: 'grid-template-rows 100ms cubic-bezier(0.2, 0, 0, 1)',
                        '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
                    }}>
                    <Box sx={{ overflow: 'hidden', minHeight: 0 }}>
                        <ActiveFilterLine />
                    </Box>
                </Box>
            )}
        </Box>
    )
}
