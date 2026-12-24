// Wikidata: a title's page on each streaming service, by TMDB or IMDb id. Free,
// no key. Server-only. A bonus, like OMDb's scores: a failure is a null, never
// an error, and the icon then opens just the service.

import type { MediaType, ServicePaths } from './types'

const TIMEOUT_MS = 2500

type LinkedService = keyof ServicePaths

const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'

/** Wikidata property → service, the ids its app knows (people also paste in
 *  slugs, whole addresses and dead ones), and the page's path. */
const PROPERTIES: Record<string, { service: LinkedService; id: RegExp; path: (id: string) => string }> = {
    P1874: { service: 'netflix', id: /^\d+$/, path: (id) => `title/${id}` },
    P6466: { service: 'hulu', id: new RegExp(`^${UUID}$`), path: (id) => `movie/${id}` },
    P6467: { service: 'hulu', id: new RegExp(`^${UUID}$`), path: (id) => `series/${id}` },
    P7595: { service: 'disney', id: /^[A-Za-z0-9]{12}$/, path: (id) => `movies/wp/${id}` },
    P7596: { service: 'disney', id: /^[A-Za-z0-9]{12}$/, path: (id) => `series/wp/${id}` },
    // Not the older "urn:hbo:" ones: the app doesn't take them
    P8298: { service: 'hbo', id: new RegExp(`^(?:show|movie)/${UUID}$`), path: (id) => id },
    P9586: { service: 'apple', id: /^umc\.cmc\.[a-z0-9]+$/, path: (id) => `movie/${id}` },
    P9751: { service: 'apple', id: /^umc\.cmc\.[a-z0-9]+$/, path: (id) => `show/${id}` },
}

type RawPaths = { results?: { bindings?: { p: { value: string }; id: { value: string } }[] } }

/** Pure; the first usable id of each service. */
export function mapServicePaths(raw: RawPaths): ServicePaths {
    const paths: ServicePaths = {}
    for (const { p, id } of raw.results?.bindings ?? []) {
        const property = PROPERTIES[p.value.split('/').pop() ?? '']
        if (property?.id.test(id.value)) paths[property.service] ??= property.path(id.value)
    }
    return paths
}

/** Null = Wikidata didn't answer (so keep what we had). */
export async function fetchServicePaths(mediaType: MediaType, tmdbId: number, imdbId: string | null): Promise<ServicePaths | null> {
    const byImdb = imdbId && /^tt\d+$/.test(imdbId) ? `UNION { ?i wdt:P345 "${imdbId}" }` : ''
    const query = `SELECT DISTINCT ?p ?id WHERE {
        { ?i wdt:${mediaType === 'tv' ? 'P4983' : 'P4947'} "${tmdbId}" } ${byImdb}
        VALUES ?p { ${Object.keys(PROPERTIES).map((p) => `wdt:${p}`).join(' ')} }
        ?i ?p ?id
    }`
    try {
        const res = await fetch(`https://query.wikidata.org/sparql?${new URLSearchParams({ query })}`, {
            headers: { 'Accept': 'application/sparql-results+json', 'User-Agent': 'watchlist-app/1.0' },
            signal: AbortSignal.timeout(TIMEOUT_MS),
        })
        if (!res.ok) throw new Error(`status ${res.status}`)
        return mapServicePaths((await res.json()) as RawPaths)
    } catch (err) {
        console.error(`Wikidata didn't answer for ${mediaType}-${tmdbId}:`, err instanceof Error ? err.message : err)
        return null
    }
}
