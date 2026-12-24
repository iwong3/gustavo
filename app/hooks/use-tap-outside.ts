import { type RefObject, useEffect } from 'react'

/** Calls `onTap` for a tap outside `ref` while `active`. On release, not
 *  press: closing something moves the page, and the tap would miss. Scrolling
 *  isn't a tap. */
export function useTapOutside(ref: RefObject<HTMLElement | null>, active: boolean, onTap: () => void) {
    useEffect(() => {
        if (!active) return
        const onUp = (e: PointerEvent) => {
            if (!ref.current?.contains(e.target as Node)) onTap()
        }
        document.addEventListener('pointerup', onUp)
        return () => document.removeEventListener('pointerup', onUp)
    }, [ref, active, onTap])
}
