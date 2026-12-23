'use client'

/** The Watch page's one search: finds what you've saved and what you haven't. */
import { Box, InputAdornment, TextField } from '@mui/material'
import { IconSearch, IconX } from '@tabler/icons-react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { type RefObject, useEffect, useState } from 'react'

import { colors, pressIconSx } from '@/lib/colors'
import { fieldSx } from '@/lib/form-styles'
import { queryKeys, staleTimes } from '@/lib/query-keys'
import { searchItems } from '@/lib/watch/list'
import type { TitleSearchResult, WatchItem } from '@/lib/watch/types'
import { SearchSkeleton } from 'components/skeleton/watch-skeletons'
import { searchTitles } from 'utils/api'

import { SearchResults } from './search-results'
import { Chip, EmptyNote, plainButtonSx } from './watch-bits'
import { useWatchViewStore } from './watch-view-store'

const DEBOUNCE_MS = 250

export function WatchSearchField({ inputRef }: { inputRef?: RefObject<HTMLInputElement | null> }) {
    const search = useWatchViewStore((s) => s.search)
    const setSearch = useWatchViewStore((s) => s.setSearch)
    return (
        <TextField
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search or add a title"
            fullWidth
            inputRef={inputRef}
            sx={fieldSx}
            slotProps={{
                htmlInput: {
                    'aria-label': 'Search or add a title',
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
export function WatchSearchResults({ items, bySlug, askWhen, onAdd }: {
    items: WatchItem[]
    bySlug: Map<string, WatchItem>
    askWhen: boolean
    onAdd: (title: TitleSearchResult, watchedOn: string | null) => void
}) {
    const text = useWatchViewStore((s) => s.search).trim()
    const [mine, setMine] = useState(false)
    const [query, setQuery] = useState(text)
    useEffect(() => {
        const t = setTimeout(() => setQuery(text), DEBOUNCE_MS)
        return () => clearTimeout(t)
    }, [text])

    const { data, isPending, error } = useQuery({
        queryKey: queryKeys.watch.search(query),
        queryFn: ({ signal }) => searchTitles(query, signal),
        enabled: query !== '',
        staleTime: staleTimes.long,
        // The last results stay up while the next ones load
        placeholderData: keepPreviousData,
    })
    // Your own titles are already here: no waiting, and it works offline
    const results = mine ? searchItems(items, text).map((i) => i.title) : data

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Box role="group" aria-label="Where to search" sx={{ display: 'flex', gap: 0.75 }}>
                <Chip on={!mine} onClick={() => setMine(false)}>All titles</Chip>
                <Chip on={mine} onClick={() => setMine(true)}>On your list</Chip>
            </Box>
            {!mine && error ? (
                <EmptyNote>{error.message}</EmptyNote>
            ) : !mine && isPending ? (
                <SearchSkeleton />
            ) : results?.length ? (
                <SearchResults results={results} bySlug={bySlug} askWhen={askWhen} onAdd={onAdd} />
            ) : mine ? (
                <EmptyNote>Not on your list</EmptyNote>
            ) : (
                query === text && <EmptyNote>No movies or shows found</EmptyNote>
            )}
        </Box>
    )
}
