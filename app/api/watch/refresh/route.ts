import { NextResponse } from 'next/server'

import { requireAuthWithUserId } from '@/lib/api-helpers'
import { refreshForLists } from '@/lib/watch/titles'

/** Fetch what the lists can't wait for (see refreshForLists). Returns the
 *  titles that got something new, by slug. */
export async function POST() {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json(await refreshForLists(authUser.userId))
}
