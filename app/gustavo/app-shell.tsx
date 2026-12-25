'use client'

import { Box } from '@mui/material'
import {
    IconArrowLeft,
    IconDeviceTv,
    IconDice5,
    IconHeartbeat,
    IconHome,
    IconPlaneDeparture,
    IconSettings,
} from '@tabler/icons-react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useLayoutEffect, useRef } from 'react'

import { DOCK_SPACE } from '@/lib/bottom-dock'
import { colors, hardShadow, watchColors } from '@/lib/colors'
import { columnPaddingSx, FAB_INSET } from '@/lib/layout'
import { Fab } from '@mui/material'
import { IconPlus } from '@tabler/icons-react'
import { ClientOnly } from 'components/client-only'
import { DockTabBar, type DockTab } from 'components/dock-tab-bar'
import { useAccessGuard } from 'hooks/use-access-guard'
import { useExitTo, useTrackPreviousPath } from 'hooks/use-exit-to'
import { scrollMainToTop, useScrollRestoration } from 'hooks/use-scroll-restoration'
import { getBackHref } from 'utils/back-href'
import {
    PageActionBarProvider,
    usePageActionBarActive,
} from 'components/page-action-bar'
import { ToastHost } from 'components/toast-host'
import { useHomeHeaderStore } from 'components/home/home-header-store'
import { HeaderQuote } from 'components/home/home-quote'
import { SwipeBack } from 'components/swipe-back'
import { HomeSideRail } from 'components/home/home-side-rail'
import { TripHeaderControls } from 'components/trip-header-controls'
import { TripsListHeaderControls } from 'components/trips-page/trips-list-header-controls'
import { isWatchPath, PLAQUE_HEIGHT, plaqueSx, signFabSx } from 'components/watch/sign-line'
import { Room, ROOM } from 'components/watch/room'
import { GusMedallion } from 'components/watch/sign-top'
import { WatchSideRail } from 'components/watch/watch-side-rail'
import { useResetWatchSide } from 'components/watch/watch-view-store'
import { HeaderSlotProvider, HeaderSlotTarget } from 'components/header-slot'
import { FabProvider, useFabClick } from 'providers/fab-provider'

function ContentFab() {
    const onClick = useFabClick()
    const onWatch = isWatchPath(usePathname())
    if (!onClick) return null
    return (
        <Box
            data-swipe-page=""
            sx={{
                position: 'fixed',
                top: `calc(${HEADER_HEIGHT}px + var(--safe-top))`,
                bottom: DOCK_SPACE,
                left: 0,
                right: 0,
                pointerEvents: 'none',
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'flex-end',
                // Sits at the content column's corner, not the screen's
                paddingY: 2,
                ...columnPaddingSx(FAB_INSET),
                zIndex: 5,
            }}>
            <Fab
                onClick={onClick}
                size="medium"
                aria-label="Add"
                sx={{
                    'pointerEvents': 'auto',
                    'backgroundColor': colors.primaryYellow,
                    'color': colors.primaryBlack,
                    // House style, not MUI's blurred elevation: black
                    // border + hard offset shadow that presses flat
                    ...hardShadow,
                    '&:hover': { backgroundColor: colors.primaryYellow },
                    '&:active': {
                        boxShadow: 'none',
                        transform: 'translate(2px, 2px)',
                    },
                    'transition': 'transform 0.1s, box-shadow 0.1s',
                    ...(onWatch && signFabSx),
                }}>
                <IconPlus size={24} />
            </Fab>
        </Box>
    )
}

const HEADER_HEIGHT = 56

// The FAB covers the bottom-right of the content area: a 48px button 16px
// above the scroller's bottom edge. While one is up, the scroller gets
// exactly that footprint as bottom padding, so at max scroll the last row
// sits just above the FAB. The gap between them is the page's own trailing
// space — pages end on their row gap, so the FAB reads as one more row.
const FAB_CLEARANCE = '64px'

