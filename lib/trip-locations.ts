import type { PoolClient } from 'pg'

/**
 * The trip location with this name, added when the trip doesn't have it yet:
 * an expense's city comes from its Google place, and anyone who can save the
 * expense may bring a new one (viewers can't manage the list otherwise).
 * Matching ignores case; a deleted location with the exact name comes back.
 */
export async function findOrAddLocation(client: PoolClient, tripId: number, name: string): Promise<string | null> {
    const trimmed = name.trim()
    if (!trimmed) return null
    const found = await client.query(
        `SELECT id FROM locations
         WHERE trip_id = $1 AND lower(name) = lower($2) AND deleted_at IS NULL
         ORDER BY (name = $2) DESC, id LIMIT 1`,
        [tripId, trimmed]
    )
    if (found.rows.length > 0) return found.rows[0].id
    // Upsert: the name may be soft-deleted, or added by someone else just now
    const added = await client.query(
        `INSERT INTO locations (trip_id, name) VALUES ($1, $2)
         ON CONFLICT (trip_id, name) DO UPDATE SET deleted_at = NULL
         RETURNING id`,
        [tripId, trimmed]
    )
    return added.rows[0].id
}
