import { NextResponse } from 'next/server'

import { requireAuthWithUserId } from '@/lib/api-helpers'
import { fetchProviderLogos } from '@/lib/watch/tmdb'

/** Streaming services' logos: { "Netflix": "/path.jpg", … }. */
export async function GET() {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    try {
        return NextResponse.json(await fetchProviderLogos())
    } catch (err) {
        console.error('Loading service logos failed:', err)
        return NextResponse.json({ error: "Couldn't load service logos" }, { status: 502 })
    }
}
