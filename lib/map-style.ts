// ── Trip map style — OpenFreeMap streets in Gustavo colours ───────────────────
//
// A hand-written MapLibre style over OpenFreeMap's vector tiles (OpenStreetMap
// data, OpenMapTiles schema: https://openmaptiles.org/schema/). Free: no key,
// account or usage cap. The © credit the map must show comes with the tile
// source and is rendered by MapLibre's attribution control — don't remove it.
//
// Deliberately small (land, water, parks, roads, rail, borders, labels): the
// trip dots are the subject, the streets are context. Type-only import, so
// nothing here pulls MapLibre itself into a bundle.

import type {
    ExpressionSpecification,
    GeoJSONSourceSpecification,
    LayerSpecification,
    StyleSpecification,
} from 'maplibre-gl'

import { colors } from './colors'

const LAND = '#e8edca' // sage — same family as the boarding-pass "complete" strip
const WATER = '#bcd0db' // primaryBlue, lightened — must not read as a (white) road
const PARK = '#d3dfae'
const BUILDING = '#dde2bd'
const ROAD = colors.primaryWhite
const ROAD_EDGE = '#b9bd98'
const MOTORWAY = '#fbe3b4' // primaryYellow, lightened — the dots stay the loudest yellow
const RAIL = '#a3a78a'

/** Via MapLibre's own types — the global GeoJSON namespace isn't installed. */
export type FeatureCollection = Extract<GeoJSONSourceSpecification['data'], { type: 'FeatureCollection' }>
type Feature = FeatureCollection['features'][number]

export const BASE_SOURCE = 'base'
const SEAM_SOURCE = 'seam'
export const DOTS_SOURCE = 'trip-dots'
export const DOT_LAYER = 'trip-dot'
export const DOT_RING_LAYER = 'trip-dot-ring'
/** Base-map city names — hidden for cities that already have their own dot. */
export const CITY_LABEL_LAYER = 'label-city'

/** English where OSM has it, else a romanized name, else the local one. */
export const PLACE_NAME: ExpressionSpecification = [
    'coalesce',
    ['get', 'name:en'],
    ['get', 'name:latin'],
    ['get', 'name'],
]

const byZoom = (...stops: number[]): ExpressionSpecification =>
    ['interpolate', ['exponential', 1.4], ['zoom'], ...stops] as unknown as ExpressionSpecification

const classIn = (...classes: string[]): ExpressionSpecification =>
    ['in', ['get', 'class'], ['literal', classes]]

const base = { source: BASE_SOURCE } as const

/** A road = a darker line under a lighter, thinner one. */
function road(
    id: string,
    classes: string[],
    minzoom: number,
    fill: string,
    widthStops: number[]
): { edge: LayerSpecification; fill: LayerSpecification } {
    const common = {
        ...base,
        'type': 'line',
        'source-layer': 'transportation',
        minzoom,
        'filter': classIn(...classes),
        'layout': { 'line-cap': 'round', 'line-join': 'round' },
    } as const
    const edgeStops = widthStops.map((n, i) => (i % 2 ? n + 1.2 : n))
    return {
        edge: { ...common, id: `${id}-edge`, paint: { 'line-color': ROAD_EDGE, 'line-width': byZoom(...edgeStops) } },
        fill: { ...common, id, paint: { 'line-color': fill, 'line-width': byZoom(...widthStops) } },
    }
}

const minor = road('road-minor', ['minor', 'service', 'track'], 12.5, ROAD, [12.5, 0.4, 15, 3, 18, 14])
const major = road('road-major', ['trunk', 'primary', 'secondary', 'tertiary'], 8, ROAD, [8, 0.4, 12, 1.6, 15, 5, 18, 20])
const motorway = road('road-motorway', ['motorway'], 5, MOTORWAY, [5, 0.4, 10, 1.6, 15, 6, 18, 22])

