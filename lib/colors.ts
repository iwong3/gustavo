// ── Gustavo Design System ─────────────────────────────────────────────────────
//
// Visual style: Neo-brutalist
//   - Hard black borders (1px solid primaryBlack) with offset box shadows (2px 2px 0px)
//   - No blur, no soft shadows — clean, hard-edged aesthetic
//   - Warm off-white backgrounds (primaryWhite), yellow accents (primaryYellow)
//
// Key patterns:
//   - Cards/containers: `cardSx` or `hardShadow` (below)
//   - Form fields: see `lib/form-styles.ts` for fieldSx, errorFieldSx, labels, etc.
//   - Selected/active states: primaryYellow background
//   - Error states: primaryRed border + shadow + text
//   - Focus states: primaryYellow border + shadow
//   - Meaning colours (owe/owed, up/down): toneColors — never a local hex
//   - Health section identity: healthColors (badges, header chips, ⚡)
//   - Money text: formatUsd() from utils/currency (null-safe)
//
// Layout polish checklist — apply to every UI change:
//   - Elements sharing a row get the same explicit height (when it makes sense):
//     don't let padding+font size determine height implicitly. Standard control
//     height: 34px (header back button + pill, search input, toolbar buttons).
//   - Consistent gaps: siblings in a row/stack use one `gap` value, not ad-hoc
//     per-element margins. Common gaps: tight 0.75–1 (6–8px), sections 1.5–2.
//   - Tap targets ≥ 34px; icons optically centered within them.
//   - Every tap target has press feedback: pressShadowSx / pressRowSx /
//     pressIconSx (below) — never a hover-only state (hover sticks on iOS).
//   - Don't reserve empty space for conditionally-rendered rows — collapse them.
//   - When a body's height can change (view toggle, loading → content, empty
//     state), ease it with <AnimatedHeight> (components/animated-height) —
//     never let the card jump.
//   - Never give a surface that should stand apart (panel, card strip, band,
//     tile) the page's own bg (secondaryYellow) — no contrast. Use white or
//     the feature's tint (healthColors.*, supplementColors.fillLight).
//   - After building, compare against a neighboring screen for spacing drift.
//
// ──────────────────────────────────────────────────────────────────────────────

export const colors = {
    primaryYellow: '#f7cd83',
    secondaryYellow: '#fefae0',
    primaryBlack: '#090401',
    primaryRed: '#74150f',
    primaryGreen: '#393a10',
    primaryBlue: '#4b6981',
    primaryBrown: '#533b23',
    primaryWhite: '#fffdf7',
} as const

/**
 * Meaning colours — one shade each, everywhere. negative: you owe, weight
 * up, worse; positive: you're owed, settled, weight down, better.
 */
export const toneColors = {
    negative: '#c0392b',
    positive: '#2e7d32',
    negativeBg: '#fdf0ee',
    positiveBg: '#eef5ee',
    /** Waiting on someone else — e.g. an invite nobody has used yet. */
    pending: '#a85d06',
} as const

/** Health section identity colours — hub badges, page header chips, ⚡ circles. */
export const healthColors = {
    workouts: '#ffe0b2',
    diet: '#c8e6c9',
    supplements: '#cdbfdb',
    exercises: '#fff9c4',
    symptoms: '#ffcdd2',
    weight: '#b3e5fc',
} as const

/** Supplements' purple family (healthColors.supplements, deepened for fills):
 *  capsules, the day meter, calendar days, Day X. One family per surface. */
export const supplementColors = {
    fill: '#8f7bab',
    fillLight: '#efe7f6',
    edge: '#b7a8c9',
    deep: '#6f5c8d',
} as const

/** Workouts' orange family (healthColors.workouts, deepened): the Health
 *  hub's workout-day heatmap, the Workouts page's weeks. `empty` = a day
 *  without one; `light` = the day column / empty-dot tint, `emptyEdge` its rim. */
export const workoutColors = {
    fill: '#f5a25d',
    deep: '#b8531a',
    empty: '#f1ead9',
    light: '#fff1de',
    emptyEdge: '#e2cfae',
} as const

/** Weight's blue (healthColors.weight, deepened): trend lines. */
export const weightColors = {
    line: '#0288d1',
} as const

