'use client'

/**
 * WeightCard — Home's weigh-in, in a BoardCard frame whose strip shows the
 * 7-day average. Today's number sits big in the middle, between your last
 * weigh-in (left) and a small Log button (right), with a drag ruler under it:
 * slide the tape sideways to move in 0.1 lb steps, like a bathroom scale's
 * dial. It starts on your last weight, so most days it's a nudge and a tap.
 *
 * Once today is logged the button reads Logged; move the ruler and it turns
 * into Update (that log, not a second one).
 *
 * Presentational + gallery-importable: logs come in via props and saving goes
 * out through `onSave`, so the page owns the request.
 */
import { Box, Typography } from '@mui/material'
import { IconCheck, IconScale } from '@tabler/icons-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { colors, healthColors, pressShadowSx, weightColors } from '@/lib/colors'
import type { WeightLog } from '@/lib/health-types'
import BoardCard, { StripText, stripNumSx, stripWordSx } from './board-card'
import { lcdDayLabel } from './home-utils'

/** Ruler scale: one pound of tape is this wide, so 0.1 lb is 9px. */
const PX_PER_LB = 90
const MIN_LBS = 50
const MAX_LBS = 600
/** Ticks drawn either side of the needle, in pounds — past the ruler's edges. */
const TICK_SPAN_LBS = 2.2
/** Axis-lock distance (touch gesture conventions). */
const LOCK_PX = 5
const BTN_H = 30

const round1 = (n: number) => Math.round(n * 10) / 10
const clamp = (n: number) => Math.min(MAX_LBS, Math.max(MIN_LBS, n))

/**
 * The tape. Drag it sideways (touch or mouse) or use the arrow keys; the
 * value snaps to 0.1 lb while the tape itself follows the finger. Claims
 * horizontal drags (pan-y + preventDefault after the axis lock), so Home's
 * page swipe yields to it; vertical drags scroll the page as usual.
 */
