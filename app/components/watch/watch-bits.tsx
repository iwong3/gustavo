'use client'

/** Small pieces every Watch screen shares: covers, score badges, thumbs, chips. */
import { Box } from '@mui/material'
import { IconThumbDown, IconThumbUp } from '@tabler/icons-react'
import Link from 'next/link'
import { type MouseEvent, type ReactNode, useState } from 'react'

import { cardSx, colors, hardShadow, pressRowSx, watchColors } from '@/lib/colors'
import { WATCH_RATINGS, type MediaTitle, type WatchPerson, type WatchRating } from '@/lib/watch/types'
import { InitialsIcon } from 'utils/icons'

import { ImdbLogo, TomatoIcon } from './watch-logos'

export const HAIRLINE = `1px solid ${colors.primaryBlack}`

/** The colour of the list you're in, set by listTintSx around it. */
export const LIST_TINT = `var(--watch-tint, ${watchColors.tint})`
export const listTintSx = (color: string | undefined) => ({ '--watch-tint': color ?? watchColors.tint })

/** Unstyled <button> base. */
export const plainButtonSx = {
    font: 'inherit',
    color: 'inherit',
    cursor: 'pointer',
    margin: 0,
    padding: 0,
    border: 'none',
    background: 'none',
} as const

/** A strip across the page, edge to edge (Watch pages pad by 2). */
export const bandSx = {
    marginX: -2,
    backgroundColor: colors.primaryWhite,
    borderTop: HAIRLINE,
    borderBottom: HAIRLINE,
} as const

/** Rows split by hairlines, straight on the page — a list isn't a card here. */
export const flatListSx = {
    ...bandSx,
    '& > * + *': { borderTop: HAIRLINE },
} as const

/** A ticket's right end, past the dashed line. */
export const stubSx = {
    width: 62,
    flexShrink: 0,
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    borderLeft: `2px dashed ${colors.primaryBlack}`,
} as const

/** A stub you tap: what you'd do with this title next. */
export function StubButton({ label, expanded, on, onClick, children }: {
    label: string
    /** It opens a panel under the ticket: whether that's open. */
    expanded?: boolean
    /** Filled yellow. */
    on: boolean
    onClick: () => void
    children: ReactNode
}) {
    return (
        <Box
            component="button"
            type="button"
            aria-label={label}
            aria-expanded={expanded}
            onClick={onClick}
            sx={{
                ...plainButtonSx,
                ...stubSx,
                'gap': 0.25,
                'fontSize': 12,
                'fontWeight': 700,
                'backgroundColor': on ? colors.primaryYellow : colors.primaryWhite,
                'transition': 'background-color 0.1s',
                '&:active': { backgroundColor: on ? colors.primaryWhite : colors.primaryYellow },
            }}>
            {children}
        </Box>
    )
}

/** A title as a ticket: cover and text open it, the stub acts on it. Every
 *  search result and watched title is one. */
export function Ticket({ href, title, aside, stub, below, children }: {
    href: string
    title: Pick<MediaTitle, 'title' | 'posterPath'>
    /** Beside the name, at the right. */
    aside?: ReactNode
    stub?: ReactNode
    /** Opens under the ticket, inside its border. */
    below?: ReactNode
    children: ReactNode
}) {
    return (
        <Box
            sx={{ ...cardSx, overflow: 'hidden' }}>
            <Box sx={{ display: 'flex' }}>
                <Box
                    component={Link}
                    href={href}
                    prefetch={false}
                    data-href={href}
                    sx={{
                        ...pressRowSx,
                        flex: 1,
                        minWidth: 0,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.5,
                        padding: 1.25,
                        color: 'inherit',
                        textDecoration: 'none',
                    }}>
                    <Poster title={title} width={46} />
                    <Box sx={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                        <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1.5 }}>
                            <Box sx={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{title.title}</Box>
                            {aside && <Box sx={{ flexShrink: 0, fontSize: 13, whiteSpace: 'nowrap' }}>{aside}</Box>}
                        </Box>
                        {children}
                    </Box>
                </Box>
                {stub}
            </Box>
            {below}
        </Box>
    )
}

/** The date panel under a ticket. */
export const ticketPanelSx = { padding: 1.25, borderTop: HAIRLINE } as const

/** Tickets one under another. */
export const ticketListSx = { display: 'flex', flexDirection: 'column', gap: 1.25 } as const

/** A title's cover, straight from TMDB's image servers (not next/image: that
 *  would count against Vercel's image quota). No cover → its name. */
