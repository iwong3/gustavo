'use client'

/**
 * TitleActions — what you do with a title: Watched, then the lists it's on.
 *
 * Watched is one button for the whole answer. A tap saves it as watched today
 * and opens it: the ratings slide out to the right, the week opens below, and
 * each saves as it's tapped. Closed again (tap anywhere else) it shows
 * everyone's ratings with the date underneath. Open, the check takes it back.
 */
import { Box } from '@mui/material'
import { IconBookmark, IconCheck, IconChecks, IconDeviceTv, IconPlus } from '@tabler/icons-react'
import { type ReactNode, useCallback, useRef, useState } from 'react'

import { colors, pressIconSx, pressRowSx } from '@/lib/colors'
import { listName } from '@/lib/watch/data'
import { dayText, partSeenText } from '@/lib/watch/list'
import { isAllSeen, isCaughtUp, seasonUnderway, withStatus, withStopped } from '@/lib/watch/progress'
import type { WatchEntry, WatchItem, WatchList, WatchPerson, WatchRating, WatchState } from '@/lib/watch/types'
import { Reveal, REVEAL_EASE, REVEAL_MS } from 'components/reveal'
import { useTapOutside } from 'hooks/use-tap-outside'
import { useToday } from 'hooks/use-today'

import { CheckBox, HAIRLINE, PeopleStickers, plainButtonSx, RATING_LABELS, RatingCells, RatingIcon, roundSx } from './watch-bits'
import { WhenWatched } from './when-watched'

const SIZE = 44
const INNER = SIZE - 2
/** In step with the row that opens below. */
const EASE = `${REVEAL_MS}ms ${REVEAL_EASE}`
const calm = { '@media (prefers-reduced-motion: reduce)': { transition: 'none' } } as const
/** With more than fit, one makes way for a "+2". */
const MAX_RATINGS = 4

const labelSx = {
    maxWidth: 120,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    fontSize: 12,
    fontWeight: 700,
    lineHeight: '16px',
} as const

/** A row of choices under the buttons, as tall as the week. */
const panelSx = {
    border: HAIRLINE,
    borderRadius: '4px',
    backgroundColor: colors.primaryWhite,
    overflow: 'hidden',
} as const

/** Whose rating it is, for the icon beside it. */
export type Person = Omit<WatchPerson, 'id'>

/** Slides its content open and shut sideways. */
function Slide({ shown, children }: { shown: boolean; children: ReactNode }) {
    return (
        <Box
            sx={{
                display: 'grid',
                gridTemplateColumns: shown ? '1fr' : '0fr',
                opacity: shown ? 1 : 0,
                visibility: shown ? 'visible' : 'hidden',
                transition: `grid-template-columns ${EASE}, opacity ${EASE}, visibility ${REVEAL_MS}ms`,
                ...calm,
            }}>
            <Box sx={{ minWidth: 0, overflow: 'hidden', display: 'flex', alignItems: 'center' }}>{children}</Box>
        </Box>
    )
}

