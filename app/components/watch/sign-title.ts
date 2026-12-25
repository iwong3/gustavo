/** A Watch page's name in the header (HeaderTitle's `look`): a little sign,
 *  its line in the list's color. */
import { limelight } from '@/fonts/watch'
import { watchColors } from '@/lib/colors'

import { signSx } from './sign-line'

export const signTitle = (line: string = watchColors.tint) => ({
    ink: watchColors.signName,
    chip: { ...signSx(line), height: 34, boxSizing: 'border-box', px: '11px', gap: '6px' },
    text: {
        fontFamily: limelight.style.fontFamily,
        fontSize: 14,
        fontWeight: 400,
        letterSpacing: 0,
        lineHeight: 1.2,
    },
} as const)
