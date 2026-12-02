// Who is responsible for how much of one expense — the single per-expense
// rule behind the debt map (lib/spend.ts computeDebtMap), per-person spend,
// the debt proof (lib/debt-proof.ts) and the pair-detail page (lib/debt.ts).
// Leaf file: imports nothing, so every one of those can use it without a cycle.

/** The expense fields the share rule reads. `Expense` satisfies it. */
export type ShareExpense = {
    paidBy: { id: number }
    isEveryone: boolean
    splitBetween: { id: number }[]
    /** Treated ("treat"): their share is paid by the coverers. */
    coveredParticipants: { id: number }[]
    /** Who chips in for the treated shares (00047). Empty or missing ⇒ the
     *  payer covers — pre-00047 expenses and caches lack it. */
    coveringParticipants?: { id: number }[]
    /** Tax refund in USD (00049). Shares split the NET cost — the refund
     *  comes back to the payer's card, so it shrinks everyone's share.
     *  Null/missing ⇒ no refund. */
    taxRefundUsd?: number | null
    /** Custom split (00050): the amount typed for each listed participant,
     *  in the expense's currency (USD-only for now). What the amounts don't
     *  cover — the leftover — goes to `customLeftover`. Empty or missing ⇒ an
     *  even split (pre-00050 expenses and caches lack it). */
    ownAmounts?: OwnAmount[]
    /** Who shares a custom split's leftover (00051): 'rest' = the people
     *  without an amount (so an amount is what that person pays), 'everyone'
     *  = everyone in the split on top of their amounts (an amount is their
     *  own items). Null/missing ⇒ 'everyone', how 00050 splits compute. */
    customLeftover?: CustomLeftover | null
    /** The amount as entered, in the expense's currency. Own amounts are read
     *  as a fraction of it, so they follow the USD value whatever the rate.
     *  Only needed when ownAmounts is set. */
    costOriginal?: number
}

export type OwnAmount = { id: number; amount: number }

export type CustomLeftover = 'rest' | 'everyone'
export const isCustomLeftover = (v: unknown): v is CustomLeftover => v === 'rest' || v === 'everyone'
/** The leftover rule an expense uses — null/missing reads as 'everyone'. */
export const leftoverModeOf = (exp: Pick<ShareExpense, 'customLeftover'>): CustomLeftover =>
    exp.customLeftover === 'rest' ? 'rest' : 'everyone'

/** What the shares split: the USD value less any tax refund, never below 0. */
export function shareableUsd(exp: Pick<ShareExpense, 'taxRefundUsd'>, usdValue: number): number {
    const refund = Number.isFinite(exp.taxRefundUsd) ? (exp.taxRefundUsd as number) : 0
    return Math.max(0, usdValue - refund)
}

export type PersonShare = { id: number; share: number }

/** Own amounts that count: positive, finite, and someone in the split. */
export function effectiveOwnAmounts(
    exp: Pick<ShareExpense, 'ownAmounts' | 'splitBetween'>
): OwnAmount[] {
    if (!exp.ownAmounts || exp.ownAmounts.length === 0) return []
    const inSplit = new Set(exp.splitBetween.map((p) => String(p.id)))
    return exp.ownAmounts.filter(
        (o) => Number.isFinite(o.amount) && o.amount > 0 && inSplit.has(String(o.id))
    )
}

/** Does this expense split by custom amounts (rather than evenly)? */
export function hasCustomSplit(exp: Pick<ShareExpense, 'ownAmounts' | 'splitBetween'>): boolean {
    return effectiveOwnAmounts(exp).length > 0
}

/** One person's part of an expense before refunds and treats (USD, gross). */
export type SplitPart = {
    /** Their typed amount (custom split), valued like the expense; 0 if none. */
    own: number
    /** Their slice of the leftover (everything, on an even split). */
    leftover: number
}

/**
 * How one expense divides before refunds and treats: each person's typed
 * amount (custom split) plus their slice of the leftover — the cost the
 * amounts don't cover. The leftover goes evenly to the people without an
 * amount ('rest') or to everyone in the split ('everyone'); with no amounts
 * that's the whole cost to everyone, i.e. an even split. Typed amounts are a
 * fraction of the expense, so they follow its USD value whatever the rate.
 * Never mints money from bad data: amounts over the cost shrink to fit, and a
 * leftover with nobody to take it goes to everyone.
 */
