/** A Watch page's name in the header (HeaderTitle's `look`): a plaque,
 *  its inner line in the list's color. */
import { limelight } from '@/fonts/watch'
import { watchColors } from '@/lib/colors'

import { plaqueSx } from './sign-line'

export const signTitle = (line?: string) => ({
    ink: watchColors.signName,
    chip: { ...plaqueSx(line), px: '13px', gap: '8px' },
    text: {
        fontFamily: limelight.style.fontFamily,
        fontSize: 15,
        fontWeight: 400,
        letterSpacing: 0,
        textTransform: 'none',
        lineHeight: 1.2,
    },
} as const)
