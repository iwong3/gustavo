// Tax-free shopping (00049): an expense's tax-free company and refund amount.
//
// An expense is tax free when it has a company. The refund is USD only —
// refunds land on a credit card. Spend totals stay gross (what you paid at the
// register); debts split on the net cost, so a refund on a shared purchase
// benefits everyone who shared it.
//
// Leaf module (pure, client-safe) — the API routes, spend math and UI all read it.

import type { Expense } from '@/lib/types'

export const TAX_REFUND_COMPANY_MAX = 80

export class TaxRefundError extends Error {}

type TaxRefundBody = {
    tax_refund_company?: string | null
    tax_refund_usd?: number | null
}

/**
 * Validate the tax-refund fields of a create/update body. Each result field is
 * `undefined` when the body didn't send it (an update leaves it alone), else the
 * value to write (`null` clears it). A refund needs a company — an amount with
 * no company would be a tax-free expense nothing can group or filter.
 */
export function parseTaxRefundInput(body: TaxRefundBody): {
    company: string | null | undefined
    usd: number | null | undefined
} {
    let company: string | null | undefined
    if (body.tax_refund_company !== undefined) {
        if (body.tax_refund_company !== null && typeof body.tax_refund_company !== 'string') {
            throw new TaxRefundError('Invalid tax refund company')
        }
        // Collapse runs of whitespace so "Global  Blue" and "Global Blue" group
        const trimmed = (body.tax_refund_company ?? '').replace(/\s+/g, ' ').trim()
        if (trimmed.length > TAX_REFUND_COMPANY_MAX) {
            throw new TaxRefundError('Tax refund company is too long')
        }
        company = trimmed || null
    }

    let usd: number | null | undefined
    if (body.tax_refund_usd !== undefined) {
        if (body.tax_refund_usd === null) {
            usd = null
        } else {
            const n = Number(body.tax_refund_usd)
            if (!Number.isFinite(n) || n < 0 || n >= 1e10) {
                throw new TaxRefundError('Invalid tax refund amount')
            }
            // 0 means "no refund entered" — store null, not a $0.00 refund
            usd = n > 0 ? Math.round(n * 100) / 100 : null
        }
    }

    if (company === null && usd != null) {
        throw new TaxRefundError('Pick the tax-free company for this refund')
    }
    return { company, usd }
}

/** Has a tax-free company. Fields are optional: expenses cached before 00049 lack them. */
export const isTaxFree = (exp: Pick<Expense, 'taxRefundCompany'>) =>
    !!exp.taxRefundCompany

/** The refund in USD, 0 when none (guarded: runtime numerics can be null). */
export const taxRefundUsd = (exp: Pick<Expense, 'taxRefundUsd'>) =>
    Number.isFinite(exp.taxRefundUsd) ? (exp.taxRefundUsd as number) : 0
