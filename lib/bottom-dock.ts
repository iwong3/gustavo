import { colors } from '@/lib/colors'
import { APP_MAX_WIDTH } from '@/lib/layout'

// ── Bottom dock ─────────────────────────────────────────────────────────────
// The floating bar at the bottom of the app: the tab bar on tab pages, a
// PageActionBar (Cancel | Save …) on leaf pages. Both use this one shell so
// swapping between them never changes the bar's shape.
//
// A yellow capsule (house border + 3px hard shadow) that hugs its items:
// centred in the app column (lib/layout.ts), DOCK_INSET px off each side, so
// the page shows either side of it.
// On phones with a home bar it sits just above it (34px inset → 20px up);
// elsewhere 10px off the bottom. The item you're on is an inset cream capsule.
// Page scroll (#main-scroll) ends at the dock's top edge — content doesn't
// run behind it, so full-height pages and sticky-bottom inputs stay put.

export const DOCK_HEIGHT = 60

/** Inner padding and the gap between items — the sliding pill's geometry
 *  (components/dock-tab-bar.tsx) is computed from these. */
export const DOCK_PAD = 5
export const DOCK_GAP = 4

/** Gap between the dock's sides and the app column's: the capsule's hug. */
export const DOCK_INSET = 44

/** Capsule ends, for the dock and for the pill inside it. */
export const DOCK_RADIUS = 999

/** Gap between the dock's bottom edge and the screen's. */
export const DOCK_BOTTOM = 'max(10px, calc(env(safe-area-inset-bottom, 0px) - 14px))'

/** Room the dock takes at the bottom of the screen — where #main-scroll ends. */
export const DOCK_SPACE = `calc(${DOCK_HEIGHT}px + ${DOCK_BOTTOM})`

/** The dock's own box. Children are flex: 1 items (tabs / action buttons). */
export const dockShellSx = {
    position: 'fixed',
    left: DOCK_INSET,
    right: DOCK_INSET,
    bottom: DOCK_BOTTOM,
    // Inside the app column, keeping the same inset on wide screens
    maxWidth: APP_MAX_WIDTH - 2 * DOCK_INSET,
    mx: 'auto',
    height: DOCK_HEIGHT,
    boxSizing: 'border-box',
    padding: `${DOCK_PAD}px`,
    display: 'flex',
    gap: `${DOCK_GAP}px`,
    backgroundColor: colors.primaryYellow,
    border: `1px solid ${colors.primaryBlack}`,
    boxShadow: `3px 3px 0px ${colors.primaryBlack}`,
    borderRadius: DOCK_RADIUS,
    zIndex: 10,
} as const

/** Item inside the dock. Its marker is DockTabBar's sliding pill, drawn
 *  underneath — the item itself stays transparent and above it. */
export const dockItemSx = (active: boolean) =>
    ({
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 0.5,
        flex: 1,
        minWidth: 0,
        height: '100%',
        position: 'relative',
        zIndex: 1,
        borderRadius: DOCK_RADIUS,
        textDecoration: 'none',
        color: active ? colors.primaryBlack : colors.primaryBrown,
        transition: 'color 0.15s, transform 0.1s ease-out',
        // Its own compositor layer, always. Otherwise the browser re-decides
        // layering (and text antialiasing) for each tab as the sliding pill
        // passes under it, and the icons/labels flicker mid-slide.
        willChange: 'transform',
    }) as const
