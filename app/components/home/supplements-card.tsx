'use client'

/**
 * SupplementsCard — the home page's daily stack check-off, in a
 * departures-board frame (BoardCard) whose pill counts today's doses.
 *
 * Under the header, a segmented day meter: one segment per dose across the
 * whole stack, filling as you go. Then one plain row per supplement with a
 * capsule per daily dose; tap the row to take a dose and a capsule fills in.
 * Tapping a finished row takes the last dose back (so a 1×-a-day item
 * behaves like a checkbox); swiping any row left reveals Undo, which takes
 * one dose back at any time. No Undo toast here — it covered the bottom
 * rows and ate quick taps meant for them.
 *
 * Between midnight and 6am doses count for the previous day (logDateString);
 * the page passes `nightNote` then, a one-line explainer with a switch.
 *
 * Rows reorder by drag (`onReorder`): press-and-hold then drag on touch, or
 * just drag with a mouse. The hold keeps taps, swipes and scrolling as they
 * were; while a row is lifted the list swallows touchmove (capture phase) so
 * SwipeableRow and pull-to-refresh yield, and the click that ends a drag
 * never takes a dose.
 *
 * With two or more supplements still to take, a plain last row takes them
 * all ("Take the other 3"); for a few seconds after, it offers Undo.
 *
 * Touch taps are resolved here, from the row the finger went down on, not
 * from the browser's click: a row remounts when its first dose lands
 * (SwipeableRow swaps layouts as Undo appears), and a quick next tap could
 * have its click land on the wrong row. The click handler still serves mouse
 * and keyboard.
 *
 * Presentational + gallery-importable: items and the tap handler come in via
 * props (see lib/health/supplement-stack.ts).
 */
