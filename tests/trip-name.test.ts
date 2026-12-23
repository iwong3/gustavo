import { describe, expect, it } from 'vitest'

import { tripSlug } from '../lib/trip-name'

describe('tripSlug', () => {
    it('makes a URL name', () => {
        expect(tripSlug('Japan 2025!', [])).toBe('japan-2025')
    })
    it('numbers a taken one', () => {
        expect(tripSlug('Japan', ['japan'])).toBe('japan-2')
        expect(tripSlug('Japan', ['japan', 'japan-2'])).toBe('japan-3')
    })
    it('never comes out blank', () => {
        expect(tripSlug('日本', [])).toBe('trip')
        expect(tripSlug('京都', ['trip'])).toBe('trip-2')
    })
    it("avoids the trips pages' own names", () => {
        expect(tripSlug('Map', [])).toBe('map-2')
        expect(tripSlug('New', [])).toBe('new-2')
    })
})
