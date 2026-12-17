'use client'

/**
 * WorkoutsCard — the home page's workout launcher, in a departures-board
 * frame (BoardCard) whose strip carries "X ON · Y OFF": workout days vs
 * rest days over the last 30 days.
 *
 * Top: a + (opens a blank workout form) and your routines (workout presets)
 * — one tap logs today's workout from the routine, exactly like the chips on
 * the Health page, and styled like them.
 * Below, the history strip: each muscle group by its full name, in two
 * columns (down the left, then the right) in the Health page's order
 * (DAYS_SINCE_ORDER — fixed, never re-sorted), each with its last 14 days as
 * tiny cells (filled = trained that day) and the days since, tinted on a
 * warm cream → coral ramp. Half the height of one row per group.
 *
 * Presentational + gallery-importable: data and the apply handler come in via
 * props (the page owns the mutation + Undo toast); `today` pins the strip.
 */
import { Box, Typography } from '@mui/material'
import { IconBarbell, IconPlus } from '@tabler/icons-react'
import Link from 'next/link'
import { useMemo } from 'react'

import { colors, healthColors, pressShadowSx } from '@/lib/colors'
import type { DaysSince, Workout, WorkoutPreset } from '@/lib/health-types'
import {
    OVERDUE_DAYS,
    trainedDatesByGroup,
    windowDates,
} from '@/lib/health/days-since'
import { DAYS_SINCE_ORDER } from '@/lib/health/muscle-groups'
import BoardCard, { StripText, stripNumSx, stripWordSx } from './board-card'
import { FROM_HOME } from './home-utils'

/** The quick-log row's + circle; routine chips are CHIP_H. */
const CONTROL_H = 26
const CHIP_H = 24
/** Days in the history strip. */
const STRIP_DAYS = 14
/** The rolling window for workout days vs rest days — the Health page's
 *  30-day stats window, so the counts match its workout / rest pill. */
const WINDOW_DAYS = 30

/**
 * Row colours: one warm ramp (cream → peach → coral) rather than the Health
 * page's green/orange/red, so the card stays in one colour family under its
 * orange header — the darker the row, the more it needs you. The status dot
 * keeps the Health page's colours. Day-count text is darkened per band.
 */
function rowTone(days: number | null) {
    if (days === null) return { bg: '#faf6ee', text: '#9a8d78' }
    if (days <= 3) return { bg: '#fff4e3', text: '#5f6b2a' }
    if (days < OVERDUE_DAYS) return { bg: '#ffd9a8', text: '#8a4b12' }
    return { bg: '#ffab91', text: '#8c1d0e' }
}

/**
 * Workout days vs rest days over the last WINDOW_DAYS, as text in the header
 * strip — "5 ON · 25 OFF", the ON count in deep orange so it's where the eye
 * lands. No pill: one less box in the header.
 */
function OnOffCount({
    workoutDays,
    restDays,
}: {
    workoutDays: number
    restDays: number
}) {
    return (
        <StripText
            label={`Last ${WINDOW_DAYS} days: ${workoutDays} on, ${restDays} off`}>
            <Box component="span" sx={{ ...stripNumSx, color: '#d9480f' }}>
                {workoutDays}
            </Box>
            <Box component="span" sx={stripWordSx}>
                On
            </Box>
            <Box
                component="span"
                sx={{ ...stripWordSx, color: '#a8865a', marginX: '2px' }}
                aria-hidden="true">
                ·
            </Box>
            <Box
                component="span"
                sx={{ ...stripNumSx, color: colors.primaryBlack }}>
                {restDays}
            </Box>
            <Box component="span" sx={stripWordSx}>
                Off
            </Box>
        </StripText>
    )
}

