'use client'

/** Each side's filter/sort menu, built from the same parts as Expenses' but
 *  dressed as the search field (a little sign) and the tickets (red line): the
 *  button beside the search field, the panel that takes the side's place, and
 *  the line above the titles saying what's on. */
import { Box } from '@mui/material'
import { type ReactNode, useState } from 'react'

import { limelight } from '@/fonts/watch'
import { colors, watchColors } from '@/lib/colors'
import { filterToWatch, filterWatched, genresOf, isToWatch, servicesOf, type SortDir, TO_WATCH_SORTS, type ToWatchSort, WATCHED_SORTS, type WatchedSort } from '@/lib/watch/list'
import type { MediaType, WatchItem, WatchRating } from '@/lib/watch/types'
import { AnimatedHeight } from 'components/animated-height'
import { FilterLine, type FilterPart, OptionCard, OptionRow, RefineButton, type RefineLook, RefineLookContext, RefineSection, RefineShell, SortSection } from 'components/menu/refine-parts'

import { LIT_LINE, littleSignSx, RATING_LABELS, RatingIcon, studLineSx } from './watch-bits'
import { ImdbLogo, TomatoIcon } from './watch-logos'
import { useRefineCount, useWatchViewStore, type WatchSide } from './watch-view-store'

const KINDS: MediaType[] = ['movie', 'tv']
const KIND_LABELS: Record<MediaType, string> = { movie: 'Movies', tv: 'TV' }
// Best first, as you'd look for them
const RATINGS: WatchRating[] = ['two_up', 'up', 'down']

const HIGHEST = { desc: 'highest first', asc: 'lowest first' }
const SORTS: Record<ToWatchSort | WatchedSort, { label: string; hint: Record<SortDir, string>; logo?: ReactNode }> = {
    added: { label: 'Added', hint: { desc: 'newest first', asc: 'oldest first' } },
    date: { label: 'Date', hint: { desc: 'latest first', asc: 'oldest first' } },
    title: { label: 'Title', hint: { asc: 'A–Z', desc: 'Z–A' } },
    imdb: { label: 'IMDb', hint: HIGHEST, logo: <ImdbLogo height={14} /> },
    rt: { label: 'Rotten Tomatoes', hint: HIGHEST, logo: <TomatoIcon score={100} size={17} /> },
    year: { label: 'Year', hint: { desc: 'newest first', asc: 'oldest first' } },
}
const sortOptions = <S extends ToWatchSort | WatchedSort>(sorts: readonly S[]) =>
    sorts.map((field) => ({
        field,
        label: SORTS[field].label,
        glyph: SORTS[field].logo,
        hideLabel: !!SORTS[field].logo,
    }))
const TO_WATCH_OPTIONS = sortOptions(TO_WATCH_SORTS)
const WATCHED_OPTIONS = sortOptions(WATCHED_SORTS)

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

/** For the line on Coming soon's sign. */
const SIGN_LOOK: RefineLook = {
    ...LOOK,
    ink: { strong: colors.primaryWhite, quiet: watchColors.nightText },
    clear: { ...LOOK.clear, borderColor: watchColors.brass, boxShadow: 'none' },
}

