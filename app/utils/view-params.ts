// The view a page is showing (side, filters, sort…), as URL params.
// The hook that keeps the two in step is hooks/use-url-view.ts.
// Pure — unit-testable.

/** Param → value. null / '' / [] = the default view, left out of the URL. */
export type ViewValues = Record<string, string | string[] | null>

/** `search` with a view's params set to `values`; every other param is kept. */
export function withViewParams(search: string, values: ViewValues): string {
    const params = new URLSearchParams(search)
    for (const [key, value] of Object.entries(values)) {
        params.delete(key)
        for (const v of Array.isArray(value) ? value : [value]) if (v) params.append(key, v)
    }
    const next = params.toString()
    return next ? `?${next}` : ''
}

/** The param's value if it's one of `options`, else `fallback`: links can be
 *  old, or edited by hand. */
export function oneOf<T extends string, F>(value: string | null, options: readonly T[], fallback: F): T | F {
    return options.find((o) => o === value) ?? fallback
}

/** A YYYY-MM month no later than `latest`, else null. */
export function monthParam(value: string | null, latest: string): string | null {
    return value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && value <= latest ? value : null
}

/** A YYYY-MM-DD date, else null. */
export function dateParam(value: string | null): string | null {
    return value && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value) ? value : null
}

/** Where to go after signing in: the page the link was for, view included.
 *  Only ever a path inside the app — the host is dropped, so a crafted login
 *  link can't send anyone elsewhere. */
export function returnPath(callbackUrl: string | string[] | undefined): string {
    const home = '/gustavo'
    if (typeof callbackUrl !== 'string') return home
    try {
        const { pathname, search } = new URL(callbackUrl, 'http://app')
        return pathname === home || pathname.startsWith(`${home}/`) ? pathname + search : home
    } catch {
        return home
    }
}
