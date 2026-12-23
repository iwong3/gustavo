// The shared title cache (media_titles). Server-only.
//
// Title data comes from TMDB (plus scores from OMDb) and is re-fetched once
// it's REFRESH_DAYS old: when the title is opened, and a few at a time in the
// background when anyone opens their list (refreshStaleTitles) — that covers
// titles nobody opens, so nothing sits here for months (TMDB limits caching
// to about six). What's on a list lives in watchlist_items, untouched.

import pool from '@/lib/db'

import { fetchScores, type Scores } from './omdb'
import type { TitleRef } from './state'
import { fetchTmdbDetails, tmdbConfigured } from './tmdb'
import type { MediaTitle } from './types'

const REFRESH_DAYS = 30
const REFRESH_BATCH = 20

// Scores OMDb never answered for are asked again after an hour, not a month
const STALE_SQL = `(
    t.fetched_at < now() - interval '${REFRESH_DAYS} days'
    OR (t.scores_fetched_at IS NULL AND t.imdb_id IS NOT NULL AND t.fetched_at < now() - interval '1 hour')
)`

/** Columns for mapTitle; the table is aliased `t`. */
export const TITLE_COLUMNS = `
    t.media_type, t.tmdb_id, t.imdb_id, t.title, t.release_year, t.end_year,
    t.runtime_minutes, t.genres, t.overview, t.poster_path, t.seasons,
    t.creators, t.top_cast, t.trailer_key, t.providers, t.imdb_rating, t.rt_score`

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapTitle(r: any): MediaTitle {
    return {
        mediaType: r.media_type,
        tmdbId: r.tmdb_id,
        imdbId: r.imdb_id,
        title: r.title,
        year: r.release_year,
        endYear: r.end_year,
        runtimeMinutes: r.runtime_minutes,
        genres: r.genres,
        overview: r.overview,
        posterPath: r.poster_path,
        seasons: r.seasons,
        creators: r.creators,
        cast: r.top_cast,
        trailerKey: r.trailer_key,
        providers: r.providers,
        imdbRating: r.imdb_rating === null ? null : parseFloat(r.imdb_rating),
        rtScore: r.rt_score,
    }
}

type Fetched = { details: Awaited<ReturnType<typeof fetchTmdbDetails>>; scores: Scores | null }

async function fetchTitle(ref: TitleRef): Promise<Fetched> {
    const details = await fetchTmdbDetails(ref.mediaType, ref.tmdbId)
    return { details, scores: details.imdbId ? await fetchScores(details.imdbId) : null }
}

/** Insert or refresh the cached row; scores OMDb didn't return are kept. */
async function storeTitle({ details: d, scores }: Fetched): Promise<string> {
    const res = await pool.query(
        `INSERT INTO media_titles (
            media_type, tmdb_id, imdb_id, title, release_year, end_year, runtime_minutes,
            genres, overview, poster_path, seasons, creators, top_cast, trailer_key, providers,
            imdb_rating, rt_score, scores_fetched_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17,
                 CASE WHEN $18::boolean THEN now() END)
         ON CONFLICT (media_type, tmdb_id) DO UPDATE SET
            imdb_id = EXCLUDED.imdb_id,
            title = EXCLUDED.title,
            release_year = EXCLUDED.release_year,
            end_year = EXCLUDED.end_year,
            runtime_minutes = EXCLUDED.runtime_minutes,
            genres = EXCLUDED.genres,
            overview = EXCLUDED.overview,
            poster_path = EXCLUDED.poster_path,
            seasons = EXCLUDED.seasons,
            creators = EXCLUDED.creators,
            top_cast = EXCLUDED.top_cast,
            trailer_key = EXCLUDED.trailer_key,
            providers = EXCLUDED.providers,
            imdb_rating = CASE WHEN $18::boolean THEN EXCLUDED.imdb_rating ELSE media_titles.imdb_rating END,
            rt_score = CASE WHEN $18::boolean THEN EXCLUDED.rt_score ELSE media_titles.rt_score END,
            scores_fetched_at = COALESCE(EXCLUDED.scores_fetched_at, media_titles.scores_fetched_at),
            fetched_at = now()
         RETURNING id`,
        [
            d.mediaType, d.tmdbId, d.imdbId, d.title, d.year, d.endYear, d.runtimeMinutes,
            d.genres, d.overview, d.posterPath, JSON.stringify(d.seasons), d.creators, d.cast,
            d.trailerKey, d.providers, scores?.imdbRating ?? null, scores?.rtScore ?? null,
            scores !== null,
        ]
    )
    return res.rows[0].id
}

async function cachedTitle(ref: TitleRef) {
    const res = await pool.query(
        `SELECT t.id, ${STALE_SQL} AS stale, ${TITLE_COLUMNS}
         FROM media_titles t WHERE t.media_type = $1 AND t.tmdb_id = $2`,
        [ref.mediaType, ref.tmdbId]
    )
    return res.rows[0] ?? null
}

/** A title for its page. Unsaved ones come straight from TMDB and aren't stored. */
export async function getTitle(ref: TitleRef): Promise<MediaTitle> {
    const cached = await cachedTitle(ref)
    if (cached && !cached.stale) return mapTitle(cached)
    try {
        const fetched = await fetchTitle(ref)
        if (cached) {
            await storeTitle(fetched)
            return mapTitle(await cachedTitle(ref))
        }
        return {
            ...fetched.details,
            imdbRating: fetched.scores?.imdbRating ?? null,
            rtScore: fetched.scores?.rtScore ?? null,
        }
    } catch (err) {
        // Old data beats none
        if (cached) return mapTitle(cached)
        throw err
    }
}

/** The cached row's id, fetching the title first if we don't have it. */
export async function ensureTitle(ref: TitleRef): Promise<string> {
    const cached = await cachedTitle(ref)
    return cached ? cached.id : storeTitle(await fetchTitle(ref))
}

/** Refresh a few stale titles. Random picks, so one that always fails (gone
 *  from TMDB) can't hold up the rest. Never throws. */
export async function refreshStaleTitles(): Promise<void> {
    if (!tmdbConfigured()) return
    try {
        const { rows } = await pool.query(
            `SELECT t.media_type, t.tmdb_id FROM media_titles t
             WHERE ${STALE_SQL} ORDER BY random() LIMIT ${REFRESH_BATCH}`
        )
        const done = await Promise.allSettled(
            rows.map(async (r) => storeTitle(await fetchTitle({ mediaType: r.media_type, tmdbId: r.tmdb_id })))
        )
        for (const r of done) if (r.status === 'rejected') console.error('Title refresh failed:', r.reason)
    } catch (err) {
        console.error('Title refresh failed:', err)
    }
}
