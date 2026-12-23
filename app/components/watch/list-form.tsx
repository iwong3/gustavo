'use client'

import { Box, TextField, Typography } from '@mui/material'
import { IconLock } from '@tabler/icons-react'
import { useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useEffect, useRef, useState } from 'react'

import { colors, LIST_COLORS, watchColors } from '@/lib/colors'
import { errorFieldSx, errorLabelSx, fieldSx, labelSx } from '@/lib/form-styles'
import { queryKeys } from '@/lib/query-keys'
import type { TripRole, UserSummary } from '@/lib/types'
import { listName } from '@/lib/watch/data'
import { MAX_LIST_NAME } from '@/lib/watch/state'
import type { ListInput, ListVisibility, WatchList } from '@/lib/watch/types'
import { ColorSwatches } from 'components/color-swatches'
import { FormPage } from 'components/form-page'
import { PageInfo, PageInfoSection } from 'components/page-info'
import { ParticipantsField } from 'components/participants-field'
import { SlidingToggle } from 'components/sliding-toggle'
import { useCurrentUser } from 'hooks/useCurrentUser'
import { ConflictError, createWatchList, fetchUsers, updateWatchList } from 'utils/api'

/** Create or edit a list — the trip form's layout: name, people, visibility. */
export function ListForm({ list, footer, onCancel, onSaved }: {
    /** Editing this one; missing = a new list. */
    list?: WatchList
    footer?: ReactNode
    onCancel: () => void
    /** Awaited — the form stays in its saving state until it resolves. */
    onSaved: (listId: string) => void | Promise<void>
}) {
    const queryClient = useQueryClient()
    const me = useCurrentUser()
    const [users, setUsers] = useState<UserSummary[]>([])
    const [name, setName] = useState(list?.name ?? '')
    const [visibility, setVisibility] = useState<ListVisibility>(list?.visibility ?? 'all_users')
    const [color, setColor] = useState<string>(list?.color ?? watchColors.tint)
    // Everyone but the owner. Ids are strings at runtime (BIGINT)
    const [people, setPeople] = useState<Map<string, TripRole>>(
        () => new Map(list?.participants.filter((p) => p.role !== 'owner').map((p) => [p.id, p.role]))
    )
    // A retried Create after the refresh failed must not make a second list
    const createdRef = useRef<string | null>(null)
    const [attempted, setAttempted] = useState(false)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')

    useEffect(() => {
        fetchUsers()
            // Only people who can sign in have any use for a list
            .then((all) => setUsers(all.filter((u) => u.email)))
            .catch(() => setError("Couldn't load people. Check your connection."))
    }, [])

    const ownerId = list ? list.participants.find((p) => p.role === 'owner')?.id : me && String(me.id)
    const selected = [...(ownerId ? [ownerId] : []), ...Array.from(people.keys())]
    // The Watchlist's name follows the people picked below
    const shownName = list?.isBuiltin
        ? listName({
              ...list,
              participants: list.participants
                  .filter((p) => p.role === 'owner')
                  .concat(
                      Array.from(people, ([id, role]) => {
                          const known = list.participants.find((p) => p.id === id)
                          const firstName = known?.firstName ?? users.find((u) => String(u.id) === id)?.firstName ?? ''
                          return { id, firstName, initials: null, iconColor: null, role }
                      })
                  ),
          })
        : name
    const nameError = attempted && !name.trim()

    const onSubmit = async () => {
        setAttempted(true)
        if (!name.trim()) return setError('Please give the list a name.')
        setBusy(true)
        setError('')
        const input: ListInput = {
            name: name.trim(),
            visibility,
            color,
            participants: Array.from(people, ([userId, role]) => ({ userId, role: role as ListInput['participants'][number]['role'] })),
        }
        try {
            if (list) await updateWatchList(list.id, input, list.updatedAt)
            else createdRef.current ??= (await createWatchList(input)).id
            await onSaved(list?.id ?? createdRef.current!)
        } catch (err) {
            if (err instanceof ConflictError) {
                queryClient.invalidateQueries({ queryKey: queryKeys.watch.data })
                setError('This list was changed by someone else. Go back and open it again to see the latest.')
            } else setError(err instanceof Error ? err.message : "Couldn't save the list")
        } finally {
            setBusy(false)
        }
    }

    return (
        <FormPage
            title={list ? 'Edit list' : 'Create list'}
            error={error}
            onCancel={onCancel}
            onSubmit={onSubmit}
            busy={busy}
            submitLabel={list ? (busy ? 'Saving...' : 'Save') : busy ? 'Creating...' : 'Create'}
            titleExtra={
                <PageInfo title="About lists">
                    <PageInfoSection title="Participants">
                        Everyone on the list shares what&apos;s on it and what&apos;s been watched. Ratings are each
                        person&apos;s own.
                    </PageInfoSection>
                    <PageInfoSection title="Roles">
                        <b>Admin</b> also changes the name, people and visibility. <b>Editor</b> adds titles and marks
                        them watched. <b>Viewer</b> can only look.
                    </PageInfoSection>
                    <PageInfoSection title="List visibility">
                        <b>Participants only</b>: just the people on it can see it. <b>All users</b>: anyone signed in
                        can see it, but not change it.
                    </PageInfoSection>
                </PageInfo>
            }>
            <Box>
                <Typography sx={nameError ? errorLabelSx : labelSx}>{list?.isBuiltin ? 'Name' : 'Name *'}</Typography>
                <TextField
                    value={shownName}
                    onChange={(e) => setName(e.target.value)}
                    fullWidth
                    size="small"
                    disabled={list?.isBuiltin}
                    sx={nameError ? errorFieldSx : fieldSx}
                    slotProps={{
                        htmlInput: { 'maxLength': MAX_LIST_NAME, 'aria-label': 'Name' },
                        input: list?.isBuiltin
                            ? { endAdornment: <IconLock size={17} color={colors.primaryBlack} style={{ flexShrink: 0, opacity: 0.5 }} /> }
                            : undefined,
                    }}
                />
            </Box>
            <ParticipantsField
                users={users}
                selectedIds={selected}
                ownerId={ownerId}
                roleOf={(id) => people.get(String(id))}
                rolesEditable
                // Making things together is what adding someone is for
                onAdd={(id) => setPeople((p) => new Map(p).set(String(id), 'editor'))}
                onRemove={(id) =>
                    setPeople((p) => {
                        const next = new Map(p)
                        next.delete(String(id))
                        return next
                    })
                }
                onRole={(id, role) => setPeople((p) => new Map(p).set(String(id), role))}
            />
            <Box>
                <Typography sx={labelSx}>List visibility</Typography>
                <SlidingToggle
                    value={visibility}
                    options={[
                        { value: 'participants', label: 'Participants only' },
                        { value: 'all_users', label: 'All users' },
                    ]}
                    onChange={(v) => setVisibility(v as ListVisibility)}
                    fontSize={13}
                    borderWidth={1}
                />
            </Box>
            <Box>
                <Typography sx={labelSx}>Color</Typography>
                <ColorSwatches options={LIST_COLORS} value={color} onChange={setColor} />
            </Box>
            {footer}
        </FormPage>
    )
}
