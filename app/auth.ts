import NextAuth from 'next-auth'
import Google from 'next-auth/providers/google'

export const { handlers, auth, signIn, signOut } = NextAuth({
    providers: [Google],
    callbacks: {
        signIn: async ({ user }) => {
            const email = user.email
            if (!email) return false
            // Dynamic import: pg can't be bundled for Edge middleware
            const { default: pool } = await import('@/lib/db')
            const res = await pool.query(
                'SELECT 1 FROM allowed_emails WHERE LOWER(email) = LOWER($1) LIMIT 1',
                [email]
            )
            return res.rows.length > 0
        },
        // Pages go to /login. API calls get a 401: fetch follows a redirect to
        // the login page and sees its 200, so a save looked like it worked.
        authorized: ({ auth, request }) => {
            if (auth) return true
            if (!request.nextUrl.pathname.startsWith('/api/')) return false
            return Response.json(
                { error: "You're signed out. Sign in again to save." },
                { status: 401 }
            )
        },
    },
    pages: {
        signIn: '/login',
        error: '/login',
    },
})
