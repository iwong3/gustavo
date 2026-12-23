import { describe, expect, it } from 'vitest'

import { dateParam, monthParam, oneOf, returnPath, withViewParams } from '../app/utils/view-params'

describe('withViewParams', () => {
    it('sets the view and keeps everything else', () => {
        expect(withViewParams('?from=home&side=old', { side: 'watched', genre: null })).toBe('?from=home&side=watched')
    })
    it('leaves defaults out', () => {
        expect(withViewParams('?side=watched&paid=1', { side: null, paid: [] })).toBe('')
    })
    it('round-trips lists and awkward names', () => {
        const next = withViewParams('', { place: ['Kyoto, Japan', 'A&B'] })
        expect(new URLSearchParams(next).getAll('place')).toEqual(['Kyoto, Japan', 'A&B'])
    })
})

describe('reading params', () => {
    it('ignores values that are not options', () => {
        expect(oneOf('90d', ['30d', '90d'], '30d')).toBe('90d')
        expect(oneOf('5y', ['30d', '90d'], '30d')).toBe('30d')
    })
    it('checks dates', () => {
        expect(monthParam('2026-11', '2026-12')).toBe('2026-11')
        expect(monthParam('2027-01', '2026-12')).toBeNull()
        expect(monthParam('2026-13', '2026-12')).toBeNull()
        expect(dateParam('2026-12-05')).toBe('2026-12-05')
        expect(dateParam('soon')).toBeNull()
    })
})

describe('returnPath', () => {
    it('keeps the page and its view', () => {
        expect(returnPath('https://app.example/gustavo/watch?side=watched')).toBe('/gustavo/watch?side=watched')
    })
    it('never leaves the app', () => {
        expect(returnPath('https://evil.example/gustavo//evil.example')).toBe('/gustavo//evil.example')
        for (const bad of ['https://evil.example/', '//evil.example', '/gustavo-evil', 'javascript:alert(1)', '/api/x', undefined])
            expect(returnPath(bad)).toBe('/gustavo')
        expect(returnPath('/gustavo/../api/x')).toBe('/gustavo')
    })
})
