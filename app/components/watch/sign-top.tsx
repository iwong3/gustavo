'use client'

/** The stepped art deco tops of Watch's two signs, drawn in brass. The middle
 *  keeps its size; only the straight shoulders stretch with the page. */
import { Box } from '@mui/material'
import { useId } from 'react'

import { colors, watchColors } from '@/lib/colors'

/** A step of the top: half its width, and how far down it starts. */
export type Step = [halfWidth: number, y: number]

/** Wide enough to run off both sides on any screen. */
export const SHOULDER = 3000

export const SIGN_TOPS = {
    /** Now showing: a tall peak with Gustavo at the top of it. */
    grand: {
        height: 91,
        nameTop: 54,
        wingsTop: 59.5,
        steps: [[36, 0.5], [50, 8.5], [66, 16.5], [84, 24.5], [108, 32.5], [SHOULDER, 40.5]] as Step[],
        shoulder: 40.5,
        from: '#9c2a1f',
        to: watchColors.signBody,
    },
    /** Coming soon: lower and plain, so it stays the quieter of the two. */
    low: {
        height: 58,
        nameTop: 22.5,
        wingsTop: 28,
        steps: [[88, 0.5], [104, 6.5], [SHOULDER, 13]] as Step[],
        shoulder: 13,
        from: '#38302a',
        to: watchColors.nightBody,
    },
} as const
export type SignKind = keyof typeof SIGN_TOPS

/** The brass lines, in from the edge: how far, and how thick. */
export const INLAYS = [[3.5, 2], [7.5, 1]] as const
export const SHADE = '#2c0503'
const INK = '#35100a'

/** The top's outline around x = 0, or a line `inset` inside it. */
export function outline(steps: readonly Step[], height: number, inset = 0) {
    const s = steps.map(([w, y]) => [w - inset, y + inset])
    const out = [`M${-s[s.length - 1][0]} ${height}`]
    for (let i = s.length - 1; i >= 0; i--) out.push(`V${s[i][1]}H${i ? -s[i - 1][0] : s[0][0]}`)
    for (let i = 1; i < s.length; i++) out.push(`V${s[i][1]}H${s[i][0]}`)
    return `${out.join('')}V${height}`
}

/** Four bars, each shorter and thinner than the one above. */
const wings = (top: number) =>
    ([[0, 3, 70], [5.5, 2.5, 62], [10.5, 2, 54], [15, 1.5, 46]] as const)
        .map(([dy, h, x]) => `M16 ${top + dy}H${x}l${-h} ${h}H16z`)
        .join('')

const FACE_Y = 33
const FACE_R = 16.5
/** Clear of the ring's glow, but inside the brass lines. */
const BEAMS = [-90, -67.5, -45, 45, 67.5, 90]
    .map((angle) => {
        const at = (a: number, r: number) => {
            const rad = (a * Math.PI) / 180
            return `${(r * Math.sin(rad)).toFixed(2)} ${(FACE_Y - r * Math.cos(rad)).toFixed(2)}`
        }
        return `M${at(angle - 3, 10)}L${at(angle - 5.5, 74)}L${at(angle + 5.5, 74)}L${at(angle + 3, 10)}z`
    })
    .join('')

/** Gustavo as a brass statue in a ring. Needs a `brass` gradient beside it. */
function GusFace({ id }: { id: (name: string) => string }) {
    const url = (name: string) => `url(#${id(name)})`
    return (
        <>
            <defs>
                <clipPath id={id('ring')}><circle cy={FACE_Y} r={FACE_R - 0.6} /></clipPath>
                <radialGradient id={id('disc')}>
                    <stop stopColor="#a8281a" />
                    <stop offset="1" stopColor="#6d140c" />
                </radialGradient>
                <linearGradient id={id('lit')} x2="0" y2="1">
                    <stop stopColor="#fff0c2" />
                    <stop offset="1" stopColor="#dda650" />
                </linearGradient>
                <linearGradient id={id('shaded')} x2="0" y2="1">
                    <stop stopColor="#dba654" />
                    <stop offset="1" stopColor="#a06a28" />
                </linearGradient>
            </defs>
            <circle cy={FACE_Y + 1} r={FACE_R + 1} fill={SHADE} />
            <circle cy={FACE_Y} r={FACE_R} fill={url('disc')} />
            <g clipPath={url('ring')}>
                {/* Drawn over the app icon (780 wide), in flat planes lit from the left */}
                <g transform="translate(-15.8 16.44) scale(.0405)">
                    <path d="M150 350l56-20v190l-40-30zM630 350l-56-20v190l40-30z" fill={url('shaded')} />
                    <path d="M210 230 300 100h90v600l-80-20-100-110z" fill={url('lit')} />
                    <path d="M570 230 480 100h-90v600l80-20 100-110z" fill={url('shaded')} />
                    <g fill={INK}>
                        <path d="M196 370V230L290 84h200l94 146v140l-40-20v-90l-74-90H310l-74 90v90z" />
                        <path d="M244 300l110-46v44l-110 40zM536 300l-110-46v44l110 40z" />
                        <path d="M282 362h48v26h-48zM450 362h48v26h-48z" />
                        <path d="M390 400l44 76h-88z" opacity=".55" />
                        <path d="M304 612l50-66h72l50 66h-42l-26-32h-36l-26 32z" />
                    </g>
                    <path d="M250 350h112l-16 74h-80zM530 350H418l16 74h80zM362 356h56" fill="none" stroke={INK} strokeWidth="22" />
                    <path d="M200 800l76-124 114 90 114-90 76 124z" fill={url('lit')} stroke={INK} strokeWidth="16" />
                </g>
            </g>
            <circle cy={FACE_Y} r={FACE_R} fill="none" stroke={url('brass')} strokeWidth="2" />
        </>
    )
}

