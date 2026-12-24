// Which streaming services to show for a title. TMDB lists one several times:
// itself, its price tiers, and as a channel sold through Amazon, Apple TV or
// Roku. And what tapping one opens. Pure; tests/watch.test.ts.

import type { ServicePaths } from './types'

const RESOLD = /\s+(amazon|apple tv|roku premium) channel\s*$/i
const TIER = /\s+(essential|premium( plus)?|standard|basic|with showtime)\s*$/i

/** "Paramount+ Amazon Channel" and "Paramount Plus Essential" are one service. */
export const serviceKey = (name: string) =>
    name.replace(RESOLD, '').replace(/\+/g, ' plus').replace(TIER, '').replace(/\s+/g, ' ').trim().toLowerCase()

/** Each service once, in TMDB's order: itself if it's there, else the channel. */
export function oneOfEach(names: string[]): string[] {
    const byService = new Map<string, string>()
    // "Netflix Standard with Ads" beside "Netflix" is noise
    for (const name of names.filter((n) => !/with ads/i.test(n))) {
        const key = serviceKey(name)
        const kept = byService.get(key)
        if (!kept || (RESOLD.test(kept) && !RESOLD.test(name))) byService.set(key, name)
    }
    return Array.from(byService.values())
}

/** What to call a service that titles name differently: itself, the plainest way. */
export const plainestName = (names: string[]) =>
    [...names].sort((a, b) => Number(RESOLD.test(a)) - Number(RESOLD.test(b)) || a.length - b.length)[0]

export type ServiceLink = {
    /** Who opens: a channel sold through Amazon opens Prime Video. */
    service: string
    web: string
    /** The app's own link, for apps that don't open from the web one. */
    app?: string
}

type Service = { label: string; home: Omit<ServiceLink, 'service'>; page?: (paths: ServicePaths) => Omit<ServiceLink, 'service'> | null }

const page = (path: string | undefined, link: (path: string) => Omit<ServiceLink, 'service'>) => (path ? link(path) : null)

// Tried on a phone (Dec 2026): Netflix needs its own link; Hulu and Apple TV
// open from the web one only; Prime Video opens, but never at the title.
const PRIME: Service = { label: 'Prime Video', home: { web: 'https://www.primevideo.com/', app: 'aiv://' } }
const APPLE: Service = {
    label: 'Apple TV',
    home: { web: 'https://tv.apple.com/' },
    page: (p) => page(p.apple, (path) => ({ web: `https://tv.apple.com/us/${path}` })),
}
const SERVICES: Record<string, Service> = {
    'netflix': {
        label: 'Netflix',
        home: { web: 'https://www.netflix.com/', app: 'nflx://' },
        page: (p) => page(p.netflix, (path) => ({ web: `https://www.netflix.com/${path}`, app: `nflx://www.netflix.com/${path}` })),
    },
    'hulu': {
        label: 'Hulu',
        home: { web: 'https://www.hulu.com/hub/home' },
        page: (p) => page(p.hulu, (path) => ({ web: `https://www.hulu.com/${path}` })),
    },
    'disney plus': {
        label: 'Disney+',
        home: { web: 'https://www.disneyplus.com/' },
        page: (p) => page(p.disney, (path) => ({ web: `https://www.disneyplus.com/${path}` })),
    },
    'hbo max': {
        label: 'HBO Max',
        home: { web: 'https://www.hbomax.com/', app: 'wbdstreaming://' },
        page: (p) => page(p.hbo, (path) => ({ web: `https://play.hbomax.com/${path}` })),
    },
    'apple tv': APPLE,
    'apple tv plus': APPLE,
    'amazon prime video': PRIME,
    'peacock': { label: 'Peacock', home: { web: 'https://www.peacocktv.com/watch/home' } },
}

/** What a service's icon opens: the title there if we know where it is, else
 *  the service. Null = one we have no link for. */
export function serviceLink(name: string, paths: ServicePaths | null | undefined): ServiceLink | null {
    const seller = name.match(RESOLD)?.[1].toLowerCase()
    if (seller) {
        const service = seller === 'amazon' ? PRIME : seller === 'apple tv' ? APPLE : null
        return service && { service: service.label, ...service.home }
    }
    const service = SERVICES[serviceKey(name)]
    return service ? { service: service.label, ...(service.page?.(paths ?? {}) ?? service.home) } : null
}
