/** Watch's art deco look for plain boxes: little red signs with a brass line,
 *  tickets with a red one, and the brass plate on whatever's picked. No
 *  component imports: the app shell (header, dock, +) wears it on Watch pages. */
import { dockShellSx } from '@/lib/bottom-dock'
import { watchColors } from '@/lib/colors'

export const isWatchPath = (pathname: string) => /^\/gustavo\/watch(?:\/|$)/.test(pathname)

const studLine = (color: string) => `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30"><g fill="${color}"><path d="M0 0h3v3H0zM27 0h3v3h-3zM0 27h3v3H0zM27 27h3v3h-3z"/><path d="M.5 5.500h5v-5h19v5h5v19h-5v5h-19v-5h-5z" fill="none" stroke="${color}"/></g></svg>`,
)}") 10 / 10px stretch`

/** A thin line just inside a box's edge: notched at the corners, a stud in each. */
const lineInside = (color: string) => ({
    'position': 'relative',
    '&::before': {
        content: '""',
        position: 'absolute',
        inset: '3px',
        border: '10px solid transparent',
        borderImage: studLine(color),
        pointerEvents: 'none',
    },
} as const)

/** A ticket's, in red. */
export const studLineSx = lineInside(watchColors.sign)

/** A little theater sign, its line in brass unless given another color. */
export const signSx = (line: string = watchColors.brass) => ({
    ...lineInside(line),
    background: `linear-gradient(${watchColors.signGlow}, ${watchColors.signBody})`,
} as const)

/** The search bar. */
export const littleSignSx = signSx()

/** Its line, lit while you're typing. */
export const LIT_LINE = studLine(watchColors.signName)

const cutLine = (color: string, corner: number, width: number) => {
    const [a, b] = [width / 2, 30 - width / 2]
    return `url("data:image/svg+xml,${encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30"><path d="M${corner} ${a}H${30 - corner}L${b} ${corner}V${30 - corner}L${30 - corner} ${b}H${corner}L${a} ${30 - corner}V${corner}z" fill="none" stroke="${color}" stroke-width="${width}"/></svg>`,
    )}") 10 / 10px stretch`
}
const cutLineSx = (color: string, inset: number, corner: number, width: number) => ({
    content: '""',
    position: 'absolute',
    inset: `${inset}px`,
    border: '10px solid transparent',
    borderImage: cutLine(color, corner, width),
    pointerEvents: 'none',
} as const)

/** The header's row: as tall as Gus beside it. */
export const PLAQUE_HEIGHT = 36

/** A lobby plaque, for the header's name, switch and back button: corners cut at
 *  an angle, a brass edge and a finer line inside (brass unless given another). */
export const plaqueSx = (line: string = watchColors.brass) => ({
    'position': 'relative',
    'boxSizing': 'border-box',
    'height': PLAQUE_HEIGHT,
    'border': 'none',
    'borderRadius': 0,
    'boxShadow': 'none',
    'background': `linear-gradient(${watchColors.signGlow}, ${watchColors.signBody})`,
    'clipPath': 'polygon(8px 0, calc(100% - 8px) 0, 100% 8px, 100% calc(100% - 8px), calc(100% - 8px) 100%, 8px 100%, 0 calc(100% - 8px), 0 8px)',
    '&::before': cutLineSx(watchColors.brass, 0, 8.2, 1.4),
    '&::after': cutLineSx(line, 3, 6.8, 0.8),
    // The cut corners would clip an outline
    '&:focus-visible': { outline: 'none', filter: 'brightness(1.3)' },
} as const)

/** A plaque small enough for a label: one brass line, smaller cuts. */
export const smallPlaqueSx = {
    'position': 'relative',
    'color': watchColors.signName,
    'background': `linear-gradient(${watchColors.signGlow}, ${watchColors.signBody})`,
    'clipPath': 'polygon(5px 0, calc(100% - 5px) 0, 100% 5px, 100% calc(100% - 5px), calc(100% - 5px) 100%, 5px 100%, 0 calc(100% - 5px), 0 5px)',
    '&::before': cutLineSx(watchColors.brass, 0, 5.2, 1.2),
} as const

/** Under the word you're on: a fine brass line with a diamond in the middle. */
export const DIAMOND_LINE = `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="7" height="7"><path d="M3.5 0 7 3.5 3.5 7 0 3.5z" fill="${watchColors.signName}"/></svg>`,
)}") center / 7px 7px no-repeat, linear-gradient(${watchColors.brass}, ${watchColors.brass}) center / 100% 1.3px no-repeat`

