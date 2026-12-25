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
    // A page's actions (PageActionButton) bring their own colours
    '& > button': { color: watchColors.signName },
} as const

/** The dock's marker: a brass plate, rays rising behind the icon. */
export const signPillSx = {
    borderRadius: 0,
    clipPath: stepped(5),
    background: `repeating-conic-gradient(from -94.5deg at 50% 100%, rgb(143 95 36 / 0.24) 0 9deg, transparent 9deg 18deg), ${BRASS_PLATE}`,
} as const

/** The round +: red, with a brass ring. */
export const signFabSx = {
    'background': `linear-gradient(${watchColors.signGlow}, ${watchColors.signBody})`,
    'color': watchColors.signName,
    'outline': `1px solid ${watchColors.brass}`,
    'outlineOffset': '-5px',
    '&:hover': { background: `linear-gradient(${watchColors.signGlow}, ${watchColors.signBody})` },
} as const

