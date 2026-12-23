'use client'

import {
    Autocomplete,
    Box,
    TextField,
    Typography,
} from '@mui/material'
import { IconCirclePlus, IconCheck, IconTicket } from '@tabler/icons-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { colors, pressTextSx } from '@/lib/colors'
import {
    dropdownMenuItemSx,
    dropdownPaperSx,
    dropdownPopperProps,
    errorFieldSx,
    errorLabelSx,
    fieldSx,
    labelSx,
} from '@/lib/form-styles'
import type { TripRole, TripSummary, UserSummary } from '@/lib/types'
import dayjs from 'dayjs'
import { ConfirmDeleteDialog } from 'components/confirm-delete-dialog'
import { FormPage } from 'components/form-page'
import { formatUsd } from 'utils/currency'
import { localDateString } from 'utils/time'
import {
    PageInfo,
    PageInfoNote,
    PageInfoSection,
} from 'components/page-info'
import { ParticipantsField } from 'components/participants-field'
import {
    fieldCountSx,
    RowRemove,
    searchAdornment,
    selectedCardSx,
    selectedRowSx,
    topRowDivider,
    topRowInputSx,
} from 'components/selected-card'
import { SlidingToggle } from 'components/sliding-toggle'
import { useCurrentUser } from 'hooks/useCurrentUser'
import {
    ConflictError,
    createTrip,
    fetchLocations,
    fetchUsers,
    updateParticipantRole,
    updateTrip,
} from 'utils/api'
import { useQueryClient } from '@tanstack/react-query'

import { queryKeys } from '@/lib/query-keys'
import { COUNTRIES, deriveCurrenciesFromCountries } from '@/lib/countries'
import { canManageRoles } from 'utils/permissions'
import { fetchCachedUserPreferences } from 'hooks/useUserPreferences'

// The device's local date (not UTC — a day ahead on US evenings)
const todayISO = () => localDateString()

// ── Location item for local state ───────────────────────────────────────────

type LocalLocation = {
    /** Negative IDs = new (unsaved), positive IDs = existing from DB */
    id: number
    name: string
}

let nextLocalId = -1

/** What removing a participant affects. The edit page supplies it (it has
 *  the trip's expenses and debts); the form warns before saving. */
export type RemovalImpact = {
    /** Expenses they paid for or are in the split of, newest first. */
    expenses: { id: number; name: string; date: string; usd: number; paid: boolean }[]
    /** Their unsettled balance under the trip's plan, in cents:
     *  + owed to them, − they owe. Dropped from the debts once removed. */
    netCents: number
}

type Props = {
    mode: 'create' | 'edit'
    trip?: TripSummary
    onCancel: () => void
    /** Awaited — the form stays in its saving state until it resolves. */
    onSuccess: () => void | Promise<void>
    /** Edit mode: warn about removals that touch expenses or debts. */
    describeRemoval?: (userId: number) => RemovalImpact
    /** Below the last field — the edit page's Delete trip. */
    footer?: ReactNode
    /** Create mode: start as an ongoing trip (no end date) — the + on the
     *  Trips page's Ongoing side. */
    defaultOngoing?: boolean
}

type RemovalWarning = RemovalImpact & { userId: number; firstName: string }