const label = (
    id: string,
    sourceLayer: string,
    opts: {
        filter?: ExpressionSpecification
        minzoom?: number
        maxzoom?: number
        font?: 'Regular' | 'Bold' | 'Italic'
        size: ExpressionSpecification | number
        color?: string
        layout?: Record<string, unknown>
    }
) =>
    ({
        ...base,
        id,
        'type': 'symbol',
        'source-layer': sourceLayer,
        ...(opts.filter && { filter: opts.filter }),
        ...(opts.minzoom != null && { minzoom: opts.minzoom }),
        ...(opts.maxzoom != null && { maxzoom: opts.maxzoom }),
        'layout': {
            'text-field': PLACE_NAME,
            'text-font': [`Noto Sans ${opts.font ?? 'Regular'}`],
            'text-size': opts.size,
            'text-max-width': 8,
            ...opts.layout,
        },
        'paint': {
            'text-color': opts.color ?? '#5c5a48',
            'text-halo-color': LAND,
            'text-halo-width': 1.2,
        },
    }) as LayerSpecification

const BASE_LAYERS: LayerSpecification[] = [
    { id: 'land', type: 'background', paint: { 'background-color': LAND } },
    {
        ...base, 'id': 'park', 'type': 'fill', 'source-layer': 'park', 'minzoom': 6,
        'paint': { 'fill-color': PARK, 'fill-opacity': 0.7 },
    },
    {
        ...base, 'id': 'green', 'type': 'fill', 'source-layer': 'landcover', 'minzoom': 9,
        'filter': classIn('wood', 'grass'),
        'paint': { 'fill-color': PARK, 'fill-opacity': 0.7 },
    },
    {
        ...base, 'id': 'waterway', 'type': 'line', 'source-layer': 'waterway', 'minzoom': 8,
        'paint': { 'line-color': WATER, 'line-width': byZoom(8, 0.6, 14, 2, 18, 8) },
    },
    { ...base, 'id': 'water', 'type': 'fill', 'source-layer': 'water', 'paint': { 'fill-color': WATER } },
    // Hard ink coastline — the look the old outline map had.
    {
        ...base, 'id': 'coast', 'type': 'line', 'source-layer': 'water', 'maxzoom': 9,
        'filter': classIn('ocean'),
        'paint': { 'line-color': colors.primaryBlack, 'line-width': 0.7, 'line-opacity': 0.7 },
    },
    // The ocean is cut at 180°, so `coast` inks that cut too — paint it out.
    { id: 'seam', type: 'line', source: SEAM_SOURCE, maxzoom: 9, paint: { 'line-color': ['get', 'color'], 'line-width': 3 } },
    {
        ...base, 'id': 'building', 'type': 'fill', 'source-layer': 'building', 'minzoom': 14,
        'paint': { 'fill-color': BUILDING, 'fill-outline-color': '#c6cba4' },
    },
    {
        ...base, 'id': 'path', 'type': 'line', 'source-layer': 'transportation', 'minzoom': 15,
        'filter': classIn('path'),
        'paint': { 'line-color': ROAD, 'line-width': byZoom(15, 0.8, 18, 3), 'line-dasharray': [2, 1] },
    },
    // All edges first, so junctions between road sizes stay open.
    minor.edge, major.edge, motorway.edge,
    minor.fill, major.fill, motorway.fill,
    {
        ...base, 'id': 'rail', 'type': 'line', 'source-layer': 'transportation', 'minzoom': 11,
        'filter': ['all', classIn('rail', 'transit'), ['!=', ['get', 'brunnel'], 'tunnel']],
        'paint': { 'line-color': RAIL, 'line-width': byZoom(11, 0.6, 18, 3), 'line-dasharray': [4, 2] },
    },
    {
        ...base, 'id': 'border-state', 'type': 'line', 'source-layer': 'boundary', 'minzoom': 3,
        'filter': ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
        'paint': { 'line-color': colors.primaryBlack, 'line-width': 0.6, 'line-opacity': 0.3, 'line-dasharray': [3, 2] },
    },
    {
        ...base, 'id': 'border-country', 'type': 'line', 'source-layer': 'boundary',
        'filter': ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
        'paint': { 'line-color': colors.primaryBlack, 'line-width': 0.9, 'line-opacity': 0.7 },
    },

    // Labels, least important first (later layers win collisions).
    label('label-street', 'transportation_name', {
        minzoom: 13.5,
        size: byZoom(13.5, 10, 18, 13),
        layout: { 'symbol-placement': 'line' },
    }),
    label('label-station', 'poi', {
        minzoom: 13.5,
        filter: classIn('railway'),
        size: 10.5,
        font: 'Bold',
        color: colors.primaryBlue,
    }),
    label('label-area', 'place', {
        minzoom: 11,
        filter: classIn('suburb', 'quarter', 'neighbourhood', 'village'),
        size: 11,
        font: 'Italic',
    }),
    label('label-town', 'place', { minzoom: 8, filter: classIn('town'), size: 11.5 }),
    label('label-state', 'place', {
        minzoom: 4.5,
        maxzoom: 8,
        filter: classIn('state', 'province'),
        size: 10.5,
        font: 'Italic',
    }),
    label(CITY_LABEL_LAYER, 'place', {
        minzoom: 4,
        maxzoom: 14,
        filter: classIn('city'),
        size: byZoom(4, 10.5, 10, 14),
        layout: { 'symbol-sort-key': ['get', 'rank'] },
    }),
    label('label-country', 'place', {
        maxzoom: 7,
        filter: classIn('country'),
        size: byZoom(1, 9, 6, 15),
        font: 'Bold',
        layout: { 'symbol-sort-key': ['get', 'rank'] },
    }),
]