/** Him on the sign's peak, searchlights spreading out behind. */
function Emblem({ id }: { id: (name: string) => string }) {
    const { steps, height } = SIGN_TOPS.grand
    return (
        <>
            <defs>
                <clipPath id={id('inside')}><path d={outline(steps, height, 8.5)} /></clipPath>
                <radialGradient id={id('beam')} gradientUnits="userSpaceOnUse" cx="0" cy={FACE_Y} r="72">
                    <stop offset=".22" stopColor="#ffe9b0" stopOpacity=".85" />
                    <stop offset=".6" stopColor="#ffd07a" stopOpacity=".3" />
                    <stop offset="1" stopColor="#ffd07a" stopOpacity="0" />
                </radialGradient>
            </defs>
            <path d={BEAMS} fill={`url(#${id('beam')})`} clipPath={`url(#${id('inside')})`} />
            <GusFace id={id} />
        </>
    )
}

const BRASS_STOPS = (
    <>
        <stop stopColor="#fff3cd" />
        <stop offset=".25" stopColor="#e9bd68" />
        <stop offset=".5" stopColor="#a87229" />
        <stop offset=".7" stopColor="#f3cf86" />
        <stop offset="1" stopColor="#9a6524" />
    </>
)

/** The same Gustavo on his own: the header's corner on Watch pages. */
export function GusMedallion({ size }: { size: number }) {
    const uid = useId().replace(/[^\w-]/g, '')
    const id = (name: string) => `${uid}-${name}`
    return (
        <svg aria-hidden width={size} height={size} viewBox={`-18.5 ${FACE_Y - 18.5} 37 37`} style={{ display: 'block' }}>
            <defs>
                <linearGradient id={id('brass')} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={FACE_Y - FACE_R} y2={FACE_Y + FACE_R}>{BRASS_STOPS}</linearGradient>
            </defs>
            <GusFace id={id} />
            <circle cy={FACE_Y} r="18" fill="none" stroke={colors.primaryBlack} />
        </svg>
    )
}

export function SignTop({ kind }: { kind: SignKind }) {
    const { height, steps, shoulder, wingsTop, from, to } = SIGN_TOPS[kind]
    // Each sign needs its own names: gradients break if the first of two is hidden
    const uid = useId().replace(/[^\w-]/g, '')
    const id = (name: string) => `${uid}-${name}`
    const brass = `url(#${id('brass')})`
    const shape = outline(steps, height)

    const inlay = (d: string, width: number) => (
        <g key={d} fill="none" strokeWidth={width}>
            <path d={d} transform="translate(0 1)" stroke={SHADE} strokeOpacity=".75" />
            <path d={d} stroke={brass} />
        </g>
    )
    // The left end: turns the lines down the side. The right one is its mirror.
    const end = (
        <>
            <rect y={shoulder + 0.5} width="14" height={height} fill={`url(#${id('sign')})`} />
            {INLAYS.map(([inset, width]) => inlay(`M${inset} ${height}V${shoulder + inset}H14`, width))}
            <path d={`M.5 ${height}V${shoulder - 0.5}`} stroke={watchColors.brassEdge} />
            {/* No room beside the name on a narrow sign */}
            <Box component="g" sx={{ '@container (max-width: 324px)': { display: 'none' } }}>
                <path d={wings(wingsTop)} transform="translate(0 1)" fill={SHADE} />
                <path d={wings(wingsTop)} fill={brass} />
            </Box>
        </>
    )
    return (
        <Box aria-hidden sx={{ position: 'absolute', top: 0, left: 0, right: 0, height, containerType: 'inline-size' }}>
            {/* The shadow down its right side; the steps draw their own */}
            <Box sx={{ position: 'absolute', top: shoulder + 2, right: -2, bottom: -2, width: 2, backgroundColor: colors.primaryBlack }} />
            <svg width="100%" height={height} style={{ position: 'absolute', display: 'block', overflow: 'hidden' }}>
                <defs>
                    <linearGradient id={id('sign')} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2={height}>
                        <stop stopColor={from} />
                        <stop offset="1" stopColor={to} />
                    </linearGradient>
                    <linearGradient id={id('brass')} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2={height}>{BRASS_STOPS}</linearGradient>
                </defs>
                <svg x="50%" overflow="visible">
                    <path d={shape} transform="translate(2 2)" fill={colors.primaryBlack} />
                    <path d={shape} fill={`url(#${id('sign')})`} stroke={watchColors.brassEdge} />
                    {INLAYS.map(([inset, width]) => inlay(outline(steps, height, inset), width))}
                    {kind === 'grand' && <Emblem id={id} />}
                </svg>
                {end}
                <svg x="100%" overflow="visible"><g transform="scale(-1 1)">{end}</g></svg>
            </svg>
        </Box>
    )
}
