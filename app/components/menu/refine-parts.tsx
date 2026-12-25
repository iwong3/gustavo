'use client'

/** What a filter/sort menu is made of: the button that opens it, the panel
 *  that takes the list's place, its sort buttons and option lists, and the
 *  line saying what's on. Expenses and Watch's Watched side both use them;
 *  each keeps its own state. */
import { Box, type SxProps, Typography } from '@mui/material'
import { IconAdjustmentsHorizontal, IconCheck, IconChevronDown, IconRestore, IconX } from '@tabler/icons-react'
import { createContext, type ReactNode, useContext } from 'react'

import { colors } from '@/lib/colors'
import { PageActionBar, PageActionButton } from 'components/page-action-bar'

// ── Density ───────────────────────────────────────────────────────────────────
// Below the polish checklist's 34px tap target, on the same grounds CategoryPicker
// already ships 32px rows: these are full-bleed, so the target stays forgiving
// despite the height. Person rows carry a 20px avatar and so run taller.

export const H_PERSON = 36
export const H_WORD = 28
export const H_HEAD = 28
export const H_SORT = 36
const ROW_FONT = 12.5

const HAIRLINE = `1px solid ${colors.primaryBlack}15`
const MONO = 'ui-monospace, "Cascadia Mono", Consolas, monospace'

// ── Look ──────────────────────────────────────────────────────────────────────

type PartSx = Extract<SxProps, Record<string, unknown>>

/** A page's own styling, laid over the usual one part by part (Watch's signs). */
export type RefineLook = {
    button: (on: boolean) => PartSx
    badge: PartSx
    label: PartSx
    sort: (active: boolean) => PartSx
    card: PartSx
    /** Under "All". */
    allRow: PartSx
    row: (selected: boolean) => PartSx
    /** Its ✓ is drawn only without a look. */
    check: (checked: boolean) => PartSx
    clear: PartSx
    /** Words straight on the page, when it's dark. */
    ink?: { strong: string; quiet: string }
}

export const RefineLookContext = createContext<RefineLook | null>(null)

// ─── Refine button ───────────────────────────────────────────────────────────
// Also the close button — the control that opened the panel dismisses it.
//
// Yellow whenever it's doing something: the panel is open, or filters are on.
// It deliberately doesn't get its own "open" treatment — the panel filling the
// screen already says that, and a third state (it was black, pressed-in) only
// made the button harder to read than the two states it already has.

export const RefineButton = ({
    count,
    open,
    label,
    size = 34,
    onClick,
}: {
    count: number
    open: boolean
    /** What it's called while closed. */
    label: string
    /** Square: as tall as the search field beside it. */
    size?: number
    onClick: () => void
}) => {
    const look = useContext(RefineLookContext)
    return (
        <Box
            onClick={onClick}
            role="button"
            aria-pressed={open}
            aria-label={open ? 'Close refine' : label}
            sx={{
                'position': 'relative',
                'display': 'flex',
                'alignItems': 'center',
                'justifyContent': 'center',
                'boxSizing': 'border-box',
                'width': size,
                'height': size,
                'borderRadius': '4px',
                'border': `1px solid ${colors.primaryBlack}`,
                'color': colors.primaryBlack,
                'backgroundColor':
                    open || count > 0 ? colors.primaryYellow : colors.primaryWhite,
                'boxShadow': `2px 2px 0px ${colors.primaryBlack}`,
                'cursor': 'pointer',
                'flexShrink': 0,
                // Presses in instantly (no transition INTO :active — a quick tap is
                // shorter than 100ms, so it never looked pressed); only the release
                // animates. The colour swaps instantly too, landing with the panel.
                '&:active': {
                    boxShadow: 'none',
                    transform: 'translate(2px, 2px)',
                    transition: 'none',
                },
                'transition': 'transform 0.1s, box-shadow 0.1s',
                ...look?.button(open || count > 0),
            }}>
            <IconAdjustmentsHorizontal size={size > 40 ? 20 : 16} />
            {/* The badge stays up while the panel is open — the count is still true,
                and hiding it made the button flicker on every open/close. */}
            {count > 0 && (
                <Typography
                    sx={{
                        position: 'absolute',
                        top: -6,
                        right: -6,
                        fontSize: 10,
                        fontWeight: 700,
                        lineHeight: 1,
                        color: colors.primaryBlack,
                        backgroundColor: colors.primaryWhite,
                        border: `1px solid ${colors.primaryBlack}`,
                        borderRadius: '100%',
                        minWidth: 16,
                        height: 16,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        paddingX: 0.25,
                        ...look?.badge,
                    }}>
                    {count}
                </Typography>
            )}
        </Box>
    )
}

