'use client'

/** A list's one search: finds what you've saved and what you haven't. On a
 *  list you're only looking at, it just searches that list. */
import { Box, InputAdornment, TextField } from '@mui/material'
import { IconSearch, IconX } from '@tabler/icons-react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { type MouseEvent, type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from 'react'

import { pressIconSx, watchColors } from '@/lib/colors'
import { fieldSx } from '@/lib/form-styles'
import { queryKeys, staleTimes } from '@/lib/query-keys'
import { searchItems } from '@/lib/watch/list'
import type { TitleSearchResult, WatchEntry, WatchItem, WatchList } from '@/lib/watch/types'
import { AnimatedHeight } from 'components/animated-height'
import { SearchSkeleton } from 'components/skeleton/watch-skeletons'
import { searchTitles } from 'utils/api'

import { type LogWatched, SearchResults } from './search-results'
import { Chip, EmptyNote, LIT_LINE, littleSignSx, plainButtonSx } from './watch-bits'
import { useWatchViewStore } from './watch-view-store'

const DEBOUNCE_MS = 250
/** Things move up once the tap that left the field lands, or after this long
 *  when there's no tap (keyboard put away, a drag). */
const CLOSE_MS = 200

/** Tapping a button beside the field leaves you typing, keyboard up. */
const keepFocus = (e: MouseEvent) => e.preventDefault()

/** A little theater sign you type on. */
const signInputSx = {
    ...littleSignSx,
    'height': 44,
    'paddingX': 2,
    'fontSize': 16,
    'color': watchColors.signName,
    '&.Mui-focused::before': { borderImage: LIT_LINE },
    '& input': { caretColor: watchColors.signName },
    '& input::placeholder': { color: watchColors.signName, opacity: 0.8 },
} as const

/** The field, and from the moment you're in it, where to search. */
export function WatchSearchField({ inputRef, canAdd, several, choose = false, beside }: {
    inputRef?: RefObject<HTMLInputElement | null>
    canAdd: boolean
    /** You're on more than one list. */
    several: boolean
    /** Offers your own lists, to look back through what you've seen (Watched). */
    choose?: boolean
    /** A button at the end of its row. */
    beside?: ReactNode
}) {
    const search = useWatchViewStore((s) => s.search)
    const setSearch = useWatchViewStore((s) => s.setSearch)
    const onlyMine = useWatchViewStore((s) => s.onlyMine) && choose
    const setOnlyMine = useWatchViewStore((s) => s.setOnlyMine)
    const [focused, setFocused] = useState(false)
    // Outlasts focus: the choices fade at once, but hold their space until the tap lands
    const [open, setOpen] = useState(false)
    const cancelClose = useRef<() => void>(undefined)
    useEffect(() => () => cancelClose.current?.(), [])
    const onFocus = () => {
        cancelClose.current?.()
        setFocused(true)
        setOpen(true)
    }
    const onBlur = () => {
        cancelClose.current?.()
        setFocused(false)
        const close = () => {
            cancelClose.current?.()
            setOpen(false)
        }
        const timer = setTimeout(close, CLOSE_MS)
        document.addEventListener('click', close, true)
        cancelClose.current = () => {
            clearTimeout(timer)
            document.removeEventListener('click', close, true)
        }
    }
    const searching = search.trim() !== ''
    const label = !canAdd ? 'Search this list' : !onlyMine ? 'Search or add a title' : several ? 'Search your lists' : 'Search your list'
    const field = (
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
                    sx: signInputSx,
                    startAdornment: (
                        <InputAdornment position="start">
                            <IconSearch size={19} color={watchColors.signName} />
                        </InputAdornment>
                    ),
                    endAdornment: search && (
                        <Box
                            component="button"
                            type="button"
                            aria-label="Clear search"
                            onMouseDown={keepFocus}
                            onClick={() => setSearch('')}
                            sx={{ ...plainButtonSx, ...pressIconSx, width: 36, height: 42, marginRight: -1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <IconX size={18} />
                        </Box>
                    ),
                },
            }}
        />
    )
    return (
        <Box onFocus={onFocus} onBlur={onBlur}>
            <Box sx={{ display: 'flex' }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>{field}</Box>
                {beside}
            </Box>
            <AnimatedHeight>
                {canAdd && choose && (open || searching) && (
                    <Box
                        role="group"
                        aria-label="Where to search"
                        onMouseDown={keepFocus}
                        sx={{ paddingTop: 1.5, display: 'flex', gap: 0.75, opacity: focused || searching ? 1 : 0, transition: 'opacity 80ms' }}>
                        <Chip on={!onlyMine} onClick={() => setOnlyMine(false)}>All titles</Chip>
                        <Chip on={onlyMine} onClick={() => setOnlyMine(true)}>{several ? 'On your lists' : 'On your list'}</Chip>
                    </Box>
                )}
            </AnimatedHeight>
        </Box>
    )
}

/** Takes the lists' place while there's something typed. */
export function WatchSearchResults({ items, yourItems, several, choose, leaving, onAdd, log, ...where }: {
    /** This list's. */
    items: WatchItem[]
    /** Everything on lists you're on, each title once. */
    yourItems: WatchItem[]
    /** You're on more than one list. */
    several: boolean
    /** The field offers your own lists. */
    choose: boolean
    /** The search these are for, once the field has moved on from it. */
    leaving?: string
    listId: string
    yours: Map<string, WatchEntry[]>
    lists: WatchList[]
    /** Missing = just looking at this list. */
    onAdd?: (title: TitleSearchResult) => void
    /** Puts a title on one of your lists, or takes it off. */
    onList?: (title: TitleSearchResult, list: WatchList, on: boolean) => void
    /** On the Watched side: adding goes there. */
    log?: Omit<LogWatched, 'ratings'>
}) {
    const canAdd = !!onAdd
    const ratings = useMemo(() => new Map(yourItems.map((i) => [i.slug, i.rating])), [yourItems])
    const text = useWatchViewStore((s) => leaving ?? s.search).trim()
    const onlyMine = useWatchViewStore((s) => s.onlyMine) && choose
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
        <Box>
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
