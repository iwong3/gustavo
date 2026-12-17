// Passport-ink palette for rubber stamps (boarding pass entry stamps, Home's
// visa page and passport). Dedicated saturated inks (not the earthy brand
// palette, which is too low-chroma to read as colour once faded) — classic
// rubber-stamp red / blue / green / violet. Leaf file.

export const STAMP_INKS = ['#b23a2e', '#2f6d8f', '#3f7a3a', '#7a4a86'] as const

/** A country's ink, by a stable hash of its code — always the same ink. */
export const inkForCountry = (code: string) => {
    let sum = 0
    for (let i = 0; i < code.length; i++) sum += code.charCodeAt(i)
    return STAMP_INKS[sum % STAMP_INKS.length]
}
