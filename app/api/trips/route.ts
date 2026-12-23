import { NextRequest, NextResponse } from 'next/server'
import pool from '@/lib/db'
import { withAuditUser } from '@/lib/db-audit'
import { requireAuthWithUserId } from '@/lib/api-helpers'
import { computeTripStats, type SpendExpense } from '@/lib/spend'
import { isCustomLeftover } from '@/lib/expense-shares'
import { assertTripNameFree, TripNameTakenError, tripSlug } from '@/lib/trip-name'
import type { TripRole } from '@/lib/permissions'
import type { TripStats } from '@/lib/types'

function formatDate(d: string | Date): string {
    return typeof d === 'string' ? d.slice(0, 10) : new Date(d).toISOString().slice(0, 10)
}

/** A trip's end date — NULL is an ongoing trip (no end), never 1970-01-01. */
function formatEndDate(d: string | Date | null): string | null {
    return d == null ? null : formatDate(d)
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

function mapUser(u: { id: number; name: string; first_name: string; email: string | null; avatar_url: string | null; initials: string | null; icon_color: string | null; venmo_url: string | null }) {
    return {
        id: u.id,
        name: u.name,
        firstName: u.first_name,
        email: u.email,
        avatarUrl: u.avatar_url,
        initials: u.initials,
        iconColor: u.icon_color,
        venmoUrl: u.venmo_url,
    }
}

export async function GET(request: NextRequest) {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const { userId, isAdmin } = authUser

    const slug = request.nextUrl.searchParams.get('slug')

    if (slug) {
        // Single trip by slug
        const tripRes = await pool.query(
            `SELECT t.id, t.name, t.slug, t.description, t.start_date, t.end_date,
                    t.created_by, t.visibility, t.currency, t.updated_at,
                    tp.role AS user_role
             FROM trips t
             LEFT JOIN trip_participants tp ON tp.trip_id = t.id AND tp.user_id = $2 AND tp.left_at IS NULL
             WHERE t.slug = $1 AND t.deleted_at IS NULL`,
            [slug, userId]
        )
        if (tripRes.rows.length === 0) {
            return NextResponse.json({ error: 'Trip not found' }, { status: 404 })
        }
        const trip = tripRes.rows[0]

        // Visibility check: participant, public trip, or admin viewing public trip
        if (!trip.user_role && trip.visibility !== 'all_users') {
            return NextResponse.json({ error: 'Trip not found' }, { status: 404 })
        }

        const [participantsRes, currenciesRes, countriesRes] = await Promise.all([
            pool.query(
                `SELECT u.id, u.name, split_part(u.name, ' ', 1) AS first_name,
                        u.email, u.avatar_url, u.initials, u.icon_color, u.venmo_url,
                        tp.role
                 FROM trip_participants tp
                 JOIN users u ON tp.user_id = u.id
                 WHERE tp.trip_id = $1 AND tp.left_at IS NULL
                 ORDER BY u.name`,
                [trip.id]
            ),
            pool.query(
                'SELECT currency_code FROM trip_currencies WHERE trip_id = $1 ORDER BY currency_code',
                [trip.id]
            ),
            pool.query(
                'SELECT country_code FROM trip_countries WHERE trip_id = $1 ORDER BY country_code',
                [trip.id]
            ),
        ])

        const currencies = currenciesRes.rows.map((r) => r.currency_code)
        // USD is always available on the expense form, even if not in trip_currencies
        if (!currencies.includes('USD')) currencies.unshift('USD')

        return NextResponse.json({
            id: trip.id,
            updatedAt: new Date(trip.updated_at).toISOString(),
            name: trip.name,
            slug: trip.slug,
            description: trip.description,
            startDate: formatDate(trip.start_date),
            endDate: formatEndDate(trip.end_date),
            createdBy: trip.created_by,
            visibility: trip.visibility,
            currency: trip.currency,
            currencies,
            countries: countriesRes.rows.map((r) => r.country_code),
            userRole: trip.user_role as TripRole | null,
            isAdmin,
            currentUserId: userId,
            participants: participantsRes.rows.map((u) => ({
                ...mapUser(u),
                role: u.role as TripRole,
            })),
        })
    }

    // All trips visible to user (participant OR public)
    const tripsRes = await pool.query(
        `SELECT t.id, t.name, t.slug, t.description, t.start_date, t.end_date,
                t.created_by, t.visibility, t.currency, t.updated_at,
                tp.role AS user_role
         FROM trips t
         LEFT JOIN trip_participants tp ON tp.trip_id = t.id AND tp.user_id = $1 AND tp.left_at IS NULL
         WHERE t.deleted_at IS NULL
           AND (tp.user_id IS NOT NULL OR t.visibility = 'all_users')
         ORDER BY t.start_date DESC`,
        [userId]
    )

    const tripIds = tripsRes.rows.map((t) => t.id)
    if (tripIds.length === 0) {
        return NextResponse.json([])
    }

    // Fetch all participants, currencies, countries, and boarding-pass stat
    // inputs (lean expenses + splits + settlements) for all trips in parallel
    const [participantsRes, currenciesRes, countriesRes, expensesRes, epRes, settlementsRes] = await Promise.all([
        pool.query(
            `SELECT tp.trip_id, u.id, u.name, split_part(u.name, ' ', 1) AS first_name,
                    u.email, u.avatar_url, u.initials, u.icon_color, u.venmo_url,
                    tp.role
             FROM trip_participants tp
             JOIN users u ON tp.user_id = u.id
             WHERE tp.trip_id = ANY($1) AND tp.left_at IS NULL
             ORDER BY u.name`,
            [tripIds]
        ),
        pool.query(
            'SELECT trip_id, currency_code FROM trip_currencies WHERE trip_id = ANY($1) ORDER BY currency_code',
            [tripIds]
        ),
        pool.query(
            'SELECT trip_id, country_code FROM trip_countries WHERE trip_id = ANY($1) ORDER BY country_code',
            [tripIds]
        ),
        pool.query(
            `SELECT e.id, e.trip_id, e.name, e.date, e.cost_original, e.currency,
                    e.cost_converted_usd, e.local_currency_received, e.exchange_fee_local, e.tax_refund_usd, e.custom_leftover, e.paid_by,
                    ec.slug AS category_slug, e.reported_at,
                    split_part(reporter.name, ' ', 1) AS reporter_first_name
             FROM expenses e
             LEFT JOIN expense_categories ec ON e.category_id = ec.id
             LEFT JOIN users reporter ON e.reported_by = reporter.id
             WHERE e.trip_id = ANY($1) AND e.deleted_at IS NULL
             ORDER BY e.trip_id, e.reported_at DESC NULLS LAST, e.created_at DESC`,
            [tripIds]
        ),
        pool.query(
            `SELECT ep.expense_id, ep.user_id, ep.covered_by, ep.covers, ep.own_amount
             FROM expense_participants ep
             JOIN expenses e ON e.id = ep.expense_id
             WHERE e.trip_id = ANY($1) AND e.deleted_at IS NULL`,
            [tripIds]
        ),
        pool.query(
            `SELECT trip_id, from_user_id, to_user_id, amount_usd
             FROM settlements
             WHERE trip_id = ANY($1) AND deleted_at IS NULL`,
            [tripIds]
        ),
    ])

    // Group participants by trip
    const participantsByTrip = new Map<number, typeof participantsRes.rows>()
    for (const p of participantsRes.rows) {
        const list = participantsByTrip.get(p.trip_id) ?? []
        list.push(p)
        participantsByTrip.set(p.trip_id, list)
    }

    const currenciesByTrip = new Map<number, string[]>()
    for (const r of currenciesRes.rows) {
        const list = currenciesByTrip.get(r.trip_id) ?? []
        list.push(r.currency_code)
        currenciesByTrip.set(r.trip_id, list)
    }

    const countriesByTrip = new Map<number, string[]>()
    for (const r of countriesRes.rows) {
        const list = countriesByTrip.get(r.trip_id) ?? []
        list.push(r.country_code)
        countriesByTrip.set(r.trip_id, list)
    }

    // --- Boarding-pass stats ---

    // Split participants by expense. isEveryone is passed as false below:
    // when a split really is "everyone", its participant count equals the
    // trip's, so the per-share division is identical either way.
    const splitsByExpense = new Map<number, { userId: number; coveredBy: number | null; covers: boolean; ownAmount: number | null }[]>()
    for (const r of epRes.rows) {
        const list = splitsByExpense.get(r.expense_id) ?? []
        list.push({
            userId: r.user_id,
            coveredBy: r.covered_by,
            covers: Boolean(r.covers),
            ownAmount: r.own_amount != null ? parseFloat(r.own_amount) : null,
        })
        splitsByExpense.set(r.expense_id, list)
    }

    type LeanExpenseRow = (typeof expensesRes.rows)[number]
    const expensesByTrip = new Map<number, LeanExpenseRow[]>()
    for (const r of expensesRes.rows) {
        const list = expensesByTrip.get(r.trip_id) ?? []
        list.push(r)
        expensesByTrip.set(r.trip_id, list)
    }

    const settlementsByTrip = new Map<number, { fromUserId: number; toUserId: number; amountUsd: number }[]>()
    for (const r of settlementsRes.rows) {
        const list = settlementsByTrip.get(r.trip_id) ?? []
        list.push({
            fromUserId: r.from_user_id,
            toUserId: r.to_user_id,
            amountUsd: parseFloat(r.amount_usd),
        })
        settlementsByTrip.set(r.trip_id, list)
    }

    // "Today" for the spend bucket is the caller's local date (sent by the
    // client); the server's UTC date is a day off on US evenings / Asia mornings.
    const todayParam = request.nextUrl.searchParams.get('today')
    const todayIso = todayParam && /^\d{4}-\d{2}-\d{2}$/.test(todayParam)
        ? todayParam
        : new Date().toISOString().slice(0, 10)

    function tripStats(tripId: number): TripStats {
        const rows = expensesByTrip.get(tripId) ?? []
        const expenses: (SpendExpense & { date: string })[] = rows.map((e) => {
            const split = splitsByExpense.get(e.id) ?? []
            const costConvertedUsd = parseFloat(e.cost_converted_usd)
            return {
                date: formatDate(e.date),
                costOriginal: parseFloat(e.cost_original),
                currency: e.currency,
                // Conversion-error rows have NULL here; 0 keeps one broken row
                // from NaN-ing the whole pass (computeTripStats documents this).
                costConvertedUsd: Number.isFinite(costConvertedUsd) ? costConvertedUsd : 0,
                categorySlug: e.category_slug,
                localCurrencyReceived: e.local_currency_received != null ? parseFloat(e.local_currency_received) : null,
                exchangeFeeLocal: e.exchange_fee_local != null ? parseFloat(e.exchange_fee_local) : null,
                taxRefundUsd: e.tax_refund_usd != null ? parseFloat(e.tax_refund_usd) : null,
                paidBy: { id: e.paid_by },
                isEveryone: false,
                splitBetween: split.map((s) => ({ id: s.userId })),
                coveredParticipants: split.filter((s) => s.coveredBy != null).map((s) => ({ id: s.userId })),
                coveringParticipants: split.filter((s) => s.covers).map((s) => ({ id: s.userId })),
                customLeftover: isCustomLeftover(e.custom_leftover) ? e.custom_leftover : null,
                ownAmounts: split
                    .filter((s) => s.ownAmount != null)
                    .map((s) => ({ id: s.userId, amount: s.ownAmount as number })),
            }
        })

        // rows are ordered reported_at DESC NULLS LAST within the trip
        const latest = rows[0]
        const stats = computeTripStats({
            expenses,
            participantIds: (participantsByTrip.get(tripId) ?? []).map((p) => p.id),
            settlements: settlementsByTrip.get(tripId) ?? [],
            currentUserId: userId,
            todayIso,
        })
        return {
            ...stats,
            latestExpense: latest
                ? {
                      name: latest.name,
                      byFirstName: latest.reporter_first_name ?? null,
                      reportedAt: latest.reported_at ? new Date(latest.reported_at).toISOString() : null,
                  }
                : null,
        }
    }

    const trips = tripsRes.rows.map((t) => {
        const currencies = currenciesByTrip.get(t.id) ?? []
        if (!currencies.includes('USD')) currencies.unshift('USD')
        return {
            id: t.id,
            updatedAt: new Date(t.updated_at).toISOString(),
            name: t.name,
            slug: t.slug,
            description: t.description,
            startDate: formatDate(t.start_date),
            endDate: formatEndDate(t.end_date),
            createdBy: t.created_by,
            visibility: t.visibility,
            currency: t.currency,
            currencies,
            countries: countriesByTrip.get(t.id) ?? [],
            userRole: t.user_role as TripRole | null,
            isAdmin,
            currentUserId: userId,
            participants: (participantsByTrip.get(t.id) ?? []).map((u) => ({
                ...mapUser(u),
                role: u.role as TripRole,
            })),
            stats: tripStats(t.id),
        }
    })

    return NextResponse.json(trips)
}

// ── POST: Create trip ──

type CreateTripBody = {
    name: string
    slug: string
    startDate: string // YYYY-MM-DD
    /** YYYY-MM-DD, or null for an ongoing trip (no end date) */
    endDate: string | null
    description?: string
    participantIds?: number[]
    /** Chosen roles by user id (admin/editor/viewer); anyone unlisted gets the
     *  creator's default role. Set here, in the create transaction, so a trip
     *  never exists half-configured (a failed follow-up call used to leave the
     *  form open, and saving again created a duplicate trip). */
    participantRoles?: Record<string, string>
    visibility?: 'participants' | 'all_users'
    /** ISO 3166-1 alpha-2 country codes. Currencies are derived in code. */
    countries?: string[]
    /** Final currency list to persist. Caller derives this from `countries` so
     *  the server doesn't need to know the country→currency map. USD is always
     *  added if missing. */
    currencies?: string[]
    /** @deprecated single-currency field — kept for backward compatibility
     *  while migrating callers to `currencies`. */
    currency?: string
}

// Roles a trip's creator (its owner) can hand out — never a second owner
const GRANTABLE_ROLES = new Set(['admin', 'editor', 'viewer'])

export async function POST(request: NextRequest) {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const creatorId = authUser.userId

    const body: CreateTripBody = await request.json()
    // endDate must be sent: a date, or null for an ongoing trip
    if (!body.name || !body.startDate || body.endDate === undefined) {
        return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }
    if (
        !ISO_DATE.test(body.startDate) ||
        (body.endDate !== null && (!ISO_DATE.test(body.endDate) || body.endDate < body.startDate))
    ) {
        return NextResponse.json({ error: 'Invalid dates' }, { status: 400 })
    }

    try {
        const { tripId, slug } = await withAuditUser(creatorId, async (client) => {
            await assertTripNameFree(client, body.name)
            const slugsRes = await client.query('SELECT slug FROM trips WHERE deleted_at IS NULL')
            const slug = tripSlug(body.slug || body.name, slugsRes.rows.map((r) => r.slug))

            // Get user's default preferences
            const prefsRes = await client.query(
                'SELECT default_trip_visibility, default_participant_role FROM users WHERE id = $1',
                [creatorId]
            )
            const visibility = body.visibility ?? prefsRes.rows[0]?.default_trip_visibility ?? 'participants'
            const defaultRole = prefsRes.rows[0]?.default_participant_role ?? 'viewer'

            // Currency list: prefer `currencies` (multi); fall back to legacy
            // `currency` (single). Legacy `trips.currency` column stores the
            // first non-USD entry for now (or USD if there isn't one) — it's
            // unused by new code but the column still has NOT NULL.
            const currencyList = (body.currencies && body.currencies.length > 0)
                ? body.currencies
                : [body.currency ?? 'USD']
            const currencySet = new Set(currencyList)
            currencySet.add('USD')
            const currencies = Array.from(currencySet)
            const legacyPrimary = currencies.find((c) => c !== 'USD') ?? 'USD'

            const res = await client.query(
                `INSERT INTO trips (name, slug, start_date, end_date, description, created_by, visibility, currency)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
                [body.name, slug, body.startDate, body.endDate, body.description || null, creatorId, visibility, legacyPrimary]
            )
            const newTripId = res.rows[0].id

            // Persist currency + country join rows
            for (const code of currencies) {
                await client.query(
                    'INSERT INTO trip_currencies (trip_id, currency_code) VALUES ($1, $2)',
                    [newTripId, code]
                )
            }
            if (body.countries) {
                for (const code of body.countries) {
                    await client.query(
                        'INSERT INTO trip_countries (trip_id, country_code) VALUES ($1, $2) ON CONFLICT DO NOTHING',
                        [newTripId, code]
                    )
                }
            }

            // Add creator as owner
            await client.query(
                'INSERT INTO trip_participants (trip_id, user_id, role) VALUES ($1, $2, $3)',
                [newTripId, creatorId, 'owner']
            )

            // Add the other participants with their chosen (else default) role.
            // Ids are BIGINT strings at runtime — compare as strings.
            if (body.participantIds) {
                for (const uid of body.participantIds) {
                    if (String(uid) === String(creatorId)) continue
                    const chosen = body.participantRoles?.[String(uid)]
                    const role = chosen && GRANTABLE_ROLES.has(chosen) ? chosen : defaultRole
                    await client.query(
                        'INSERT INTO trip_participants (trip_id, user_id, role) VALUES ($1, $2, $3)',
                        [newTripId, uid, role]
                    )
                }
            }

            return { tripId: newTripId, slug }
        })

        return NextResponse.json({ id: tripId, slug }, { status: 201 })
    } catch (err) {
        if (err instanceof TripNameTakenError) {
            return NextResponse.json({ error: err.message }, { status: 400 })
        }
        console.error('Error creating trip:', err)
        return NextResponse.json({ error: 'Failed to create trip' }, { status: 500 })
    }
}
