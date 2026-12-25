-- Migration 00058: watch_again
-- Created: 2026-12-25
--
-- Something already watched can go back on the watchlist and stay in Watched
-- with its date. watch_again_at = when it was put back (NULL = it isn't);
-- only ever set while status = 'watched'. It's when it was added, for sorting,
-- not a rewatch date: those aren't kept.
--
-- Additive, so the code before this change keeps working: run it before the
-- deploy.

ALTER TABLE watchlist_items ADD COLUMN watch_again_at TIMESTAMPTZ;
