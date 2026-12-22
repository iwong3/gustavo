import { NextRequest, NextResponse } from 'next/server'

import { requireAuthWithUserId } from '@/lib/api-helpers'
import { parseTitleSlug } from '@/lib/watch/state'
import { getTitle } from '@/lib/watch/titles'

/** One title's data, saved or not. `slug` is "movie-<tmdb id>" or "tv-<tmdb id>". */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const ref = parseTitleSlug((await params).slug)
    if (!ref) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    try {
        return NextResponse.json(await getTitle(ref))
    } catch (err) {
        console.error('Loading a title failed:', err)
        return NextResponse.json({ error: "Couldn't load that title" }, { status: 502 })
    }
}
