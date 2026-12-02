-- Migration 00050: expense_participant_own_amount
-- Created: 2026-12-02
--
-- Custom split amounts. `own_amount` is what one participant had by themselves
-- (their own items), in the expense's currency — USD only for now, enforced by
-- the API. NULL = nothing of their own. Whatever the own amounts don't account
-- for (cost − Σ own_amount) is the shared part, split evenly across EVERY
-- participant of the expense; so own amounts that add up to the cost leave
-- nothing shared. The API rejects a set that adds up to more than the cost.
--
-- Every existing row is NULL ⇒ an even split — exactly how every expense
-- already computes, so there is no backfill.

ALTER TABLE expense_participants
    ADD COLUMN IF NOT EXISTS own_amount NUMERIC(12,2);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'expense_participants_own_amount_positive'
    ) THEN
        ALTER TABLE expense_participants
            ADD CONSTRAINT expense_participants_own_amount_positive
            CHECK (own_amount IS NULL OR own_amount > 0);
    END IF;
END $$;