export function Poster({ title, width, shadow }: {
    title: Pick<MediaTitle, 'title' | 'posterPath'>
    /** 'fill' = as wide as what it's in. */
    width: number | 'fill'
    shadow?: boolean
}) {
    const [failed, setFailed] = useState<string | null>(null)
    const path = title.posterPath
    const large = width === 'fill' || width > 92
    return (
        <Box
            sx={{
                ...(width === 'fill' ? { width: '100%', aspectRatio: '2 / 3' } : { width, height: width * 1.5 }),
                boxSizing: 'border-box',
                flexShrink: 0,
                overflow: 'hidden',
                border: HAIRLINE,
                borderRadius: '3px',
                backgroundColor: LIST_TINT,
                ...(shadow && { boxShadow: `3px 3px 0px ${colors.primaryBlack}` }),
            }}>
            {path && failed !== path ? (
                <img
                    src={`https://image.tmdb.org/t/p/${large ? 'w342' : 'w185'}${path}`}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    onError={() => setFailed(path)}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
            ) : (
                <Box
                    aria-hidden
                    sx={{
                        height: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 0.5,
                        fontSize: large ? 15 : 9,
                        fontWeight: 700,
                        lineHeight: 1.15,
                        textAlign: 'center',
                        overflowWrap: 'anywhere',
                    }}>
                    {title.title}
                </Box>
            )}
        </Box>
    )
}

/** IMDb and Rotten Tomatoes, whichever exist; nothing when neither does. */
export function Scores({ title, small = false, color = colors.primaryBlack }: { title: MediaTitle; small?: boolean; color?: string }) {
    const { imdbRating, rtScore } = title
    if (imdbRating === null && rtScore === null) return null
    const scoreSx = { display: 'flex', alignItems: 'center', gap: small ? '3px' : 0.5 } as const
    return (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: small ? '6px' : 1, fontSize: small ? 12 : 13, fontWeight: 700, lineHeight: small ? '16px' : '20px', color }}>
            {imdbRating !== null && <Box sx={scoreSx}><ImdbLogo height={small ? 12 : 15} />{imdbRating.toFixed(1)}</Box>}
            {rtScore !== null && <Box sx={scoreSx}><TomatoIcon score={rtScore} size={small ? 14 : 17} />{rtScore}%</Box>}
        </Box>
    )
}

/** A row's third line: the critics' scores, then a hairline and what
 *  follows (your ratings, or where it's streaming). */
export function RatingsLine({ title, children }: { title: MediaTitle; children?: ReactNode }) {
    const scored = title.imdbRating !== null || title.rtScore !== null
    if (!scored && !children) return null
    return (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 7px', minHeight: 22 }}>
            <Scores title={title} />
            {scored && children && <Box aria-hidden sx={{ width: '1px', height: 16, backgroundColor: colors.primaryBrown, opacity: 0.4 }} />}
            {children}
        </Box>
    )
}

export const RATING_LABELS: Record<WatchRating, string> = {
    down: 'Not for me',
    up: 'Liked it',
    two_up: 'Loved it',
}

export function RatingIcon({ rating, size = 18, fill }: { rating: WatchRating; size?: number; fill?: string }) {
    const color = fill ?? (rating === 'down' ? colors.primaryWhite : colors.primaryYellow)
    if (rating === 'down') return <IconThumbDown size={size} stroke={1.7} fill={color} />
    if (rating === 'up') return <IconThumbUp size={size} stroke={1.7} fill={color} />
    return (
        <Box
            component="span"
            sx={{
                'position': 'relative',
                'display': 'block',
                'flexShrink': 0,
                'width': size * 1.45,
                'height': size * 1.12,
                '& svg': { position: 'absolute' },
            }}>
            <IconThumbUp size={size} stroke={1.7} fill={color} style={{ right: 0, top: 0 }} />
            <IconThumbUp size={size} stroke={1.7} fill={color} style={{ left: 0, bottom: 0 }} />
        </Box>
    )
}

export function PersonIcon({ person, size }: { person: Omit<WatchPerson, 'id'>; size: number }) {
    return (
        <InitialsIcon
            name={person.firstName}
            initials={person.initials}
            iconColor={person.iconColor}
            sx={{ width: size, height: size, boxSizing: 'border-box', flexShrink: 0, fontSize: size > 28 ? 12 : size > 22 ? 10 : 9 }}
        />
    )
}

const FACES = 3

/** People's icons, overlapping; past three, the rest are a "+2". */
export function Faces({ people, size }: { people: WatchPerson[]; size: number }) {
    const more = people.length - FACES
    return (
        <Box
            role="img"
            aria-label={people.map((p) => p.firstName).join(', ')}
            sx={{ 'display': 'flex', 'flexShrink': 0, '& > * + *': { marginLeft: '-7px' } }}>
            {people.slice(0, more > 0 ? FACES - 1 : FACES).map((p) => (
                <PersonIcon key={p.id} person={p} size={size} />
            ))}
            {more > 0 && (
                <PersonIcon person={{ firstName: '', initials: `+${more + 1}`, iconColor: colors.primaryWhite }} size={size} />
            )}
        </Box>
    )
}