/** Watch's coral: a list's colour until it's given another. The rest: logos. */
export const watchColors = {
    tint: '#f4b6a6',
    imdb: '#f5c518',
    tomato: '#fa4a2a',
    leaf: '#6fae3e',
    splat: '#9ccc3c',
    /** Now showing's sign, Coming soon's, and the film on the Lists page's cards. */
    sign: '#74150f',
    nightText: '#cfc4b4',
    lamplight: '#c2a052',
    /** The same light where it falls on something, as "r g b" to fade. */
    lampRay: '255 214 138',
    /** The signs behind their bulbs, where their tops fade to. */
    signBody: '#5f0f0a',
    nightBody: '#1b1613',
    /** The search bar, a little sign of its own: its top (`signBody` below)
     *  and the line inside it. */
    signGlow: '#8a2118',
    brass: '#d9a955',
    /** Brass in shade: a line that has to show on white. */
    brassEdge: '#a87229',
    /** A sign's name, lit. */
    signName: '#ffe9bd',
    /** Text straight on Watch's dark walls, and its quieter kind. */
    wallText: '#fff3dc',
    wallSoft: '#e6c9ae',
    /** The dock's tabs away from its lamp. */
    dockName: '#e6bfa3',
    /** Lettering on a sign that isn't lit. */
    unlit: '#9a8f80',
    film: '#2b1d12',
    /** Watched's Movies | TV sign: its rays, and the half that's off. */
    lampBeam: '#ffe2a3',
    signOff: '#3a0c08',
    archOff: '#2b0906',
    brassOff: '#7a4a30',
    nameOff: '#a87d6a',
} as const

/** Colours a watch list can have. All light: black text goes on them. */
export const LIST_COLORS = [
    { name: 'Coral', hex: watchColors.tint },
    { name: 'Orange', hex: '#ffcc99' },
    { name: 'Yellow', hex: '#f7dc83' },
    { name: 'Lime', hex: '#dce79a' },
    { name: 'Green', hex: '#b5dbb0' },
    { name: 'Teal', hex: '#a3d9d0' },
    { name: 'Blue', hex: '#a9d8f2' },
    { name: 'Indigo', hex: '#b9c3ec' },
    { name: 'Purple', hex: '#d3bfe8' },
    { name: 'Pink', hex: '#f6bcd2' },
    { name: 'Tan', hex: '#d9c4b0' },
    { name: 'Gray', hex: '#cfd3d6' },
] as const

// Reusable hard-shadow border — the signature look used on cards, buttons, etc.
export const hardShadow = {
    border: `1px solid ${colors.primaryBlack}`,
    boxShadow: `2px 2px 0px ${colors.primaryBlack}`,
} as const

// Shared card style — border + shadow + white background. Add borderRadius per usage.
export const cardSx = {
    border: `1px solid ${colors.primaryBlack}`,
    backgroundColor: colors.primaryWhite,
    boxShadow: `2px 2px 0px ${colors.primaryBlack}`,
    borderRadius: '4px',
} as const

// ── Press feedback ──────────────────────────────────────────────────────────
// Every tap target gets one. The grey iOS tap-highlight is disabled globally
// (globals.css), so without these a tap shows nothing until the next screen
// paints — on a slow load that reads as a missed tap. Pick by element type:

/** Bordered + hard-shadow buttons/cards: presses "into" its shadow. */
export const pressShadowSx = {
    'transition': 'transform 0.1s, box-shadow 0.1s',
    '&:active': { boxShadow: 'none', transform: 'translate(2px, 2px)' },
} as const

/** List rows and flat tappable surfaces: a yellow tint while held.
 *  Not for rows that toggle a selection highlight (filters): phones hold
 *  :active a beat past a quick tap, so the tint reads as the highlight
 *  lingering after unselecting — the highlight is the feedback there. */
export const pressRowSx = {
    'transition': 'background-color 0.1s',
    '&:active': { backgroundColor: `${colors.primaryYellow}59` }, // ~35%
} as const

/** Tappable text (a title, a collapsible header): dims while held. */
export const pressTextSx = {
    'transition': 'opacity 0.1s',
    '&:active': { opacity: 0.55 },
} as const

/** Bare icons and tab-bar items: a slight shrink. */
export const pressIconSx = {
    'transition': 'transform 0.1s ease-out',
    '&:active': { transform: 'scale(0.9)' },
} as const
