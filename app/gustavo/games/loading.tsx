'use client'

import { usePathname } from 'next/navigation'
import { createPortal } from 'react-dom'

// Instant on-tap placeholder. Covers /games/* too: opening a game shows its
// dark backdrop right away instead of a flash of the light shell.
export default function Loading() {
    const pathname = usePathname()
    if (pathname === '/gustavo/games' || typeof document === 'undefined') return null
    return createPortal(
        <div style={{ position: 'fixed', inset: 0, zIndex: 1250, background: '#05070f' }} />,
        document.body
    )
}