/** Beside the search field; the field takes its room while it's away. */
export function WatchRefineButton({ side, shown, onOpen }: { side: WatchSide; shown: boolean; onOpen?: () => void }) {
    const count = useRefineCount(side)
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
function Picks<T extends string>({ label, options, picked, nameOf, leadOf, countOf, onPick, columns = false }: {
    label: string
    options: T[]
    picked: T[]
    nameOf: (option: T) => string
    leadOf?: (option: T) => ReactNode
    countOf: (option: T) => number
    onPick: (picked: T[]) => void
    /** Two across, for a long list of short names. */
    columns?: boolean
}) {
    const [open, setOpen] = useState(true)
    const lastRow = columns ? options.length - (options.length % 2 || 2) : options.length - 1
    if (options.length === 0) return null
    return (
        <RefineSection
            label={label}
            summary={picked.length ? `${nameOf(picked[0])}${picked.length > 1 ? ` +${picked.length - 1}` : ''}` : 'All'}
            isSet={picked.length > 0}
            open={open}
            onToggle={() => setOpen(!open)}>
            <OptionCard all={picked.length === 0} onAll={() => onPick([])}>
                <Box sx={columns ? { 'display': 'grid', 'gridTemplateColumns': 'repeat(2, minmax(0, 1fr))', '& > :nth-of-type(odd)': { borderRight: `1px solid ${colors.primaryBlack}15` } } : undefined}>
                    {options.map((option, i) => {
                        const selected = picked.includes(option)
                        return (
                            <OptionRow
                                key={option}
                                label={nameOf(option)}
                                lead={leadOf?.(option)}
                                selected={selected}
                                count={countOf(option)}
                                last={i >= lastRow}
                                // Kept in the options' order
                                onToggle={() => onPick(options.filter((o) => (o === option ? !selected : picked.includes(o))))}
                            />
                        )
                    })}
                </Box>
            </OptionCard>
        </RefineSection>
    )
}

export function ToWatchRefinePanel({ items }: { items: WatchItem[] }) {
    const { sort, dir, ...picks } = useWatchViewStore((s) => s.toWatch)
    const setToWatch = useWatchViewStore((s) => s.setToWatch)
    const pickSort = useWatchViewStore((s) => s.pickToWatchSort)
    const saved = items.filter(isToWatch)
    const services = servicesOf(saved)
    const countOf = (over: Partial<typeof picks>) => filterToWatch(saved, { ...picks, ...over }).length
    // One from a link, or whose last title has gone, can still be turned off
    const withPicked = (options: string[], picked: string[]) => [...options, ...picked.filter((p) => !options.includes(p))]
    return (
        <RefineLookContext value={LOOK}>
            <RefineShell>
                <SortSection
                    options={TO_WATCH_OPTIONS}
                    field={sort}
                    dir={dir}
                    hint={SORTS[sort].hint[dir]}
                    isDefault={sort === 'added' && dir === 'desc'}
                    onPick={pickSort}
                />
                <Picks
                    label="Type"
                    options={KINDS}
                    picked={picks.kinds}
                    nameOf={(k) => KIND_LABELS[k]}
                    countOf={(k) => countOf({ kinds: [k] })}
                    onPick={(kinds) => setToWatch({ kinds })}
                    columns
                />
                <Picks
                    label="Genre"
                    options={withPicked(genresOf(saved), picks.genres)}
                    picked={picks.genres}
                    nameOf={(g) => g}
                    countOf={(g) => countOf({ genres: [g] })}
                    onPick={(genres) => setToWatch({ genres })}
                    columns
                />
                <Picks
                    label="Streaming on"
                    options={withPicked(services.map((s) => s.key), picks.services)}
                    picked={picks.services}
                    nameOf={(key) => services.find((s) => s.key === key)?.name ?? key}
                    countOf={(key) => countOf({ services: [key] })}
                    onPick={(picked) => setToWatch({ services: picked })}
                    columns
                />
            </RefineShell>
        </RefineLookContext>
    )
}

export function WatchedRefinePanel({ items }: { items: WatchItem[] }) {
    const { kinds, ratings, sort, dir } = useWatchViewStore((s) => s.watched)
    const setWatched = useWatchViewStore((s) => s.setWatched)
    const pickSort = useWatchViewStore((s) => s.pickWatchedSort)
    const watched = items.filter((i) => i.status === 'watched')
    return (
        <RefineLookContext value={LOOK}>
            <RefineShell>
                <SortSection
                    options={WATCHED_OPTIONS}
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

/** "Comedy +1"; none picked = nothing to say. */
const partOf = (key: string, names: string[]): FilterPart[] => (names.length ? [{ key, label: names[0], extra: names.length - 1 }] : [])
const sortPart = (sort: ToWatchSort | WatchedSort, dir: SortDir, usual: ToWatchSort | WatchedSort) =>
    partOf('sort', sort === usual && dir === 'desc' ? [] : [`${SORTS[sort].label} ${dir === 'asc' ? '↑' : '↓'}`])

/** What's on; nothing while everything shows in the usual order. */
function WhatsOn({ look, parts, padding, ...line }: {
    look: RefineLook
    parts: FilterPart[]
    /** Around the line, so its space goes with it. */
    padding: string
    count: number
    total: number
    onClear: () => void
}) {
    const setRefining = useWatchViewStore((s) => s.setRefining)
    return (
        <AnimatedHeight>
            {parts.length > 0 && (
                <Box sx={{ padding }}>
                    <RefineLookContext value={look}>
                        <FilterLine parts={parts} onOpen={() => setRefining(true)} {...line} />
                    </RefineLookContext>
                </Box>
            )}
        </AnimatedHeight>
    )
}

/** On Coming soon's sign. `saved`: all that's on it. */
export function ToWatchFilterLine({ count, saved }: { count: number; saved: WatchItem[] }) {
    const { kinds, genres, services, sort, dir } = useWatchViewStore((s) => s.toWatch)
    const resetToWatch = useWatchViewStore((s) => s.resetToWatch)
    const known = services.length ? servicesOf(saved) : []
    return (
        <WhatsOn
            look={SIGN_LOOK}
            parts={[
                ...sortPart(sort, dir, 'added'),
                ...partOf('kind', kinds.map((k) => KIND_LABELS[k])),
                ...partOf('genre', genres),
                ...partOf('service', services.map((key) => known.find((s) => s.key === key)?.name ?? key)),
            ]}
            padding="4px 12px 8px"
            count={count}
            total={saved.length}
            onClear={resetToWatch}
        />
    )
}

/** Above the watched list. */
export function WatchedFilterLine({ count, total }: { count: number; total: number }) {
    const { kinds, ratings, sort, dir } = useWatchViewStore((s) => s.watched)
    const resetWatched = useWatchViewStore((s) => s.resetWatched)
    return (
        <WhatsOn
            look={LOOK}
            parts={[
                ...sortPart(sort, dir, 'date'),
                ...partOf('kind', kinds.map((k) => KIND_LABELS[k])),
                ...partOf('rating', ratings.map((r) => RATING_LABELS[r])),
            ]}
            padding="0 0 12px"
            count={count}
            total={total}
            onClear={resetWatched}
        />
    )
}
