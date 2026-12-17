'use client'

/**
 * VisaPageCard — Home's page of the passport for the trip you're on: one
 * rubber stamp per trip day that has expenses, with the day's spend.
 *
 * - The stamp's bottom line names the city when the trip spans several
 *   locations; on a one-city trip it names the day's top spot instead.
 * - A day in two cities gets a stamp per city in a double-width slot, so a
 *   busy day takes more of the page; three or more: the first two, then +N.
 * - Past days with nothing logged stay faint ("DAY 2"), future days are
 *   blank numbered slots. Logging late stamps the day after the fact.
 * - Long trips show the days through today and one more row, then "+N".
 *
 * Inks are per city (first city red, then blue…), shapes and tilt vary by
 * day so the page looks hand-stamped. Presentational + gallery-importable:
 * the page builds `page` with lib/visa-page.
 */
import { Box, Typography } from '@mui/material'
import { IconWorld } from '@tabler/icons-react'

import { colors } from '@/lib/colors'
import { STAMP_INKS } from '@/lib/stamp-inks'
import type { VisaCity, VisaDay, VisaPage } from '@/lib/visa-page'
import BoardCard, { StripText, stripNumSx, stripWordSx } from './board-card'

const COLS = 4
const SLOT_H = 64
/** Trips up to this many days show every day; longer ones are cut short. */
const ALL_DAYS_MAX = 16
const PAPER = '#fffdf8'
const SHAPES = ['round', 'square', 'double'] as const
const TILTS = [-9, 5, -4, 7, -6, 3, 8, -3]