export default function WorkoutsCard({
    daysSince,
    workouts,
    today,
    presets,
    applyingId,
    appliedId,
    onApplyPreset,
}: {
    daysSince: DaysSince[]
    /** Recent workouts — at least the last STRIP_DAYS days. */
    workouts: Workout[]
    /** Local YYYY-MM-DD; the strip's last cell. */
    today: string
    presets: WorkoutPreset[]
    /** Routine whose log request is in flight. */
    applyingId: number | null
    /** Routine logged from here this session — its chip turns green. */
    appliedId: number | null
    onApplyPreset: (preset: WorkoutPreset) => void
}) {
    const daysByGroup = useMemo(
        () => new Map(daysSince.map((d) => [d.muscleGroup, d.daysSince])),
        [daysSince]
    )
    const dates = useMemo(() => windowDates(today, STRIP_DAYS), [today])
    const trained = useMemo(() => trainedDatesByGroup(workouts), [workouts])
    const monthDates = useMemo(() => windowDates(today, WINDOW_DAYS), [today])
    const workoutDates = useMemo(
        () => new Set(workouts.map((w) => w.date)),
        [workouts]
    )
    const workoutDays = monthDates.filter((d) => workoutDates.has(d)).length
    const busy = applyingId !== null

    return (
        <BoardCard
            href="/gustavo/health/exercise"
            headerBg={healthColors.workouts}
            icon={<IconBarbell size={14} stroke={2.3} />}
            title="Workouts"
            right={
                <OnOffCount
                    workoutDays={workoutDays}
                    restDays={WINDOW_DAYS - workoutDays}
                />
            }>
            {/* Log row: + opens a blank workout; each routine logs today's
                workout from it in one tap. Styled like the Health page's row. */}
            <Box
                sx={{
                    'display': 'flex',
                    'alignItems': 'center',
                    'gap': 1,
                    'overflowX': 'auto',
                    // Bleed to the card edge so chips scroll under it; leave
                    // room for their hard shadows
                    'marginX': -1.5,
                    'paddingX': 1.5,
                    'paddingBottom': 0.5,
                    'scrollbarWidth': 'none',
                    '&::-webkit-scrollbar': { display: 'none' },
                }}>
                <Box
                    component={Link}
                    href={`/gustavo/health/exercise/new?${FROM_HOME}`}
                    aria-label="Log a workout"
                    sx={{
                        // No routines: the + would sit alone, so it grows a label
                        ...(presets.length === 0
                            ? {
                                  gap: 0.5,
                                  paddingX: 1.5,
                                  fontSize: 13,
                                  fontWeight: 600,
                                  textDecoration: 'none',
                              }
                            : { width: CONTROL_H }),
                        height: CONTROL_H,
                        flexShrink: 0,
                        borderRadius: 999,
                        backgroundColor: colors.primaryYellow,
                        border: `1.5px solid ${colors.primaryBlack}`,
                        boxShadow: `2px 2px 0px ${colors.primaryBlack}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: colors.primaryBlack,
                        ...pressShadowSx,
                    }}>
                    <IconPlus size={14} stroke={2.6} />
                    {presets.length === 0 && 'Log workout'}
                </Box>
                {presets.map((preset) => {
                    return (
                        <Box
                            key={preset.id}
                            component="button"
                            type="button"
                            disabled={busy}
                            onClick={() => onApplyPreset(preset)}
                            sx={{
                                'display': 'flex',
                                'alignItems': 'center',
                                'gap': 0.75,
                                'height': CHIP_H,
                                'flexShrink': 0,
                                'paddingX': 1,
                                'font': 'inherit',
                                'fontSize': 11.5,
                                'fontWeight': 600,
                                'whiteSpace': 'nowrap',
                                'color': colors.primaryBlack,
                                'border': `1.5px solid ${colors.primaryBlack}`,
                                'boxShadow': `1.5px 1.5px 0px ${colors.primaryBlack}`,
                                'borderRadius': '4px',
                                'backgroundColor':
                                    applyingId === preset.id
                                        ? colors.primaryYellow
                                        : appliedId === preset.id
                                          ? '#c8e6c9'
                                          : colors.primaryWhite,
                                'opacity':
                                    busy && applyingId !== preset.id ? 0.5 : 1,
                                'cursor': busy ? 'default' : 'pointer',
                                'transition': 'all 0.15s',
                                '&:active': {
                                    boxShadow: `0.5px 0.5px 0px ${colors.primaryBlack}`,
                                    transform: 'translate(1px, 1px)',
                                },
                            }}>
                            {preset.name}
                        </Box>
                    )
                })}
            </Box>

            {/* History strip — fixed Health-page order, down the left column
                then the right; each cell tinted by its status so the state
                reads at a glance. Bleeds out of the body padding to the card's
                sides and bottom; 2px of card white separates the cells. */}
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gridTemplateRows: `repeat(${Math.ceil(DAYS_SINCE_ORDER.length / 2)}, auto)`,
                    gridAutoFlow: 'column',
                    gap: '2px',
                    marginX: -1.5,
                    marginBottom: -1.5,
                }}>
                {DAYS_SINCE_ORDER.map((group) => {
                    const days = daysByGroup.get(group) ?? null
                    const overdueRow = days !== null && days >= OVERDUE_DAYS
                    const tone = rowTone(days)
                    const hit = trained.get(group)
                    return (
                        <Box
                            key={group}
                            sx={{
                                // Name and days on top, the 14 days under them
                                display: 'grid',
                                gridTemplateColumns: 'minmax(0, 1fr) auto',
                                alignItems: 'center',
                                columnGap: 0.75,
                                rowGap: '4px',
                                paddingX: 1,
                                paddingY: '6px',
                                minWidth: 0,
                                backgroundColor: tone.bg,
                            }}>
                            <Typography
                                sx={{
                                    gridColumn: 1,
                                    gridRow: 1,
                                    fontSize: 12.5,
                                    lineHeight: 1.2,
                                    fontWeight: overdueRow ? 600 : 400,
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                }}>
                                {group}
                            </Typography>
                            <Box
                                aria-label={`${group}: trained ${hit?.size ?? 0} of the last ${STRIP_DAYS} days`}
                                sx={{
                                    gridColumn: '1 / -1',
                                    gridRow: 2,
                                    display: 'grid',
                                    gridTemplateColumns: `repeat(${STRIP_DAYS}, minmax(0, 1fr))`,
                                    gap: '1px',
                                }}>
                                {dates.map((date, i) => (
                                    <Box
                                        key={date}
                                        sx={{
                                            height: 7,
                                            borderRadius: '1px',
                                            // Empty cells: a see-through wash so they sit on any tint
                                            backgroundColor: hit?.has(date)
                                                ? colors.primaryBrown
                                                : 'rgba(83, 59, 35, 0.13)',
                                            ...(i === dates.length - 1 && {
                                                outline: `1px solid ${colors.primaryBlack}`,
                                            }),
                                        }}
                                    />
                                ))}
                            </Box>
                            <Typography
                                sx={{
                                    gridColumn: 2,
                                    gridRow: 1,
                                    lineHeight: 1.2,
                                    textAlign: 'right',
                                    fontFamily: 'var(--font-mono, monospace)',
                                    fontSize: 11.5,
                                    fontWeight: overdueRow ? 700 : 500,
                                    color: tone.text,
                                    fontVariantNumeric: 'tabular-nums',
                                }}>
                                {days === null ? '—' : `${days}d`}
                            </Typography>
                        </Box>
                    )
                })}
            </Box>
        </BoardCard>
    )
}
