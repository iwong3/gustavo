'use client'

import { Box, Typography } from '@mui/material'
import {
    IconCalendarEvent,
    IconChevronLeft,
    IconChevronRight,
} from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { colors } from '@/lib/colors'
import { fieldShadow, labelSx } from '@/lib/form-styles'

type Props = {
    /** ISO date (YYYY-MM-DD). '' = nothing picked. */
    value: string
    onChange: (iso: string) => void
    label?: string
    required?: boolean
    /** Latest day that can be picked (YYYY-MM-DD). */
    max?: string
    /** Extra control in the header, left of the selected-date text (e.g. a
     *  "Use today?" link). */
    headerExtra?: ReactNode
    /** Two rows in one box instead: the week shown, "No date" and the calendar
     *  over the days (`on` = no date is what's picked; `flush` = no border). */
    noDate?: { on: boolean; flush?: boolean; onPick: () => void }
}

const toDay = (iso: string) => dayjs(iso + 'T00:00:00')

/** "Dec 20 – 26", "Nov 29 – Dec 5"; with the year when it isn't this one. */
function weekText(start: dayjs.Dayjs, today: dayjs.Dayjs) {
    const end = start.add(6, 'day')
    const year = end.isSame(today, 'year') || start.isSame(today, 'year') ? '' : `, ’${end.format('YY')}`
    return `${start.format('MMM D')} – ${end.format(end.isSame(start, 'month') ? 'D' : 'MMM D')}${year}`
}

/** A tap target in the two-row version's top line. */
const topButtonSx = {
    'height': 40,
    'flexShrink': 0,
    'display': 'flex',
    'alignItems': 'center',
    'justifyContent': 'center',
    'margin': 0,
    'padding': 0,
    'border': 0,
    'background': 'none',
    'font': 'inherit',
    'color': colors.primaryBlack,
    'cursor': 'pointer',
    'userSelect': 'none',
    'transition': 'opacity 0.1s',
    '&:active': { opacity: 0.5 },
    '&:disabled': { opacity: 0.25, cursor: 'default' },
} as const

/**
 * The standard date input for page-style forms — a week strip for one-tap
 * picks of nearby dates, plus a calendar button that opens the native picker
 * for anything else. The header shows the selected date as text.
 *
 * Sits first in a form's field order (see code-guide.md § Page-style forms).
 */
