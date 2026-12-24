import localFont from 'next/font/local'

// The names on Watch's theater signs and in Watched's filter/sort menu, and
// nothing else. Latin only: they're
// fixed English words.
export const limelight = localFont({
    src: './files/limelight-latin.woff2',
    weight: '400',
    display: 'swap',
})
