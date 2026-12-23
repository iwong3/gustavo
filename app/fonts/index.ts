import localFont from 'next/font/local'

import './extra.css'

// The app's fonts, kept in the repo: next/font/google downloads them during
// every build, and a bad answer from Google fails the build. See README.md.

export const roboto = localFont({
    src: [
        { path: './files/roboto-latin.woff2', weight: '300', style: 'normal' },
        { path: './files/roboto-latin.woff2', weight: '400', style: 'normal' },
        { path: './files/roboto-latin.woff2', weight: '500', style: 'normal' },
        { path: './files/roboto-latin.woff2', weight: '700', style: 'normal' },
    ],
    declarations: [
        { prop: 'font-family', value: 'Roboto' },
        { prop: 'unicode-range', value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' },
    ],
    variable: '--font-roboto',
    display: 'swap',
})

export const ibmPlexSerif = localFont({
    src: [
        { path: './files/ibm-plex-serif-latin-300.woff2', weight: '300', style: 'normal' },
        { path: './files/ibm-plex-serif-latin-400.woff2', weight: '400', style: 'normal' },
        { path: './files/ibm-plex-serif-latin-500.woff2', weight: '500', style: 'normal' },
        { path: './files/ibm-plex-serif-latin-700.woff2', weight: '700', style: 'normal' },
    ],
    declarations: [
        { prop: 'font-family', value: 'IBM Plex Serif' },
        { prop: 'unicode-range', value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' },
    ],
    variable: '--font-serif',
    display: 'swap',
    adjustFontFallback: 'Times New Roman',
})

// The expense receipt's digits (components/receipts/drawer/drawer-receipt).
// Pinned rather than `ui-monospace`, which only resolves on Apple platforms —
// Android fell back to thin, wide system monos. Variable font: every weight.
// Deliberately NOT --font-mono: several components already reference that
// (undefined) variable and would all change font at once.
export const receiptMono = localFont({
    src: [
        { path: './files/jetbrains-mono-latin.woff2', weight: '100 800', style: 'normal' },
    ],
    declarations: [
        { prop: 'font-family', value: 'JetBrains Mono' },
        { prop: 'unicode-range', value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' },
    ],
    variable: '--font-receipt-mono',
    display: 'swap',
})
