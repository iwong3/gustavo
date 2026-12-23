'use client'

/**
 * TripsMap — the "Your Trip Map" world map.
 *
 * Presentational and gallery-importable: trip data (cities + summary) comes in
 * via props. The street map itself is MapLibre drawing OpenFreeMap tiles in our
 * colours (lib/map-style) — world down to individual streets, free, no key.
 *
 * One dot per city (deduped across trips, from lib/trip-map). No route lines: we
 * don't store flights (order-of-visit arcs are a later, timeline-driven add).
 *
 * Layout: the map fills its container (the page hands it the full height), so on
 * a phone it's a tall canvas, not a thin strip. It opens framed to your cities —
 * the whole world when there are none — and the reset control returns there.
 */
import 'maplibre-gl/dist/maplibre-gl.css'

import { Box, Typography } from '@mui/material'
import { IconChevronRight, IconPlaneDeparture, IconWorld, IconX, IconZoomReset } from '@tabler/icons-react'
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl'
import Link from 'next/link'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { colors, hardShadow, pressTextSx } from '@/lib/colors'
import { getCountry } from '@/lib/countries'
import {
    BASE_SOURCE,
    buildTripMapStyle,
    CITY_LABEL_LAYER,
    DOT_LAYER,
    DOT_RING_LAYER,
    DOTS_SOURCE,
    type FeatureCollection,
    PLACE_NAME,
} from '@/lib/map-style'
import { tripMapBounds } from '@/lib/trip-map'
import type { LocalSpend, TripMapCity, TripMapSummary } from '@/lib/trip-map'
import { SlidingToggle } from 'components/sliding-toggle'
import { FormattedMoney } from 'utils/currency'
import { useUrlView } from 'hooks/use-url-view'

const MAX_ZOOM = 18 // individual buildings
const INITIAL_MAX_ZOOM = 9 // don't over-zoom the opening fit on a tight cluster
const CREDIT_MS = 5000 // map credit stays open this long, then folds to its ⓘ
const TAP_RADIUS = 14 // px around a tap that still counts as hitting a dot
const GLOBE_ICON = colors.primaryBlue // bare globe glyph, echoes the header button

// Measure before paint on the client (avoids a first-open height jump); plain
// effect on the server so SSR doesn't warn.
const useIsoLayout = typeof window !== 'undefined' ? useLayoutEffect : useEffect

// MapLibre is big, so it loads with the first map shown, not with the page.
// Its worker is a separate file that bundlers need pointed out explicitly.
const loadMapLibre = () =>
    import('maplibre-gl').then((maplibre) => {
        maplibre.setWorkerUrl(
            new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).toString()
        )
        return maplibre
    })

const toGeoJson = (dots: TripMapCity[]): FeatureCollection => ({
    type: 'FeatureCollection',
    features: dots.map((d, order) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [d.lng, d.lat] },
        properties: { key: d.key, name: d.city, order },
    })),
})

/** Tags camera moves we make, so any other zoom counts as the user's. */
const OUR_MOVE = { ours: true }

/** Frame all the dots — or the whole world when there are none. */
function fitToDots(map: MapLibreMap, dots: TripMapCity[], animate: boolean) {
    const bounds = tripMapBounds(dots)
    if (!bounds) {
        map.jumpTo({ center: [0, 20], zoom: 0 }, OUR_MOVE)
        return
    }
    const { clientWidth: w, clientHeight: h } = map.getContainer()
    const options = {
        padding: { top: h * 0.14, bottom: h * 0.14, left: w * 0.14, right: w * 0.14 },
        maxZoom: INITIAL_MAX_ZOOM,
        animate,
    }
    map.fitBounds(bounds, options, OUR_MOVE)
}

/** Spend at a place: USD, with the local currency it was paid in alongside —
 *  "¥6,200 (~$42)". When the trip has no exchange rate for that currency,
 *  the local amount alone (plus any USD spend) rather than a misleading $0. */
const formatMapSpend = (usd: number, local: LocalSpend, unconverted: boolean) => {
    const dollars = FormattedMoney('USD', 0).format(Number.isFinite(usd) ? usd : 0)
    const locals = Object.entries(local)
        .filter(([, amt]) => Number.isFinite(amt) && amt > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([cur, amt]) => FormattedMoney(cur, 0).format(amt))
    if (locals.length === 0) return dollars
    if (unconverted) return usd >= 0.5 ? `${locals.join(' + ')} + ${dollars}` : locals.join(' + ')
    return `${locals.join(' + ')} (~${dollars})`
}

