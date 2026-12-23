import type { PoolClient } from 'pg'

/** Another live trip already has this name (ignoring case and extra spaces). */
export class TripNameTakenError extends Error {
    constructor(name: string) {
        super(`There's already a trip called "${name.trim()}". Pick a different name.`)
        this.name = 'TripNameTakenError'
    }
}

/** Throws TripNameTakenError if a live trip other than `exceptId` has the name. */
export async function assertTripNameFree(client: PoolClient, name: string, exceptId?: number) {
    const res = await client.query(
        `SELECT 1 FROM trips
         WHERE deleted_at IS NULL
           AND lower(regexp_replace(trim(name), '\\s+', ' ', 'g')) = lower(regexp_replace(trim($1), '\\s+', ' ', 'g'))
           AND ($2::bigint IS NULL OR id <> $2::bigint)
         LIMIT 1`,
        [name, exceptId ?? null]
    )
    if (res.rows.length > 0) throw new TripNameTakenError(name)
}

/** Pages that live beside /trips/[slug]. */
const RESERVED = ['new', 'map']

/**
 * The trip's URL name, numbered when taken: a renamed trip keeps its old slug,
 * and different names can slugify alike ("Japan 25" / "Japan-25"). Names with
 * no Latin letters or digits become "trip".
 */
export function tripSlug(name: string, taken: Iterable<string>): string {
    const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'trip'
    const used = new Set([...RESERVED, ...Array.from(taken)])
    if (!used.has(base)) return base
    let n = 2
    while (used.has(`${base}-${n}`)) n++
    return `${base}-${n}`
}