/** What's picked or done, black text on it. */
export const BRASS_PLATE = `linear-gradient(#ffe9b8, ${watchColors.brass})`

/** A square step of `n` cut out of each corner, to sit inside a sign's line. */
export const stepped = (n: number) =>
    `polygon(${n}px 0, calc(100% - ${n}px) 0, calc(100% - ${n}px) ${n}px, 100% ${n}px, 100% calc(100% - ${n}px), calc(100% - ${n}px) calc(100% - ${n}px), calc(100% - ${n}px) 100%, ${n}px 100%, ${n}px calc(100% - ${n}px), 0 calc(100% - ${n}px), 0 ${n}px, ${n}px ${n}px)`

const notchLine = (color: string) => `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18"><path d="M3.5 .5h11v3h3v11h-3v3h-11v-3h-3v-11h3z" fill="none" stroke="${color}"/></svg>`,
)}") 5 / 5px stretch`
const notchLineSx = (color: string, inset: number) => ({
    content: '""',
    position: 'absolute',
    inset: `${inset}px`,
    border: '5px solid transparent',
    borderImage: notchLine(color),
    pointerEvents: 'none',
} as const)

/** A small label: a notched cream stub, a red line round it and a fine brass one inside. */
export const giltStubSx = {
    'position': 'relative',
    'padding': '4px 11px',
    'backgroundColor': '#fdf3d7',
    'clipPath': stepped(3),
    '&::before': notchLineSx(watchColors.sign, 0),
    '&::after': notchLineSx('#c9964a', 2),
    '& svg': { flexShrink: 0, color: watchColors.sign },
} as const

/** The bottom dock as a sign. Same box as everywhere else, so nothing moves. */
export const signDockSx = {
    ...littleSignSx,
    ...dockShellSx,
    'borderRadius': '4px',
    'boxShadow': `0 0 0 1px ${watchColors.brassEdge}, 0 -4px 18px rgb(0 0 0 / 0.3)`,
    // A page's actions (PageActionButton) bring their own colours
    '& > button': { color: watchColors.signName },
} as const

/** The stepped brass lamp over a poster, and over the dock's tab. */
export const LAMP = `url("data:image/svg+xml,${encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='44' height='11' viewBox='0 0 44 11'><linearGradient id='l' gradientUnits='userSpaceOnUse' x1='0' x2='0' y1='0' y2='11'><stop stop-color='#fff0c4'/><stop offset='.5' stop-color='#e3b560'/><stop offset='1' stop-color='#a8742c'/></linearGradient><path d='M17 0h10v2.5H17zM11 3.3h22V6H11zM4 6.8h36l-2.5 3.7h-31z' fill='url(#l)'/></svg>"
)}")`

const ray = (alpha: number) => `rgb(${watchColors.lampRay} / ${alpha})`
/** The dock's marker: a lamp on its top edge, shining down on the tab. */
export const signPillSx = {
    'borderRadius': 0,
    'backgroundColor': 'transparent',
    '&::before': {
        content: '""',
        position: 'absolute',
        zIndex: 1,
        top: '-7px',
        left: 'calc(50% - 18px)',
        width: 36,
        height: 9,
        background: `${LAMP} center / 100% 100% no-repeat`,
    },
    '&::after': {
        content: '""',
        position: 'absolute',
        top: '1px',
        bottom: 0,
        left: 'calc(50% - 32px)',
        width: 64,
        clipPath: 'polygon(26% 0, 74% 0, 100% 100%, 0 100%)',
        background: `radial-gradient(60% 105% at 50% 0, ${ray(0.62)}, ${ray(0.2)} 60%, ${ray(0)})`,
    },
} as const

/** The tab under it. */
export const signLitTabSx = {
    'color': watchColors.wallText,
    'textShadow': '0 0 10px rgb(255 190 90 / 0.9)',
    '& svg': { filter: 'drop-shadow(0 0 5px rgb(255 190 90 / 0.8))' },
} as const

/** The round +: red, with a brass ring. */
export const signFabSx = {
    'background': `linear-gradient(${watchColors.signGlow}, ${watchColors.signBody})`,
    'color': watchColors.signName,
    'outline': `1px solid ${watchColors.brass}`,
    'outlineOffset': '-5px',
    '&:hover': { background: `linear-gradient(${watchColors.signGlow}, ${watchColors.signBody})` },
} as const