import { useEffect, useRef, useState } from 'react'
import { Box, Collapse, Typography } from '@mui/material'
import { IconArrowBackUp, IconCheck, IconPill } from '@tabler/icons-react'
import {
    closestCenter,
    DndContext,
    MouseSensor,
    TouchSensor,
    useSensor,
    useSensors,
    type DragEndEvent,
} from '@dnd-kit/core'
import {
    arrayMove,
    SortableContext,
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable'

import { colors, healthColors, pressRowSx, supplementColors, toneColors } from '@/lib/colors'
import { isDone, type StackItem } from '@/lib/health/supplement-stack'
import { SwipeableRow, swipeRowOwnsTap } from 'components/receipts/swipeable-row'
import { Capsules } from 'components/health/supplements/capsules'
import { NightLine, type NightNote } from 'components/health/supplements/night-line'
import BoardCard, { StripText, stripNumSx, stripWordSx } from './board-card'

/** Hairline between rows — MUI's theme 'divider', which SwipeableRow draws
 *  between rows, so the line above the first row matches the rest. */
const RULE = 'rgba(0, 0, 0, 0.12)'
const { fill: FILL, fillLight: FILL_LIGHT, edge: EMPTY_BORDER, deep: DEEP } = supplementColors
/** Beyond this many doses in the whole day, the meter is one continuous bar. */
const MAX_SEGMENTS = 24

/** Every dose in the day as a segment; one bar when there are too many. */
function DayMeter({ taken, total }: { taken: number; total: number }) {
    if (total > MAX_SEGMENTS) {
        return (
            <Box
                sx={{
                    height: 8,
                    borderRadius: '2px',
                    border: `1px solid ${EMPTY_BORDER}`,
                    background: `linear-gradient(90deg, ${FILL} ${(taken / total) * 100}%, ${FILL_LIGHT} 0)`,
                }}
            />
        )
    }
    return (
        <Box sx={{ display: 'flex', gap: '3px' }} aria-hidden="true">
            {Array.from({ length: total }, (_, i) => (
                <Box
                    key={i}
                    sx={{
                        flex: 1,
                        height: 8,
                        borderRadius: '2px',
                        backgroundColor: i < taken ? FILL : FILL_LIGHT,
                        border: `1px solid ${i < taken ? DEEP : EMPTY_BORDER}`,
                        transition:
                            'background-color 0.15s, border-color 0.15s',
                    }}
                />
            ))}
        </Box>
    )
}

/** How long "Take the other N" offers Undo after taking them. */
const REST_UNDO_MS = 5000
/** A touch that travels further than this, or lasts longer, isn't a tap. */
const TAP_SLOP = 10
const TAP_MAX_MS = 500
/** data-tap-row value of the "Take the other N" row (others: supplement id). */
const REST_ROW = 'rest'

/** A row that lifts and follows the pointer vertically while dragged. */
function SortableStackRow({ id, children }: { id: number; children: React.ReactNode }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
    return (
        <Box
            ref={setNodeRef}
            {...attributes}
            {...listeners}
            // Long-press would otherwise open the browser's context menu
            onContextMenu={(e) => e.preventDefault()}
            sx={{
                position: 'relative',
                // Vertical only — a list reorder, never a sideways slide
                transform: transform ? `translate3d(0, ${Math.round(transform.y)}px, 0)` : undefined,
                transition,
                zIndex: isDragging ? 10 : 'auto',
                boxShadow: isDragging ? `2px 2px 0px ${colors.primaryBlack}` : 'none',
                outline: isDragging ? `1px solid ${colors.primaryBlack}` : 'none',
                userSelect: 'none',
                WebkitUserSelect: 'none',
                WebkitTouchCallout: 'none',
                cursor: isDragging ? 'grabbing' : undefined,
            }}>
            {children}
        </Box>
    )
}

export default function SupplementsCard({
    items,
    onTap,
    onUndo,
    onTakeRest,
    onReorder,
    nightNote,
}: {
    items: StackItem[]
    onTap: (item: StackItem) => void
    /** Take one dose back (swipe left → Undo). */
    onUndo: (item: StackItem) => void
    /** Take every dose left on these ("Take the other N"). Without it, no row. */
    onTakeRest?: (items: StackItem[]) => void
    /** New stack order (supplement ids) after a drag. */
    onReorder?: (supplementIds: number[]) => void
    /** Shown between midnight and 6am — see NightNote. */
    nightNote?: NightNote
}) {
    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } })
    )
    const draggingRef = useRef(false)
    // Just after a drag: the click that ends it isn't a dose tap
    const justDragged = useRef(false)
    const listRef = useRef<HTMLDivElement>(null)

    // While a row is lifted, own the touch: stops page scroll, and capture
    // phase marks it defaultPrevented before SwipeableRow / pull-to-refresh
    useEffect(() => {
        const el = listRef.current
        if (!el) return
        const onMove = (e: TouchEvent) => {
            if (draggingRef.current && e.cancelable) e.preventDefault()
        }
        el.addEventListener('touchmove', onMove, { passive: false, capture: true })
        return () => el.removeEventListener('touchmove', onMove, { capture: true })
    }, [])

    const setDrag = (on: boolean) => {
        draggingRef.current = on
        if (on) justDragged.current = true
        else setTimeout(() => (justDragged.current = false), 400)
    }
    const onDragEnd = ({ active, over }: DragEndEvent) => {
        setDrag(false)
        if (!onReorder || !over || active.id === over.id) return
        const ids = items.map((i) => i.supplementId)
        const from = ids.findIndex((id) => String(id) === String(active.id))
        const to = ids.findIndex((id) => String(id) === String(over.id))
        if (from !== -1 && to !== -1) onReorder(arrayMove(ids, from, to))
    }
    const tap = (item: StackItem) => {
        if (justDragged.current) return
        onTap(item)
    }

    // "Take the other N": the supplements not done yet, and — for a few
    // seconds after taking them — one entry per dose it took, for Undo
    const left = items.filter((i) => !isDone(i))
    const [restTaken, setRestTaken] = useState<{ doses: StackItem[]; n: number } | null>(null)
    useEffect(() => {
        if (!restTaken) return
        const t = setTimeout(() => setRestTaken(null), REST_UNDO_MS)
        return () => clearTimeout(t)
    }, [restTaken])
    const showRest = !!onTakeRest && (restTaken !== null || left.length >= 2)
    const tapRest = () => {
        if (restTaken) {
            restTaken.doses.forEach((d) => onUndo(d))
            setRestTaken(null)
            return
        }
        if (!onTakeRest || left.length < 2) return
        const doses = left.flatMap((i) =>
            Array.from({ length: Math.max(0, i.dosesPerDay - i.taken) }, () => i)
        )
        onTakeRest(left)
        setRestTaken({ doses, n: left.length })
    }

    // Touch taps, resolved from the touch (see the header). The latest
    // handler lives in a ref so the listener attaches once.
    const tapKeyRef = useRef<(key: string) => void>(() => {})
    useEffect(() => {
        tapKeyRef.current = (key) => {
            if (key === REST_ROW) return tapRest()
            const item = items.find((i) => String(i.supplementId) === key)
            if (item) tap(item)
        }
    })
    useEffect(() => {
        const el = listRef.current
        if (!el) return
        const onStart = (e: TouchEvent) => {
            if (e.touches.length !== 1) return
            const target = e.target as HTMLElement
            const row = target.closest<HTMLElement>('[data-tap-row]')
            // An open swipe row: this tap closes it (SwipeableRow's click)
            if (!row || !el.contains(row) || swipeRowOwnsTap()) return
            const key = row.dataset.tapRow ?? ''
            const { clientX: x0, clientY: y0 } = e.touches[0]
            const t0 = Date.now()
            let moved = false
            // On the target itself: touch events keep coming to it even if
            // the row re-renders away from under the finger
            const onMove = (m: TouchEvent) => {
                const p = m.touches[0]
                if (Math.abs(p.clientX - x0) > TAP_SLOP || Math.abs(p.clientY - y0) > TAP_SLOP) moved = true
            }
            const done = () => {
                target.removeEventListener('touchmove', onMove)
                target.removeEventListener('touchend', onEnd)
                target.removeEventListener('touchcancel', done)
            }
            const onEnd = (u: TouchEvent) => {
                done()
                if (moved || draggingRef.current || !u.cancelable) return
                if (Date.now() - t0 > TAP_MAX_MS) return
                u.preventDefault() // no click: the tap is handled here
                tapKeyRef.current(key)
            }
            target.addEventListener('touchmove', onMove, { passive: true })
            target.addEventListener('touchend', onEnd, { passive: false })
            target.addEventListener('touchcancel', done)
        }
        el.addEventListener('touchstart', onStart, { passive: true, capture: true })
        return () => el.removeEventListener('touchstart', onStart, { capture: true })
    }, [])

    const total = items.reduce((n, i) => n + i.dosesPerDay, 0)
    const taken = items.reduce(
        (n, i) => n + Math.min(i.taken, i.dosesPerDay),
        0
    )
    const allDone = taken >= total

    return (
        <BoardCard
            href="/gustavo/health/supplements"
            headerBg={healthColors.supplements}
            icon={<IconPill size={14} stroke={2.3} />}
            title="Supplements"
            right={
                allDone ? (
                    <StripText label="All doses taken today">
                        <Box
                            component="span"
                            sx={{
                                ...stripWordSx,
                                color: toneColors.positive,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                            }}>
                            <IconCheck size={13} stroke={2.8} />
                            All done
                        </Box>
                    </StripText>
                ) : (
                    <StripText label={`${taken} of ${total} doses taken today`}>
                        <Box component="span" sx={stripNumSx}>
                            <Box component="span" sx={{ color: DEEP }}>
                                {taken}
                            </Box>
                            {/* A spaced, muted slash — like the dot between
                                ON and OFF on the Workouts card */}
                            <Box
                                component="span"
                                aria-hidden="true"
                                sx={{ color: '#a8865a', marginX: '4px' }}>
                                /
                            </Box>
                            <Box
                                component="span"
                                sx={{ color: colors.primaryBlack }}>
                                {total}
                            </Box>
                        </Box>
                        <Box component="span" sx={stripWordSx}>
                            Doses
                        </Box>
                    </StripText>
                )
            }>
            {nightNote && <NightLine note={nightNote} />}
            <DayMeter taken={taken} total={total} />

            {/* One plain row per supplement. Tap to take a dose; swipe left to
                reveal Undo (the app's SwipeableRow, like "Undo payment" on
                Debts) — a lasting way to take one back, not just the toast.
                Bleeds to the card edges so the revealed button meets them. */}
            <Box
                ref={listRef}
                sx={{
                    marginX: -1.5,
                    marginBottom: -1.5,
                    borderTop: `1px solid ${RULE}`,
                }}>
                <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragStart={() => setDrag(true)}
                    onDragEnd={onDragEnd}
                    onDragCancel={() => setDrag(false)}>
                <SortableContext
                    items={items.map((i) => i.supplementId)}
                    strategy={verticalListSortingStrategy}
                    disabled={!onReorder}>
                {items.map((item, i) => {
                    const done = isDone(item)
                    return (
                        <SortableStackRow key={item.supplementId} id={item.supplementId}>
                        <SwipeableRow
                            canEdit={false}
                            canDelete={item.taken > 0}
                            onEdit={() => {}}
                            onDelete={() => onUndo(item)}
                            deleteLabel="Undo"
                            deleteIcon={
                                <IconArrowBackUp
                                    size={22}
                                    color={colors.primaryWhite}
                                />
                            }
                            backgroundColor={colors.primaryWhite}
                            showBottomBorder={i < items.length - 1}
                            borderColor={RULE}>
                            <Box
                                component="button"
                                type="button"
                                data-tap-row={String(item.supplementId)}
                                onClick={() => tap(item)}
                                aria-label={`${item.name}: ${Math.min(item.taken, item.dosesPerDay)} of ${item.dosesPerDay} taken`}
                                sx={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 1,
                                    width: '100%',
                                    minHeight: 40,
                                    paddingX: 1.75,
                                    paddingY: 0.75,
                                    font: 'inherit',
                                    textAlign: 'left',
                                    cursor: 'pointer',
                                    border: 'none',
                                    backgroundColor: 'transparent',
                                    color: done
                                        ? colors.primaryBrown
                                        : colors.primaryBlack,
                                    ...pressRowSx,
                                }}>
                                <Typography
                                    sx={{
                                        flex: 1,
                                        minWidth: 0,
                                        fontSize: 13.5,
                                        lineHeight: 1.25,
                                        overflowWrap: 'anywhere',
                                    }}>
                                    {item.name}
                                </Typography>
                                <Capsules taken={item.taken} dosesPerDay={item.dosesPerDay} />
                            </Box>
                        </SwipeableRow>
                        </SortableStackRow>
                    )
                })}
                </SortableContext>
                </DndContext>
                {/* Take the rest: one more plain row, since tapping rows is
                    already how doses are taken */}
                <Collapse in={showRest} timeout={200} unmountOnExit>
                    <Box
                        component="button"
                        type="button"
                        data-tap-row={REST_ROW}
                        onClick={tapRest}
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 0.5,
                            width: '100%',
                            minHeight: 40,
                            paddingX: 1.75,
                            font: 'inherit',
                            fontSize: 13,
                            fontWeight: 600,
                            cursor: 'pointer',
                            border: 'none',
                            borderTop: `1px solid ${RULE}`,
                            backgroundColor: 'transparent',
                            color: DEEP,
                            ...pressRowSx,
                        }}>
                        {restTaken ? (
                            <>
                                <IconArrowBackUp size={15} stroke={2.4} />
                                Took the other {restTaken.n} · Undo
                            </>
                        ) : (
                            <>
                                <IconCheck size={14} stroke={2.8} />
                                Take the other {Math.max(left.length, 2)}
                            </>
                        )}
                    </Box>
                </Collapse>
            </Box>
        </BoardCard>
    )
}