function MainScroll({ children }: { children: React.ReactNode }) {
    const fabShown = useFabClick() !== null
    const onWatch = isWatchPath(usePathname())
    return (
        <Box
            id="main-scroll"
            data-swipe-page="edge"
            sx={{
                position: 'fixed',
                top: `calc(${HEADER_HEIGHT}px + var(--safe-top))`,
                bottom: DOCK_SPACE,
                left: 0,
                right: 0,
                overflowY: 'auto',
                // Never a horizontal scroller: with only
                // overflowY set, overflowX computes to 'auto',
                // so any child a pixel too wide lets iOS drag
                // the whole page sideways. Wide content gets
                // its own overflowX container instead.
                overflowX: 'hidden',
                // Desktop scrollbars take up width: keep their room on a
                // short page too, or content jumps wider as they go
                // (Watch's search field, typing over a long list)
                scrollbarGutter: 'stable',
                // Sideways drags are ours (SidePager, SwipeBack)
                touchAction: 'pan-y',
                // Opaque, matching the body: iOS 26+ samples
                // fixed elements to tint its bars, and a big
                // transparent fixed scroller invites a wrong
                // (gray) sample. Same color → no visual change.
                backgroundColor: colors.secondaryYellow,
                // Watch's room shows through, and this scrolls over it
                ...(onWatch && { backgroundColor: 'transparent', zIndex: 1, scrollbarColor: `${watchColors.brassEdge} transparent` }),
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'flex-start',
                // Caps page width on wide screens (Duo inner
                // display, tablets) — see lib/layout.ts
                ...columnPaddingSx(),
                // Room to scroll the last row out from under the FAB
                paddingBottom: fabShown ? FAB_CLEARANCE : 0,
            }}>
            {children}
        </Box>
    )
}

// Run the fly-in before paint on the client (avoids a one-frame flash of the
// resting icon), but fall back to useEffect during SSR to dodge the layout-
// effect warning.
const useIsomorphicLayoutEffect =
    typeof window !== 'undefined' ? useLayoutEffect : useEffect

// Bottom tab bar — hidden while a leaf page's PageActionBar occupies its slot
function BottomTabBar({
    activeTab,
    pathname,
}: {
    activeTab: string
    pathname: string
}) {
    const actionBarActive = usePageActionBarActive()
    if (actionBarActive) return null
    return (
        <DockTabBar
            tabs={tabs}
            sign={isWatchPath(pathname)}
            activeHref={activeTab}
            // Re-tapping the tab you're on scrolls it to the top
            onTabClick={(e, href) => {
                if (pathname !== href) return
                e.preventDefault()
                scrollMainToTop()
            }}
        />
    )
}

// Quick fade/scale-in when the header corner swaps between Gus and the arrow
const cornerFadeInSx = {
    'animation': 'headerCornerIn 160ms ease-out',
    '@keyframes headerCornerIn': {
        from: { opacity: 0, transform: 'scale(0.8)' },
        to: { opacity: 1, transform: 'scale(1)' },
    },
}

