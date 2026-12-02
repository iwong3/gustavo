-- Migration 00051: expense_custom_leftover
-- Created: 2026-12-02
--
-- Custom split amounts (00050), second pass: the amount typed for a person
-- is now what they PAY, and what the amounts don't cover ("the leftover")
-- goes to whoever has no amount. `custom_leftover` picks who shares it:
--
--   'rest'     — the people without an amount, evenly (the default for new
--                custom splits). If everyone has an amount, they must add up
--                to the cost.
--   'everyone' — everyone in the split, evenly, on top of their amounts (the
--                amount is then their own items: a shared appetizer or tax).
--   NULL       — read as 'everyone': exactly how 00050 custom splits already
--                compute, so there is no backfill.
--
-- Only meaningful while the expense has own amounts. TEXT, validated in app
-- code (no ENUMs).

ALTER TABLE expenses
    ADD COLUMN IF NOT EXISTS custom_leftover TEXT;
