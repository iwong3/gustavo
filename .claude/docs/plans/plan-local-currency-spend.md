# Plan: Local-Currency Spend Attribution + Exchange Fees

> **Status: implemented (Nov 2026).** All five phases shipped together. The
> math lives in `lib/spend.ts` (`computeSpendAttribution`, `CashPot`) and is
> tested in `tests/spend-attribution.test.ts`. Migration 00048 must run on
> prod **before** the code deploys. How the open questions were settled is at
> the end of this doc.

## Overview

Make trip spend summaries count local-currency (e.g. JPY) expenses toward
their real category, day and place, without double-counting the cash that a
currency exchange already put into the total.

Each person's exchanges form a **cash pot** per currency. Logged local-currency
expenses draw the pot down and land in their own category. Whatever is left
stays under the exchange as **leftover cash**. That's real USD that was paid,
so it still counts toward the total.

Debts don't change. This only affects how *spend* is summarized.

---

## The problem today

`getExpenseUsdValue` (`lib/spend.ts`) values:
- an exchange at the USD paid (split with the payer only), and
- a JPY expense at the payer's blended rate, falling back to the trip-wide
  pooled rate, then to the stored `costConvertedUsd`.

Every summary adds **both** together, so cash spending is counted twice.
Example: Ivan exchanges $100 for ¥15,000, then pays a ¥1,500 bus fare split
with Jenny. Today the trip total is $110, not $100, and Ivan's share is $105,
not $95.

The trip map (`app/api/trips/map/route.ts`) does the opposite of the other
summaries: it leaves exchanges out and counts yen expenses, with no cap.

---

## Design decisions (agreed with Ivan, Nov 2026)

- **Total = USD expenses + USD paid for exchanges − refunded fees.** Local
  expenses never add to the total on top of that. They only move value out of
  the exchange bucket into their category.
- **Categories add up to the total exactly.** Each category is its USD expenses
  plus its local expenses at the payer's blended rate. The exchange bucket is
  only the leftover.
- **Leftover cash counts toward the total**, because the USD was paid. Show the
  leftover in local currency as well ("¥4,200 left ≈ $28").
- **Overspend is capped and warned about.** If a payer's logged spend in a
  currency is more than the cash they exchanged, scale *all* of that payer's
  local expenses in that currency down by `cash / spent`. Their local spend
  then adds up to exactly what they exchanged (at a known rate), and categories
  keep their relative sizes. Show a warning naming the person, the currency and
  the overage.
- **Old trips aren't affected.** The pot and cap model applies only to
  currencies in which the trip has **at least one exchange**. Otherwise, keep
  today's valuation (blended rate → stored `costConvertedUsd`) with no cap and
  no warning. Backfilled trips that predate exchange tracking keep their totals.
- **Within a trip that has exchanges, a payer who never exchanged has an empty
  pot.** Their local expenses are capped to $0 for spend and trigger the
  warning. The trip-wide pooled rate stays for **debts only**.
- **Cash handed between people is out of scope.** It's uncommon, and the
  overspend warning will flag it if it happens.
- **Yen is never charged to a US card.** Card charges show up as USD and are
  logged in USD, so every non-USD, non-exchange expense is cash from an
  exchange.
- **Exchange fees are refunded by every user's bank.** They aren't a cost and
  get no category.
  - Users log the **amount charged** (e.g. ¥1,100 for ¥1,000 cash plus a
    ¥100 ATM fee), which gives the correct market rate.
  - A new optional **fee** field records the yen fee. Cash received = charged −
    fee, and the fee's USD value comes off the total (that's the refund).
  - No fee entered means fee = 0, which is today's behaviour.
- **Debts keep using `getExpenseUsdValue` unchanged.** The rate stays charged ÷
  USD paid (the market rate), so the fee field doesn't move debts either.
- **Item-level numbers don't change.** The expense list rows, sorting by amount,
  the drawer stat tiles and the debts page keep each expense's own value,
  including the exchange row's full USD amount. Only summaries use the new
  spend value.

---

## Math

For each trip, payer `p` and non-USD currency `c`, take p's exchange rows in c
where `localCurrencyReceived > 0`:

```
usdPaid  = Σ costOriginal              (USD paid)
charged  = Σ localCurrencyReceived     (local amount charged, fee included)
fees     = Σ (exchangeFeeLocal ?? 0)
cash     = charged − fees              (cash actually received)
rate     = charged / usdPaid           (same as computeBlendedRates today)
feeUsd   = fees / rate                 (refunded, so excluded from spend)

spent    = Σ costOriginal of p's non-exchange expenses in c   (local amount)
scale    = spent > cash ? cash / spent : 1
overage  = max(spent − cash, 0)        (non-zero ⇒ warning)

spendValue(local expense e) = e.costOriginal / rate × scale
leftoverLocal               = max(cash − spent, 0)
leftoverUsd                 = leftoverLocal / rate
```

