import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { returnPath } from 'utils/view-params'
import LoginClient from './login-client'

export default async function LoginPage({
    searchParams,
}: {
    searchParams: Promise<{ error?: string; callbackUrl?: string | string[] }>
}) {
    const session = await auth()
    const { error, callbackUrl } = await searchParams
    // The middleware sends the page a link was for
    const returnTo = returnPath(callbackUrl)
    if (session) redirect(returnTo)
    return <LoginClient error={error} returnTo={returnTo} />
}