/** Each person who rated it, beside what they gave it. */
export function PeopleRatings({ people, ratings, size }: {
    people: WatchPerson[]
    ratings: { userId: string; rating: WatchRating }[]
    /** The person's icon; the thumb scales with it. */
    size: number
}) {
    return people.map((p) => {
        const rating = ratings.find((r) => r.userId === p.id)?.rating
        if (!rating) return null
        return (
            <Box key={p.id} role="img" aria-label={`${p.firstName}: ${RATING_LABELS[rating]}`} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexShrink: 0 }}>
                <PersonIcon person={p} size={size} />
                <RatingIcon rating={rating} size={Math.round(size * 0.55) + 2} />
            </Box>
        )
    })
}

/** PeopleRatings for a row: the thumb is a sticker on the person's icon. */
export function PeopleStickers({ people, ratings }: Pick<Parameters<typeof PeopleRatings>[0], 'people' | 'ratings'>) {
    return people.map((p) => {
        const rating = ratings.find((r) => r.userId === p.id)?.rating
        if (!rating) return null
        return (
            <Box key={p.id} role="img" aria-label={`${p.firstName}: ${RATING_LABELS[rating]}`} sx={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                <PersonIcon person={p} size={22} />
                <Box sx={{ position: 'relative', marginLeft: '-6px' }}><RatingIcon rating={rating} size={13} /></Box>
            </Box>
        )
    })
}

/** The three choices with their names, in one rounded box. Tapping the
 *  current one clears it. (On a title's page: RatingPicker.) */
export function RatingButtons({ value, onChange }: {
    value: WatchRating | null
    onChange: (rating: WatchRating | null) => void
}) {
    return (
        <Box
            role="group"
            aria-label="Your rating"
            sx={{ ...hardShadow, display: 'flex', height: 44, boxSizing: 'border-box', borderRadius: '22px', overflow: 'hidden', backgroundColor: colors.primaryWhite }}>
            {WATCH_RATINGS.map((r, i) => {
                const on = value === r
                return (
                    <Box
                        key={r}
                        component="button"
                        type="button"
                        aria-pressed={on}
                        onClick={() => onChange(on ? null : r)}
                        sx={{
                            ...plainButtonSx,
                            flex: 1,
                            borderLeft: i ? HAIRLINE : 'none',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 0.75,
                            fontSize: 12,
                            fontWeight: 700,
                            whiteSpace: 'nowrap',
                            'backgroundColor': on ? colors.primaryYellow : 'transparent',
                            'transition': 'background-color 0.1s',
                            '&:active': { backgroundColor: colors.primaryYellow },
                        }}>
                        <RatingIcon rating={r} fill={on ? colors.primaryWhite : undefined} />
                        {RATING_LABELS[r]}
                    </Box>
                )
            })}
        </Box>
    )
}

export function Chip({ on, onClick, label, children }: {
    on: boolean
    onClick: (e: MouseEvent<HTMLElement>) => void
    /** Name for an icon-only chip. */
    label?: string
    children: ReactNode
}) {
    return (
        <Box
            component="button"
            type="button"
            aria-pressed={on}
            aria-label={label}
            onClick={onClick}
            sx={{
                ...plainButtonSx,
                height: 36,
                boxSizing: 'border-box',
                flexShrink: 0,
                paddingX: 1.5,
                display: 'flex',
                alignItems: 'center',
                gap: 0.75,
                fontSize: 13,
                fontWeight: on ? 700 : 500,
                whiteSpace: 'nowrap',
                border: HAIRLINE,
                borderRadius: '4px',
                color: colors.primaryBlack,
                backgroundColor: on ? colors.primaryYellow : colors.primaryWhite,
                transition: 'transform 0.1s',
                '&:active': { transform: 'scale(0.96)' },
            }}>
            {children}
        </Box>
    )
}

export function SectionHead({ title, right }: { title: string; right?: string }) {
    return (
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Box component="h2" sx={{ margin: 0, fontSize: 16, fontWeight: 700, lineHeight: 1.2 }}>
                {title}
            </Box>
            {right && <Box sx={{ fontSize: 13, color: colors.primaryBrown }}>{right}</Box>}
        </Box>
    )
}

/** An empty side: one line, plus an optional way forward. */
export function EmptyNote({ children }: { children: ReactNode }) {
    return (
        <Box sx={{ paddingY: 3, textAlign: 'center', fontSize: 14, color: colors.primaryBrown }}>
            {children}
        </Box>
    )
}
