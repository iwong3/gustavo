'use client'

import { Box } from '@mui/material'
import { useMemo } from 'react'

import {
    useFilterLocationStore,
    useFilterPaidByStore,
    useFilterSpendTypeStore,
    useFilterSplitBetweenStore,
    useFilterTaxRefundStore,
} from 'components/menu/filter/filter-stores'
import { FilterLine, type FilterPart } from 'components/menu/refine-parts'
import { resetRefine, useRefineStore } from 'components/menu/refine-store'
import { sortSpec, useSortStore } from 'components/menu/sort/sort-store'
import { useSpendData } from 'providers/spend-data-provider'
import { selectedOptions, taxRefundOptionLabel } from 'utils/expense-filters'
import { personLabels } from 'utils/person-labels'

/** What's on for the expense list, under the search row. */
export function ActiveFilterLine() {
    const showPanel = useRefineStore((s) => s.show)
    const { filteredExpenses, expenses, participants } = useSpendData()
    // Person filters hold user ids; show names that tell duplicates apart
    const personLabel = useMemo(() => personLabels(participants), [participants])

    const sortField = useSortStore((s) => s.field)
    const sortDir = useSortStore((s) => s.dir)
    const sortIsDefault = useSortStore((s) => s.isDefault)()

    const paidBy = useFilterPaidByStore((s) => s.filters)
    const split = useFilterSplitBetweenStore((s) => s.filters)
    const spendType = useFilterSpendTypeStore((s) => s.filters)
    const location = useFilterLocationStore((s) => s.filters)
    const taxRefund = useFilterTaxRefundStore((s) => s.filters)

    const parts: FilterPart[] = []

    // Sort first: it's the one that reorders everything below.
    if (!sortIsDefault) {
        parts.push({
            key: 'sort',
            label: `${sortSpec(sortField).label} ${sortDir === 'asc' ? '↑' : '↓'}`,
            extra: 0,
        })
    }
    // Panel order, so the line and the panel read the same way down.
    for (const [key, filters] of [
        ['paid', paidBy],
        ['split', split],
        ['cat', spendType],
        ['loc', location],
        ['tax', taxRefund],
    ] as const) {
        const chosen = selectedOptions(filters)
        if (chosen.length === 0) continue
        const isPerson = key === 'paid' || key === 'split'
        const label = isPerson
            ? (personLabel.get(chosen[0]) ?? chosen[0])
            : key === 'tax'
              ? taxRefundOptionLabel(chosen[0])
              : chosen[0]
        parts.push({ key, label, extra: chosen.length - 1 })
    }

    // Nothing on — don't reserve the row.
    if (parts.length === 0) return null

    return (
        // 10px above; the toolbar drops its own bottom padding to 10px while
        // this row is up, so the line sits evenly between the search field and
        // the first card instead of hugging the search bar.
        <Box sx={{ paddingX: 2, paddingTop: 1.25 }}>
            <FilterLine
                parts={parts}
                count={filteredExpenses.length}
                total={expenses.length}
                onOpen={showPanel}
                onClear={resetRefine}
            />
        </Box>
    )
}
