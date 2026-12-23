'use client'

import { colors, pressTextSx } from '@/lib/colors'
import type { ActivityEntry } from '@/lib/types'
import {
    Box,
    Collapse,
    IconButton,
    Menu,
    MenuItem,
    Typography,
} from '@mui/material'
import {
    IconArrowDown,
    IconArrowUp,
    IconChevronDown,
    IconChevronRight,
    IconFilter,
} from '@tabler/icons-react'
import { useTripData } from 'providers/trip-data-provider'
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchActivity } from 'utils/api'
import type { ActivityResponse } from 'utils/api'
import { InitialsIcon } from 'utils/icons'
import { useUrlView } from 'hooks/use-url-view'
import { queryKeys } from '@/lib/query-keys'
import { PageTitleRow } from 'components/page-title-row'
import { ActivitySkeleton } from 'components/skeleton/trip-skeletons'
import { GoneState } from 'components/gone-state'
import {
    ActivityList,
    buildActivityCards,
    formatTimestamp,
} from 'components/activity/activity-card'
import { useRestoreExpense } from 'components/activity/use-restore-expense'

// ── Component ──

export default function ActivityPage() {
    const { trip } = useTripData()
    // Cached + persisted like the rest of the trip, so revisits are instant.
    // Under the trip's detail key: pull-to-refresh / saves refresh it too.
    const activityQuery = useQuery<ActivityResponse>({
        queryKey: queryKeys.trips.activity(trip.id),
        queryFn: () => fetchActivity(trip.id),
    })
    const data = activityQuery.data ?? null
    const [sortNewest, setSortNewest] = useState(true)
    const [filterUser, setFilterUser] = useState<number | null>(null)
    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null)
    const [collapsedDates, setCollapsedDates] = useState<Set<string>>(
        new Set()
    )
    const { restore, restoringId, dialog: restoreDialog } = useRestoreExpense(trip.id)

    const toggleDate = (date: string) => {
        setCollapsedDates((prev) => {
            const next = new Set(prev)
            if (next.has(date)) next.delete(date)
            else next.add(date)
            return next
        })
    }

    const ignoredFields = useMemo(
        () => new Set(data?.ignoredFields ?? []),
        [data?.ignoredFields]
    )

    const fieldLabels = useMemo(
        () => data?.fieldLabels ?? {},
        [data?.fieldLabels]
    )

    // Unique users who made changes
    const changeUsers = useMemo(() => {
        if (!data) return []
        const map = new Map<
            number,
            {
                id: number
                name: string
                initials: string | null
                iconColor: string | null
            }
        >()
        for (const entry of data.entries) {
            if (entry.changedBy && !map.has(entry.changedBy.id)) {
                map.set(entry.changedBy.id, entry.changedBy)
            }
        }
        return Array.from(map.values()).sort((a, b) =>
            a.name.localeCompare(b.name)
        )
    }, [data])

    useUrlView(
        { by: filterUser === null ? null : String(filterUser), sort: sortNewest ? null : 'oldest' },
        (params) => {
            setFilterUser(changeUsers.find((u) => String(u.id) === params.get('by'))?.id ?? null)
            setSortNewest(params.get('sort') !== 'oldest')
        },
        { ready: data !== null }
    )

    // Filtered + sorted entries
    const entries = useMemo(() => {
        if (!data) return []
        let filtered = data.entries
        if (filterUser !== null) {
            filtered = filtered.filter(
                (e) => e.changedBy?.id === filterUser
            )
        }
        if (!sortNewest) {
            return [...filtered].reverse()
        }
        return filtered
    }, [data, sortNewest, filterUser])

    // Group entries by date, then fold each day's entries into rows
    const groupedByDate = useMemo(() => {
        const groups: { date: string; entries: ActivityEntry[] }[] = []
        let currentDate = ''
        for (const entry of entries) {
            const { date } = formatTimestamp(entry.changedAt)
            if (date !== currentDate) {
                currentDate = date
                groups.push({ date, entries: [entry] })
            } else {
                groups[groups.length - 1].entries.push(entry)
            }
        }
        return groups.map((g) => ({
            date: g.date,
            models: buildActivityCards(g.entries, ignoredFields),
        }))
    }, [entries, ignoredFields])

    if (activityQuery.isPending) return <ActivitySkeleton />

    if (activityQuery.isError) {
        return (
            <GoneState
                title="Couldn't load activity"
                detail="Check your connection and try again."
                action={{ label: 'Try again', onClick: () => activityQuery.refetch() }}
            />
        )
    }

    const headerActions = (
        <>
            {/* User filter */}
            <IconButton
                onClick={(e) => setAnchorEl(e.currentTarget)}
                aria-label="Filter by person"
                size="small"
                sx={{
                    'border': `1px solid ${colors.primaryBlack}`,
                    'borderRadius': '4px',
                    'backgroundColor':
                        filterUser !== null
                            ? colors.primaryYellow
                            : colors.primaryWhite,
                    'boxShadow': `1.5px 1.5px 0px ${colors.primaryBlack}`,
                    'width': 30,
                    'height': 30,
                    '&:active': {
                        boxShadow: 'none',
                        transform: 'translate(1.5px, 1.5px)',
                    },
                }}
                title="Filter by user">
                <IconFilter size={16} color={colors.primaryBlack} />
            </IconButton>
            <Menu
                anchorEl={anchorEl}
                open={Boolean(anchorEl)}
                onClose={() => setAnchorEl(null)}
                slotProps={{
                    paper: {
                        sx: {
                            border: `1.5px solid ${colors.primaryBlack}`,
                            borderRadius: '4px',
                            boxShadow: `3px 3px 0px ${colors.primaryBlack}`,
                            backgroundColor: colors.primaryWhite,
                        },
                    },
                }}>
                <MenuItem
                    selected={filterUser === null}
                    onClick={() => {
                        setFilterUser(null)
                        setAnchorEl(null)
                    }}
                    sx={{
                        'fontSize': 14,
                        '&.Mui-selected': {
                            backgroundColor: colors.primaryYellow,
                        },
                        '&.Mui-selected:hover': {
                            backgroundColor: colors.primaryYellow,
                        },
                        '&:hover': {
                            backgroundColor: colors.secondaryYellow,
                        },
                    }}>
                    All users
                </MenuItem>
                {changeUsers.map((user) => (
                    <MenuItem
                        key={user.id}
                        selected={filterUser === user.id}
                        onClick={() => {
                            setFilterUser(user.id)
                            setAnchorEl(null)
                        }}
                        sx={{
                            'display': 'flex',
                            'alignItems': 'center',
                            'gap': 1,
                            'fontSize': 14,
                            '&.Mui-selected': {
                                backgroundColor: colors.primaryYellow,
                            },
                            '&.Mui-selected:hover': {
                                backgroundColor: colors.primaryYellow,
                            },
                            '&:hover': {
                                backgroundColor: colors.secondaryYellow,
                            },
                        }}>
                        <InitialsIcon
                            name={user.name}
                            initials={user.initials}
                            iconColor={user.iconColor}
                            sx={{
                                width: 22,
                                height: 22,
                                fontSize: 9,
                                border: `1px solid ${colors.primaryBlack}`,
                            }}
                        />
                        {user.name.split(' ')[0]}
                    </MenuItem>
                ))}
            </Menu>

            {/* Sort toggle */}
            <IconButton
                onClick={() => setSortNewest((p) => !p)}
                aria-label={sortNewest ? 'Showing newest first' : 'Showing oldest first'}
                size="small"
                sx={{
                    'border': `1px solid ${colors.primaryBlack}`,
                    'borderRadius': '4px',
                    'backgroundColor': colors.primaryWhite,
                    'boxShadow': `1.5px 1.5px 0px ${colors.primaryBlack}`,
                    'width': 30,
                    'height': 30,
                    '&:active': {
                        boxShadow: 'none',
                        transform: 'translate(1.5px, 1.5px)',
                    },
                }}
                title={sortNewest ? 'Newest first' : 'Oldest first'}>
                {sortNewest ? (
                    <IconArrowDown
                        size={16}
                        color={colors.primaryBlack}
                    />
                ) : (
                    <IconArrowUp
                        size={16}
                        color={colors.primaryBlack}
                    />
                )}
            </IconButton>
        </>
    )

    return (
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
                width: '100%',
                maxWidth: 450,
            }}>
            {/* Title row — filter/sort actions on the right. Pinned, so
                they're in reach deep in a long feed (same as Health pages). */}
            <Box
                sx={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 3,
                    backgroundColor: colors.secondaryYellow,
                    paddingX: 2,
                    paddingTop: 2,
                    paddingBottom: 1,
                }}>
                <PageTitleRow title="Activity">{headerActions}</PageTitleRow>
            </Box>

            {/* Timeline */}
            <Box sx={{ paddingX: 2, paddingBottom: 3 }}>
                {entries.length === 0 && (
                    <Box
                        sx={{
                            textAlign: 'center',
                            paddingY: 4,
                            color: 'text.secondary',
                            fontSize: 14,
                        }}>
                        {filterUser !== null
                            ? 'No activity from this user.'
                            : 'No activity recorded yet.'}
                    </Box>
                )}

                {groupedByDate.map((group) => {
                    const isCollapsed = collapsedDates.has(group.date)
                    return (
                        <Box key={group.date} sx={{ marginBottom: 2 }}>
                            {/* Date header — clickable to collapse */}
                            <Box
                                onClick={() => toggleDate(group.date)}
                                sx={{
                                    'display': 'flex',
                                    'alignItems': 'baseline',
                                    'gap': 0.5,
                                    'cursor': 'pointer',
                                    'marginTop': 1,
                                    'userSelect': 'none',
                                    ...pressTextSx,
                                }}>
                                {isCollapsed ? (
                                    <IconChevronRight
                                        size={14}
                                        color="gray"
                                        style={{ alignSelf: 'center' }}
                                    />
                                ) : (
                                    <IconChevronDown
                                        size={14}
                                        color="gray"
                                        style={{ alignSelf: 'center' }}
                                    />
                                )}
                                <Typography
                                    component="span"
                                    sx={{
                                        fontSize: 12,
                                        fontWeight: 700,
                                        color: 'text.secondary',
                                        textTransform: 'uppercase',
                                        letterSpacing: '0.06em',
                                        lineHeight: 1,
                                    }}>
                                    {group.date}
                                </Typography>
                                <Typography
                                    component="span"
                                    sx={{
                                        fontSize: 12,
                                        color: 'text.secondary',
                                        lineHeight: 1,
                                    }}>
                                    ({group.models.length})
                                </Typography>
                            </Box>

                            <Collapse in={!isCollapsed} timeout={150}>
                                <Box sx={{ paddingTop: 1 }}>
                                    <ActivityList
                                        models={group.models}
                                        fieldLabels={fieldLabels}
                                        context="trip"
                                        tripSlug={trip.slug}
                                        onRestore={restore}
                                        restoringId={restoringId}
                                    />
                                </Box>
                            </Collapse>
                        </Box>
                    )
                })}
            </Box>

            {restoreDialog}
        </Box>
    )
}