/** Dot radius on screen, px — the tap target around it is bigger (trips-map). */
const DOT_R = 5.5

const DOT_LAYERS: LayerSpecification[] = [
    {
        id: DOT_RING_LAYER, type: 'circle', source: DOTS_SOURCE,
        filter: ['==', ['get', 'key'], ''],
        paint: {
            'circle-radius': DOT_R + 4,
            'circle-opacity': 0,
            'circle-stroke-color': colors.primaryBlack,
            'circle-stroke-width': 1.8,
        },
    },
    // Hard shadow, then the dot.
    {
        id: 'trip-dot-shadow', type: 'circle', source: DOTS_SOURCE,
        paint: { 'circle-radius': DOT_R + 1, 'circle-color': colors.primaryBlack, 'circle-translate': [1.5, 1.5] },
    },
    {
        id: DOT_LAYER, type: 'circle', source: DOTS_SOURCE,
        paint: {
            'circle-radius': DOT_R,
            'circle-color': colors.primaryYellow,
            'circle-stroke-color': colors.primaryBlack,
            'circle-stroke-width': 1.3,
        },
    },
    // Colliding names hide until you zoom in; `order` = most spent wins.
    {
        id: 'trip-dot-label', type: 'symbol', source: DOTS_SOURCE,
        layout: {
            'text-field': ['get', 'name'],
            'text-font': ['Noto Sans Bold'],
            'text-size': 12,
            'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
            'text-radial-offset': 0.85,
            'text-justify': 'auto',
            'text-max-width': 12,
            'symbol-sort-key': ['get', 'order'],
        },
        paint: {
            'text-color': colors.primaryBlack,
            'text-halo-color': colors.primaryWhite,
            'text-halo-width': 1.8,
        },
    },
]

/** The 180° meridian, coloured like what it crosses (skips Fiji and Chukotka). */
const seam = (color: string, ...latRanges: [number, number][]): Feature => ({
    type: 'Feature',
    properties: { color },
    geometry: {
        type: 'MultiLineString',
        coordinates: [180, -180].flatMap((lng) =>
            latRanges.map(([south, north]) => [[lng, south], [lng, north]])
        ),
    },
})
const SEAM: FeatureCollection = {
    type: 'FeatureCollection',
    features: [
        seam(LAND, [-85, -78.2]), // Antarctica
        seam(WATER, [-78.2, -17.2], [-15.9, 64.8], [71.8, 85]),
    ],
}

export function buildTripMapStyle(dots: FeatureCollection): StyleSpecification {
    return {
        version: 8,
        glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
        sources: {
            [BASE_SOURCE]: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
            [SEAM_SOURCE]: { type: 'geojson', data: SEAM },
            [DOTS_SOURCE]: { type: 'geojson', data: dots },
        },
        layers: [...BASE_LAYERS, ...DOT_LAYERS],
    }
}
