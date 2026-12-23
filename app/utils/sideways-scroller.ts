/** The nearest sideways-scrollable element from `from` up to `stop`. */
export function sidewaysScroller(from: EventTarget | null, stop: Element): HTMLElement | null {
    for (let el = from instanceof Element ? from : null; el && el !== stop; el = el.parentElement) {
        if (el instanceof HTMLElement && el.scrollWidth > el.clientWidth + 1) {
            const overflowX = getComputedStyle(el).overflowX
            if (overflowX === 'auto' || overflowX === 'scroll') return el
        }
    }
    return null
}
