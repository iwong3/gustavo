'use client'

/** "When did you watch it?" — the week in one row, or no date. Picking is the
 *  answer: there's nothing to confirm. */
import { FormDateField } from 'components/form-date-field'
import { useToday } from 'hooks/use-today'

export function WhenWatched({ start, flush, onPick }: {
    /** The day it's on; null = no date. */
    start: string | null
    /** Already inside a box: no border of its own. */
    flush?: boolean
    /** Null = watched, but no date. */
    onPick: (date: string | null) => void
}) {
    const today = useToday()
    return (
        <FormDateField
            value={start ?? ''}
            max={today}
            onChange={(d) => d && onPick(d)}
            noDate={{ on: !start, flush, onPick: () => onPick(null) }}
        />
    )
}
