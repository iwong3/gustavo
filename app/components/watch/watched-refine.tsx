'use client'

/** Watched's filter/sort menu, built from the same parts as Expenses' but
 *  dressed as the search field (a little sign) and the tickets (red line): the
 *  button beside the search field, the panel that takes the list's place, and
 *  the line above the list saying what's on. */
import { Box } from '@mui/material'
import { type ReactNode, useState } from 'react'

import { limelight } from '@/fonts/watch'
import { colors, watchColors } from '@/lib/colors'
import { filterWatched, type SortDir, WATCHED_SORTS, type WatchedSort } from '@/lib/watch/list'
import type { MediaType, WatchItem, WatchRating } from '@/lib/watch/types'
import { AnimatedHeight } from 'components/animated-height'
import { FilterLine, type FilterPart, OptionCard, OptionRow, RefineButton, type RefineLook, RefineLookContext, RefineSection, RefineShell, SortSection } from 'components/menu/refine-parts'

import { LIT_LINE, littleSignSx, RATING_LABELS, RatingIcon, studLineSx } from './watch-bits'
import { ImdbLogo, TomatoIcon } from './watch-logos'
import { useWatchedRefineCount, useWatchViewStore } from './watch-view-store'

const KINDS: MediaType[] = ['movie', 'tv']
const KIND_LABELS: Record<MediaType, string> = { movie: 'Movies', tv: 'TV' }
// Best first, as you'd look for them
const RATINGS: WatchRating[] = ['two_up', 'up', 'down']

const HIGHEST = { desc: 'highest first', asc: 'lowest first' }
const SORTS: Record<WatchedSort, { label: string; hint: Record<SortDir, string>; logo?: ReactNode }> = {
    date: { label: 'Date', hint: { desc: 'latest first', asc: 'oldest first' } },
    title: { label: 'Title', hint: { asc: 'A–Z', desc: 'Z–A' } },
    imdb: { label: 'IMDb', hint: HIGHEST, logo: <ImdbLogo height={14} /> },
    rt: { label: 'Rotten Tomatoes', hint: HIGHEST, logo: <TomatoIcon score={100} size={17} /> },
    year: { label: 'Year', hint: { desc: 'newest first', asc: 'oldest first' } },
}
const SORT_OPTIONS = WATCHED_SORTS.map((field) => ({
    field,
    label: SORTS[field].label,
    glyph: SORTS[field].logo,
    hideLabel: !!SORTS[field].logo,
}))

const FIELD_HEIGHT = 44

/** A little sign, its line lit when it's on. */
const litSignSx = {
    ...littleSignSx,
    'color': watchColors.signName,
    '&::before': { ...littleSignSx['&::before'], borderImage: LIT_LINE },
} as const

const LOOK: RefineLook = {
    button: (on) => (on ? litSignSx : { ...littleSignSx, color: watchColors.signName }),
    badge: { backgroundColor: watchColors.signName },
    label: {
        fontFamily: limelight.style.fontFamily,
        fontSize: 15,
        fontWeight: 400,
        lineHeight: 1,
        letterSpacing: '0.02em',
        textTransform: 'none',
        color: watchColors.sign,
    },
    sort: (active) => ({ height: 40, opacity: 1, ...(active ? litSignSx : studLineSx) }),
    // The rows stay inside the line and its corners
    card: { ...studLineSx, padding: '9px 5px' },
    allRow: { borderBottom: `1px solid ${watchColors.sign}` },
    row: (selected) => ({ height: 34, backgroundColor: selected ? `${watchColors.brass}4d` : colors.primaryWhite }),
    // A stud, set when it's picked
    check: (checked) => ({
        width: 11,
        height: 11,
        marginX: '3px',
        borderRadius: 0,
        borderColor: watchColors.sign,
        transform: 'rotate(45deg)',
        backgroundColor: checked ? watchColors.sign : colors.primaryWhite,
    }),
    clear: { backgroundColor: watchColors.sign, color: watchColors.signName },
}

/** Beside the search field; the field takes its room while it's away. */
export function WatchedRefineButton({ shown, onOpen }: { shown: boolean; onOpen?: () => void }) {
    const count = useWatchedRefineCount()
    const refining = useWatchViewStore((s) => s.refining)
    const setRefining = useWatchViewStore((s) => s.setRefining)
    return (
        <Box
            inert={!shown}
            sx={{
                'display': 'flex',
                'justifyContent': 'flex-end',
                'flexShrink': 0,
                'width': shown ? FIELD_HEIGHT + 8 : 0,
                'opacity': shown ? 1 : 0,
                // Fades in once the field has made room
                'transition': `width 180ms cubic-bezier(0.2, 0.9, 0.3, 1), opacity 120ms ${shown ? 100 : 0}ms`,
                '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
            }}>
            <RefineLookContext value={LOOK}>
                <RefineButton
                    count={count}
                    open={refining}
                    label="Filter and sort"
                    size={FIELD_HEIGHT}
                    onClick={() => {
                        if (!refining) onOpen?.()
                        setRefining(!refining)
                    }}
                />
            </RefineLookContext>
        </Box>
    )
}