// ── Panel shell ───────────────────────────────────────────────────────────────

/** How long the exit fade runs — the page keeps the panel shown this long. */
export const REFINE_EXIT_MS = 100

export function RefineShell({ closing = false, children }: {
    /** Playing its exit animation, for pages that keep it up that long. */
    closing?: boolean
    children: ReactNode
}) {
    const look = useContext(RefineLookContext)
    return (
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
                minHeight: 0,
                flex: 1,
                // Opaque, matching the page: while closing, the page renders the
                // rows underneath and this panel fades out OVER them — the fade
                // is a crossfade to the rows, not a fade to a blank screen.
                // (Watch's dark pages have no plain colour, and no exit.)
                backgroundColor: look?.ink ? 'transparent' : colors.secondaryYellow,
                // Enter slides WITHOUT an opacity ramp: the rows hide the
                // same frame this appears, so any transparent moment shows the
                // bare page background as a blank flash — opaque throughout,
                // the panel covers the rows' spot from its first frame. (The
                // 8px offset reveals only page-colored background: invisible.)
                // Exit keeps the fade — the rows are already back underneath,
                // so it's a true crossfade — and is quicker.
                //
                // Both ease OUT (fast start): the change lands the frame after
                // the tap and only the tail slows. The exit used to ease in,
                // which spent its first ~40ms barely moving — read as lag
                // after Done. The page's linger timeout matches REFINE_EXIT_MS.
                '@keyframes refineIn': {
                    from: { transform: 'translateY(-8px)' },
                    to: { transform: 'translateY(0)' },
                },
                '@keyframes refineOut': {
                    from: { opacity: 1, transform: 'translateY(0)' },
                    to: { opacity: 0, transform: 'translateY(-6px)' },
                },
                animation: closing
                    ? `refineOut ${REFINE_EXIT_MS}ms cubic-bezier(0.2, 0, 0, 1) forwards`
                    : 'refineIn 120ms cubic-bezier(0.2, 0, 0, 1)',
                '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
            }}>
            {children}
        </Box>
    )
}

/** While refining, the panel's actions take over the tab bar's slot — the same
 *  trade expense detail and the forms make. Reset dims rather than
 *  disappears: a two-slot bar that reflows would move Done out from under
 *  your thumb. */
export function RefineActions({ count, onReset, onDone }: {
    /** How many filters are on; none = nothing to reset. */
    count: number
    onReset: () => void
    onDone: () => void
}) {
    return (
        <PageActionBar>
            <PageActionButton
                onClick={onReset}
                icon={<IconRestore size={22} />}
                label="Reset"
                disabled={count === 0}
            />
            <PageActionButton
                onClick={onDone}
                icon={<IconCheck size={22} />}
                label="Done"
                color={colors.primaryBlack}
            />
        </PageActionBar>
    )
}

// ── Sort ──────────────────────────────────────────────────────────────────────

export type SortOption<F extends string> = {
    field: F
    label: string
    /** Before the label, or on its own with `hideLabel`. */
    glyph?: ReactNode
    /** The glyph says it. */
    hideLabel?: boolean
}

/** Sort doesn't collapse — it's a single 38px row, so a chevron would cost a
 *  tap to save nothing. Tapping the active one flips its direction. */
