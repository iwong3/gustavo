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
    /** Custom split (00050): each listed participant's own items, in the
     *  expense's currency (USD-only for now). The rest of the cost is shared
     *  evenly by everyone in the split. Empty or missing ⇒ an even split —
     *  pre-00050 expenses and caches lack it. */
    ownAmounts?: OwnAmount[]
    /** The amount as entered, in the expense's currency. Own amounts are read
     *  as a fraction of it, so they follow the USD value whatever the rate.
     *  Only needed when ownAmounts is set. */
    costOriginal?: number
}

export type OwnAmount = { id: number; amount: number }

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

/**
 * Each person's share of one expense (USD): their own items (custom split,
 * 00050), plus an even slice of whatever the own items don't cover — with no
 * own amounts that's the whole cost, i.e. an even split. A tax refund shrinks
 * every share by the same proportion (shares sum to the NET cost). Treated
 * participants' shares are then split evenly across the coverers (the payer
 * when nobody is marked). Treated people get no entry.
 *
 * Ids are opaque (BIGINT strings at runtime) — compared via String(), and
 * returned as the expense's own id values so callers' map keys stay stable.
 */
export function expenseShares(exp: ShareExpense, usdValue: number, participantCount: number): PersonShare[] {
    // Splits are stored as explicit rows, so the split's own size is the
    // divisor; the trip headcount is only a fallback for a bare "everyone"
    const splitCount = exp.splitBetween.length || (exp.isEveryone ? participantCount : 0)
    if (splitCount === 0) return []
    const net = shareableUsd(exp, usdValue)

    // Own items in USD: a fraction of the expense, so they track the USD value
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
    // Over the cost can't be saved, but never let bad data mint money: shrink
    // the own items to fit, leaving nothing shared
    const ownScale = ownTotal > usdValue ? usdValue / ownTotal : 1
    const sharedEach = Math.max(0, usdValue - ownTotal * ownScale) / splitCount
    // Every share shrinks by the refund's proportion, so they sum to net
    const netScale = usdValue > 0 ? net / usdValue : 0
    const baseShare = (id: number) =>
        ((own.get(String(id)) ?? 0) * ownScale + sharedEach) * netScale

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
