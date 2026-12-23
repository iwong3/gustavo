// Which streaming services to show for a title. TMDB lists one several times:
// itself, its price tiers, and as a channel sold through Amazon, Apple TV or
// Roku. Pure; tests/watch.test.ts.

const RESOLD = /\s+(amazon|apple tv|roku premium) channel\s*$/i
const TIER = /\s+(essential|premium( plus)?|standard|basic|with showtime)\s*$/i

/** "Paramount+ Amazon Channel" and "Paramount Plus Essential" are one service. */
const serviceKey = (name: string) =>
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