export function SortSection<F extends string>({ options, field, dir, hint, isDefault, onPick }: {
    options: SortOption<F>[]
    field: F
    dir: 'asc' | 'desc'
    /** The direction in words, "latest first". */
    hint: string
    isDefault: boolean
    onPick: (field: F) => void
}) {
    const look = useContext(RefineLookContext)
    return (
        <Box sx={{ marginBottom: 1.5 }}>
            <Box
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    height: H_HEAD,
                    paddingX: 0.25,
                }}>
                <Typography
                    sx={{
                        fontSize: 10,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        color: colors.primaryBrown,
                        flexShrink: 0,
                        ...look?.label,
                    }}>
                    Sort by
                </Typography>
                <Typography
                    sx={{
                        flex: 1,
                        minWidth: 0,
                        fontSize: 12,
                        fontWeight: 600,
                        color: isDefault ? (look?.ink?.quiet ?? colors.primaryBrown) : (look?.ink?.strong ?? colors.primaryBlack),
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                    }}>
                    {options.find((o) => o.field === field)?.label} · {hint}
                </Typography>
            </Box>
            <Box sx={{ paddingTop: '2px', display: 'flex', gap: 1 }}>
                {options.map((o) => {
                    const active = o.field === field
                    return (
                        <Box
                            key={o.field}
                            onClick={() => onPick(o.field)}
                            role="button"
                            aria-pressed={active}
                            aria-label={`Sort by ${o.label}${active ? `, ${hint}` : ''}`}
                            sx={{
                                'flex': 1,
                                'height': H_SORT,
                                'display': 'flex',
                                'alignItems': 'center',
                                'justifyContent': 'center',
                                'gap': 0.625,
                                'border': `1px solid ${colors.primaryBlack}`,
                                'borderRadius': '4px',
                                'cursor': 'pointer',
                                'userSelect': 'none',
                                // Selected lifts off the page; unselected sits flat.
                                'backgroundColor': active
                                    ? colors.primaryYellow
                                    : colors.primaryWhite,
                                'boxShadow': active
                                    ? `2px 2px 0px ${colors.primaryBlack}`
                                    : 'none',
                                'opacity': active ? 1 : 0.6,
                                // Instant press-in, animated release (see
                                // RefineButton); the selection swaps instantly.
                                '&:active': {
                                    boxShadow: 'none',
                                    transform: 'translate(2px, 2px)',
                                    transition: 'none',
                                },
                                'transition': 'box-shadow 0.1s, transform 0.1s',
                                ...look?.sort(active),
                            }}>
                            {o.glyph}
                            {/* lineHeight 1, like PageActionButton's label: without
                                it the label inherits 1.5 and sits in a 16.5px box
                                next to a 12px arrow and a 15px icon. Same centres,
                                but the ink rides high in the taller box, so the word
                                reads as lifted off the icon. */}
                            {!o.hideLabel && (
                                <Typography
                                    sx={{ fontSize: 11, fontWeight: 700, lineHeight: 1, whiteSpace: 'nowrap' }}>
                                    {o.label}
                                </Typography>
                            )}
                            {active && (
                                <Typography
                                    sx={{
                                        fontSize: 12,
                                        fontWeight: 800,
                                        lineHeight: 1,
                                        // Optical only: the ↑/↓ glyph's ink sits a
                                        // pixel below the centre of its own line box,
                                        // so centring the box leaves the arrow low
                                        // against the icon and label. transform, not
                                        // margin, so it doesn't move the layout.
                                        transform: 'translateY(-1px)',
                                    }}>
                                    {dir === 'asc' ? '↑' : '↓'}
                                </Typography>
                            )}
                        </Box>
                    )
                })}
            </Box>
        </Box>
    )
}

// ── Section shell ─────────────────────────────────────────────────────────────
// The label row is the collapse toggle. Sections collapse independently rather
// than as an accordion, so Category and Location can be open together.

export function RefineSection({
    label,
    summary,
    isSet,
    open,
    onToggle,
    children,
}: {
    label: string
    summary: string
    isSet: boolean
    open: boolean
    onToggle: () => void
    children: ReactNode
}) {
    const look = useContext(RefineLookContext)
    return (
        <Box sx={{ marginBottom: 1.5 }}>
            <Box
                onClick={onToggle}
                role="button"
                aria-expanded={open}
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    height: H_HEAD,
                    paddingX: 0.25,
                    cursor: 'pointer',
                    userSelect: 'none',
                }}>
                <Typography
                    sx={{
                        fontSize: 10,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        color: colors.primaryBrown,
                        ...look?.label,
                    }}>
                    {label}
                </Typography>
                <Typography
                    sx={{
                        flex: 1,
                        textAlign: 'right',
                        fontSize: 12,
                        fontWeight: 600,
                        color: isSet ? (look?.ink?.strong ?? colors.primaryBlack) : (look?.ink?.quiet ?? colors.primaryBrown),
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                    }}>
                    {summary}
                </Typography>
                <IconChevronDown
                    size={13}
                    stroke={2.5}
                    style={{
                        flexShrink: 0,
                        color: look?.ink?.quiet ?? colors.primaryBrown,
                        transform: open ? 'rotate(180deg)' : 'none',
                        transition: 'transform 120ms cubic-bezier(0.2, 0, 0, 1)',
                    }}
                />
            </Box>
            <Box
                sx={{
                    display: 'grid',
                    // Animating grid-template-rows 0fr→1fr avoids measuring the
                    // content's height in JS, which a variable-length option list
                    // would otherwise force.
                    gridTemplateRows: open ? '1fr' : '0fr',
                    transition: 'grid-template-rows 120ms cubic-bezier(0.2, 0, 0, 1)',
                    '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
                }}>
                <Box sx={{ overflow: 'hidden', minHeight: 0 }}>
                    <Box sx={{ paddingTop: '2px' }}>{children}</Box>
                </Box>
            </Box>
        </Box>
    )
}