The pot's leftover is spread across p's exchange rows in c in proportion to
each row's cash, so the day and place views put it on the right exchange:

```
spendValue(exchange row x) = leftoverUsd × (x.cash / cash)
```

**Invariant (test this):**

```
Σ spendValue = Σ USD expenses + Σ (usdPaid − feeUsd)
```

The yen value cancels out of the sum. When `scale < 1`, `spent/rate × scale`
equals `cash/rate`, so the invariant still holds.

**Rows that keep today's valuation:**
- **No exchanges:** local expenses in a currency the trip has no exchanges in
  keep `getExpenseUsdValue`.
- **Exchange with nothing received:** an exchange row with
  `localCurrencyReceived` null or 0 has no pot, so its spend value is just
  `costOriginal`, as today.
- **Conversion errors:** rows with `costConvertedUsd` null are never reached in
  the pot path, which uses `costOriginal` and the rate.

Clamp leftovers within half a cent (or ±0.5 local units) to 0, so float residue
doesn't show "¥0 left" or a phantom warning.

---

## Schema

Migration `00048_exchange_fee.sql`. Use the next number at the time it's
written, via `pnpm db:create-migration exchange_fee`.

```sql
ALTER TABLE expenses ADD COLUMN exchange_fee_local NUMERIC(12,2);
-- Only for currency exchange expenses. In the exchange's local currency.
-- Refunded by the bank, so excluded from spend. NULL = no fee.
```

- It only adds a column. It can be NULL and needs no backfill, no enum and no
  index.
- The audit triggers pick it up automatically.
- Update `.claude/docs/schema.md` in the same change: the expenses table and
  the USD-value note.
- **Deploy order:** run `pnpm db:migrate:prod` **before** pushing the code.
  `lib/expense-rows.ts` and the trips routes list their columns by name, so
  code that ships first breaks the expense queries on prod.

---

## Implementation

### Phase 1: Fee field (can ship alone)

- `lib/types.ts`: add `exchangeFeeLocal: number | null` to `Expense`, and to
  `SpendExpense` in `lib/spend.ts`.
- `lib/expense-rows.ts`: select and map `e.exchange_fee_local` (parseFloat →
  null when null).
- `app/api/trips/[tripId]/expenses/route.ts` (POST) and
  `.../[expenseId]/route.ts` (PATCH):
  - accept `exchange_fee_local`;
  - validate `0 ≤ fee < local_currency_received`, on exchange rows only;
  - store it as null on all other rows.
- `app/api/trips/route.ts` (boarding-pass query) and
  `app/api/trips/map/route.ts`: select the column wherever they build
  `SpendExpense` or the exchange rates.
- `app/components/expense-form.tsx`:
  - add an optional "ATM fee (¥)" input under "Local currency received",
    exchange only;
  - prefill it from the same payer's most recent exchange fee in that currency;
  - show "cash received ¥1,000" as a live hint;
  - save and send it.
- `app/api/trips/[tripId]/activity/route.ts`: add
  `exchange_fee_local: 'ATM fee'` to `FIELD_LABELS`.
- Gallery fixtures (`app/dev/gallery/fixtures.ts`): `exchangeFeeLocal: null`,
  plus one exchange specimen with a fee.
- The expense drawer receipt (`drawer-receipt.tsx`): show the fee and cash
  received on exchange rows.

### Phase 2: Spend attribution (`lib/spend.ts`)

- New pure function:
  ```ts
  computeSpendAttribution(expenses: SpendExpense[]): {
      /** expense id → USD value for spend summaries */
      spendValue: Map<string, number>
      /** per payer × currency, for the leftover-cash + warning UI */
      pots: Array<{
          payerId: number
          currency: string
          cash: number
          spent: number
          leftoverLocal: number
          leftoverUsd: number
          overage: number
          rate: number
      }>
  }
  ```
  - Key `spendValue` by `String(id)`.
  - Add `id` to `SpendExpense` (both callers already have it).
  - Always compute it from **all** of the trip's expenses, never the filtered
    list.
- Keep `computeBlendedRates`. Its rate is unchanged: charged ÷ USD.
- `computeDebtMap` currently returns `totalSpend` and the debt map together.
  - Split them, so `totalSpend` comes from the attribution and the debt map from
    `getExpenseUsdValue`.
  - **Debt numbers must stay identical.** Add a test asserting that.

### Phase 3: Wire up the summaries

