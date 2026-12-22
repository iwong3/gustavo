// Episode progress math. Progress is a position — "watched up to S2 E3" — so
// everything before it counts as watched. Pure; tests/watch.test.ts.

import type { Progress, Season, WatchItem, WatchState } from './types'

export const totalEpisodes = (seasons: Season[]) => seasons.reduce((n, s) => n + s.episodes, 0)

/** Episodes watched in one season. */
export function watchedInSeason(season: Season, progress: Progress): number {
    if (!progress || season.number > progress.season) return 0
    if (season.number < progress.season) return season.episodes
    return Math.min(progress.episode, season.episodes)
}

export const watchedCount = (seasons: Season[], progress: Progress) =>
    seasons.reduce((n, s) => n + watchedInSeason(s, progress), 0)

/** The next episode to watch, or null when caught up. */
export function nextEpisode(seasons: Season[], progress: Progress): Progress {
    for (const s of seasons) {
        const seen = watchedInSeason(s, progress)
        if (seen < s.episodes) return { season: s.number, episode: seen + 1 }
    }
    return null
}

/** The last episode there is. */
export function lastEpisode(seasons: Season[]): Progress {
    const aired = seasons.filter((s) => s.episodes > 0)
    const s = aired[aired.length - 1]
    return s ? { season: s.number, episode: s.episodes } : null
}

/** One step back — into the previous season from episode 1. */
function before(seasons: Season[], p: NonNullable<Progress>): Progress {
    if (p.episode > 1) return { season: p.season, episode: p.episode - 1 }
    return lastEpisode(seasons.filter((s) => s.number < p.season))
}

/** Tapping an episode: watched up to it; tapping the latest one takes it back. */
export function tapEpisode(seasons: Season[], progress: Progress, season: number, episode: number): Progress {
    const isLatest = progress?.season === season && progress.episode === episode
    return isLatest ? before(seasons, { season, episode }) : { season, episode }
}

/**
 * The item's new state after its progress moves. Finishing an ended show
 * marks it watched; catching up on one still running leaves it in Watching.
 */
export function withProgress(item: WatchItem, progress: Progress, today: string): WatchState {
    const { seasons, endYear } = item.title
    const finished = !!progress && !nextEpisode(seasons, progress) && endYear != null
    if (finished) {
        return {
            status: 'watched',
            rating: item.rating,
            watchedOn: item.status === 'watched' && item.watchedOn ? item.watchedOn : today,
            progress,
        }
    }
    return { status: progress ? 'watching' : 'to_watch', rating: item.rating, watchedOn: null, progress }
}

/** The item's new state after its status is set by hand. */
export function withStatus(item: WatchItem, status: WatchItem['status'], today: string): WatchState {
    if (status === item.status) {
        return { status, rating: item.rating, watchedOn: item.watchedOn, progress: item.progress }
    }
    if (status === 'watched') {
        return { status, rating: item.rating, watchedOn: today, progress: lastEpisode(item.title.seasons) }
    }
    // Leaving Watched: its "everything seen" progress no longer means anything
    const progress = status === 'to_watch' || item.status === 'watched' ? null : item.progress
    return { status, rating: item.rating, watchedOn: null, progress }
}
