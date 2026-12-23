// TMDB: search and title details. Server-only (needs TMDB_READ_TOKEN); the
// mapping functions are pure and tested in tests/watch.test.ts.
//
// Raw fields are typed optional: TMDB leaves out or blanks anything it
// doesn't know, more so for obscure titles.

import { oneOfEach } from './services'
import type { MediaTitle, MediaType, Season, TitleSearchResult } from './types'

const BASE = 'https://api.themoviedb.org/3'
/** Streaming availability is per country. */
const REGION = 'US'
const TIMEOUT_MS = 8000

/** TMDB's genre ids (search results carry ids only). */
const GENRES: Record<number, string> = {
    12: 'Adventure', 14: 'Fantasy', 16: 'Animation', 18: 'Drama', 27: 'Horror',
    28: 'Action', 35: 'Comedy', 36: 'History', 37: 'Western', 53: 'Thriller',
    80: 'Crime', 99: 'Documentary', 878: 'Sci-fi', 9648: 'Mystery',
    10402: 'Music', 10749: 'Romance', 10751: 'Family', 10752: 'War',
    10759: 'Action', 10762: 'Kids', 10763: 'News', 10764: 'Reality',
    10765: 'Sci-fi', 10766: 'Soap', 10767: 'Talk', 10768: 'War', 10770: 'TV movie',
}

type RawSearchRow = {
    id: number
    media_type?: string
    title?: string
    name?: string
    release_date?: string
    first_air_date?: string
    genre_ids?: number[]
    poster_path?: string | null
}

type Named = { name: string }

export type RawDetails = {
    id: number
    title?: string
    name?: string
    release_date?: string
    first_air_date?: string
    last_air_date?: string
    status?: string
    runtime?: number | null
    genres?: { id: number; name: string }[]
    overview?: string
    poster_path?: string | null
    created_by?: Named[]
    seasons?: { season_number: number; air_date?: string | null; episode_count: number }[]
    credits?: { cast?: Named[]; crew?: (Named & { job?: string })[] }
    external_ids?: { imdb_id?: string | null }
    videos?: { results?: { site?: string; type?: string; key: string; official?: boolean }[] }
    'watch/providers'?: { results?: Record<string, { flatrate?: { provider_name: string }[] }> }
}

const yearOf = (date?: string | null) => {
    const y = Number(date?.slice(0, 4))
    return y > 0 ? y : null
}

const genreNames = (ids: number[]) =>
    Array.from(new Set(ids.map((id) => GENRES[id]).filter((g): g is string => !!g)))

export function mapSearch(results: RawSearchRow[]): TitleSearchResult[] {
    return results.flatMap((r) => {
        const title = r.title ?? r.name
        // Multi-search also returns people
        if ((r.media_type !== 'movie' && r.media_type !== 'tv') || !title) return []
        return [
            {
                mediaType: r.media_type,
                tmdbId: r.id,
                title,
                year: yearOf(r.release_date ?? r.first_air_date),
                genres: genreNames(r.genre_ids ?? []),
                posterPath: r.poster_path ?? null,
            },
        ]
    })
}

/** Details without the scores (those come from OMDb). */
export function mapDetails(
    mediaType: MediaType,
    d: RawDetails
): Omit<MediaTitle, 'imdbRating' | 'rtScore'> {
    // Season 0 is specials; announced seasons have no episodes yet
    const seasons: Season[] = (d.seasons ?? [])
        .filter((s) => s.season_number > 0 && s.episode_count > 0)
        .map((s) => ({ number: s.season_number, year: yearOf(s.air_date), episodes: s.episode_count }))
        .sort((a, b) => a.number - b.number)
    const ended = d.status === 'Ended' || d.status === 'Canceled'
    const videos = (d.videos?.results ?? []).filter((v) => v.site === 'YouTube' && v.type === 'Trailer')
    const creators =
        mediaType === 'tv'
            ? (d.created_by ?? [])
            : (d.credits?.crew ?? []).filter((c) => c.job === 'Director')
    return {
        mediaType,
        tmdbId: d.id,
        imdbId: d.external_ids?.imdb_id || null,
        title: d.title ?? d.name ?? 'Untitled',
        year: yearOf(d.release_date ?? d.first_air_date),
        endYear: mediaType === 'tv' && ended ? yearOf(d.last_air_date) : null,
        runtimeMinutes: d.runtime || null,
        genres: genreNames((d.genres ?? []).map((g) => g.id)),
        overview: d.overview || null,
        posterPath: d.poster_path ?? null,
        seasons: mediaType === 'tv' ? seasons : [],
        creators: creators.map((c) => c.name),
        cast: (d.credits?.cast ?? []).slice(0, 5).map((c) => c.name),
        trailerKey: (videos.find((v) => v.official) ?? videos[0])?.key ?? null,
        providers: oneOfEach((d['watch/providers']?.results?.[REGION]?.flatrate ?? []).map((p) => p.provider_name)),
    }
}

export const tmdbConfigured = () => !!process.env.TMDB_READ_TOKEN

async function tmdb<T>(path: string, params: Record<string, string>, cacheSeconds?: number): Promise<T> {
    const res = await fetch(`${BASE}${path}?${new URLSearchParams(params)}`, {
        headers: { Authorization: `Bearer ${process.env.TMDB_READ_TOKEN}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        ...(cacheSeconds && { next: { revalidate: cacheSeconds } }),
    })
    if (!res.ok) throw new Error(`TMDB ${path} failed: ${res.status}`)
    return res.json() as Promise<T>
}

export async function searchTmdb(query: string): Promise<TitleSearchResult[]> {
    const data = await tmdb<{ results?: RawSearchRow[] }>('/search/multi', {
        query,
        include_adult: 'false',
    })
    return mapSearch(data.results ?? [])
}

export async function fetchTmdbDetails(mediaType: MediaType, tmdbId: number) {
    const raw = await tmdb<RawDetails>(`/${mediaType}/${tmdbId}`, {
        append_to_response: 'credits,external_ids,videos,watch/providers',
    })
    return mapDetails(mediaType, raw)
}

type RawEpisodes = { episodes?: { episode_number: number; name?: string | null }[] }

/** In order, '' for the ones TMDB only has a stand-in for ("Episode 5"). */
export const mapEpisodeNames = (d: RawEpisodes): string[] =>
    [...(d.episodes ?? [])]
        .sort((a, b) => a.episode_number - b.episode_number)
        .map((e) => e.name?.trim() ?? '')
        .map((name) => (/^episode \d+$/i.test(name) ? '' : name))

export const fetchEpisodeNames = async (tmdbId: number, season: number) =>
    mapEpisodeNames(await tmdb<RawEpisodes>(`/tv/${tmdbId}/season/${season}`, {}))

type RawProviders = { results?: { provider_name: string; logo_path?: string | null }[] }

/** Every streaming service's logo path, by the name titles have it under. */
export async function fetchProviderLogos(): Promise<Record<string, string>> {
    const lists = await Promise.all(
        (['movie', 'tv'] as const).map((type) => tmdb<RawProviders>(`/watch/providers/${type}`, { watch_region: REGION }, 24 * 60 * 60))
    )
    return Object.fromEntries(
        lists.flatMap((l) => l.results ?? []).flatMap((p) => (p.logo_path ? [[p.provider_name, p.logo_path]] : []))
    )
}
