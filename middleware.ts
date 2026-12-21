export { auth as middleware } from '@/auth'

export const config = {
    // Protect all routes except auth endpoints, login page, and static assets.
    // dev/gallery is fixture-only and 404s in production (see app/dev/gallery/layout.tsx),
    // so it skips auth for zero-friction local use.
    // workbox-*.js / fallback-*.js are the service worker's own imports (next-pwa
    // writes them to public/): redirecting them to /login leaves the worker inert.
    matcher: [
        '/((?!api/auth|auth/|login|dev/gallery|geo/|_next/static|_next/image|favicon\\.ico|manifest\\.json|sw\\.js|workbox-[\\w-]+\\.js|fallback-[\\w-]+\\.js|.*\\.png|.*\\.jpg|.*\\.svg|.*\\.ico).*)',
    ],
}
