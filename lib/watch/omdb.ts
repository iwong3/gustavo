// OMDb: IMDb rating and Rotten Tomatoes score, by IMDb id. Server-only.
// Scores are a bonus — every failure (no key, daily limit, unknown title)
// is a null, never an error, so it can't block saving a title.

const TIMEOUT_MS = 4000

export type Scores = { imdbRating: number | null; rtScore: number | null }

type RawOmdb = { Response?: string; imdbRating?: string; Ratings?: { Source: string; Value: string }[] }

/** Pure; missing scores come back as the string "N/A". */
export function mapScores(raw: RawOmdb): Scores {
    const imdb = parseFloat(raw.imdbRating ?? '')
    const rt = parseInt(raw.Ratings?.find((r) => r.Source === 'Rotten Tomatoes')?.Value ?? '', 10)
    return {
        imdbRating: Number.isFinite(imdb) ? imdb : null,
        rtScore: Number.isFinite(rt) ? rt : null,
    }
}

/** Null = OMDb didn't answer (so ask again another time). */
export async function fetchScores(imdbId: string): Promise<Scores | null> {
    const key = process.env.OMDB_API_KEY
    if (!key) return null
    try {
        const params = new URLSearchParams({ i: imdbId, apikey: key })
        const res = await fetch(`https://www.omdbapi.com/?${params}`, {
            signal: AbortSignal.timeout(TIMEOUT_MS),
        })
        if (!res.ok) return null
        const raw = (await res.json()) as RawOmdb
        return raw.Response === 'True' ? mapScores(raw) : null
    } catch {
        return null
    }
}