// ── Option list ───────────────────────────────────────────────────────────────

/** A section's options, under "All" — the card's top row, mirroring
 *  Split-between's "Everyone". Selected when the section constrains nothing,
 *  which is otherwise a state with nothing on screen to show it. */
export function OptionCard({ all, onAll, children }: {
    all: boolean
    onAll: () => void
    children: ReactNode
}) {
    const look = useContext(RefineLookContext)
    return (
        <Box
            sx={{
                backgroundColor: colors.primaryWhite,
                border: `1px solid ${colors.primaryBlack}`,
                borderRadius: '4px',
                boxShadow: `2px 2px 0px ${colors.primaryBlack}`,
                overflow: 'hidden',
                ...look?.card,
            }}>
            <Box
                onClick={onAll}
                role="button"
                aria-pressed={all}
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    height: H_WORD,
                    paddingX: '10px',
                    cursor: 'pointer',
                    userSelect: 'none',
                    fontSize: ROW_FONT,
                    fontWeight: 600,
                    backgroundColor: all ? colors.primaryYellow : colors.primaryWhite,
                    borderBottom: `1px solid ${colors.primaryBlack}`,
                    ...look?.row(all),
                    ...look?.allRow,
                }}>
                <Checkbox checked={all} />
                <Typography sx={{ fontSize: ROW_FONT, fontWeight: 600 }}>
                    All
                </Typography>
            </Box>
            {children}
        </Box>
    )
}

export function OptionRow({ label, lead, selected, count, amount, tall = false, last, onToggle }: {
    label: string
    /** Its avatar, swatch or icon. */
    lead?: ReactNode
    selected: boolean
    /** How many picking it would show. */
    count: number
    /** What they add up to, "$1,240". */
    amount?: string
    /** Room for an avatar. */
    tall?: boolean
    last: boolean
    onToggle: () => void
}) {
    // Nothing to find and not already chosen — dim it so you can't tap your
    // way into an empty list.
    const unavailable = count === 0 && !selected
    const look = useContext(RefineLookContext)
    return (
        <Box
            onClick={onToggle}
            role="button"
            aria-pressed={selected}
            sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                height: tall ? H_PERSON : H_WORD,
                paddingX: '10px',
                cursor: 'pointer',
                userSelect: 'none',
                fontSize: ROW_FONT,
                fontWeight: selected ? 600 : 400,
                color: unavailable ? `${colors.primaryBlack}66` : colors.primaryBlack,
                backgroundColor: selected
                    ? colors.primaryYellow
                    : unavailable
                      ? `${colors.primaryBlack}08`
                      : colors.primaryWhite,
                borderBottom: last ? 'none' : HAIRLINE,
                // No background-color transition: the ✓ lands instantly, so a
                // 150ms yellow fade trailing it read as the tap lagging.
                ...look?.row(selected),
            }}>
            <Checkbox checked={selected} />
            {lead && (
                <Box sx={{ display: 'flex', flexShrink: 0, opacity: unavailable ? 0.4 : 1 }}>
                    {lead}
                </Box>
            )}
            <Typography
                sx={{
                    flex: 1,
                    minWidth: 0,
                    fontSize: ROW_FONT,
                    fontWeight: selected ? 600 : 400,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                }}>
                {label}
            </Typography>
            {amount !== undefined && (
                <Typography
                    sx={{
                        fontFamily: MONO,
                        fontSize: 11,
                        fontVariantNumeric: 'tabular-nums',
                        color: selected ? colors.primaryBlack : colors.primaryBrown,
                        opacity: unavailable ? 0.5 : 1,
                    }}>
                    {amount}
                </Typography>
            )}
            <Typography
                sx={{
                    fontFamily: MONO,
                    fontSize: 10,
                    minWidth: 16,
                    textAlign: 'right',
                    color: colors.primaryBrown,
                    opacity: unavailable ? 0.5 : 0.85,
                }}>
                {count}
            </Typography>
        </Box>
    )
}