export function FormDateField({
    value,
    onChange,
    label = 'Date',
    required = false,
    max,
    headerExtra,
    noDate,
}: Props) {
    const selectedDay = toDay(value)
    const today = dayjs()

    // First day of the week shown in the strip. Paging moves it without
    // touching the value; picking a date re-anchors to that date's week.
    const [weekAnchor, setWeekAnchor] = useState(() =>
        (selectedDay.isValid() ? selectedDay : today).startOf('week')
    )
    // Follow value changes made outside the strip (e.g. a form seeding a
    // different date after mount) — the "adjust state on prop change" pattern,
    // re-anchoring during render rather than in an effect.
    const [prevValue, setPrevValue] = useState(value)
    if (value !== prevValue) {
        setPrevValue(value)
        if (selectedDay.isValid()) setWeekAnchor(selectedDay.startOf('week'))
    }

    const dateInputRef = useRef<HTMLInputElement>(null)

    const weekDays = Array.from({ length: 7 }, (_, i) =>
        weekAnchor.add(i, 'day')
    )

    // Desktop browsers only open the calendar via showPicker(); on iOS the
    // tap lands on the (invisible, full-size) input itself, which opens the
    // native picker without needing this call.
    const openNativePicker = () => {
        try {
            dateInputRef.current?.showPicker()
        } catch {
            // iOS: focusing the input (which the tap already did) opens it
        }
    }

    // Week paging paddle at either end of the strip
    const weekPaddle = (direction: -1 | 1) => (
        <Box
            onClick={() => setWeekAnchor((a) => a.add(direction * 7, 'day'))}
            role="button"
            aria-label={direction > 0 ? 'Next week' : 'Previous week'}
            sx={{
                'display': 'flex',
                'alignItems': 'center',
                'justifyContent': 'center',
                'width': 30,
                'flexShrink': 0,
                'cursor': 'pointer',
                'userSelect': 'none',
                [direction > 0 ? 'borderLeft' : 'borderRight']: '1px solid',
                'borderColor': 'divider',
                '&:active': { backgroundColor: 'rgba(0,0,0,0.06)' },
            }}>
            {direction > 0 ? (
                <IconChevronRight size={16} color={colors.primaryBlack} />
            ) : (
                <IconChevronLeft size={16} color={colors.primaryBlack} />
            )}
        </Box>
    )

    // The real date input sits invisibly on top of the calendar button so the
    // tap hits it directly — iOS opens its native picker from that tap, while
    // desktop needs the explicit showPicker() call. Clipped to the button: iOS
    // can draw it wider than its width, over whatever is next to it.
    const calendarInput = (
        <Box sx={{ position: 'absolute', inset: 0, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <IconCalendarEvent size={noDate ? 19 : 16} color={colors.primaryBlack} />
            <input
                ref={dateInputRef}
                type="date"
                value={value}
                max={max}
                onChange={(e) => onChange(e.target.value)}
                onClick={openNativePicker}
                aria-label="Pick a date"
                style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    minWidth: 0,
                    maxWidth: '100%',
                    height: '100%',
                    opacity: 0,
                    cursor: 'pointer',
                    border: 0,
                    padding: 0,
                }}
            />
        </Box>
    )

    if (noDate) {
        const nextWeek = weekAnchor.add(7, 'day').format('YYYY-MM-DD')
        return (
            <Box
                sx={{
                    padding: '2px 2px 8px',
                    backgroundColor: colors.primaryWhite,
                    ...(!noDate.flush && { border: `1px solid ${colors.primaryBlack}`, borderRadius: '4px' }),
                }}>
                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                    <Box
                        component="button"
                        type="button"
                        aria-label="Previous week"
                        onClick={() => setWeekAnchor((a) => a.subtract(7, 'day'))}
                        sx={{ ...topButtonSx, width: 34 }}>
                        <IconChevronLeft size={18} />
                    </Box>
                    {/* Wide enough for most weeks, so the arrow stays put */}
                    <Box aria-live="polite" sx={{ flexShrink: 0, minWidth: 92, fontSize: 13, fontWeight: 700, textAlign: 'center', whiteSpace: 'nowrap' }}>
                        {weekText(weekAnchor, today)}
                    </Box>
                    <Box
                        component="button"
                        type="button"
                        aria-label="Next week"
                        disabled={max !== undefined && nextWeek > max}
                        onClick={() => setWeekAnchor((a) => a.add(7, 'day'))}
                        sx={{ ...topButtonSx, width: 34 }}>
                        <IconChevronRight size={18} />
                    </Box>
                    <Box sx={{ flex: 1 }} />
                    <Box component="button" type="button" aria-pressed={noDate.on} onClick={noDate.onPick} sx={topButtonSx}>
                        <Box
                            sx={{
                                height: 30,
                                boxSizing: 'border-box',
                                paddingX: '8px',
                                display: 'flex',
                                alignItems: 'center',
                                border: `1px solid ${noDate.on ? colors.primaryBlack : 'transparent'}`,
                                borderRadius: '15px',
                                backgroundColor: noDate.on ? colors.primaryYellow : 'transparent',
                                fontSize: 13,
                                fontWeight: noDate.on ? 700 : 500,
                                whiteSpace: 'nowrap',
                                transition: 'background-color 0.15s, border-color 0.15s',
                            }}>
                            No date
                        </Box>
                    </Box>
                    <Box sx={{ ...topButtonSx, position: 'relative', width: 36 }}>{calendarInput}</Box>
                </Box>
                <Box sx={{ display: 'flex' }}>
                    {weekDays.map((d) => {
                        const iso = d.format('YYYY-MM-DD')
                        const on = iso === value
                        return (
                            <Box
                                key={iso}
                                component="button"
                                type="button"
                                aria-label={d.format('dddd, MMMM D')}
                                aria-pressed={on}
                                disabled={max !== undefined && iso > max}
                                onClick={() => onChange(iso)}
                                sx={{ ...topButtonSx, flex: '1 1 0', minWidth: 0, height: 54, flexDirection: 'column', gap: '3px' }}>
                                <Box sx={{ fontSize: 11, fontWeight: 500, lineHeight: '14px', color: colors.primaryBrown }}>{d.format('dd')}</Box>
                                <Box
                                    sx={{
                                        position: 'relative',
                                        width: 36,
                                        height: 36,
                                        boxSizing: 'border-box',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        border: `1px solid ${on ? colors.primaryBlack : 'transparent'}`,
                                        borderRadius: '50%',
                                        backgroundColor: on ? colors.primaryYellow : 'transparent',
                                        fontSize: 15,
                                        fontWeight: 700,
                                        lineHeight: 1,
                                        transition: 'background-color 0.15s, border-color 0.15s',
                                    }}>
                                    {d.format('D')}
                                    {d.isSame(today, 'day') && (
                                        <Box sx={{ position: 'absolute', bottom: 4, width: 4, height: 4, borderRadius: '50%', backgroundColor: colors.primaryBrown }} />
                                    )}
                                </Box>
                            </Box>
                        )
                    })}
                </Box>
            </Box>
        )
    }

    return (
        <Box>
            <Box
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 1,
                }}>
                <Typography sx={{ ...labelSx, marginBottom: 0 }}>
                    {label}
                    {required ? ' *' : ''}
                </Typography>
                <Box
                    sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1,
                    }}>
                    {headerExtra}
                    {/* Selected date — plain text */}
                    <Typography
                        sx={{
                            fontSize: 13,
                            fontWeight: 600,
                            color: colors.primaryBlack,
                            lineHeight: 1,
                        }}>
                        {selectedDay.isValid()
                            ? selectedDay.format('ddd, MMM D')
                            : 'Pick a date'}
                    </Typography>
                    {/* Full-calendar button */}
                    <Box
                        sx={{
                            'position': 'relative',
                            'display': 'flex',
                            'alignItems': 'center',
                            'justifyContent': 'center',
                            'width': 28,
                            'height': 28,
                            'borderRadius': '4px',
                            'userSelect': 'none',
                            'backgroundColor': colors.primaryWhite,
                            'border': `1px solid ${colors.primaryBlack}`,
                            'boxShadow': fieldShadow,
                            'transition': 'transform 0.1s, box-shadow 0.1s',
                            '&:active': {
                                boxShadow: 'none',
                                transform: 'translate(2px, 2px)',
                            },
                        }}>
                        {calendarInput}
                    </Box>
                </Box>
            </Box>
            <Box
                sx={{
                    display: 'flex',
                    alignItems: 'stretch',
                    backgroundColor: colors.primaryWhite,
                    border: `1px solid ${colors.primaryBlack}`,
                    borderRadius: '4px',
                    boxShadow: fieldShadow,
                    overflow: 'hidden',
                }}>
                {weekPaddle(-1)}
                {weekDays.map((d) => {
                    const isSelected =
                        selectedDay.isValid() && d.isSame(selectedDay, 'day')
                    const isToday = d.isSame(today, 'day')
                    const iso = d.format('YYYY-MM-DD')
                    const tooLate = max !== undefined && iso > max
                    return (
                        <Box
                            key={iso}
                            aria-disabled={tooLate || undefined}
                            onClick={tooLate ? undefined : () => onChange(iso)}
                            sx={{
                                flex: 1,
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '3px',
                                paddingY: 0.75,
                                cursor: tooLate ? 'default' : 'pointer',
                                opacity: tooLate ? 0.35 : 1,
                                userSelect: 'none',
                                backgroundColor: isSelected
                                    ? colors.primaryYellow
                                    : 'transparent',
                                transition: 'background-color 0.15s',
                            }}>
                            <Typography
                                sx={{
                                    fontSize: 9,
                                    fontWeight: 600,
                                    textTransform: 'uppercase',
                                    color: 'text.secondary',
                                    lineHeight: 1,
                                }}>
                                {d.format('dd')}
                            </Typography>
                            <Typography
                                sx={{
                                    fontSize: 14,
                                    fontWeight: 700,
                                    color: colors.primaryBlack,
                                    lineHeight: 1,
                                }}>
                                {d.format('D')}
                            </Typography>
                            {/* Today marker */}
                            <Box
                                sx={{
                                    width: 4,
                                    height: 4,
                                    borderRadius: '50%',
                                    backgroundColor: isToday
                                        ? colors.primaryBrown
                                        : 'transparent',
                                }}
                            />
                        </Box>
                    )
                })}
                {weekPaddle(1)}
            </Box>
        </Box>
    )
}