function ScaleRuler({ value, onChange }: { value: number; onChange: (lbs: number) => void }) {
    const ref = useRef<HTMLDivElement>(null)
    // The tape's exact position while dragging; null = resting on `value`
    const [live, setLive] = useState<number | null>(null)
    const pos = live ?? value

    const latest = useRef({ value, onChange })
    useEffect(() => {
        latest.current = { value, onChange }
    })

    useEffect(() => {
        const el = ref.current
        if (!el) return
        let x0 = 0
        let y0 = 0
        let start = 0
        let axis: 'x' | 'y' | null = null
        let mouseDown = false

        const follow = (x: number) => {
            const v = clamp(start - (x - x0) / PX_PER_LB)
            setLive(v)
            const snapped = round1(v)
            if (snapped !== latest.current.value) latest.current.onChange(snapped)
        }
        const begin = (x: number, y: number) => {
            x0 = x
            y0 = y
            start = latest.current.value
            axis = null
        }
        const finish = () => {
            axis = null
            mouseDown = false
            setLive(null)
        }

        const onTouchStart = (e: TouchEvent) => begin(e.touches[0].clientX, e.touches[0].clientY)
        const onTouchMove = (e: TouchEvent) => {
            if (e.defaultPrevented) return
            const { clientX: x, clientY: y } = e.touches[0]
            if (axis === null) {
                const dx = x - x0
                const dy = y - y0
                if (Math.abs(dx) < LOCK_PX && Math.abs(dy) < LOCK_PX) return
                axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
            }
            if (axis !== 'x') return
            if (e.cancelable) e.preventDefault()
            follow(x)
        }
        const onTouchEnd = () => finish()

        // Mouse (desktop): plain drag; touch goes through the listeners above
        const onPointerDown = (e: PointerEvent) => {
            if (e.pointerType !== 'mouse') return
            mouseDown = true
            begin(e.clientX, e.clientY)
            el.setPointerCapture(e.pointerId)
        }
        const onPointerMove = (e: PointerEvent) => {
            if (mouseDown) follow(e.clientX)
        }
        const onPointerUp = (e: PointerEvent) => {
            if (e.pointerType === 'mouse' && mouseDown) finish()
        }

        el.addEventListener('touchstart', onTouchStart, { passive: true })
        el.addEventListener('touchmove', onTouchMove, { passive: false })
        el.addEventListener('touchend', onTouchEnd)
        el.addEventListener('touchcancel', onTouchEnd)
        el.addEventListener('pointerdown', onPointerDown)
        el.addEventListener('pointermove', onPointerMove)
        el.addEventListener('pointerup', onPointerUp)
        el.addEventListener('pointercancel', onPointerUp)
        return () => {
            el.removeEventListener('touchstart', onTouchStart)
            el.removeEventListener('touchmove', onTouchMove)
            el.removeEventListener('touchend', onTouchEnd)
            el.removeEventListener('touchcancel', onTouchEnd)
            el.removeEventListener('pointerdown', onPointerDown)
            el.removeEventListener('pointermove', onPointerMove)
            el.removeEventListener('pointerup', onPointerUp)
            el.removeEventListener('pointercancel', onPointerUp)
        }
    }, [])

    const ticks = []
    const from = Math.ceil((pos - TICK_SPAN_LBS) * 10)
    const to = Math.floor((pos + TICK_SPAN_LBS) * 10)
    for (let k = from; k <= to; k++) {
        const major = k % 10 === 0
        const mid = k % 5 === 0
        ticks.push(
            <Box
                key={k}
                sx={{
                    position: 'absolute',
                    top: 0,
                    left: `calc(50% + ${((k / 10 - pos) * PX_PER_LB).toFixed(1)}px)`,
                    width: '1px',
                    height: major ? 18 : mid ? 13 : 8,
                    backgroundColor: major ? colors.primaryBlack : '#5b7d90',
                }}>
                {major && (
                    <Typography
                        component="span"
                        sx={{
                            position: 'absolute',
                            top: 20,
                            left: -14,
                            width: 28,
                            textAlign: 'center',
                            fontFamily: 'var(--font-mono, monospace)',
                            fontSize: 10,
                            fontWeight: 600,
                            color: '#3c5664',
                        }}>
                        {k / 10}
                    </Typography>
                )}
            </Box>
        )
    }

    return (
        <Box
            ref={ref}
            role="slider"
            tabIndex={0}
            aria-label="Weight"
            aria-valuemin={MIN_LBS}
            aria-valuemax={MAX_LBS}
            aria-valuenow={value}
            aria-valuetext={`${value.toFixed(1)} pounds`}
            onKeyDown={(e) => {
                const step = e.key === 'ArrowRight' ? 0.1 : e.key === 'ArrowLeft' ? -0.1 : 0
                if (!step) return
                e.preventDefault()
                onChange(clamp(round1(value + step)))
            }}
            sx={{
                'position': 'relative',
                'height': 38,
                'overflow': 'hidden',
                'borderRadius': '6px',
                'border': '1px solid rgba(0, 0, 0, 0.14)',
                'backgroundColor': '#eef7fc',
                'touchAction': 'pan-y',
                'cursor': live === null ? 'grab' : 'grabbing',
                'userSelect': 'none',
                'WebkitUserSelect': 'none',
                '&:focus-visible': { outline: `2px solid ${weightColors.line}`, outlineOffset: 1 },
                // The tape fades out at both ends
                '&::after': {
                    content: '""',
                    position: 'absolute',
                    inset: 0,
                    pointerEvents: 'none',
                    background: `linear-gradient(90deg, ${colors.primaryWhite} 0, transparent 22%, transparent 78%, ${colors.primaryWhite} 100%)`,
                },
            }}>
            {ticks}
            {/* The needle */}
            <Box
                sx={{
                    position: 'absolute',
                    left: 'calc(50% - 1px)',
                    top: 0,
                    width: 3,
                    height: 24,
                    borderRadius: '0 0 2px 2px',
                    backgroundColor: weightColors.line,
                    zIndex: 1,
                }}
            />
        </Box>
    )
}

export type WeightSave = { lbs: number; /** Today's log, to update instead of adding one. */ id?: number }

