-- Migration 00055: watch_list_color
-- Created: 2026-12-22
--
-- Each watch list has a colour (hex), the same for everyone who sees it. The
-- choices are LIST_COLORS in lib/colors.ts; existing lists keep Watch's coral.

ALTER TABLE watch_lists ADD COLUMN color TEXT NOT NULL DEFAULT '#f4b6a6';
