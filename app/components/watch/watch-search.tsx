'use client'

/** A list's one search: finds what you've saved and what you haven't. On a
 *  list you're only looking at, it just searches that list. */
import { Box, InputAdornment, TextField } from '@mui/material'
import { IconSearch, IconX } from '@tabler/icons-react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { type RefObject, useEffect, useMemo, useState } from 'react'

import { colors, pressIconSx } from '@/lib/colors'
import { fieldSx } from '@/lib/form-styles'
import { queryKeys, staleTimes } from '@/lib/query-keys'
import { searchItems } from '@/lib/watch/list'
import type { TitleSearchResult, WatchEntry, WatchItem, WatchList } from '@/lib/watch/types'
import { SearchSkeleton } from 'components/skeleton/watch-skeletons'
import { searchTitles } from 'utils/api'

import { type LogWatched, SearchResults } from './search-results'
import { Chip, EmptyNote, plainButtonSx } from './watch-bits'
import { useWatchViewStore } from './watch-view-store'

const DEBOUNCE_MS = 250

export function WatchSearchField({ inputRef, canAdd }: { inputRef?: RefObject<HTMLInputElement | null>; canAdd: boolean }) {
    const label = canAdd ? 'Search or add a title' : 'Search this list'
    const search = useWatchViewStore((s) => s.search)
    const setSearch = useWatchViewStore((s) => s.setSearch)
    return (
        <TextField
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={label}
            fullWidth
            inputRef={inputRef}
            sx={fieldSx}
            slotProps={{
                htmlInput: {
                    'aria-label': label,
                    'autoComplete': 'off',
                    'autoCorrect': 'off',
                    'enterKeyHint': 'search',
                },
                input: {
                    sx: { height: 44, fontSize: 16, backgroundColor: colors.primaryWhite },
                    startAdornment: (
                        <InputAdornment position="start">
                            <IconSearch size={19} color={colors.primaryBlack} />
                        </InputAdornment>
                    ),
                    endAdornment: search && (
                        <Box
                            component="button"
                            type="button"
                            aria-label="Clear search"
                            onClick={() => setSearch('')}
                            sx={{ ...plainButtonSx, ...pressIconSx, width: 36, height: 42, marginRight: -1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <IconX size={18} />
                        </Box>
                    ),
                },
            }}
        />
    )
}

/** Takes the lists' place while there's something typed. */
export function WatchSearchResults({ items, yourItems, onAdd, log, ...where }: {
    /** This list's. */
    items: WatchItem[]
    /** Everything on lists you're on, each title once. */
    yourItems: WatchItem[]
    listId: string
    yours: Map<string, WatchEntry[]>
    lists: WatchList[]
    /** Missing = just looking at this list. */
    onAdd?: (title: TitleSearchResult) => void
    /** On the Watched side: adding goes there. */
    log?: Omit<LogWatched, 'ratings'>
}) {
    const canAdd = !!onAdd
    const ratings = useMemo(() => new Map(yourItems.map((i) => [i.slug, i.rating])), [yourItems])
    const several = where.lists.filter((l) => l.role !== null).length > 1
    const text = useWatchViewStore((s) => s.search).trim()
    const [onlyMine, setMine] = useState(false)
    const mine = onlyMine || !canAdd
    const [query, setQuery] = useState(text)
    useEffect(() => {
        const t = setTimeout(() => setQuery(text), DEBOUNCE_MS)
        return () => clearTimeout(t)
    }, [text])

    const { data, isPending, error } = useQuery({
        queryKey: queryKeys.watch.search(query),
        queryFn: ({ signal }) => searchTitles(query, signal),
        enabled: canAdd && query !== '',
        staleTime: staleTimes.long,
        // The last results stay up while the next ones load
        placeholderData: keepPreviousData,
    })
    // Your own titles are already here: no waiting, and it works offline
    const results = mine ? searchItems(canAdd ? yourItems : items, text).map((i) => i.title) : data

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            {canAdd && (
                <Box role="group" aria-label="Where to search" sx={{ display: 'flex', gap: 0.75 }}>
                    <Chip on={!mine} onClick={() => setMine(false)}>All titles</Chip>
                    <Chip on={mine} onClick={() => setMine(true)}>{several ? 'On your lists' : 'On your list'}</Chip>
                </Box>
            )}
            {!mine && error ? (
                <EmptyNote>{error.message}</EmptyNote>
            ) : !mine && isPending ? (
                <SearchSkeleton />
            ) : results?.length ? (
                <SearchResults results={results} onAdd={onAdd} log={log && { ...log, ratings }} {...where} />
            ) : mine ? (
                <EmptyNote>{!canAdd ? 'Not on this list' : several ? 'Not on your lists' : 'Not on your list'}</EmptyNote>
            ) : (
                query === text && <EmptyNote>No movies or shows found</EmptyNote>
            )}
        </Box>
    )
}