/** Compact trip date for a card row, e.g. "Nov '25". */
const monthYear = (iso: string) => {
    if (!iso) return ''
    const d = new Date(iso + 'T00:00:00')
    return `${d.toLocaleString('en-US', { month: 'short' })} '${String(d.getFullYear()).slice(-2)}`
}

function StatTile({ value, label }: { value: number; label: string }) {
    return (
        <Box
            sx={{
                flex: 1,
                textAlign: 'center',
                paddingY: 1,
                borderRadius: '6px',
                backgroundColor: colors.primaryWhite,
                ...hardShadow,
            }}>
            <Typography sx={{ fontSize: 20, fontWeight: 800, lineHeight: 1.1, color: colors.primaryBlack }}>
                {value}
            </Typography>
            <Typography
                sx={{
                    fontSize: 9,
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    opacity: 0.55,
                    marginTop: '2px',
                }}>
                {label}
            </Typography>
        </Box>
    )
}

/** The street map with its dots. Reports ready once it can draw, or failed if
 *  the map library or tile service can't be reached. */
function MapCanvas({
    cities,
    height,
    selectedCity,
    onSelectCity,
    onReady,
    onFail,
}: {
    cities: TripMapCity[]
    height: number
    selectedCity: TripMapCity | null
    onSelectCity: (city: TripMapCity | null) => void
    onReady: () => void
    onFail: () => void
}) {
    const containerRef = useRef<HTMLDivElement>(null)
    const [map, setMap] = useState<MapLibreMap | null>(null)
    const [moved, setMoved] = useState(false)
    const selectedKey = selectedCity?.key ?? ''

    // The map outlives renders, so its handlers read the current props from here.
    const latest = useRef({ cities, onSelectCity, onReady, onFail })
    useIsoLayout(() => {
        latest.current = { cities, onSelectCity, onReady, onFail }
    })

    useEffect(() => {
        let alive = true
        let instance: MapLibreMap | null = null

        loadMapLibre()
            .then(({ Map, AttributionControl }) => {
                if (!alive || !containerRef.current) return
                const m = new Map({
                    container: containerRef.current,
                    style: buildTripMapStyle(toGeoJson(latest.current.cities)),
                    center: [0, 20],
                    zoom: 0,
                    maxZoom: MAX_ZOOM,
                    attributionControl: false,
                    dragRotate: false,
                    pitchWithRotate: false,
                    touchPitch: false,
                })
                instance = m
                m.touchZoomRotate.disableRotation()
                m.keyboard.disableRotation()
                m.addControl(new AttributionControl({ compact: true }), 'bottom-left')

                setTimeout(() => {
                    const credit = m.getContainer().querySelector('.maplibregl-ctrl-attrib')
                    credit?.classList.remove('maplibregl-compact-show')
                    credit?.removeAttribute('open')
                }, CREDIT_MS)

                m.on('style.load', () => {
                    setMap(m)
                    latest.current.onReady()
                })

                // A missing tile heals itself on the next move. Failing before the
                // tile index has loaded means there's no map to show at all.
                let baseLoaded = false
                m.on('sourcedata', (e) => {
                    if (e.sourceId === BASE_SOURCE && e.sourceDataType === 'metadata') baseLoaded = true
                })
                m.on('error', (e) => {
                    const { sourceId } = e as { sourceId?: string }
                    if (sourceId === BASE_SOURCE && !baseLoaded) latest.current.onFail()
                })

                // Not `movestart`: that also fires when the card is merely resized.
                m.on('dragstart', () => setMoved(true))
                m.on('zoomstart', (e) => {
                    if (!(e as { ours?: boolean }).ours) setMoved(true)
                })
                m.on('click', (e) => {
                    const { x, y } = e.point
                    const hits = m.queryRenderedFeatures(
                        [[x - TAP_RADIUS, y - TAP_RADIUS], [x + TAP_RADIUS, y + TAP_RADIUS]],
                        { layers: [DOT_LAYER] }
                    )
                    let nearest: TripMapCity | undefined
                    let best = Infinity
                    for (const hit of hits) {
                        const [lng, lat] = (hit.geometry as { coordinates: [number, number] }).coordinates
                        const p = m.project([lng, lat])
                        const distance = Math.hypot(p.x - x, p.y - y)
                        if (distance < best) {
                            best = distance
                            nearest = latest.current.cities.find((c) => c.key === hit.properties.key)
                        }
                    }
                    if (nearest) latest.current.onSelectCity(nearest)
                })
                m.on('mouseenter', DOT_LAYER, () => (m.getCanvas().style.cursor = 'pointer'))
                m.on('mouseleave', DOT_LAYER, () => (m.getCanvas().style.cursor = ''))
            })
            .catch(() => alive && latest.current.onFail())

        return () => {
            alive = false
            instance?.remove()
        }
    }, [])

    // Swap the dots in place, so toggling Cities↔Places keeps the current view.
    useEffect(() => {
        if (!map) return
        map.getSource<GeoJSONSource>(DOTS_SOURCE)?.setData(toGeoJson(cities))
        // A city with its own dot doesn't need the base map's label as well.
        map.setFilter(CITY_LABEL_LAYER, [
            'all',
            ['==', ['get', 'class'], 'city'],
            ['!', ['in', PLACE_NAME, ['literal', cities.map((c) => c.city)]]],
        ])
    }, [map, cities])

    useEffect(() => {
        map?.setFilter(DOT_RING_LAYER, ['==', ['get', 'key'], selectedKey])
    }, [map, selectedKey])

    // Frame the dots when they first appear — never again on a mere change.
    const hasDots = cities.length > 0
    useEffect(() => {
        if (map && hasDots) fitToDots(map, latest.current.cities, false)
    }, [map, hasDots])

    return (
        <>
            <Box ref={containerRef} sx={{ width: '100%', height: '100%' }} />
            <MorphControl
                expanded={!!selectedCity}
                city={selectedCity}
                moved={moved}
                maxCardH={height * 0.6}
                onReset={() => {
                    if (map) fitToDots(map, cities, true)
                    setMoved(false)
                }}
                onClose={() => onSelectCity(null)}
            />
        </>
    )
}

