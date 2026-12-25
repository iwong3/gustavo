/**
 * App column width. On phones the screen is narrower than this, so nothing
 * changes; on wider screens (iPhone Duo inner display, tablets, desktop) the
 * content and the fixed chrome's contents center in a column this wide while
 * the backgrounds stay full-bleed.
 */
export const APP_MAX_WIDTH = 520

/**
 * The + FAB's distance from the app column's right edge. Deeper than the
 * content's 16px edge on purpose: at 16 the FAB's hard shadow lined up with
 * the cards' shadows beneath it and read as a misaligned card. Every FAB that
 * keeps the corner (the shell's ContentFab, the ongoing-trips ticket stacked
 * above it) uses this, so they stay one column.
 */
export const FAB_INSET = 24

/** `px` in from the screen's side, clear of what the phone keeps there. For
 *  the left/right of fixed UI. */
export const safeSide = (side: 'left' | 'right', px = 0) => `calc(var(--safe-${side}) + ${px}px)`

/**
 * Side padding that centers a full-width element's content in the
 * APP_MAX_WIDTH column, plus `inset` px of edge padding inside the column,
 * clear of the phone's own edges (the Duo's strip is on one side only, so the
 * two sides differ). Spread it on viewport-wide `position: fixed` boxes
 * (#main-scroll, header): percentage padding resolves against the containing
 * block's width, which for a fixed element is the viewport.
 * Padding (not a max-width wrapper) keeps children as direct children of the
 * scroller, so their `height/minHeight: 100%` and `position: sticky` still
 * resolve against #main-scroll, and the scrollbar stays at the screen edge.
 */
export function columnPaddingSx(inset = 0) {
    const gutter = `max(0px, (100% - var(--safe-left) - var(--safe-right) - ${APP_MAX_WIDTH}px) / 2)`
    return {
        paddingLeft: `calc(var(--safe-left) + ${gutter} + ${inset}px)`,
        paddingRight: `calc(var(--safe-right) + ${gutter} + ${inset}px)`,
    }
}
