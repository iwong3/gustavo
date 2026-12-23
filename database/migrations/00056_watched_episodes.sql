-- Migration 00056: watched_episodes
-- Created: 2026-12-23
--
-- Shows aren't always watched in order, so progress is no longer "everything
-- up to S2 E3" but the exact episodes: {"season number": [episode, ...]}.
--
-- progress_season / progress_episode stay, meaning the episode last marked:
-- what's up next follows on from it. All three are set, or all NULL.
--
-- Existing progress becomes every episode up to its position. Additive, so the
-- code before this change keeps working: run it before the deploy.

ALTER TABLE watchlist_items ADD COLUMN watched_episodes JSONB;

UPDATE watchlist_items i
SET watched_episodes = (
    SELECT jsonb_object_agg(s.number, (SELECT jsonb_agg(e ORDER BY e) FROM generate_series(1, s.episodes) e))
    FROM (
        SELECT (x->>'number')::int AS number, (x->>'episodes')::int AS episodes
        FROM media_titles t, jsonb_array_elements(t.seasons) x
        WHERE t.id = i.title_id AND (x->>'number')::int < i.progress_season AND (x->>'episodes')::int > 0
        UNION ALL
        SELECT i.progress_season, i.progress_episode
    ) s
)
WHERE i.progress_season IS NOT NULL AND i.progress_episode IS NOT NULL;