function Checkbox({ checked }: { checked: boolean }) {
    const look = useContext(RefineLookContext)
    return (
        <Box
            sx={{
                width: 15,
                height: 15,
                flexShrink: 0,
                border: `1px solid ${colors.primaryBlack}`,
                borderRadius: '3px',
                backgroundColor: colors.primaryWhite,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 9,
                fontWeight: 900,
                lineHeight: 1,
                ...look?.check(checked),
            }}>
            {checked && !look ? '✓' : ''}
        </Box>
    )
}

// ── What's on ─────────────────────────────────────────────────────────────────
// One line saying what's on, under the search row.
//
// Replaces a chip-per-value row that grew without limit — ten filters made three
// rows and needed a chevron to expand. This says the same thing in a fixed 22px
// at any load, because extra values collapse to +N rather than each claiming a
// chip. It's a readout, not a control surface: the panel is one tap away and
// names everything in full, so this only has to remind you.
//
// Also carries the result count, which is otherwise nowhere on the page.

const LINE_HEIGHT = 22

export type FilterPart = {
    key: string
    label: string
    /** How many more are picked besides `label`. */
    extra: number
}

export function FilterLine({ parts, count, total, onOpen, onClear }: {
    parts: FilterPart[]
    /** How many are showing, of `total`. */
    count: number
    total: number
    onOpen: () => void
    onClear: () => void
}) {
    const look = useContext(RefineLookContext)
    const { strong, quiet } = look?.ink ?? { strong: colors.primaryBlack, quiet: colors.primaryBrown }
    return (
        <Box
            onClick={onOpen}
            role="button"
            aria-label="Active filters — open refine"
            sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 0.875,
                height: LINE_HEIGHT,
                cursor: 'pointer',
                userSelect: 'none',
            }}>
            <Typography
                sx={{
                    fontSize: 11.5,
                    color: quiet,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    flexShrink: 1,
                    minWidth: 0,
                }}>
                {parts.map((part, i) => (
                    <Box component="span" key={part.key}>
                        {i > 0 && ' · '}
                        <Box
                            component="span"
                            sx={{
                                fontWeight: 700,
                                color: strong,
                            }}>
                            {part.label}
                        </Box>
                        {part.extra > 0 && ` +${part.extra}`}
                    </Box>
                ))}
            </Typography>

            {/* Dotted rule to the count — the same device the receipt uses to
                tie a label to its value. */}
            <Box
                sx={{
                    flex: 1,
                    minWidth: 8,
                    borderTop: `1px dashed ${strong}4d`,
                }}
            />
            <Typography
                sx={{
                    fontFamily: MONO,
                    fontSize: 9.5,
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    color: quiet,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    fontVariantNumeric: 'tabular-nums',
                }}>
                {count} of {total}
            </Typography>

            <Box
                onClick={(e) => {
                    // Otherwise the tap falls through and opens the panel.
                    e.stopPropagation()
                    onClear()
                }}
                role="button"
                aria-label="Clear all filters and sorting"
                sx={{
                    'display': 'flex',
                    'alignItems': 'center',
                    'justifyContent': 'center',
                    'width': 16,
                    'height': 16,
                    'flexShrink': 0,
                    'borderRadius': '3px',
                    'border': `1px solid ${colors.primaryBlack}`,
                    'backgroundColor': colors.primaryWhite,
                    'boxShadow': `1px 1px 0px ${colors.primaryBlack}`,
                    'cursor': 'pointer',
                    '&:active': {
                        boxShadow: 'none',
                        transform: 'translate(1px, 1px)',
                    },
                    'transition': 'transform 0.1s, box-shadow 0.1s',
                    ...look?.clear,
                }}>
                <IconX size={9} stroke={3} />
            </Box>
        </Box>
    )
}
