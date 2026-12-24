import localFont from 'next/font/local'

// The names on Watch's theater signs (Movies | TV too) and in its filter/sort
// menus, and nothing else. Latin only: they're
// fixed English words.
export const limelight = localFont({
    src: './files/limelight-latin.woff2',
    weight: '400',
    display: 'swap',
})
