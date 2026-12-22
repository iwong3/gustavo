'use client'

import { Box, InputAdornment, TextField } from '@mui/material'
import { IconSearch, IconX } from '@tabler/icons-react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { colors, pressIconSx, watchColors } from '@/lib/colors'
import { fieldSx } from '@/lib/form-styles'
import { queryKeys, staleTimes } from '@/lib/query-keys'
import { HeaderTitle } from 'components/header-title'
import { SearchSkeleton } from 'components/skeleton/watch-skeletons'
import { SearchResults } from 'components/watch/search-results'
import { EmptyNote, plainButtonSx } from 'components/watch/watch-bits'
import { useWatchViewStore } from 'components/watch/watch-view-store'
import { NEW_STATE, useWatchActions, useWatchlist } from 'hooks/use-watchlist'
import { searchTitles } from 'utils/api'

const DEBOUNCE_MS = 250

/** Search TMDB and save with one tap. The text lives in the view store, so
 *  opening a result and coming back keeps it (the + clears it). */
export default function AddTitlePage() {
    const search = useWatchViewStore((s) => s.search)
    const setSearch = useWatchViewStore((s) => s.setSearch)
    const text = search.trim()
    const [query, setQuery] = useState(text)
    useEffect(() => {
        const t = setTimeout(() => setQuery(text), DEBOUNCE_MS)
        return () => clearTimeout(t)
    }, [text])

    const { bySlug } = useWatchlist()
    const { save, remove } = useWatchActions()
    const { data: results, isPending, error } = useQuery({
        queryKey: queryKeys.watch.search(query),
        queryFn: ({ signal }) => searchTitles(query, signal),
        enabled: query !== '',
        staleTime: staleTimes.long,
        // The last results stay up while the next ones load
        placeholderData: keepPreviousData,
    })

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, width: '100%', maxWidth: 450, padding: 2, boxSizing: 'border-box' }}>
            <HeaderTitle
                icon={<IconSearch size={18} stroke={2} color={colors.primaryBlack} />}
                title="Add a title"
                color={watchColors.tint}
            />
            <TextField
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search movies and shows"
                autoFocus={!search}
                fullWidth
                sx={fieldSx}
                slotProps={{
                    htmlInput: {
                        'aria-label': 'Search movies and shows',
                        'autoComplete': 'off',
                        'autoCorrect': 'off',
                        'enterKeyHint': 'search',
                    },
                    input: {
                        sx: { height: 48, fontSize: 16, backgroundColor: colors.primaryWhite },
                        startAdornment: (
                            <InputAdornment position="start">
                                <IconSearch size={20} color={colors.primaryBlack} />
                            </InputAdornment>
                        ),
                        endAdornment: search && (
                            <Box
                                component="button"
                                type="button"
                                aria-label="Clear search"
                                onClick={() => setSearch('')}
                                sx={{ ...plainButtonSx, ...pressIconSx, width: 36, height: 44, marginRight: -1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <IconX size={18} />
                            </Box>
                        ),
                    },
                }}
            />
            {!text ? null : error ? (
                <EmptyNote>{error.message}</EmptyNote>
            ) : isPending ? (
                <SearchSkeleton field={false} />
            ) : results.length === 0 ? (
                query === text && <EmptyNote>No movies or shows found</EmptyNote>
            ) : (
                <SearchResults
                    results={results}
                    bySlug={bySlug}
                    onSave={(title) => save({ title, state: NEW_STATE })}
                    onRemove={remove}
                />
            )}
        </Box>
    )
}