/** One filter: its options, each with how many it would show. */
function Picks<T extends string>({ label, options, picked, nameOf, leadOf, countOf, onPick }: {
    label: string
    options: T[]
    picked: T[]
    nameOf: (option: T) => string
    leadOf?: (option: T) => ReactNode
    countOf: (option: T) => number
    onPick: (picked: T[]) => void
}) {
    const [open, setOpen] = useState(true)
    return (
        <RefineSection
            label={label}
            summary={picked.length ? `${nameOf(picked[0])}${picked.length > 1 ? ` +${picked.length - 1}` : ''}` : 'All'}
            isSet={picked.length > 0}
            open={open}
            onToggle={() => setOpen(!open)}>
            <OptionCard all={picked.length === 0} onAll={() => onPick([])}>
                {options.map((option, i) => {
                    const selected = picked.includes(option)
                    return (
                        <OptionRow
                            key={option}
                            label={nameOf(option)}
                            lead={leadOf?.(option)}
                            selected={selected}
                            count={countOf(option)}
                            last={i === options.length - 1}
                            // Kept in the options' order
                            onToggle={() => onPick(options.filter((o) => (o === option ? !selected : picked.includes(o))))}
                        />
                    )
                })}
            </OptionCard>
        </RefineSection>
    )
}

export function WatchedRefinePanel({ items }: { items: WatchItem[] }) {
    const { kinds, ratings, sort, dir } = useWatchViewStore((s) => s.watched)
    const setWatched = useWatchViewStore((s) => s.setWatched)
    const pickSort = useWatchViewStore((s) => s.pickSort)
    const watched = items.filter((i) => i.status === 'watched')
    return (
        <RefineLookContext value={LOOK}>
            <RefineShell>
                <SortSection
                    options={SORT_OPTIONS}
                    field={sort}
                    dir={dir}
                    hint={SORTS[sort].hint[dir]}
                    isDefault={sort === 'date' && dir === 'desc'}
                    onPick={pickSort}
                />
                <Picks
                    label="Type"
                    options={KINDS}
                    picked={kinds}
                    nameOf={(k) => KIND_LABELS[k]}
                    countOf={(k) => filterWatched(watched, { kinds: [k], ratings }).length}
                    onPick={(picked) => setWatched({ kinds: picked })}
                />
                <Picks
                    label="Rating"
                    options={RATINGS}
                    picked={ratings}
                    nameOf={(r) => RATING_LABELS[r]}
                    // As wide as the two thumbs, so the names line up
                    leadOf={(r) => <Box sx={{ width: 23, display: 'flex', justifyContent: 'center' }}><RatingIcon rating={r} size={16} /></Box>}
                    countOf={(r) => filterWatched(watched, { kinds, ratings: [r] }).length}
                    onPick={(picked) => setWatched({ ratings: picked })}
                />
            </RefineShell>
        </RefineLookContext>
    )
}

/** What's on, above the list; nothing while it's all there, latest first. */
export function WatchedFilterLine({ count, total }: { count: number; total: number }) {
    const { kinds, ratings, sort, dir } = useWatchViewStore((s) => s.watched)
    const resetWatched = useWatchViewStore((s) => s.resetWatched)
    const setRefining = useWatchViewStore((s) => s.setRefining)
    const parts: FilterPart[] = []
    if (sort !== 'date' || dir !== 'desc') parts.push({ key: 'sort', label: `${SORTS[sort].label} ${dir === 'asc' ? '↑' : '↓'}`, extra: 0 })
    if (kinds.length) parts.push({ key: 'kind', label: KIND_LABELS[kinds[0]], extra: kinds.length - 1 })
    if (ratings.length) parts.push({ key: 'rating', label: RATING_LABELS[ratings[0]], extra: ratings.length - 1 })
    return (
        <AnimatedHeight>
            {parts.length > 0 && (
                <Box sx={{ paddingBottom: 1.5 }}>
                    <RefineLookContext value={LOOK}>
                        <FilterLine parts={parts} count={count} total={total} onOpen={() => setRefining(true)} onClear={resetWatched} />
                    </RefineLookContext>
                </Box>
            )}
        </AnimatedHeight>
    )
}
