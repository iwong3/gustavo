import type { PoolClient } from 'pg'

import pool from '@/lib/db'

/**
 * Every tax-free company name in use, across all trips, most-used first — the
 * expense form's dropdown. Names are free text, so this is the only "list".
 */
export async function listTaxRefundCompanies(): Promise<string[]> {
    const { rows } = await pool.query(
        `SELECT MIN(tax_refund_company) AS name
         FROM expenses
         WHERE deleted_at IS NULL AND tax_refund_company IS NOT NULL
         GROUP BY lower(tax_refund_company)
         ORDER BY COUNT(*) DESC, MIN(tax_refund_company)`
    )
    return rows.map((r) => r.name)
}

/**
 * Snap a typed company onto the spelling already in use ("global blue" →
 * "Global Blue"), so one company never splits into two filter options.
 */
export async function canonicalTaxRefundCompany(
    client: PoolClient,
    company: string | null
): Promise<string | null> {
    if (!company) return null
    const { rows } = await client.query(
        `SELECT tax_refund_company FROM expenses
         WHERE deleted_at IS NULL AND lower(tax_refund_company) = lower($1)
         GROUP BY tax_refund_company
         ORDER BY COUNT(*) DESC
         LIMIT 1`,
        [company]
    )
    return rows[0]?.tax_refund_company ?? company
}