// Header top-left corner: Gus on tab roots, back arrow on deeper pages,
// nothing on home. The target comes from getBackHref (static URL hierarchy);
// when that parent is the history entry behind us it pops history instead
// (see useExitTo), so it matches native swipe-back.
function HeaderCornerButton({ pathname }: { pathname: string }) {
    const searchParams = useSearchParams()
    const exitTo = useExitTo()

    const backHref = getBackHref(pathname, searchParams)
    if (!backHref) return null
    // Pop history when the parent is the page we came from, so the button
    // and native swipe-back agree (a plain Link would push the parent, and
    // swiping back afterwards returns to this page)
    const leave = (e: React.MouseEvent) => {
        e.preventDefault()
        exitTo(backHref)
    }

    // Tab roots show Gus (the home avatar shrunk into the corner); tapping
    // him goes home; on Watch he's the brass one from its sign. Deeper pages show a back arrow. `key` remounts on a
    // Gus ↔ arrow swap so the fade-in replays.
    if (TAB_ROOTS.has(pathname)) {
        return (
            <Box
                key="gus"
                component={Link}
                href={backHref}
                onClick={leave}
                aria-label="Home"
                sx={{
                    ...cornerFadeInSx,
                    'display': 'block',
                    'borderRadius': '50%',
                    'transition': 'transform 0.1s ease-out',
                    '&:active': { transform: 'scale(0.88)' },
                }}>
                {isWatchPath(pathname) ? (
                    <GusMedallion size={36} />
                ) : (
                    <img
                        src="/gus-fring.png"
                        alt="Gustavo"
                        style={{
                            width: 36,
                            height: 36,
                            borderRadius: '100%',
                            objectFit: 'cover',
                            display: 'block',
                        }}
                    />
                )}
            </Box>
        )
    }
    // On a form, only the edge swipe and the ← leave: a stray swipe between
    // fields would throw away what's typed
    const isForm = /\/(?:new|edit)$/.test(pathname)
    return (
        <>
        {!isForm && <SwipeBack pathname={pathname} onBack={() => exitTo(backHref)} />}
        <Box
            key="back"
            component={Link}
            href={backHref}
            onClick={leave}
            aria-label="Back"
            sx={{
                ...cornerFadeInSx,
                'display': 'flex',
                'alignItems': 'center',
                'justifyContent': 'center',
                'width': 34,
                'height': 34,
                'borderRadius': '4px',
                'cursor': 'pointer',
                'textDecoration': 'none',
                'color': colors.primaryBlack,
                'backgroundColor': colors.primaryWhite,
                'border': `1px solid ${colors.primaryBlack}`,
                'boxShadow': `2px 2px 0px ${colors.primaryBlack}`,
                'transition': 'transform 0.1s, box-shadow 0.1s',
                '&:active': {
                    boxShadow: 'none',
                    transform: 'translate(2px, 2px)',
                },
                ...(isWatchPath(pathname) && { ...plaqueSx(), width: PLAQUE_HEIGHT, color: watchColors.signName }),
            }}>
            <IconArrowLeft
                size={18}
                stroke={2}
            />
        </Box>
        </>
    )
}

/**
 * Home, when its content needs the room: the big Gus + greeting move up here
 * (the page collapses its own copy — see useCompactGreeting in page.tsx).
 * Gus sits in the corner like on the other tabs; tapping him scrolls home back
 * to the top.
 */
function HomeCornerGus() {
    return (
        <Box
            component="button"
            type="button"
            aria-label="Scroll to top"
            onClick={() => scrollMainToTop()}
            sx={{
                ...cornerFadeInSx,
                'display': 'block',
                'padding': 0,
                'border': 'none',
                'background': 'none',
                'borderRadius': '50%',
                'cursor': 'pointer',
                'transition': 'transform 0.1s ease-out',
                '&:active': { transform: 'scale(0.88)' },
            }}>
            <img
                src="/gus-fring.png"
                alt=""
                style={{ width: 36, height: 36, borderRadius: '100%', objectFit: 'cover', display: 'block' }}
            />
        </Box>
    )
}

const tabs: DockTab[] = [
    { label: 'Home', href: '/gustavo', icon: IconHome },
    { label: 'Trips', href: '/gustavo/trips', icon: IconPlaneDeparture },
    { label: 'Health', href: '/gustavo/health', icon: IconHeartbeat },
    { label: 'Watch', href: '/gustavo/watch', icon: IconDeviceTv },
    { label: 'Games', href: '/gustavo/games', icon: IconDice5 },
    { label: 'Settings', href: '/gustavo/settings', icon: IconSettings },
]
// Tab roots other than home — their header corner shows Gus, not an arrow
const TAB_ROOTS = new Set(
    tabs.map((t) => t.href).filter((href) => href !== '/gustavo')
)


