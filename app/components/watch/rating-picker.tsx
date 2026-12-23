'use client'

/**
 * RatingPicker — your rating as one icon that grows into all three choices.
 * At rest only the chosen icon shows; tapping it slides the other two out
 * from either side, and choosing slides them back in. Not rated yet = open.
 * Tapping the current one while open clears it; tapping elsewhere closes it.
 */
import { Box } from '@mui/material'
import { useEffect, useRef, useState } from 'react'

import { colors } from '@/lib/colors'
import { WATCH_RATINGS, type WatchRating } from '@/lib/watch/types'

import { HAIRLINE, plainButtonSx, RATING_LABELS, RatingIcon } from './watch-bits'

/** Height of the box — and of the person's icon beside it. */
export const RATING_SIZE = 32
const TAP = 44
const REST_WIDTH = 34
const PAD_Y = (TAP - RATING_SIZE) / 2
const EASE = '220ms cubic-bezier(0.22, 1, 0.36, 1)'
const calm = { '@media (prefers-reduced-motion: reduce)': { transition: 'none' } } as const

export function RatingPicker({ value, onChange, variant = 'pill' }: {
    value: WatchRating | null
    onChange: (rating: WatchRating | null) => void
    /** pill: one rounded box around the open choices; bare: icons only. */
    variant?: 'pill' | 'bare'
}) {
    const [editing, setEditing] = useState(false)
    const rootRef = useRef<HTMLDivElement>(null)
    const open = editing || value === null
    const boxed = open && variant === 'pill'

    useEffect(() => {
        if (!editing) return
        const onDown = (e: PointerEvent) => {
            if (!rootRef.current?.contains(e.target as Node)) setEditing(false)
        }
        document.addEventListener('pointerdown', onDown)
        return () => document.removeEventListener('pointerdown', onDown)
    }, [editing])

    const onTap = (r: WatchRating) => {
        if (!open) return setEditing(true)
        setEditing(false)
        onChange(r === value ? null : r)
    }

    return (
        <Box
            ref={rootRef}
            role="group"
            aria-label="Your rating"
            // Taller than it looks, for the tap area, without pushing the row
            sx={{ position: 'relative', display: 'inline-flex', alignSelf: 'flex-start', height: TAP, marginY: `-${PAD_Y}px` }}>
            <Box
                aria-hidden
                sx={{
                    position: 'absolute',
                    inset: `${PAD_Y}px 0`,
                    boxSizing: 'border-box',
                    border: HAIRLINE,
                    borderRadius: `${RATING_SIZE / 2}px`,
                    backgroundColor: colors.primaryWhite,
                    boxShadow: `1px 1px 0px ${colors.primaryBlack}`,
                    opacity: boxed ? 1 : 0,
                    transition: `opacity ${EASE}`,
                    ...calm,
                }}
            />
            {WATCH_RATINGS.map((r, i) => {
                const on = value === r
                const shown = open || on
                return (
                    <Box
                        key={r}
                        component="button"
                        type="button"
                        aria-pressed={on}
                        aria-label={open ? RATING_LABELS[r] : `${RATING_LABELS[r]}. Change rating`}
                        aria-hidden={!shown}
                        tabIndex={shown ? 0 : -1}
                        onClick={() => onTap(r)}
                        style={{ width: open ? TAP : on ? REST_WIDTH : 0, opacity: shown ? 1 : 0 }}
                        sx={{
                            ...plainButtonSx,
                            position: 'relative',
                            height: TAP,
                            overflow: 'hidden',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            transition: `width ${EASE}, opacity ${EASE}`,
                            ...calm,
                        }}>
                        <Box
                            aria-hidden
                            component="span"
                            sx={{
                                position: 'absolute',
                                top: PAD_Y + 1,
                                bottom: PAD_Y + 1,
                                left: i === 0 ? 1 : 0,
                                right: i === 2 ? 1 : 0,
                                borderRadius: i === 0 ? '15px 0 0 15px' : i === 2 ? '0 15px 15px 0' : 0,
                                backgroundColor: colors.primaryYellow,
                                opacity: boxed && on ? 1 : 0,
                                transition: `opacity ${EASE}`,
                                ...calm,
                            }}
                        />
                        <Box
                            component="span"
                            sx={{ 'position': 'relative', 'display': 'flex', 'flexShrink': 0, 'transition': 'transform 0.1s', 'button:active > &': { transform: 'scale(0.88)' } }}>
                            <RatingIcon rating={r} size={19} fill={on && !boxed ? colors.primaryYellow : colors.primaryWhite} />
                        </Box>
                    </Box>
                )
            })}
        </Box>
    )
}