export default function WeightCard({
    logs,
    today,
    saving,
    onSave,
}: {
    /** Weight logs, any order. */
    logs: WeightLog[]
    /** Local YYYY-MM-DD. */
    today: string
    saving: boolean
    onSave: (save: WeightSave) => void
}) {
    const { todayLog, last, avg7 } = useMemo(() => {
        const byDate = [...logs].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
        const weekStart = new Date(today + 'T00:00:00')
        weekStart.setDate(weekStart.getDate() - 6)
        const weekIso = `${weekStart.getFullYear()}-${String(weekStart.getMonth() + 1).padStart(2, '0')}-${String(weekStart.getDate()).padStart(2, '0')}`
        const week = byDate.filter(
            (l) => l.date >= weekIso && l.date <= today && Number.isFinite(l.weightLbs)
        )
        return {
            todayLog: byDate.find((l) => l.date === today) ?? null,
            last: byDate.find((l) => l.date < today && Number.isFinite(l.weightLbs)) ?? null,
            avg7: week.length ? week.reduce((s, l) => s + l.weightLbs, 0) / week.length : null,
        }
    }, [logs, today])

    // null = untouched: sit on today's log, else your last weigh-in
    const [draft, setDraft] = useState<number | null>(null)
    const base = todayLog?.weightLbs ?? last?.weightLbs ?? 170
    const value = round1(draft ?? (Number.isFinite(base) ? base : 170))
    const logged = !!todayLog && round1(todayLog.weightLbs) === value
    const label = saving ? 'Saving' : logged ? 'Logged' : todayLog ? 'Update' : 'Log'

    return (
        <BoardCard
            href="/gustavo/health/weight"
            headerBg={healthColors.weight}
            icon={<IconScale size={14} stroke={2.3} />}
            title="Weight"
            right={
                avg7 !== null && (
                    <StripText label={`7-day average ${avg7.toFixed(1)} pounds`}>
                        <Box component="span" sx={stripWordSx}>
                            7-day avg
                        </Box>
                        <Box component="span" sx={stripNumSx}>
                            {avg7.toFixed(1)}
                        </Box>
                    </StripText>
                )
            }>
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: '1fr auto 1fr',
                    alignItems: 'center',
                    gap: 1,
                }}>
                <Box sx={{ minWidth: 0 }}>
                    {last && (
                        <>
                            <Typography sx={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: colors.primaryBrown, lineHeight: 1.3 }}>
                                Last
                            </Typography>
                            <Typography sx={{ fontFamily: 'var(--font-mono, monospace)', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', lineHeight: 1.3 }}>
                                {last.weightLbs.toFixed(1)} · {lcdDayLabel(last.date, today)}
                            </Typography>
                        </>
                    )}
                </Box>
                <Typography
                    aria-live="polite"
                    sx={{
                        fontFamily: 'var(--font-mono, monospace)',
                        fontSize: 30,
                        fontWeight: 700,
                        lineHeight: 1,
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                    }}>
                    {value.toFixed(1)}
                    <Box component="span" sx={{ fontFamily: 'inherit', fontSize: 13, fontWeight: 600, color: colors.primaryBrown, marginLeft: '3px' }}>
                        lb
                    </Box>
                </Typography>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <Box
                        component="button"
                        type="button"
                        disabled={logged || saving}
                        onClick={() => onSave({ lbs: value, id: todayLog?.id })}
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 0.5,
                            height: BTN_H,
                            paddingX: 1.25,
                            font: 'inherit',
                            fontSize: 12.5,
                            fontWeight: 700,
                            whiteSpace: 'nowrap',
                            color: colors.primaryBlack,
                            border: `1px solid ${colors.primaryBlack}`,
                            borderRadius: '8px',
                            boxShadow: logged ? 'none' : `2px 2px 0px ${colors.primaryBlack}`,
                            backgroundColor: logged ? '#c8e6c9' : colors.primaryYellow,
                            cursor: logged || saving ? 'default' : 'pointer',
                            opacity: saving ? 0.6 : 1,
                            ...(!logged && pressShadowSx),
                        }}>
                        <IconCheck size={13} stroke={3} />
                        {label}
                    </Box>
                </Box>
            </Box>
            <ScaleRuler value={value} onChange={setDraft} />
        </BoardCard>
    )
}
