/**
 * Open another app by its own link (venmo://, nflx://), or the website when it
 * isn't installed: if the app opens, this page hides and that cancels the
 * website.
 */
export function openApp(appUrl: string, webUrl: string): void {
    const fallback = setTimeout(() => {
        window.open(webUrl, '_blank', 'noopener')
    }, 1500)
    const onHide = () => {
        if (document.hidden) clearTimeout(fallback)
    }
    document.addEventListener('visibilitychange', onHide, { once: true })

    window.location.href = appUrl
}
