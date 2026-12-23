import { NextRequest, NextResponse } from 'next/server'
import pool from '@/lib/db'
import { loadTripExpenses } from '@/lib/expense-rows'
import { parseTaxRefundInput, TaxRefundError } from '@/lib/tax-refund'
import { canonicalTaxRefundCompany } from '@/lib/tax-refund-db'
import { withAuditUser } from '@/lib/db-audit'
import { isValidExchangeFee } from '@/lib/spend'
import { requireAuthWithUserId } from '@/lib/api-helpers'
import { findOrAddLocation } from '@/lib/trip-locations'
import { getUserTripRole, canEditExpense, canDeleteExpense } from '@/lib/permissions'
import { occMatchSql, occTokensMatch } from '@/lib/occ'
import { upsertPlaceDetails, type PlaceUpsertBody } from '@/lib/place-details'
import {
    effectiveCovered,
    effectiveCovering,
    effectiveOwnAmounts,
    ExpensePeopleError,
    loadTripRoster,
    parseCustomLeftover,
    resolveExpensePeople,
    validateOwnAmounts,
    type ExpensePeopleInput,
} from '@/lib/expense-people'

type RouteParams = { params: Promise<{ tripId: string; expenseId: string }> }

// ── PUT: Update expense ──

// People (payer, split, covered) are user ids — or first names from older
// clients — resolved against this trip only: see lib/expense-people.ts
type UpdateExpenseBody = PlaceUpsertBody & ExpensePeopleInput & {
    name?: string
    date?: string
    cost?: number
    currency?: string
    category_id?: number | null
    location?: string | null // location name
    notes?: string
    local_currency_received?: number | null
    /** Currency exchanges only: the refunded ATM fee inside local_currency_received. */
    exchange_fee_local?: number | null
    tax_refund_company?: string | null
    tax_refund_usd?: number | null
    /** ISO timestamp the client read; if mismatch, server returns 409. Optional during rollout. */
    expectedUpdatedAt?: string
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
    const { tripId, expenseId } = await params
    const tripIdNum = parseInt(tripId, 10)
    const expenseIdNum = parseInt(expenseId, 10)
    if (isNaN(tripIdNum) || isNaN(expenseIdNum)) {
        return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
    }

    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const { userId, isAdmin } = authUser

    // Check permission: role-based or reporter (independent lookups, in parallel)
    const [{ role }, reporterRes] = await Promise.all([
        getUserTripRole(userId, tripIdNum),
        pool.query(
            'SELECT reported_by FROM expenses WHERE id = $1 AND trip_id = $2 AND deleted_at IS NULL',
            [expenseIdNum, tripIdNum]
        ),
    ])
    if (reporterRes.rows.length === 0) {
        return NextResponse.json({ error: 'Expense not found' }, { status: 404 })
    }
    const isReporter = reporterRes.rows[0].reported_by === userId
    if (!canEditExpense(role, isAdmin, isReporter)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body: UpdateExpenseBody = await request.json()
    if (!isValidExchangeFee(body.exchange_fee_local, body.local_currency_received)) {
        return NextResponse.json({ error: 'ATM fee must be at least 0 and less than the amount charged' }, { status: 400 })
    }
    let taxRefund: ReturnType<typeof parseTaxRefundInput>
    try {
        taxRefund = parseTaxRefundInput(body)
    } catch (err) {
        if (err instanceof TaxRefundError) {
            return NextResponse.json({ error: err.message }, { status: 400 })
        }
        throw err
    }

    try {
        await withAuditUser(userId, async (client) => {
            // Verify expense exists, belongs to trip, and version matches
            const existing = await client.query(
                'SELECT id, updated_at FROM expenses WHERE id = $1 AND trip_id = $2 AND deleted_at IS NULL',
                [expenseIdNum, tripIdNum]
            )
            if (existing.rows.length === 0) {
                throw new Error('NOT_FOUND')
            }
            if (
                body.expectedUpdatedAt &&
                !occTokensMatch(existing.rows[0].updated_at, body.expectedUpdatedAt)
            ) {
                throw new Error('CONFLICT')
            }

            // Build dynamic UPDATE
            const sets: string[] = []
            const values: unknown[] = []
            let idx = 1

            if (body.name !== undefined) {
                sets.push(`name = $${idx++}`)
                values.push(body.name)
            }
            if (body.date !== undefined) {
                sets.push(`date = $${idx++}`)
                values.push(body.date)
            }
            if (body.cost !== undefined) {
                sets.push(`cost_original = $${idx++}`)
                values.push(body.cost)
            }
            if (body.currency !== undefined) {
                sets.push(`currency = $${idx++}`)
                values.push(body.currency)
            }
            if (body.category_id !== undefined) {
                sets.push(`category_id = $${idx++}`)
                values.push(body.category_id)
            }
            if (body.notes !== undefined) {
                sets.push(`notes = $${idx++}`)
                values.push(body.notes)
            }
            if (body.local_currency_received !== undefined) {
                sets.push(`local_currency_received = $${idx++}`)
                values.push(body.local_currency_received)
            }
            // Clearing the local amount (no longer an exchange) clears its fee too
            if (body.exchange_fee_local !== undefined || body.local_currency_received === null) {
                sets.push(`exchange_fee_local = $${idx++}`)
                values.push(body.local_currency_received === null ? null : (body.exchange_fee_local ?? null))
            }
            if (taxRefund.company !== undefined) {
                sets.push(`tax_refund_company = $${idx++}`)
                values.push(await canonicalTaxRefundCompany(client, taxRefund.company))
                // No company ⇒ not tax free: don't leave an orphaned refund
                if (taxRefund.company === null && taxRefund.usd === undefined) {
                    sets.push('tax_refund_usd = NULL')
                }
            }
            if (taxRefund.usd !== undefined) {
                sets.push(`tax_refund_usd = $${idx++}`)
                values.push(taxRefund.usd)
            }

            // Payer, split and covered — only ever people on this trip
            const people = resolveExpensePeople(await loadTripRoster(client, tripIdNum), body)
            if (people.payerId !== undefined) {
                sets.push(`paid_by = $${idx++}`)
                values.push(people.payerId)
            }

            // Resolve location
            if (body.location !== undefined) {
                if (body.location === null || body.location === '') {
                    sets.push(`location_id = $${idx++}`)
                    values.push(null)
                } else {
                    // Unchanged → left alone, so saving an expense doesn't
                    // bring back a location since deleted from the trip
                    const current = await client.query(
                        `SELECT l.name FROM expenses e JOIN locations l ON l.id = e.location_id
                         WHERE e.id = $1`,
                        [expenseIdNum]
                    )
                    if (current.rows[0]?.name !== body.location) {
                        const locationId = await findOrAddLocation(client, tripIdNum, body.location)
                        sets.push(`location_id = $${idx++}`)
                        values.push(locationId)
                    }
                }
            }

            // Google Place: cache the place then point the expense at it.
            // A null id clears the place (upsert no-ops on it).
            if (body.google_place_id !== undefined) {
                await upsertPlaceDetails(client, body)
                sets.push(`google_place_id = $${idx++}`)
                values.push(body.google_place_id)
            }

            // The split as stored: participants, treats and own amounts are
            // one unit — whatever this update doesn't send is kept from here
            const storedRes = await client.query(
                'SELECT user_id, covered_by, covers, own_amount FROM expense_participants WHERE expense_id = $1',
                [expenseIdNum]
            )
            const stored = storedRes.rows.map((r) => ({
                id: String(r.user_id),
                covered: r.covered_by != null,
                covers: Boolean(r.covers),
                own: r.own_amount != null ? parseFloat(r.own_amount) : null,
            }))
            const participantIds = people.participantIds ?? stored.map((r) => r.id)

            // Custom split: a body without own_amounts (an older client)
            // keeps the stored ones for whoever is still in the split
            const ownAmounts = effectiveOwnAmounts(
                people.ownAmounts ??
                    new Map(stored.filter((r) => r.own != null).map((r) => [r.id, r.own as number])),
                participantIds
            )
            // The expense as this update leaves it (body over stored): the
            // payer covers treats, and the amounts must still fit its cost
            // and currency — a cost-only edit can push them off
            const before = (
                await client.query(
                    'SELECT paid_by, cost_original, currency, local_currency_received, custom_leftover FROM expenses WHERE id = $1',
                    [expenseIdNum]
                )
            ).rows[0]
            const expPayerId = people.payerId ?? String(before.paid_by)
            // Who shares the leftover (00051): a body without it keeps what's
            // stored; it only means anything while there are amounts
            const sentLeftover = parseCustomLeftover(body.custom_leftover)
            const storedLeftover = parseCustomLeftover(before.custom_leftover ?? null) ?? null
            const customLeftover =
                ownAmounts.size > 0 ? (sentLeftover !== undefined ? sentLeftover : storedLeftover) : null
            validateOwnAmounts(ownAmounts, {
                cost: body.cost !== undefined ? Number(body.cost) : parseFloat(before.cost_original),
                currency: body.currency ?? before.currency,
                isExchange:
                    body.local_currency_received !== undefined
                        ? body.local_currency_received != null
                        : before.local_currency_received != null,
                leftover: customLeftover,
                participantIds,
            })
            // In the same UPDATE as the rest, so one save is one edit
            if (customLeftover !== storedLeftover) {
                sets.push(`custom_leftover = $${idx++}`)
                values.push(customLeftover)
            }

            if (sets.length > 0) {
                values.push(expenseIdNum)
                await client.query(
                    `UPDATE expenses SET ${sets.join(', ')} WHERE id = $${idx}`,
                    values
                )
            }

            // Rewrite the split if any part of it was sent
            if (
                people.participantIds !== undefined ||
                people.coveredIds !== undefined ||
                people.ownAmounts !== undefined
            ) {
                // Unset only when neither split nor treats were sent (an
                // own-amounts-only update): keep the stored treats then
                const coveredIds = effectiveCovered(
                    people.coveredIds ?? new Set(stored.filter((r) => r.covered).map((r) => r.id)),
                    participantIds,
                    expPayerId
                )
                const coveringIds = effectiveCovering(
                    people.coveringIds ?? new Set(stored.filter((r) => r.covers).map((r) => r.id)),
                    participantIds,
                    coveredIds
                )

                await client.query(
                    'DELETE FROM expense_participants WHERE expense_id = $1',
                    [expenseIdNum]
                )

                for (const uid of participantIds) {
                    await client.query(
                        'INSERT INTO expense_participants (expense_id, user_id, covered_by, covers, own_amount) VALUES ($1, $2, $3, $4, $5)',
                        [
                            expenseIdNum,
                            uid,
                            coveredIds.has(uid) ? expPayerId : null,
                            coveringIds.has(uid),
                            ownAmounts.get(uid) ?? null,
                        ]
                    )
                }
            }
        })

        // The saved expense in list shape, so the client can seed its cache
        const [expense] = await loadTripExpenses(tripIdNum, [expenseIdNum])
        return NextResponse.json(expense ?? { success: true })
    } catch (err) {
        if (err instanceof ExpensePeopleError) {
            return NextResponse.json({ error: err.message }, { status: 400 })
        }
        if (err instanceof Error && err.message === 'NOT_FOUND') {
            return NextResponse.json({ error: 'Expense not found' }, { status: 404 })
        }
        if (err instanceof Error && err.message === 'CONFLICT') {
            return NextResponse.json(
                { error: 'conflict', message: 'This expense was changed by someone else.' },
                { status: 409 }
            )
        }
        console.error('Error updating expense:', err)
        const message = err instanceof Error ? err.message : 'Failed to update expense'
        return NextResponse.json({ error: message }, { status: 500 })
    }
}

// ── DELETE: Soft-delete expense ──

export async function DELETE(request: NextRequest, { params }: RouteParams) {
    const { tripId, expenseId } = await params
    const tripIdNum = parseInt(tripId, 10)
    const expenseIdNum = parseInt(expenseId, 10)
    if (isNaN(tripIdNum) || isNaN(expenseIdNum)) {
        return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
    }

    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const { userId, isAdmin } = authUser

    const { role } = await getUserTripRole(userId, tripIdNum)
    const reporterRes = await pool.query(
        'SELECT reported_by FROM expenses WHERE id = $1 AND trip_id = $2 AND deleted_at IS NULL',
        [expenseIdNum, tripIdNum]
    )
    if (reporterRes.rows.length === 0) {
        return NextResponse.json({ error: 'Expense not found' }, { status: 404 })
    }
    const isReporter = reporterRes.rows[0].reported_by === userId
    if (!canDeleteExpense(role, isAdmin, isReporter)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const expectedUpdatedAt = request.nextUrl.searchParams.get('expectedUpdatedAt')

    try {
        await withAuditUser(userId, async (client) => {
            const sql = expectedUpdatedAt
                ? `UPDATE expenses SET deleted_at = NOW()
                   WHERE id = $1 AND trip_id = $2 AND deleted_at IS NULL AND ${occMatchSql('updated_at', '$3')}
                   RETURNING id`
                : `UPDATE expenses SET deleted_at = NOW()
                   WHERE id = $1 AND trip_id = $2 AND deleted_at IS NULL
                   RETURNING id`
            const args: unknown[] = expectedUpdatedAt
                ? [expenseIdNum, tripIdNum, expectedUpdatedAt]
                : [expenseIdNum, tripIdNum]
            const res = await client.query(sql, args)
            if (res.rows.length === 0) {
                // Distinguish not-found from version-conflict
                if (expectedUpdatedAt) {
                    const check = await client.query(
                        'SELECT id FROM expenses WHERE id = $1 AND trip_id = $2 AND deleted_at IS NULL',
                        [expenseIdNum, tripIdNum]
                    )
                    throw new Error(check.rows.length > 0 ? 'CONFLICT' : 'NOT_FOUND')
                }
                throw new Error('NOT_FOUND')
            }
        })

        return NextResponse.json({ success: true })
    } catch (err) {
        if (err instanceof Error && err.message === 'NOT_FOUND') {
            return NextResponse.json({ error: 'Expense not found' }, { status: 404 })
        }
        if (err instanceof Error && err.message === 'CONFLICT') {
            return NextResponse.json(
                { error: 'conflict', message: 'This expense was changed by someone else.' },
                { status: 409 }
            )
        }
        console.error('Error deleting expense:', err)
        return NextResponse.json({ error: 'Failed to delete expense' }, { status: 500 })
    }
}