export function TitleActions({ item, saved, me, people, canEdit, onList, addTo, entries, onChange, onUnwatch, onRate, onAddTo, onRemove }: {
    item: WatchItem
    saved: boolean
    /** The signed-in person; null while loading. */
    me: Person | null
    /** Everyone else on this list. */
    people: WatchPerson[]
    canEdit: boolean
    /** What the list it's opened from is called. */
    onList: string
    /** Your lists to offer; [] = only this one. */
    addTo: WatchList[]
    /** Where the title is on your lists. */
    entries: WatchEntry[]
    onChange: (state: WatchState) => void
    /** Not watched after all: back to how it was. */
    onUnwatch: () => void
    /** Missing = you're not on this list and haven't rated it. */
    onRate?: (rating: WatchRating | null) => void
    onAddTo: (list: WatchList) => void
    /** Take it off a list; missing `list` = this one. */
    onRemove: (list?: WatchList) => void
}) {
    const today = useToday()
    const [open, setOpen] = useState<'watched' | 'lists' | null>(null)
    const rootRef = useRef<HTMLDivElement>(null)
    useTapOutside(rootRef, open !== null, useCallback(() => setOpen(null), []))

    const isTv = item.title.mediaType === 'tv'
    // Movies are never "watching" (see isWatching)
    const status = !saved || (item.status === 'watching' && !isTv) ? 'to_watch' : item.status
    const watched = status === 'watched'
    const idle = status === 'to_watch'
    const opened = open === 'watched'
    // Partway through a show, one tap can't tell which you mean: it asks
    const partway = isTv && !!item.progress && !watched

    const onWatched = () => {
        if (opened) {
            if (canEdit && watched) onUnwatch()
            return setOpen(null)
        }
        setOpen('watched')
        if (!canEdit || !idle || partway) return
        // Seen it on another list: that's when, not today
        const seen = entries.find((e) => e.status === 'watched' && isAllSeen({ title: item.title, progress: e.progress }))
        onChange(withStatus(item, 'watched', seen ? seen.watchedOn : today))
    }
    const stop = (state: WatchState) => {
        setOpen(null)
        onChange(state)
    }

    const day = item.watchedOn
    const stopped = seasonUnderway(item) ? partSeenText(item) : null
    const label = !watched
        ? status === 'watching' ? 'Watching' : 'Watched'
        : opened
            ? day ? dayText(day, today, true) : 'No date'
            : stopped ?? (day ? dayText(day, today) : 'Watched')
    const Icon = watched ? IconChecks : status === 'watching' ? IconDeviceTv : IconCheck

    // Alone on a list, a thumb says it all; with others, it needs a face
    const rated = idle ? [] : people.filter((p) => item.ratings.some((r) => r.userId === p.id))
    const mine = !idle && item.rating
    const raters = [...(mine && me ? [{ ...me, id: 'me' }] : []), ...rated]
    const ratings = [...(mine ? [{ userId: 'me', rating: mine }] : []), ...item.ratings]
    const shown = raters.length > MAX_RATINGS ? MAX_RATINGS - 1 : MAX_RATINGS
    const extra = raters.length - shown
    const stretched = opened && !idle && !!onRate

    const choices = partway && canEdit && [
        { text: 'Finished', icon: <IconChecks size={17} stroke={2} />, onClick: () => onChange(withStatus(item, 'watched', today)) },
        ...(isCaughtUp(item) ? [] : [
            ...(idle ? [] : [{ text: 'Maybe later', icon: <IconBookmark size={17} />, onClick: () => stop(withStatus(item, 'to_watch', today)) }]),
            {
                text: 'Not for me',
                icon: <RatingIcon rating="down" size={17} />,
                onClick: () => {
                    stop(withStopped(item, today))
                    onRate?.('down')
                },
            },
        ]),
    ]

    const onLists = entries.filter((e) => addTo.some((l) => l.id === e.listId)).length
    const listed = canEdit ? saved : onLists > 0
    const listLabel = !listed ? 'Add to list' : onLists > 1 ? `${onLists} lists` : canEdit ? onList : 'On your list'
    const onListTap = () => {
        if (canEdit && !saved) onChange(withStatus(item, 'to_watch', null))
        if (addTo.length) setOpen(open === 'lists' ? null : 'lists')
        else if (saved) onRemove()
    }

    const canOpen = canEdit || !!onRate
    if (!canEdit && idle && !addTo.length) return null
    return (
        <Box ref={rootRef} component="section">
            <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.75 }}>
                {(canEdit || !idle) && (
                    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                        <Box
                            role="group"
                            aria-label="Watched and rating"
                            sx={{
                                'position': 'relative',
                                'height': SIZE,
                                'boxSizing': 'border-box',
                                'display': 'flex',
                                'border': HAIRLINE,
                                'borderRadius': `${SIZE / 2}px`,
                                'backgroundColor': colors.primaryWhite,
                                'overflow': 'hidden',
                                'transition': 'opacity 0.1s',
                                ...(!opened && canOpen && { '&:active': { opacity: 0.6 } }),
                            }}>
                            <Box
                                component="button"
                                type="button"
                                disabled={!canOpen}
                                aria-expanded={canOpen ? opened : undefined}
                                aria-label={
                                    opened
                                        ? watched && canEdit ? 'Not watched' : 'Close'
                                        : idle ? 'Watched' : `${label}. Change`
                                }
                                onClick={onWatched}
                                sx={{
                                    ...plainButtonSx,
                                    'width': INNER,
                                    'height': INNER,
                                    'flexShrink': 0,
                                    'display': 'flex',
                                    'alignItems': 'center',
                                    'justifyContent': 'center',
                                    'borderRadius': '50%',
                                    'backgroundColor': idle ? 'transparent' : colors.primaryYellow,
                                    'boxShadow': idle ? 'none' : `0 0 0 1px ${colors.primaryBlack}`,
                                    'transition': 'background-color 0.15s',
                                    '&:disabled': { cursor: 'default' },
                                    // Closed, all of it is the button
                                    ...(!opened && { '&::after': { content: '""', position: 'absolute', inset: 0 } }),
                                }}>
                                <Icon size={21} stroke={idle ? 1.9 : 2.2} />
                            </Box>
                            {onRate && (
                                <Slide shown={stretched}>
                                    <RatingCells value={item.rating} onChange={onRate} />
                                </Slide>
                            )}
                            {/* One other person fits beside the choices; more wait until it's closed */}
                            <Slide shown={opened && !!onRate && rated.length === 1}>
                                <Box sx={{ display: 'flex', padding: '0 10px 0 6px' }}>
                                    <PeopleStickers people={rated} ratings={ratings} size={26} />
                                </Box>
                            </Slide>
                            <Slide shown={(!opened || !onRate) && raters.length > 0}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '0 10px 0 8px' }}>
                                    {people.length === 0 && mine ? (
                                        <Box role="img" aria-label={RATING_LABELS[mine]} sx={{ display: 'flex' }}><RatingIcon rating={mine} size={20} /></Box>
                                    ) : (
                                        <PeopleStickers people={raters.slice(0, shown)} ratings={ratings} size={26} />
                                    )}
                                    {extra > 0 && <Box sx={{ fontSize: 12, fontWeight: 700 }}>+{extra}</Box>}
                                </Box>
                            </Slide>
                        </Box>
                        <Box aria-hidden sx={labelSx}>{label}</Box>
                    </Box>
                )}
                {(canEdit || addTo.length > 0) && (
                    <Box
                        component="button"
                        type="button"
                        aria-expanded={addTo.length ? open === 'lists' : undefined}
                        aria-label={listed && !addTo.length ? `Remove from ${onList}` : undefined}
                        onClick={onListTap}
                        sx={{ ...plainButtonSx, ...pressIconSx, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px' }}>
                        <Box sx={roundSx(listed)}>
                            {listed ? <IconBookmark size={21} stroke={2.2} /> : <IconPlus size={21} stroke={1.9} />}
                        </Box>
                        <Box sx={{ ...labelSx, maxWidth: '100%' }}>{listLabel}</Box>
                    </Box>
                )}
            </Box>
            <Reveal open={open === 'lists' || (opened && canEdit && (watched || !!choices))}>
                {opened && (
                    <Box sx={{ paddingTop: 1.5 }}>
                        {watched ? (
                            <WhenWatched
                                start={day}
                                onPick={(watchedOn) => onChange({ status: 'watched', progress: item.progress, watchedOn })}
                            />
                        ) : (
                            <Box sx={{ ...panelSx, height: 48, boxSizing: 'border-box', display: 'flex' }}>
                                {choices && choices.map((c, i) => (
                                    <Box
                                        key={c.text}
                                        component="button"
                                        type="button"
                                        onClick={c.onClick}
                                        sx={{
                                            ...plainButtonSx,
                                            ...pressRowSx,
                                            flex: 1,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: 0.75,
                                            borderLeft: i ? '1px solid' : 'none',
                                            borderColor: 'divider',
                                            fontSize: 13,
                                            fontWeight: 700,
                                            whiteSpace: 'nowrap',
                                        }}>
                                        {c.icon}
                                        {c.text}
                                    </Box>
                                ))}
                            </Box>
                        )}
                    </Box>
                )}
                {open === 'lists' && (
                    <Box sx={{ paddingTop: 1.5 }}>
                        <Box sx={panelSx}>
                            {addTo.map((l, i) => {
                                const on = entries.some((e) => e.listId === l.id)
                                return (
                                    <Box
                                        key={l.id}
                                        component="button"
                                        type="button"
                                        role="checkbox"
                                        aria-checked={on}
                                        onClick={() => (on ? onRemove(l) : onAddTo(l))}
                                        sx={{
                                            ...plainButtonSx,
                                            ...pressRowSx,
                                            width: '100%',
                                            minHeight: 48,
                                            boxSizing: 'border-box',
                                            padding: '6px 11px',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 1.25,
                                            borderTop: i ? '1px solid' : 'none',
                                            borderColor: 'divider',
                                            textAlign: 'left',
                                        }}>
                                        <CheckBox state={on ? 'on' : 'off'} />
                                        <Box sx={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, overflowWrap: 'anywhere' }}>{listName(l)}</Box>
                                    </Box>
                                )
                            })}
                        </Box>
                    </Box>
                )}
            </Reveal>
        </Box>
    )
}
