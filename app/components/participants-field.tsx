'use client'

import { Autocomplete, Box, MenuItem, Select, Skeleton, TextField, Typography } from '@mui/material'
import { type ReactNode, useMemo, useState } from 'react'

import { colors } from '@/lib/colors'
import { dropdownMenuItemSx, dropdownPaperSx, dropdownPopperProps, labelSx, selectMenuProps } from '@/lib/form-styles'
import type { TripRole, UserSummary } from '@/lib/types'
import {
    fieldCountSx,
    RowRemove,
    searchAdornment,
    selectedCardSx,
    selectedRowSx,
    topRowDivider,
    topRowInputSx,
} from 'components/selected-card'
import { InitialsIcon } from 'utils/icons'

// Role → accent color for the participant role labels.
const ROLE_COLOR: Record<TripRole, string> = {
    owner: colors.primaryGreen,
    admin: colors.primaryRed,
    editor: colors.primaryBlue,
    viewer: colors.primaryBrown,
}
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/**
 * "Participants" on a form (trips, watch lists): search is the card's top
 * row, then one row per person with their role (coloured, tappable) and a
 * remove ✕. The owner's row is fixed. Fully controlled; saving is the form's.
 */
export function ParticipantsField({
    users,
    selectedIds,
    ownerId,
    roleOf,
    rolesEditable,
    onAdd,
    onRemove,
    onRole,
}: {
    /** Everyone who can be added; [] while loading. */
    users: UserSummary[]
    selectedIds: readonly (number | string)[]
    ownerId: number | string | null | undefined
    /** Undefined = not chosen yet (shows as viewer). */
    roleOf: (userId: number) => TripRole | undefined
    /** Whether this person may change roles and remove admins. */
    rolesEditable: boolean
    onAdd: (userId: number) => void
    onRemove: (userId: number) => void
    onRole: (userId: number, role: TripRole) => void
}) {
    const [query, setQuery] = useState('')
    // Ids are BIGINT strings at runtime whatever their type says
    const selectedSet = useMemo(() => new Set(selectedIds.map(String)), [selectedIds])
    const isOwnerId = (id: number) => String(id) === String(ownerId)
    const addable = useMemo(
        () =>
            users
                .filter((u) => !selectedSet.has(String(u.id)))
                .sort((a, b) => a.firstName.localeCompare(b.firstName)),
        [users, selectedSet]
    )
    const selected = users
        .filter((u) => selectedSet.has(String(u.id)))
        .sort((a, b) => {
            if (isOwnerId(a.id)) return -1
            if (isOwnerId(b.id)) return 1
            return a.firstName.localeCompare(b.firstName)
        })
    // The ids can be known before the names have loaded
    const rosterLoading = users.length === 0 && selectedIds.length > 0
    const hasRoster = rosterLoading || selected.length > 0
    const rosterCount = rosterLoading ? selectedIds.length : selected.length

    // Right-side role control for a participant row: a colored, tappable label
    // (editable roles open the role menu) with a fixed width so the ✕ column
    // stays aligned across rows.
    const roleControl = (
        userId: number,
        role: TripRole,
        editable: boolean
    ): ReactNode => {
        const color = ROLE_COLOR[role]
        const opacity = role === 'viewer' ? 0.75 : 1
        if (!editable) {
            return (
                <Box
                    sx={{
                        minWidth: 62,
                        boxSizing: 'border-box',
                        // Reserve the same right gutter the editable Select
                        // gives its dropdown arrow, so read-only roles (Owner)
                        // end at the same x as the tappable ones.
                        paddingRight: '18px',
                        textAlign: 'right',
                        fontSize: 12,
                        fontWeight: 700,
                        color,
                        opacity,
                    }}>
                    {capitalize(role)}
                </Box>
            )
        }
        return (
            <Select
                value={role}
                onChange={(e) => onRole(userId, e.target.value as TripRole)}
                variant="standard"
                MenuProps={selectMenuProps}
                renderValue={(val) => (
                    <Box
                        component="span"
                        sx={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: ROLE_COLOR[val as TripRole],
                            opacity: val === 'viewer' ? 0.75 : 1,
                        }}>
                        {capitalize(val)}
                    </Box>
                )}
                sx={{
                    'minWidth': 62,
                    '&::before': { display: 'none' },
                    '&::after': { display: 'none' },
                    '& .MuiSelect-select': {
                        paddingRight: '18px !important',
                        paddingY: 0,
                        minWidth: 0,
                        display: 'flex',
                        justifyContent: 'flex-end',
                        backgroundColor: 'transparent !important',
                    },
                    '& .MuiSelect-icon': {
                        right: 0,
                        fontSize: 18,
                        color,
                    },
                }}>
                <MenuItem value="admin">Admin</MenuItem>
                <MenuItem value="editor">Editor</MenuItem>
                <MenuItem value="viewer">Viewer</MenuItem>
            </Select>
        )
    }

    return (
        <Box>
            <Box
                sx={{
                    display: 'flex',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    marginBottom: 0.5,
                }}>
                <Typography sx={{ ...labelSx, marginBottom: 0 }}>
                    Participants
                </Typography>
                {rosterCount > 0 && (
                    <Typography sx={fieldCountSx}>
                        {rosterCount}{' '}
                        {rosterCount === 1 ? 'person' : 'people'}
                    </Typography>
                )}
            </Box>
            <Box sx={selectedCardSx}>
                <Box sx={topRowDivider(hasRoster)}>
                    <Autocomplete
                        fullWidth
                        size="small"
                        options={addable}
                        value={null}
                        inputValue={query}
                        onInputChange={(_e, val, reason) => {
                            if (reason !== 'reset')
                                setQuery(val)
                        }}
                        onChange={(_e, val) => {
                            if (val) onAdd(val.id)
                            setQuery('')
                        }}
                        getOptionLabel={(u) => u.name}
                        isOptionEqualToValue={(a, b) => a.id === b.id}
                        blurOnSelect
                        autoHighlight
                        noOptionsText={
                            users.length === 0
                                ? 'Loading people…'
                                : 'No one left to add'
                        }
                        disablePortal
                        slotProps={{
                            popper: dropdownPopperProps,
                            listbox: {
                                sx: {
                                    'maxHeight': 240,
                                    'padding': 0,
                                    '& .MuiAutocomplete-option':
                                        dropdownMenuItemSx,
                                },
                            },
                            paper: { sx: dropdownPaperSx },
                        }}
                        renderOption={(props, u) => {
                            const { key: _key, ...rest } = props
                            return (
                                <li key={u.id} {...rest}>
                                    <Box
                                        sx={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 1,
                                        }}>
                                        <InitialsIcon
                                            name={u.firstName}
                                            initials={u.initials}
                                            iconColor={u.iconColor}
                                            sx={{
                                                width: 24,
                                                height: 24,
                                                fontSize: 10,
                                            }}
                                        />
                                        <Typography
                                            sx={{ fontSize: 14 }}>
                                            {u.name}
                                        </Typography>
                                    </Box>
                                </li>
                            )
                        }}
                        renderInput={(params) => (
                            <TextField
                                {...params}
                                size="small"
                                placeholder="Search people to add"
                                InputProps={{
                                    ...params.InputProps,
                                    startAdornment: searchAdornment,
                                }}
                                sx={topRowInputSx}
                            />
                        )}
                    />
                </Box>

                {rosterLoading
                    ? Array.from(
                          {
                              length: Math.min(
                                  selectedIds.length,
                                  5
                              ),
                          },
                          (_, i) => (
                              <Box
                                  key={i}
                                  sx={selectedRowSx(
                                      i ===
                                          Math.min(
                                              selectedIds.length,
                                              5
                                          ) -
                                              1
                                  )}>
                                  <Skeleton
                                      variant="circular"
                                      width={26}
                                      height={26}
                                  />
                                  <Skeleton
                                      variant="text"
                                      width={90}
                                  />
                              </Box>
                          )
                      )
                    : selected.map((u, i) => {
                          const isOwner = isOwnerId(u.id)
                          const currentRole =
                              roleOf(u.id) ??
                              (isOwner ? 'owner' : 'viewer')
                          const canEditRole =
                              !isOwner && rolesEditable
                          // Removing an admin is role management (owner/
                          // admin only); the owner is never removable
                          const canRemove =
                              !isOwner &&
                              (canEditRole || currentRole !== 'admin')
                          const isLast =
                              i === selected.length - 1
                          return (
                              <Box
                                  key={u.id}
                                  sx={selectedRowSx(isLast)}>
                                  <InitialsIcon
                                      name={u.firstName}
                                      initials={u.initials}
                                      iconColor={u.iconColor}
                                      sx={{
                                          width: 26,
                                          height: 26,
                                          fontSize: 10,
                                      }}
                                  />
                                  <Typography sx={{ fontSize: 14 }}>
                                      {u.firstName}
                                  </Typography>
                                  <Box
                                      sx={{
                                          marginLeft: 'auto',
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: 0.75,
                                      }}>
                                      {roleControl(
                                          u.id,
                                          currentRole,
                                          canEditRole
                                      )}
                                      {!canRemove ? (
                                          <Box sx={{ width: 26 }} />
                                      ) : (
                                          <RowRemove
                                              onClick={() =>
                                                  onRemove(u.id)
                                              }
                                              label={`Remove ${u.firstName}`}
                                          />
                                      )}
                                  </Box>
                              </Box>
                          )
                      })}
            </Box>
        </Box>
    )
}
