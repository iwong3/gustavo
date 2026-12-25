import localFont from 'next/font/local'

// The names on Watch's theater signs (Movies | TV too) and in its filter/sort
// menus, its section names and its header chip, and nothing else. Latin only: a
// list's name in another script falls back to the app's font.
export const limelight = localFont({
    src: './files/limelight-latin.woff2',
    weight: '400',
    display: 'swap',
})