- `app/providers/spend-data-provider.tsx`:
  - compute the attribution once per `expenses`;
  - expose `getSpendValue(exp)` and `pots`;
  - `computeSummaries` uses the spend value for `filteredTotalSpend`, the
    by-person, by-category, by-location and by-date maps, `netSpendByPerson`
    and `filteredPeopleTotalSpend`;
  - `totalSpend` comes from the attribution;
  - `getUsdValue` stays for item-level use and sorting.
- `app/hooks/useMySpendData.ts`: work out shares from `getSpendValue`. Keep
  `usdTotal` (the row's own value) for display in the list.
- `lib/spend.ts` `computeTripStats`: use the attribution for `totalSpendUsd`,
  `yourShareUsd` and `yourTodayUsd`. `isSettled` and `yourNetUsd` stay on
  debts.
- `app/components/receipts/receipts-list.tsx`: day header totals (see open
  questions).

### Phase 4: Leftover cash + warnings UI

- Spending page category view: show the exchange bucket as **"Leftover cash"**.
  - Override the label for `categorySlug === 'currency_exchange'`.
  - Show both amounts, e.g. "¥4,200 · $28".
  - For the selected person, that's their pots. For the group, it's the sum.
- Warning: for each pot with `overage > 0`, a `PageInfoNote`-style line on the
  Spending page, e.g. "Jenny logged ¥8,000 more than she exchanged — totals use
  the ¥40,000 exchanged".
- Optionally, during an active trip, show a small "cash on hand" line for the
  current user on the expenses page or boarding pass.
- `app/components/insights/insights-help.tsx`: add a section explaining that
  yen spending moves from the exchange into its category, and what leftover
  cash means.
- Add gallery specimens for the leftover line and the warning.

### Phase 5: Trip map consistency

- `app/api/trips/map/route.ts` already leaves exchanges out and values local
  rows at the payer's or pooled rate. Make it match the new model:
  - apply the same per-(trip, payer, currency) `scale` to local rows, so the
    map can't count more than was exchanged;
  - leave the trip-wide pooled rate out for currencies the trip has exchanges
    in.
- Leftover cash isn't shown on the map. It has no meaningful place.
- Ideally, call `computeSpendAttribution` on the grouped rows rather than
  re-deriving the math. The route already groups by payer, currency and
  category, so the scale can be calculated from the groups.

---

## Tests (`tests/spend.test.ts`)

- The invariant: Σ spendValue = USD expenses + exchanges − fee USD, including
  with multiple payers, currencies and exchanges.
- The worked example: $100 → ¥15,000, ¥1,500 bus split two ways gives a total
  of $100, Transit $10, leftover $90, Ivan $95 and Jenny $5.
- Overspend: scale applied proportionally, overage reported, invariant holds.
- A payer with no exchanges on a trip with exchanges: $0 spend, warning, debts
  still at the pooled rate.
- A currency the trip has no exchanges in: today's valuation, no pot, no
  warning.
- Fee: rate unchanged (charged ÷ USD), cash = charged − fee, total reduced by
  fee ÷ rate, debts unchanged.
- Treat / covered shares carry the spend value correctly.
- `computeDebtMap` output is identical before and after (regression).
- `computeTripStats` totals use spend values, and settled / net still use debts.
- Ids as BIGINT strings (runtime truth).

---

## Open questions → resolved in the implementation

- **Expense list day headers sum spend values.** A withdrawal day counts only
  its leftover cash, so day headers add up to the trip total. The rows
  themselves still show each expense's own amount.
- **Leftover cash stays on the exchange's date** in the day view and in the
  boarding pass's "today". It's simple and consistent; revisit if withdrawal
  days look misleading.
- **Leftover cash at trip end isn't modelled** (no reverse exchange or opening
  balance).
- **No "cash on hand" line on the expenses page or boarding pass yet.**
  Leftover cash shows on the Spending page's category view ("Leftover cash ·
  ¥13,500 left") for the selected person.
- **Also changed, beyond the plan:**
  - The refine panel's per-option totals use spend values.
  - The receipt stat tiles use the spend value for "% of that day's spend",
    capped at 100%.
  - The receipt stat tiles are hidden on exchange rows, and the "priciest of N"
    rank leaves exchanges out.

### Original open questions

- **Expense list day headers:** should they sum the spend value (matching the
  totals, so an exchange day shows only its leftover) or the row values
  (matching the visible rows, which double-counts)? Leaning towards the spend
  value, with the exchange row showing its leftover as a sub-line.
- **Leftover cash in the day view and "today":** it sits on the exchange's date,
  so withdrawal days spike. Do we keep that, or leave leftover out of the
  day-dimension views only? Totals and categories would still include it.
- **Leftover cash at trip end:** cash exchanged back to USD, or carried to a
  later trip, isn't modelled. A reverse exchange or an opening balance could
  come later if needed.
