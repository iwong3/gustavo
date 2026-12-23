'use client'

import { useShallow } from 'zustand/react/shallow'

import { TYPING_DELAY, useUrlView } from 'hooks/use-url-view'
import { selectedOptions } from 'utils/expense-filters'
import { oneOf } from 'utils/view-params'

import {
    useFilterLocationStore,
    useFilterPaidByStore,
    useFilterSpendTypeStore,
    useFilterSplitBetweenStore,
    useFilterTaxRefundStore,
} from './filter/filter-stores'
import { useRefineStore } from './refine-store'
import { useSearchBarStore } from './search/search-bar'
import { DEFAULT_SORT, SORT_FIELDS, type SortDir, useSortStore } from './sort/sort-store'

const FILTERS = {
    paid: useFilterPaidByStore,
    split: useFilterSplitBetweenStore,
    category: useFilterSpendTypeStore,
    place: useFilterLocationStore,
    refund: useFilterTaxRefundStore,
}

/** The expense list's filters, sort and search, in the URL. Renders nothing:
 *  on its own so a filter tap doesn't re-render the whole page. */
export function ExpensesUrlView({ tripId }: { tripId: number }) {
    const ready = useRefineStore((s) => s.tripId === String(tripId))
    const paid = useFilterPaidByStore(useShallow((s) => selectedOptions(s.filters)))
    const split = useFilterSplitBetweenStore(useShallow((s) => selectedOptions(s.filters)))
    const category = useFilterSpendTypeStore(useShallow((s) => selectedOptions(s.filters)))
    const place = useFilterLocationStore(useShallow((s) => selectedOptions(s.filters)))
    const refund = useFilterTaxRefundStore(useShallow((s) => selectedOptions(s.filters)))
    const field = useSortStore((s) => s.field)
    const dir = useSortStore((s) => s.dir)
    const search = useSearchBarStore((s) => s.searchInput)

    useUrlView(
        {
            paid,
            split,
            category,
            place,
            refund,
            sort: field === DEFAULT_SORT.field && dir === DEFAULT_SORT.dir ? null : `${field}-${dir}`,
        },
        (params) => {
            for (const [key, store] of Object.entries(FILTERS)) store.getState().select(params.getAll(key))
            const [sortField, sortDir] = (params.get('sort') ?? '').split('-')
            const known = oneOf(sortField, SORT_FIELDS.map((f) => f.field), null)
            useSortStore.setState(known ? { field: known, dir: oneOf<SortDir, SortDir>(sortDir, ['asc', 'desc'], 'desc') } : DEFAULT_SORT)
        },
        { ready }
    )
    useUrlView({ q: search.trim() || null }, (params) => useSearchBarStore.getState().setSearchInput(params.get('q') ?? ''), {
        ready,
        delay: TYPING_DELAY,
    })
    return null
}