const usdWhole = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`

function Stamp({
    day,
    city,
    label,
    ink,
    shape,
    tilt,
    small = false,
}: {
    day: number
    city: VisaCity
    label: string
    ink: string
    shape: (typeof SHAPES)[number]
    tilt: number
    small?: boolean
}) {
    const size = small ? 58 : 62
    return (
        <Box
            aria-hidden
            sx={{
                width: shape === 'round' ? size : small ? 62 : '100%',
                maxWidth: 76,
                height: shape === 'round' ? size : SLOT_H - 6,
                flexShrink: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                paddingX: '4px',
                boxSizing: 'border-box',
                color: ink,
                opacity: 0.88,
                transform: `rotate(${tilt}deg)`,
                ...(shape === 'double'
                    ? { border: `4px double ${ink}`, borderRadius: '14px' }
                    : {
                          border: `2px solid ${ink}`,
                          borderRadius: shape === 'round' ? '50%' : '6px',
                      }),
            }}>
            <Typography sx={{ fontSize: 7.5, fontWeight: 800, letterSpacing: '0.1em', lineHeight: 1.2 }}>
                DAY {day}
            </Typography>
            <Typography sx={{ fontSize: 15, fontWeight: 900, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>
                {usdWhole(city.usd)}
            </Typography>
            <Typography
                sx={{
                    maxWidth: '100%',
                    fontSize: 7.5,
                    fontWeight: 800,
                    letterSpacing: '0.05em',
                    lineHeight: 1.2,
                    textTransform: 'uppercase',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                }}>
                {label}
            </Typography>
        </Box>
    )
}

/** An empty slot: a past day with nothing logged, or a day still to come. */
function EmptySlot({ text, missed, span }: { text: string; missed: boolean; span: number }) {
    return (
        <Box
            sx={{
                gridColumn: `span ${span}`,
                height: SLOT_H,
                display: 'grid',
                placeItems: 'center',
                borderRadius: '6px',
                border: `1px dashed ${missed ? '#b8ab92' : '#ddd0b4'}`,
                fontFamily: 'var(--font-mono, monospace)',
                fontSize: 10,
                fontWeight: 600,
                color: missed ? '#8f7f62' : '#c4b597',
            }}>
            {text}
        </Box>
    )
}

export default function VisaPageCard({
    page,
    today,
    href,
}: {
    page: VisaPage
    /** Local YYYY-MM-DD. */
    today: string
    /** Where the strip goes — the trip's expenses. */
    href: string
}) {
    const { days, multiCity, cityOrder } = page
    const stamped = days.filter((d) => d.cities.length > 0).length
    const todayIdx = days.findIndex((d) => d.date === today)
    const through = todayIdx === -1 ? days.length : todayIdx + 1

    // Long trips: through today, then one more row, then "+N days"
    let shown: VisaDay[] = days
    let hidden = 0
    if (days.length > ALL_DAYS_MAX) {
        const upTo = Math.min(days.length, Math.ceil(through / COLS) * COLS + COLS - 1)
        shown = days.slice(0, upTo)
        hidden = days.length - upTo
    }

    // Slot widths: a multi-city day takes two. One that won't fit at a row's
    // end wraps — and the day before it widens to fill the row, so the page
    // keeps its order with no holes.
    const spans = shown.map((d) => (d.cities.length > 1 ? 2 : 1))
    let col = 0
    spans.forEach((w, i) => {
        if (col + w > COLS && i > 0) {
            spans[i - 1] += COLS - col
            col = 0
        }
        col = (col + w) % COLS
    })

    const inkFor = (name: string) =>
        STAMP_INKS[(name ? (cityOrder.get(name) ?? 0) : 0) % STAMP_INKS.length]
    const labelFor = (c: VisaCity) => (multiCity && c.name ? c.name : c.topSpot || c.name)

    return (
        <BoardCard
            href={href}
            icon={<IconWorld size={14} stroke={2.3} />}
            title="Visa page"
            right={
                <StripText label={`${stamped} of ${days.length} days stamped`}>
                    <Box component="span" sx={stripNumSx}>
                        {stamped}
                    </Box>
                    <Box component="span" sx={stripWordSx}>
                        of {days.length} days
                    </Box>
                </StripText>
            }>
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
                    gap: '6px',
                    margin: -1.5,
                    padding: 1.5,
                    backgroundColor: PAPER,
                }}>
                {shown.map((d, i) => {
                    const span = spans[i]
                    const shape = SHAPES[(d.day - 1) % SHAPES.length]
                    const tilt = TILTS[(d.day - 1) % TILTS.length]
                    if (d.cities.length === 0) {
                        const past = d.date < today
                        return <EmptySlot key={d.date} text={past ? `DAY ${d.day}` : String(d.day)} missed={past} span={span} />
                    }
                    const label = `Day ${d.day}: ${d.cities.map((c) => `${usdWhole(c.usd)}${c.name ? ` in ${c.name}` : ''}`).join(', ')}`
                    if (d.cities.length === 1) {
                        const c = d.cities[0]
                        return (
                            <Box key={d.date} role="img" aria-label={label} sx={{ gridColumn: `span ${span}`, height: SLOT_H, display: 'grid', placeItems: 'center' }}>
                                <Stamp day={d.day} city={c} label={labelFor(c)} ink={inkFor(c.name)} shape={shape} tilt={tilt} />
                            </Box>
                        )
                    }
                    // Two cities (or more): a double slot, stamps slightly overlapping
                    const [a, b] = d.cities
                    const more = d.cities.length - 2
                    return (
                        <Box
                            key={d.date}
                            role="img"
                            aria-label={label}
                            sx={{
                                gridColumn: `span ${span}`,
                                height: SLOT_H,
                                position: 'relative',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}>
                            <Stamp day={d.day} city={a} label={labelFor(a)} ink={inkFor(a.name)} shape="round" tilt={-6} small />
                            <Box sx={{ marginLeft: '-6px', backgroundColor: `${PAPER}99`, borderRadius: '6px' }}>
                                <Stamp day={d.day} city={b} label={labelFor(b)} ink={inkFor(b.name)} shape="square" tilt={7} small />
                            </Box>
                            {more > 0 && (
                                <Typography
                                    sx={{
                                        position: 'absolute',
                                        top: 0,
                                        right: 4,
                                        fontSize: 9,
                                        fontWeight: 800,
                                        paddingX: '4px',
                                        borderRadius: 999,
                                        border: `1.5px solid ${colors.primaryBrown}`,
                                        color: colors.primaryBrown,
                                        backgroundColor: PAPER,
                                    }}>
                                    +{more}
                                </Typography>
                            )}
                        </Box>
                    )
                })}
                {hidden > 0 && <EmptySlot text={`+${hidden} days`} missed={false} span={1} />}
            </Box>
        </BoardCard>
    )
}