export default function AppShell({
    children,
}: {
    children: React.ReactNode
}) {
    const pathname = usePathname()
    useResetWatchSide(pathname)
    useTrackPreviousPath()
    // Removed from the allowlist / session expired → sign out + wipe cache
    useAccessGuard()
    const isHome = pathname === '/gustavo'
    const onWatch = isWatchPath(pathname)
    // Home's greeting lives up here while the page is in compact mode
    const homeCompact = useHomeHeaderStore((st) => st.compact)
    const homeInHeader = isHome && homeCompact

    // Header top-left corner — empty on home (the page already shows a big
    // Gus), Gus on tab roots, back arrow on deeper pages.
    const cornerRef = useRef<HTMLDivElement>(null)
    const prevPathRef = useRef(pathname)

    // Back restores where you were on the page; forward starts at the top
    useScrollRestoration(pathname)

    // Gus morphs between the big home avatar and the header corner as you
    // cross the home boundary. The header persists across routes, so we animate
    // the real elements (no clone / cross-route shared-element transition).
    // Layout effect so the first keyframe lands before the browser paints the
    // resting element — no flash.
    useIsomorphicLayoutEffect(() => {
        const prev = prevPathRef.current
        prevPathRef.current = pathname
        if (prev === pathname) return

        // Leaving only flies when the corner is Gus (a tab root) — a history
        // pop from home onto a deeper page shows the arrow there instead
        const leavingHome = prev === '/gustavo' && TAB_ROOTS.has(pathname)
        const arrivingHome = prev !== '/gustavo' && pathname === '/gustavo'
        if (!leavingHome && !arrivingHome) return
        // Home in compact mode keeps Gus in the header corner, so there's no
        // big avatar to fly from or to — he just stays put
        if (useHomeHeaderStore.getState().compact) return

        const btn = cornerRef.current
        if (!btn || typeof btn.animate !== 'function') return
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
            return

        const timing: KeyframeAnimationOptions = {
            duration: 380,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            // Hold the start keyframe until the start time resolves — no
            // sub-frame flash of the resting element.
            fill: 'backwards',
        }
        const fly = (
            el: HTMLElement,
            from: { x: number; y: number; scale: number },
            to: { x: number; y: number }
        ) =>
            el.animate(
                [
                    {
                        transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.scale})`,
                    },
                    { transform: 'translate(0, 0) scale(1)' },
                ],
                timing
            )

        const btnRect = btn.getBoundingClientRect()
        const btnCenter = {
            x: btnRect.left + btnRect.width / 2,
            y: btnRect.top + btnRect.height / 2,
        }

        if (leavingHome) {
            // The big home avatar is already unmounted; fly the header Gus in
            // from where it sat — centered, 8px below the scroll area's top
            // (paddingTop: 1), half of its 96px height down.
            const main = document.getElementById('main-scroll')
            const mainTop = main?.getBoundingClientRect().top ?? HEADER_HEIGHT
            // The column's middle: off the screen's own beside the Duo's strip
            const pad = main && getComputedStyle(main)
            const shift = pad ? (parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight)) / 2 : 0
            fly(
                btn,
                { x: window.innerWidth / 2 + shift, y: mainTop + 8 + 48, scale: 96 / 36 },
                btnCenter
            )
        } else {
            // Arriving home: grow the big avatar out of the header corner.
            // #main-scroll is a scroll container, so it clips anything above its
            // top edge (the header line) — animate a fixed-position clone on the
            // body instead, so the fly-up isn't cut off, and hide the real
            // avatar until the clone lands on it.
            const avatar = document.getElementById('home-gus-avatar')
            if (!avatar || typeof avatar.animate !== 'function') return
            const aRect = avatar.getBoundingClientRect()
            const clone = avatar.cloneNode(true) as HTMLElement
            clone.id = ''
            Object.assign(clone.style, {
                position: 'fixed',
                left: `${aRect.left}px`,
                top: `${aRect.top}px`,
                margin: '0',
                pointerEvents: 'none',
                zIndex: '2000',
            })
            document.body.appendChild(clone)
            avatar.style.visibility = 'hidden'

            const cleanup = () => {
                clone.remove()
                avatar.style.visibility = ''
            }
            const animation = fly(
                clone,
                { x: btnCenter.x, y: btnCenter.y, scale: 36 / 96 },
                {
                    x: aRect.left + aRect.width / 2,
                    y: aRect.top + aRect.height / 2,
                }
            )
            if (animation) {
                animation.onfinish = cleanup
                animation.oncancel = cleanup
            } else {
                cleanup()
            }
        }
    }, [pathname])

    const getActiveTab = () => {
        if (pathname.startsWith('/gustavo/trips')) return '/gustavo/trips'
        if (pathname.startsWith('/gustavo/health')) return '/gustavo/health'
        if (pathname.startsWith('/gustavo/watch')) return '/gustavo/watch'
        if (pathname.startsWith('/gustavo/games')) return '/gustavo/games'
        if (pathname.startsWith('/gustavo/settings'))
            return '/gustavo/settings'
        return '/gustavo'
    }

    const activeTab = getActiveTab()

    return (
        <>
            {/* Status-bar backdrop — deliberately OUTSIDE ClientOnly so it's in
                the SSR HTML: iOS 26+ no longer composites black-translucent
                live, it samples a fixed top element's background at render
                time. The real header below is client-gated and misses that
                sample (→ gray bar on iOS 26/27); this strip is present from
                first paint and always matches the header color. */}
            <Box
                sx={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: `calc(${HEADER_HEIGHT}px + var(--safe-top))`,
                    backgroundColor: onWatch ? ROOM.top : colors.secondaryYellow,
                    zIndex: 1,
                }}
            />
            <Room on={onWatch} />
        <ClientOnly>
            <FabProvider>
                <PageActionBarProvider>
                <HeaderSlotProvider>
                <ToastHost />
                <Box
                    sx={{
                        display: 'flex',
                        width: '100%',
                    }}>
                    <Box
                        sx={{
                            display: 'flex',
                            flexDirection: 'column',
                            width: '100%',
                        }}>
                        {/* Header — paddingTop accounts for notch/status bar in PWA standalone mode */}
                        <Box
                            data-swipe-page="edge"
                            sx={{
                                display: 'flex',
                                alignItems: 'center',
                                width: '100%',
                                height: `calc(${HEADER_HEIGHT}px + var(--safe-top))`,
                                paddingTop: 'var(--safe-top)',
                                // Match the body content's 16px edge inset
                                // (paddingX: 2), inside the app column
                                ...columnPaddingSx(16),
                                position: 'fixed',
                                top: 0,
                                backgroundColor: onWatch ? 'transparent' : colors.secondaryYellow,
                                zIndex: 10,
                            }}>
                            {/* Top-left corner — Gus on tab roots, back arrow
                                on deeper pages, empty (but laid out, as the
                                fly animation's anchor) on home. The wrapper
                                lives outside Suspense so its ref always exists.
                                useSearchParams needs a Suspense boundary. */}
                            <Box
                                ref={cornerRef}
                                sx={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    width: 36,
                                    height: 36,
                                    flexShrink: 0,
                                    // + the title box's 4px paddingLeft = the old 10px gap
                                    marginRight: '6px',
                                    visibility: isHome && !homeInHeader ? 'hidden' : 'visible',
                                }}>
                                {homeInHeader ? (
                                    <HomeCornerGus />
                                ) : (
                                    <Suspense fallback={null}>
                                        <HeaderCornerButton pathname={pathname} />
                                    </Suspense>
                                )}
                            </Box>

                            {/* Trip name + tool switcher (trip pages) / spacer */}
                            <Box
                                sx={{
                                    flex: 1,
                                    minWidth: 0,
                                    display: 'flex',
                                    alignItems: 'center',
                                    // Left only — the right edge is the
                                    // header's 16px inset, like the content
                                    paddingLeft: 0.5,
                                }}>
                                <TripHeaderControls />
                                {/* Page title rows (HeaderSlot) — health pages */}
                                <HeaderSlotTarget />
                                {homeInHeader && (
                                    <Box sx={{ ...cornerFadeInSx, minWidth: 0 }}>
                                        <HeaderQuote />
                                    </Box>
                                )}
                            </Box>

                            {/* Home: switch between its Trips and Health pages */}
                            {isHome && <HomeSideRail />}

                            {/* Trips list: the world map, then the Trips | Ongoing switch */}
                            {pathname === '/gustavo/trips' && <TripsListHeaderControls />}

                            {/* Watch: switch a list between Watchlist and Watched */}
                            {/^\/gustavo\/watch(?:\/lists\/\d+)?$/.test(pathname) && <WatchSideRail />}
                        </Box>

                        {/* Main content — fills space between header and bottom nav, scrolls within */}
                        <MainScroll>{children}</MainScroll>

                        {/* Bottom tab bar (hidden while a leaf page's action bar is up) */}
                        <BottomTabBar activeTab={activeTab} pathname={pathname} />
                        {/* FAB overlay — fixed to content area bounds, above scroll container */}
                        <ContentFab />
                    </Box>
                </Box>
                </HeaderSlotProvider>
                </PageActionBarProvider>
            </FabProvider>
        </ClientOnly>
        </>
    )
}
