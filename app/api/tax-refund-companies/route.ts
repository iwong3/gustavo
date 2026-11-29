import { NextResponse } from 'next/server'

import { requireAuthWithUserId } from '@/lib/api-helpers'
import { listTaxRefundCompanies } from '@/lib/tax-refund-db'

// Tax-free company names in use across all trips, for the expense form's
// dropdown. Shared like categories: "Global Blue" carries over trip to trip.
export async function GET() {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    return NextResponse.json(await listTaxRefundCompanies())
}