const controlBtnSx = {
    'display': 'flex',
    'alignItems': 'center',
    'justifyContent': 'center',
    'flexShrink': 0,
    'width': 28,
    'height': 28,
    'borderRadius': '6px',
    'cursor': 'pointer',
    'color': colors.primaryBlack,
    'backgroundColor': colors.primaryWhite,
    ...hardShadow,
    '&:active': { boxShadow: 'none', transform: 'translate(2px, 2px)' },
    'transition': 'transform 0.1s, box-shadow 0.1s',
} as const

/** The card's inner content (header + trip rows). Rendered inside MorphControl;
 *  measured so the morph can animate to an exact height. */
function CityCardBody({ city, onClose }: { city: TripMapCity; onClose: () => void }) {
    const country = city.countryCode ? getCountry(city.countryCode) : null
    const spend = formatMapSpend(city.totalSpendUsd, city.totalSpendLocal, city.unconverted)
    const meta = [
        country?.name ?? city.countryCode,
        `${spend} spent`,
        `${city.trips.length} ${city.trips.length === 1 ? 'trip' : 'trips'}`,
    ].filter(Boolean).join(' · ')

    return (
        <>
            <Box sx={{ position: 'sticky', top: 0, zIndex: 1, backgroundColor: colors.primaryWhite, display: 'flex', alignItems: 'flex-start', gap: 0.75, padding: '10px 10px 8px 12px' }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontFamily: 'var(--font-serif)', fontSize: 19, lineHeight: 1.15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {city.city}
                    </Typography>
                    <Typography sx={{ fontSize: 11, color: 'text.secondary', marginTop: 0.25, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {meta}
                    </Typography>
                </Box>
                <Box onClick={onClose} aria-label="Close" sx={controlBtnSx}>
                    <IconX size={16} stroke={2} />
                </Box>
            </Box>
            <Box sx={{ padding: '0 12px 8px', display: 'flex', flexDirection: 'column' }}>
                {city.trips.map((t, i) => (
                    <Box
                        key={t.id}
                        component={Link}
                        href={`/gustavo/trips/${t.slug}/expenses`}
                        onClick={onClose}
                        sx={{
                            'display': 'flex',
                            'alignItems': 'center',
                            'gap': 1.25,
                            'padding': '9px 4px',
                            'textDecoration': 'none',
                            'color': colors.primaryBlack,
                            'borderTop': i > 0 ? '1px solid rgba(9, 4, 1, 0.1)' : 'none',
                            'transition': 'background-color 0.12s',
                            '&:active': { backgroundColor: 'rgba(9, 4, 1, 0.05)' },
                        }}>
                        <IconPlaneDeparture size={17} stroke={2} style={{ flexShrink: 0, opacity: 0.65 }} />
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography sx={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.25, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {t.name}
                            </Typography>
                            <Typography sx={{ fontSize: 11, color: 'text.secondary', lineHeight: 1.25, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {[monthYear(t.startDate), formatMapSpend(t.spendUsd, t.spendLocal, t.unconverted)].filter(Boolean).join(' · ')}
                            </Typography>
                        </Box>
                        <IconChevronRight size={16} stroke={2} style={{ flexShrink: 0, opacity: 0.4 }} />
                    </Box>
                ))}
            </Box>
        </>
    )
}

/** One persistent element that IS the reset button when collapsed and the info
 *  card when expanded — so it literally grows out of the button into the card and
 *  shrinks back into it (animating real width/height), instead of two elements
 *  swapping. The reset face stays pinned at the bottom-right (the button's spot)
 *  and cross-fades with the card as the box grows around it. */
function MorphControl({
    expanded,
    city,
    moved,
    maxCardH,
    onReset,
    onClose,
}: {
    expanded: boolean
    city: TripMapCity | null
    moved: boolean
    maxCardH: number
    onReset: () => void
    onClose: () => void
}) {
    // Keep the last city so the card's content stays while it collapses.
    const [shownCity, setShownCity] = useState<TripMapCity | null>(city)
    useEffect(() => {
        if (city) setShownCity(city)
    }, [city])

    // Measure the content so the box can grow/shrink to an exact height.
    const contentRef = useRef<HTMLDivElement>(null)
    const [contentH, setContentH] = useState(0)
    useIsoLayout(() => {
        if (contentRef.current) setContentH(contentRef.current.scrollHeight)
    }, [shownCity])

    const targetH = Math.min(Math.max(contentH, 64), maxCardH || 320)
    const visible = expanded || moved

    return (
        <Box
            sx={{
                'position': 'absolute',
                'right': 8,
                'bottom': 8,
                'zIndex': 4,
                'backgroundColor': colors.primaryWhite,
                'border': `1px solid ${colors.primaryBlack}`,
                'color': colors.primaryBlack,
                'overflowX': 'hidden',
                'overflowY': expanded ? 'auto' : 'hidden',
                'opacity': visible ? 1 : 0,
                'pointerEvents': visible ? 'auto' : 'none',
                'width': expanded ? 'calc(100% - 16px)' : 32,
                'height': expanded ? targetH : 32,
                'borderRadius': expanded ? '12px' : '6px',
                'boxShadow': expanded ? `3px 3px 0 ${colors.primaryBlack}` : `2px 2px 0 ${colors.primaryBlack}`,
                'transition': 'width 220ms ease, height 220ms ease, border-radius 220ms ease, box-shadow 220ms ease, opacity 150ms ease',
                '@media (prefers-reduced-motion: reduce)': { transition: 'opacity 150ms ease' },
            }}>
            {/* Reset-button face — pinned bottom-right (the button's spot), fades out as the card grows. */}
            <Box
                onClick={expanded ? undefined : onReset}
                aria-label="Reset map view"
                sx={{
                    position: 'absolute',
                    right: 0,
                    bottom: 0,
                    width: 32,
                    height: 32,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: expanded ? 0 : 1,
                    pointerEvents: expanded ? 'none' : 'auto',
                    transition: 'opacity 120ms ease',
                    cursor: 'pointer',
                    zIndex: 2,
                }}>
                <IconZoomReset size={18} stroke={2} />
            </Box>

            {/* Card face — measured; revealed as the box grows. */}
            <Box
                ref={contentRef}
                sx={{
                    opacity: expanded ? 1 : 0,
                    pointerEvents: expanded ? 'auto' : 'none',
                    transition: 'opacity 150ms ease',
                    lineHeight: 'normal',
                }}>
                {shownCity && <CityCardBody city={shownCity} onClose={onClose} />}
            </Box>
        </Box>
    )
}

export function TripsMap({
    cities,
    places,
    summary,
    isLoading = false,
    isError = false,
}: {
    cities: TripMapCity[]
    places: TripMapCity[]
    summary: TripMapSummary
    isLoading?: boolean
    isError?: boolean
}) {
    const [mapState, setMapState] = useState<'loading' | 'ready' | 'failed'>('loading')

    const cardRef = useRef<HTMLDivElement>(null)
    const [height, setHeight] = useState(0)
    const [selectedCity, setSelectedCity] = useState<TripMapCity | null>(null)
    const [mode, setMode] = useState<'cities' | 'places'>('cities')

    // The active dot set. Switching views clears the selection — the tapped dot
    // won't exist in the other view.
    const dots = mode === 'cities' ? cities : places
    const changeMode = (m: string) => {
        setSelectedCity(null)
        setMode(m === 'places' ? 'places' : 'cities')
    }
    useUrlView({ view: mode === 'places' ? mode : null }, (params) => changeMode(params.get('view') ?? 'cities'))

    // The card's height caps the info card. Measured synchronously on mount —
    // that works even when a ResizeObserver hasn't fired (a backgrounded tab).
    useEffect(() => {
        const el = cardRef.current
        if (!el) return
        const measure = () => setHeight(el.clientHeight)
        measure()
        const ro = new ResizeObserver(measure)
        ro.observe(el)
        return () => ro.disconnect()
    }, [])

    const mapFailed = mapState === 'failed'
    const error = isError || mapFailed
    const mapFrameLoading = !error && mapState === 'loading'

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, width: '100%', height: '100%', minHeight: 0 }}>
            {/* Title — the globe glyph echoes the header button you tapped to get here */}
            <Box sx={{ flexShrink: 0 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    {/* translateY optically centers the glyph against the serif
                        caps — the ink sits ~1px above the icon's box centre. */}
                    <IconWorld
                        size={26}
                        stroke={2}
                        color={GLOBE_ICON}
                        style={{ transform: 'translateY(1px)' }}
                    />
                    <Typography sx={{ fontSize: 26, fontFamily: 'var(--font-serif)', lineHeight: 1.15 }}>
                        Your Trip Map
                    </Typography>
                </Box>
                <Typography sx={{ fontSize: 13, color: 'text.secondary', marginTop: 0.5 }}>
                    Every city you&apos;ve been to — pinch to zoom, drag to pan.
                </Typography>
            </Box>

            {/* Map card — fills the remaining height */}
            <Box
                ref={cardRef}
                sx={{
                    position: 'relative',
                    flex: 1,
                    minHeight: 180,
                    borderRadius: '8px',
                    overflow: 'hidden',
                    backgroundColor: colors.primaryWhite,
                    ...hardShadow,
                    lineHeight: 0,
                }}>
                {!error && (
                    <MapCanvas
                        cities={dots}
                        height={height}
                        selectedCity={selectedCity}
                        onSelectCity={setSelectedCity}
                        onReady={() => setMapState('ready')}
                        onFail={() => setMapState('failed')}
                    />
                )}

                {/* Cities / Places view toggle — floating, top-right of the map */}
                {!mapFrameLoading && !error && (cities.length > 0 || places.length > 0) && (
                    <Box sx={{ position: 'absolute', top: 8, right: 8, zIndex: 5, width: 150 }}>
                        <SlidingToggle
                            value={mode}
                            options={[
                                { value: 'places', label: 'Places' },
                                { value: 'cities', label: 'Cities' },
                            ]}
                            onChange={changeMode}
                            fontSize={13}
                            borderWidth={1}
                            paddingY={1.15}
                        />
                    </Box>
                )}

                {mapFrameLoading && (
                    <Box
                        sx={{
                            position: 'absolute',
                            inset: 0,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 13,
                            fontWeight: 700,
                            letterSpacing: '0.08em',
                            textTransform: 'uppercase',
                            opacity: 0.5,
                        }}>
                        Loading map…
                    </Box>
                )}

                {isError && (
                    <Box sx={{ padding: 4, textAlign: 'center', fontSize: 13, lineHeight: 1.4, color: 'text.secondary' }}>
                        Couldn&apos;t load your trips. Pull down to refresh.
                    </Box>
                )}
                {mapFailed && !isError && (
                    <Box
                        component="button"
                        onClick={() => setMapState('loading')}
                        sx={{
                            width: '100%',
                            height: '100%',
                            border: 'none',
                            background: 'none',
                            font: 'inherit',
                            fontSize: 13,
                            lineHeight: 1.4,
                            color: 'text.secondary',
                            cursor: 'pointer',
                            ...pressTextSx,
                        }}>
                        Couldn&apos;t load the map. Tap to try again.
                    </Box>
                )}
            </Box>

            {/* Stat strip */}
            {/* Coarse → fine: trips → countries → cities → places */}
            <Box sx={{ display: 'flex', gap: 1, flexShrink: 0 }}>
                <StatTile value={summary.tripCount} label="Trips" />
                <StatTile value={summary.countryCount} label="Countries" />
                <StatTile value={summary.cityCount} label="Cities" />
                <StatTile value={summary.placeCount} label="Places" />
            </Box>

            {/* Empty state — map still renders (just no dots) */}
            {!mapFrameLoading && !error && !isLoading && dots.length === 0 && (
                <Typography sx={{ textAlign: 'center', fontSize: 13, color: 'text.secondary', flexShrink: 0 }}>
                    No mapped places yet. Attach a place to an expense and its city
                    will appear here.
                </Typography>
            )}

        </Box>
    )
}
