import { NextRequest, NextResponse } from 'next/server'

import { requireAuthWithUserId } from '@/lib/api-helpers'
import { searchTmdb, tmdbConfigured } from '@/lib/watch/tmdb'

const MAX_QUERY = 100

export async function GET(request: NextRequest) {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const query = request.nextUrl.searchParams.get('q')?.trim().slice(0, MAX_QUERY)
    if (!query) return NextResponse.json([])
    if (!tmdbConfigured()) {
        return NextResponse.json({ error: "Search isn't set up: TMDB_READ_TOKEN is missing" }, { status: 500 })
    }
    try {
        return NextResponse.json(await searchTmdb(query))
    } catch (err) {
        console.error('TMDB search failed:', err)
        return NextResponse.json({ error: "Couldn't search right now" }, { status: 502 })
    }
}