// Page-style trip form (create + edit) — same shell as ExpenseForm: title,
// fields, PageActionBar. Replaces the old FormDrawer-based TripFormDialog.
export default function TripForm({
    mode,
    trip,
    onCancel,
    onSuccess,
    describeRemoval,
    footer,
    defaultOngoing = false,
}: Props) {
    const currentUser = useCurrentUser()
    const queryClient = useQueryClient()
    const [allUsers, setAllUsers] = useState<UserSummary[]>([])
    const [name, setName] = useState('')
    // Seed dates from the trip up front in edit mode. If endDate started ''
    // here, the date-sync effect below would run against that stale initial
    // value on mount and clobber the loaded endDate with the start date (it was
    // defaulting a trip's end date to today on edit). Create mode: today / empty.
    const [startDate, setStartDate] = useState(() =>
        mode === 'edit' && trip ? trip.startDate : todayISO()
    )
    const [endDate, setEndDate] = useState(() =>
        mode === 'edit' && trip ? (trip.endDate ?? '') : ''
    )
    // Ongoing = no end date (a standing log, e.g. local eats). endDate keeps
    // its value underneath so toggling back restores it.
    const [ongoing, setOngoing] = useState(() =>
        mode === 'edit' && trip ? trip.endDate == null : defaultOngoing
    )
    const [description, setDescription] = useState('')
    const [selectedUserIds, setSelectedUserIds] = useState<number[]>([])
    const [countryCodes, setCountryCodes] = useState<string[]>([])
    const [visibility, setVisibility] = useState<'participants' | 'all_users'>(
        'participants'
    )
    const [participantRoles, setParticipantRoles] = useState<
        Map<number, TripRole>
    >(new Map())
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState('')
    const [attempted, setAttempted] = useState(false)
    // Create mode: set once the trip exists, so a retried Save finishes it
    const createdTripRef = useRef<{ id: number; slug: string } | null>(null)
    // Edit mode: removals that touch expenses/debts, awaiting confirmation;
    // and the set of removals already confirmed (ids joined), so a retried
    // Save doesn't ask again unless the removals changed
    const [removalWarning, setRemovalWarning] = useState<RemovalWarning[] | null>(null)
    const confirmedRemovalsRef = useRef<string | null>(null)
    const pendingRemovalsRef = useRef<string | null>(null)

    // ── Location state ──────────────────────────────────────────────────────
    const [locations, setLocations] = useState<LocalLocation[]>([])
    const [deletedLocationIds, setDeletedLocationIds] = useState<number[]>([])
    const [newLocName, setNewLocName] = useState('')

    useEffect(() => {
        fetchUsers()
            .then((users) => {
                setAllUsers(users)
                // Pre-select current user in create mode
                if (mode === 'create' && currentUser) {
                    setSelectedUserIds((prev) =>
                        prev.includes(currentUser.id)
                            ? prev
                            : [currentUser.id]
                    )
                }
            })
            .catch(() => {})
    }, [mode, currentUser])

    useEffect(() => {
        if (mode === 'edit' && trip) {
            setName(trip.name)
            setStartDate(trip.startDate)
            setEndDate(trip.endDate ?? '')
            setOngoing(trip.endDate == null)
            setDescription(trip.description ?? '')
            setCountryCodes(trip.countries ?? [])
            setSelectedUserIds(trip.participants.map((p) => p.id))
            setVisibility(trip.visibility)
            setParticipantRoles(
                new Map(trip.participants.map((p) => [p.id, p.role]))
            )
            setError('')
            setAttempted(false)

            // Load existing locations
            fetchLocations(trip.id)
                .then((locs) =>
                    setLocations(
                        locs.map((l) => ({ id: l.id, name: l.name }))
                    )
                )
                .catch(() => {})
            setDeletedLocationIds([])
        } else if (mode === 'create') {
            // User's default visibility — from the cached preferences when
            // Settings (or an earlier form) already loaded them
            fetchCachedUserPreferences(queryClient)
                .then((prefs) => setVisibility(prefs.defaultTripVisibility))
                .catch(() => {})
        }
    }, [mode, trip])

    // Keep the end date on/after the start date, and seed an empty end date
    // with the start date. The native mobile date picker opens at the field's
    // current value and ignores `min` for an empty field, so without this the
    // picker starts at today on phones (desktop honors `min` and starts there).
    useEffect(() => {
        if (!startDate) return
        if (endDate === '' || endDate < startDate) {
            setEndDate(startDate)
        }
    }, [startDate, endDate])

    const toggleUser = (userId: number) => {
        setSelectedUserIds((prev) =>
            prev.includes(userId)
                ? prev.filter((id) => id !== userId)
                : [...prev, userId]
        )
    }

    // ── Location handlers ───────────────────────────────────────────────────

    const addLocation = () => {
        const trimmed = newLocName.trim()
        if (!trimmed) return
        // Prevent duplicates (case-insensitive)
        if (locations.some((l) => l.name.toLowerCase() === trimmed.toLowerCase())) {
            setNewLocName('')
            return
        }
        setLocations((prev) => [...prev, { id: nextLocalId--, name: trimmed }])
        setNewLocName('')
    }

    const removeLocation = (locId: number) => {
        setLocations((prev) => prev.filter((l) => l.id !== locId))
        // Track deletion of existing DB locations
        if (locId > 0) {
            setDeletedLocationIds((prev) => [...prev, locId])
        }
    }

    // ── Save locations to API ───────────────────────────────────────────────

    const saveLocations = async (tripId: number) => {
        const promises: Promise<unknown>[] = []

        // Delete removed locations
        for (const id of deletedLocationIds) {
            promises.push(
                fetch(`/api/trips/${tripId}/locations/${id}`, {
                    method: 'DELETE',
                })
            )
        }

        // Add new locations (negative IDs)
        for (const loc of locations) {
            if (loc.id < 0) {
                promises.push(
                    fetch(`/api/trips/${tripId}/locations`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ name: loc.name }),
                    })
                )
            }
        }

        await Promise.all(promises)
    }

    const handleSubmit = async () => {
        setAttempted(true)

        if (!name.trim() || !startDate || (!ongoing && !endDate)) {
            setError('Please fill in all required fields.')
            return
        }
        if (!ongoing && endDate < startDate) {
            setError('End date must be on or after start date.')
            return
        }

        // Removing someone drops them from the trip's debts — say what that
        // touches before saving (ids are BIGINT strings: compare as strings)
        if (mode === 'edit' && trip && describeRemoval) {
            const keep = new Set(selectedUserIds.map(String))
            const removing = trip.participants.filter((p) => !keep.has(String(p.id)))
            const key = removing.map((p) => String(p.id)).sort().join(',')
            if (removing.length > 0 && confirmedRemovalsRef.current !== key) {
                const warnings = removing
                    .map((p) => ({ userId: p.id, firstName: p.firstName, ...describeRemoval(p.id) }))
                    .filter((w) => w.expenses.length > 0 || w.netCents !== 0)
                if (warnings.length > 0) {
                    pendingRemovalsRef.current = key
                    setRemovalWarning(warnings)
                    return
                }
            }
        }

        setSubmitting(true)
        setError('')

        try {
            if (mode === 'edit' && trip) {
                // Update basic trip info + visibility
                await updateTrip(trip.id, {
                    name: name.trim(),
                    startDate,
                    endDate: ongoing ? null : endDate,
                    description: description.trim() || undefined,
                    visibility,
                    countries: countryCodes,
                    currencies: derivedCurrencies,
                    expectedUpdatedAt: trip.updatedAt,
                })

                // Manage participants: compute additions and removals
                const existingIds = new Set(trip.participants.map((p) => p.id))
                const nextIds = new Set(selectedUserIds)

                const toAdd = selectedUserIds.filter(
                    (id) => !existingIds.has(id)
                )
                const toRemove = trip.participants
                    .map((p) => p.id)
                    .filter((id) => !nextIds.has(id))

                // Role changes for existing participants
                const roleChanges: Promise<void>[] = []
                if (showRoleManagement) {
                    for (const p of trip.participants) {
                        const newRole = participantRoles.get(p.id)
                        if (
                            newRole &&
                            newRole !== p.role &&
                            p.role !== 'owner' &&
                            nextIds.has(p.id)
                        ) {
                            roleChanges.push(
                                updateParticipantRole(trip.id, p.id, newRole)
                            )
                        }
                    }
                }

                // Add/remove participants. Surface a refusal (e.g. an editor
                // removing an admin) instead of reporting success.
                const participantCall = async (method: 'POST' | 'DELETE', userId: number) => {
                    const res = await fetch(`/api/trips/${trip.id}/participants`, {
                        method,
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ userId }),
                    })
                    if (!res.ok) {
                        const body = await res.json().catch(() => null)
                        throw new Error(body?.error ?? 'Failed to update participants')
                    }
                }
                await Promise.all([
                    ...toAdd.map((userId) => participantCall('POST', userId)),
                    ...toRemove.map((userId) => participantCall('DELETE', userId)),
                    ...roleChanges,
                ])

                // Role changes for newly added participants (must happen after they're added)
                if (showRoleManagement && toAdd.length > 0) {
                    const newRoleChanges: Promise<void>[] = []
                    for (const userId of toAdd) {
                        const newRole = participantRoles.get(userId)
                        if (newRole && newRole !== 'viewer') {
                            newRoleChanges.push(
                                updateParticipantRole(trip.id, userId, newRole)
                            )
                        }
                    }
                    if (newRoleChanges.length > 0) {
                        await Promise.all(newRoleChanges)
                    }
                }

                // Save location changes
                await saveLocations(trip.id)
            } else {
                // Roles go in the create request (one transaction), and only
                // for people still selected — a role left behind by someone
                // removed from the list used to fail a follow-up call.
                const roles: Record<string, string> = {}
                participantRoles.forEach((role, userId) => {
                    if (role !== 'owner' && selectedUserIds.includes(userId)) {
                        roles[String(userId)] = role
                    }
                })
                // A retry after a later step failed (locations) reuses the
                // trip already created instead of creating a duplicate
                const created =
                    createdTripRef.current ??
                    (await createTrip({
                        name: name.trim(),
                        startDate,
                        endDate: ongoing ? null : endDate,
                        description: description.trim() || undefined,
                        participantIds:
                            selectedUserIds.length > 0
                                ? selectedUserIds
                                : undefined,
                        participantRoles: roles,
                        visibility,
                        countries: countryCodes,
                        currencies: derivedCurrencies,
                    }))
                createdTripRef.current = created

                // Create locations for the new trip
                await saveLocations(created.id)
            }

            await onSuccess()
        } catch (err) {
            if (err instanceof ConflictError) {
                queryClient.invalidateQueries({ queryKey: queryKeys.trips.all })
                setError('This trip was changed by someone else. Please go back and re-open this form to see the latest data.')
                setSubmitting(false)
                return
            }
            setError(
                err instanceof Error
                    ? err.message
                    : mode === 'edit'
                      ? 'Failed to update trip'
                      : 'Failed to create trip'
            )
        } finally {
            setSubmitting(false)
        }
    }

    // Currencies the trip will use, derived from selected countries (USD always
    // included). Sent verbatim to the API on save.
    const derivedCurrencies = useMemo(
        () => deriveCurrenciesFromCountries(countryCodes),
        [countryCodes]
    )

    // Sorted country options for the picker (by name).
    const countryOptions = useMemo(
        () => COUNTRIES.slice().sort((a, b) => a.name.localeCompare(b.name)),
        []
    )

    // Selected countries, in the picker's display order, for the chip row.
    const selectedCountries = useMemo(
        () => countryOptions.filter((c) => countryCodes.includes(c.code)),
        [countryOptions, countryCodes]
    )

    const isEdit = mode === 'edit'
    const showRoleManagement =
        isEdit && trip && canManageRoles(trip.userRole, trip.isAdmin)

    // Validation state
    const nameError = attempted && !name.trim()
    const startDateError = attempted && !startDate
    const endDateError = attempted && !ongoing && !endDate

    const ownerId =
        isEdit && trip
            ? trip.participants.find((p) => p.role === 'owner')?.id
            : currentUser?.id

    return (
        <FormPage
            title={isEdit ? 'Edit Trip' : 'Create Trip'}
            error={error}
            onCancel={onCancel}
            onSubmit={handleSubmit}
            busy={submitting}
            submitLabel={
                submitting
                    ? isEdit
                        ? 'Saving...'
                        : 'Creating...'
                    : isEdit
                      ? 'Save'
                      : 'Create'
            }
            titleExtra={
                <PageInfo title="About trips">
                    <PageInfoSection title="Countries">
                        Which countries this trip visits. Picking them sets the
                        trip&apos;s available currencies (USD is always
                        included) so you can log expenses in local money.
                    </PageInfoSection>
                    <PageInfoSection title="Locations">
                        Specific places within the trip — cities,
                        neighborhoods, or spots. They tag and group expenses,
                        and you can also add one on the fly while logging an
                        expense.
                    </PageInfoSection>
                    <PageInfoSection title="Participants & roles">
                        Everyone splitting costs. Each person has a role:{' '}
                        <b>Admin</b> manages the trip and roles, <b>Editor</b>{' '}
                        edits the trip and anyone&apos;s expenses,{' '}
                        <b>Viewer</b> adds expenses and edits only their own.
                    </PageInfoSection>
                    <PageInfoSection title="Trip visibility">
                        <b>Participants only</b> — just the people on the trip
                        can see it. <b>All users</b> — anyone signed in can find
                        it (they still can&apos;t edit unless you add them).
                    </PageInfoSection>
                    <PageInfoNote>
                        Countries drive currencies; locations organize your
                        expenses. You can change any of this later — tap the
                        trip&apos;s name at the top of any of its pages.
                    </PageInfoNote>
                </PageInfo>
            }>
            {/* 1. Trip name */}
            <Box>
                <Typography sx={nameError ? errorLabelSx : labelSx}>
                    Trip name *
                </Typography>
                <TextField
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Japan 2025"
                    required
                    fullWidth
                    size="small"
                    slotProps={{ htmlInput: { maxLength: 200 } }}
                    sx={nameError ? errorFieldSx : fieldSx}
                />
            </Box>

            {/* 2. Dates */}
            <Box sx={{ display: 'flex', gap: 1.5 }}>
                <Box sx={{ flex: 1 }}>
                    <Typography
                        sx={startDateError ? errorLabelSx : labelSx}>
                        Start date *
                    </Typography>
                    <TextField
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        required
                        fullWidth
                        size="small"
                        slotProps={{ inputLabel: { shrink: true } }}
                        sx={startDateError ? errorFieldSx : fieldSx}
                    />
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1 }}>
                        <Typography sx={endDateError ? errorLabelSx : labelSx}>
                            {ongoing ? 'End date' : 'End date *'}
                        </Typography>
                        {/* Ongoing = no end date: the trip lives on the
                            trips page's Ongoing side, not in its sections */}
                        <Box
                            component="button"
                            type="button"
                            onClick={() => setOngoing((v) => !v)}
                            sx={{
                                ...pressTextSx,
                                border: 'none',
                                background: 'none',
                                // 34px hit area without moving the label row
                                padding: '10px 0',
                                margin: '-10px 0',
                                cursor: 'pointer',
                                fontSize: 12,
                                fontWeight: 600,
                                color: colors.primaryBlack,
                                opacity: 0.7,
                                textDecoration: 'underline',
                                textUnderlineOffset: '2px',
                                whiteSpace: 'nowrap',
                            }}>
                            {ongoing ? 'Set end date' : 'No end date'}
                        </Box>
                    </Box>
                    {ongoing ? (
                        <Box
                            sx={{
                                height: 40,
                                display: 'flex',
                                alignItems: 'center',
                                gap: 0.75,
                                paddingX: 1.5,
                                boxSizing: 'border-box',
                                border: `1px dashed ${colors.primaryBlack}`,
                                borderRadius: '4px',
                                backgroundColor: colors.primaryWhite,
                                fontSize: 14,
                                fontWeight: 600,
                            }}>
                            <IconTicket size={16} stroke={2} />
                            Ongoing
                        </Box>
                    ) : (
                        <TextField
                            type="date"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            required
                            fullWidth
                            size="small"
                            slotProps={{
                                inputLabel: { shrink: true },
                                // Opens the picker at the start date (and blocks
                                // choosing a day before it) instead of today.
                                htmlInput: { min: startDate || undefined },
                            }}
                            sx={endDateError ? errorFieldSx : fieldSx}
                        />
                    )}
                </Box>
            </Box>

            {/* 3. Participants, with their roles */}
            <ParticipantsField
                users={allUsers}
                selectedIds={selectedUserIds}
                ownerId={ownerId}
                roleOf={(id) => participantRoles.get(id)}
                rolesEditable={!!showRoleManagement || !isEdit}
                onAdd={(id) => setSelectedUserIds((prev) => (prev.includes(id) ? prev : [...prev, id]))}
                onRemove={toggleUser}
                onRole={(id, role) => setParticipantRoles((prev) => new Map(prev).set(id, role))}
            />

            {/* 4. Trip visibility */}
            <Box>
                <Typography sx={labelSx}>Trip visibility</Typography>
                <SlidingToggle
                    value={visibility}
                    options={[
                        { value: 'participants', label: 'Participants only' },
                        { value: 'all_users', label: 'All users' },
                    ]}
                    onChange={(val) => setVisibility(val as 'participants' | 'all_users')}
                    fontSize={13}
                    borderWidth={1}
                />
            </Box>

            {/* 5. Countries — search is the card's top row; each selected
                country row shows the currency it contributes */}
            <Box>
                <Box
                    sx={{
                        display: 'flex',
                        alignItems: 'baseline',
                        justifyContent: 'space-between',
                        marginBottom: 0.5,
                    }}>
                    <Typography sx={{ ...labelSx, marginBottom: 0 }}>
                        Countries
                    </Typography>
                    {selectedCountries.length > 0 && (
                        <Typography sx={fieldCountSx}>
                            {selectedCountries.length}{' '}
                            {selectedCountries.length === 1
                                ? 'country'
                                : 'countries'}
                        </Typography>
                    )}
                </Box>
                <Box sx={selectedCardSx}>
                    <Box sx={topRowDivider(selectedCountries.length > 0)}>
                        <Autocomplete
                            multiple
                            fullWidth
                            size="small"
                            disableCloseOnSelect
                            options={countryOptions}
                            value={selectedCountries}
                            onChange={(_e, val) =>
                                setCountryCodes(val.map((c) => c.code))
                            }
                            getOptionLabel={(c) => c.name}
                            isOptionEqualToValue={(a, b) =>
                                a.code === b.code
                            }
                            disablePortal
                            // Selected countries render as rows below
                            renderTags={() => null}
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
                            renderOption={(
                                props,
                                option,
                                { selected }
                            ) => {
                                const { key: _key, ...rest } = props
                                return (
                                    <li key={option.code} {...rest}>
                                        <Box
                                            sx={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 1,
                                                width: '100%',
                                            }}>
                                            <Box
                                                component="span"
                                                sx={{ fontSize: 16 }}>
                                                {option.flag}
                                            </Box>
                                            <Typography
                                                sx={{
                                                    fontSize: 14,
                                                    fontWeight: selected
                                                        ? 700
                                                        : 400,
                                                }}>
                                                {option.name}
                                            </Typography>
                                            {selected && (
                                                <IconCheck
                                                    size={16}
                                                    stroke={2.5}
                                                    color={
                                                        colors.primaryBlack
                                                    }
                                                    style={{
                                                        marginLeft: 'auto',
                                                    }}
                                                />
                                            )}
                                        </Box>
                                    </li>
                                )
                            }}
                            renderInput={(params) => (
                                <TextField
                                    {...params}
                                    size="small"
                                    placeholder="Add countries"
                                    InputProps={{
                                        ...params.InputProps,
                                        startAdornment: searchAdornment,
                                    }}
                                    sx={topRowInputSx}
                                />
                            )}
                        />
                    </Box>
                    {selectedCountries.map((c, i) => (
                        <Box
                            key={c.code}
                            sx={selectedRowSx(
                                i === selectedCountries.length - 1
                            )}>
                            <Box
                                component="span"
                                sx={{
                                    fontSize: 18,
                                    width: 22,
                                    textAlign: 'center',
                                    flexShrink: 0,
                                }}>
                                {c.flag}
                            </Box>
                            <Typography sx={{ fontSize: 14 }}>
                                {c.name}
                            </Typography>
                            <Typography
                                sx={{
                                    fontSize: 11.5,
                                    fontWeight: 600,
                                    color: colors.primaryBrown,
                                }}>
                                {c.currency}
                            </Typography>
                            <Box sx={{ marginLeft: 'auto' }} />
                            <RowRemove
                                onClick={() =>
                                    setCountryCodes((prev) =>
                                        prev.filter(
                                            (code) => code !== c.code
                                        )
                                    )
                                }
                                label={`Remove ${c.name}`}
                            />
                        </Box>
                    ))}
                </Box>
            </Box>

            {/* 6. Locations — add input is the card's top row (+ button
                lives inside it); location rows below */}
            <Box>
                <Box
                    sx={{
                        display: 'flex',
                        alignItems: 'baseline',
                        justifyContent: 'space-between',
                        marginBottom: 0.5,
                    }}>
                    <Typography sx={{ ...labelSx, marginBottom: 0 }}>
                        Locations
                    </Typography>
                    {locations.length > 0 && (
                        <Typography sx={fieldCountSx}>
                            {locations.length}{' '}
                            {locations.length === 1 ? 'place' : 'places'}
                        </Typography>
                    )}
                </Box>
                <Box sx={selectedCardSx}>
                    <Box sx={topRowDivider(locations.length > 0)}>
                        <TextField
                            value={newLocName}
                            onChange={(e) => setNewLocName(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault()
                                    addLocation()
                                }
                            }}
                            placeholder="Add a location"
                            size="small"
                            fullWidth
                            slotProps={{
                                htmlInput: { maxLength: 200 },
                                input: {
                                    endAdornment: (
                                        <Box
                                            onClick={() => {
                                                if (newLocName.trim())
                                                    addLocation()
                                            }}
                                            role="button"
                                            aria-label="Add location"
                                            sx={{
                                                'display': 'flex',
                                                'alignItems': 'center',
                                                'justifyContent': 'center',
                                                'flexShrink': 0,
                                                'color': newLocName.trim()
                                                    ? colors.primaryBlack
                                                    : `${colors.primaryBlack}30`,
                                                'cursor': newLocName.trim()
                                                    ? 'pointer'
                                                    : 'default',
                                                '&:active': newLocName.trim()
                                                    ? { transform: 'scale(0.85)' }
                                                    : {},
                                                'transition':
                                                    'transform 0.1s',
                                            }}>
                                            <IconCirclePlus
                                                size={22}
                                                stroke={1.75}
                                            />
                                        </Box>
                                    ),
                                },
                            }}
                            sx={topRowInputSx}
                        />
                    </Box>
                    {locations.map((loc, i) => (
                        <Box
                            key={loc.id}
                            sx={selectedRowSx(i === locations.length - 1)}>
                            <Typography sx={{ fontSize: 14 }}>
                                {loc.name}
                            </Typography>
                            <Box sx={{ marginLeft: 'auto' }} />
                            <RowRemove
                                onClick={() => removeLocation(loc.id)}
                                label={`Remove ${loc.name}`}
                            />
                        </Box>
                    ))}
                </Box>
            </Box>

            {/* 7. Description */}
            <Box>
                <Typography sx={labelSx}>Description</Typography>
                <TextField
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Optional"
                    multiline
                    rows={2}
                    fullWidth
                    size="small"
                    slotProps={{ htmlInput: { maxLength: 2000 } }}
                    sx={fieldSx}
                />
            </Box>

            {footer}

            <ConfirmDeleteDialog
                open={removalWarning !== null}
                title={
                    removalWarning?.length === 1
                        ? `Remove ${removalWarning[0].firstName}?`
                        : 'Remove these people?'
                }
                confirmLabel="Remove & save"
                onClose={() => setRemovalWarning(null)}
                onConfirm={() => {
                    confirmedRemovalsRef.current = pendingRemovalsRef.current
                    setRemovalWarning(null)
                    void handleSubmit()
                }}>
                <Typography sx={{ fontSize: 14, marginBottom: 1.5 }}>
                    They&apos;ll stay on past expenses, but drop out of the
                    trip&apos;s debts — anything they owe or are owed stops
                    being tracked.
                </Typography>
                {removalWarning?.map((w) => (
                    <Box key={w.userId} sx={{ marginBottom: 1.5 }}>
                        <Typography sx={{ fontSize: 14, fontWeight: 700 }}>
                            {w.firstName}
                            {' · '}
                            {w.netCents > 0
                                ? `is owed ${formatUsd(w.netCents / 100, 2)}`
                                : w.netCents < 0
                                  ? `owes ${formatUsd(-w.netCents / 100, 2)}`
                                  : 'settled up'}
                        </Typography>
                        {w.expenses.length > 0 && (
                            <>
                                <Typography sx={{ fontSize: 12, color: colors.primaryBrown, marginBottom: 0.5 }}>
                                    On {w.expenses.length}{' '}
                                    {w.expenses.length === 1 ? 'expense' : 'expenses'}:
                                </Typography>
                                <Box sx={{ maxHeight: 180, overflowY: 'auto' }}>
                                    {w.expenses.map((e) => (
                                        <Box
                                            key={e.id}
                                            sx={{ display: 'flex', gap: 1, fontSize: 12, paddingY: 0.25 }}>
                                            <Box sx={{ flexShrink: 0, width: 44, color: colors.primaryBrown }}>
                                                {dayjs(e.date).format('MMM D')}
                                            </Box>
                                            <Box sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                {e.name}
                                                {e.paid && (
                                                    <Box component="span" sx={{ color: colors.primaryBrown }}>
                                                        {' '}· paid
                                                    </Box>
                                                )}
                                            </Box>
                                            <Box sx={{ flexShrink: 0 }}>{formatUsd(e.usd)}</Box>
                                        </Box>
                                    ))}
                                </Box>
                            </>
                        )}
                    </Box>
                ))}
            </ConfirmDeleteDialog>
            </FormPage>
    )
}