export function splitParts(
    exp: ShareExpense,
    usdValue: number,
    participantCount: number
): { parts: Map<string, SplitPart>; leftover: number; leftoverTo: CustomLeftover; leftoverCount: number } {
    const parts = new Map<string, SplitPart>()
    // Splits are stored as explicit rows, so the split's own size is the
    // divisor; the trip headcount only matters for a bare "everyone"
    const ids = exp.splitBetween.map((p) => String(p.id))
    const splitCount = ids.length || (exp.isEveryone ? participantCount : 0)
    if (splitCount === 0) return { parts, leftover: 0, leftoverTo: 'everyone', leftoverCount: 0 }

    const own = new Map<string, number>()
    const costOriginal = exp.costOriginal ?? 0
    let ownTotal = 0
    if (costOriginal > 0 && usdValue > 0) {
        for (const o of effectiveOwnAmounts(exp)) {
            const usd = (o.amount / costOriginal) * usdValue
            own.set(String(o.id), (own.get(String(o.id)) ?? 0) + usd)
            ownTotal += usd
        }
    }
    const ownScale = ownTotal > usdValue ? usdValue / ownTotal : 1
    const leftover = Math.max(0, usdValue - ownTotal * ownScale)

    const mode = own.size > 0 ? leftoverModeOf(exp) : 'everyone'
    let takers = mode === 'rest' ? ids.filter((id) => !own.has(id)) : ids
    if (takers.length === 0) takers = ids
    const leftoverCount = takers.length || splitCount
    const each = leftover / leftoverCount
    const takes = new Set(takers)
    for (const id of ids) {
        parts.set(id, {
            own: (own.get(id) ?? 0) * ownScale,
            leftover: takes.has(id) ? each : 0,
        })
    }
    return { parts, leftover, leftoverTo: mode, leftoverCount }
}

/**
 * Each person's share of one expense (USD): their part from splitParts
 * (typed amount + slice of the leftover; an even split without amounts),
 * shrunk by a tax refund's proportion so shares sum to the NET cost. Treated
 * participants' shares then go evenly to the coverers (the payer when nobody
 * is marked). Treated people get no entry.
 *
 * Ids are opaque (BIGINT strings at runtime) — compared via String(), and
 * returned as the expense's own id values so callers' map keys stay stable.
 */
export function expenseShares(exp: ShareExpense, usdValue: number, participantCount: number): PersonShare[] {
    const { parts } = splitParts(exp, usdValue, participantCount)
    if (parts.size === 0) return []
    // Every share shrinks by the refund's proportion, so they sum to net
    const netScale = usdValue > 0 ? shareableUsd(exp, usdValue) / usdValue : 0
    const baseShare = (id: number) => {
        const part = parts.get(String(id))
        return part ? (part.own + part.leftover) * netScale : 0
    }

    const inSplit = new Set(exp.splitBetween.map((p) => String(p.id)))
    const covered = new Set(
        exp.coveredParticipants.map((p) => String(p.id)).filter((id) => inSplit.has(id))
    )

    const shares = new Map<string, PersonShare>()
    const add = (id: number, amount: number) => {
        const row = shares.get(String(id)) ?? { id, share: 0 }
        row.share += amount
        shares.set(String(id), row)
    }

    let treatedTotal = 0
    for (const p of exp.splitBetween) {
        if (covered.has(String(p.id))) treatedTotal += baseShare(p.id)
        else add(p.id, baseShare(p.id))
    }

    if (treatedTotal > 0) {
        const marked = (exp.coveringParticipants ?? []).filter(
            (p) => inSplit.has(String(p.id)) && !covered.has(String(p.id))
        )
        const coverers = marked.length > 0 ? marked : [exp.paidBy]
        for (const c of coverers) add(c.id, treatedTotal / coverers.length)
    }

    return Array.from(shares.values())
}
