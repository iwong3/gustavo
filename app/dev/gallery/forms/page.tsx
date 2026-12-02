'use client'

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { Box, Typography } from '@mui/material'
import { IconArrowLeft } from '@tabler/icons-react'

import DeleteExpenseDialog from 'components/delete-expense-dialog'
import DeleteTripDialog from 'components/delete-trip-dialog'
import ExpenseForm from 'components/expense-form'
import ExerciseForm from 'components/health/exercise-form'
import RoutineForm from 'components/health/routine-form'
import SupplementForm from 'components/health/supplement-form'
import SupplementGroupForm from 'components/health/supplement-group-form'
import SupplementLogForm from 'components/health/supplement-log-form'
import WeightForm from 'components/health/weight-form'
import WorkoutForm from 'components/health/workout-form'
import TripForm from 'components/trip-form'
import { CategoryForm } from 'components/settings/category-form'
import { IconForm } from 'components/settings/icon-form'
import { TripDataProvider } from 'providers/trip-data-provider'
import { colors, hardShadow } from '@/lib/colors'
import { GusMenuButton } from '../gallery-ui'
import { queryKeys } from '@/lib/query-keys'
import { categoriesWithMeta, customRestExpense, customSplitExpense, expenses, GALLERY_TODAY, ivan, makeExpense, trip } from '../fixtures'

/** An ATM withdrawal: ¥15,000 charged incl. a ¥220 refunded fee. Category id
 *  is a string — runtime truth for BIGINT ids (matches categoriesWithMeta). */
const atmExchange = makeExpense({
    name: '7-Eleven ATM',
    categoryId: '7' as unknown as number,
    categoryName: 'Currency Exchange',
    categorySlug: 'currency_exchange',
    currency: 'JPY',
    costOriginal: 100,
    costConvertedUsd: null as unknown as number,
    localCurrencyReceived: 15000,
    exchangeFeeLocal: 220,
    splitBetween: [ivan],
    isEveryone: false,
})
import {
    exercises,
    muscleGroups,
    presets,
    supplementLogs,
    supplementPresets,
    supplements,
    weightLog,
    workout,
} from '../health-fixtures'

const noop = () => {}

// Height of the fixed switcher header the page body clears.
const HEADER_HEIGHT = 56

/** Chips grouped by app area; `page` forms render inline as page bodies (the
 *  way the app shows them), `dialog` ones open a MUI Dialog over the page. */
const GROUPS = [
    {
        title: 'Trips',
        forms: [
            { key: 'expense-add', label: 'Expense · add', kind: 'page' },
            { key: 'expense-edit', label: 'Expense · edit', kind: 'page' },
            { key: 'expense-custom', label: 'Expense · custom split', kind: 'page' },
            { key: 'expense-custom-all', label: 'Expense · custom, leftover to all', kind: 'page' },
            { key: 'expense-exchange', label: 'Exchange · edit (ATM fee)', kind: 'page' },
            { key: 'trip-create', label: 'Trip · create', kind: 'page' },
            { key: 'trip-edit', label: 'Trip · edit', kind: 'page' },
            { key: 'delete-expense', label: 'Delete expense', kind: 'dialog' },
            { key: 'delete-trip', label: 'Delete trip', kind: 'dialog' },
        ],
    },
    {
        title: 'Health',
        forms: [
            { key: 'workout-log', label: 'Workout · log', kind: 'page' },
            { key: 'workout-edit', label: 'Workout · edit', kind: 'page' },
            { key: 'workout-dup', label: 'Workout · duplicate', kind: 'page' },
            { key: 'routine-new', label: 'Routine · new', kind: 'page' },
            { key: 'routine-edit', label: 'Routine · edit', kind: 'page' },
            { key: 'weight-log', label: 'Weight · log', kind: 'page' },
            { key: 'weight-edit', label: 'Weight · edit', kind: 'page' },
            { key: 'exercise-new', label: 'Exercise · new', kind: 'page' },
            { key: 'exercise-edit', label: 'Exercise · edit', kind: 'page' },
            { key: 'supp-log', label: 'Supplements · log', kind: 'page' },
            { key: 'supp-log-edit', label: 'Supplements · edit day', kind: 'page' },
            { key: 'supp-new', label: 'Supplement · new', kind: 'page' },
            { key: 'supp-edit', label: 'Supplement · edit', kind: 'page' },
            { key: 'supp-group-new', label: 'Supp. group · new', kind: 'page' },
            { key: 'supp-group-edit', label: 'Supp. group · edit', kind: 'page' },
        ],
    },
    {
        title: 'Settings',
        forms: [
            { key: 'your-icon', label: 'Your icon', kind: 'page' },
            { key: 'category-new', label: 'Category · new', kind: 'page' },
            { key: 'category-edit', label: 'Category · edit', kind: 'page' },
        ],
    },
] as const

type FormKey = (typeof GROUPS)[number]['forms'][number]['key']

type FormEntry = { key: FormKey; label: string; kind: 'page' | 'dialog' }
const ALL_FORMS: readonly FormEntry[] = GROUPS.flatMap(
    (g) => g.forms as readonly FormEntry[]
)
const isPageForm = (key: FormKey | null) =>
    ALL_FORMS.find((f) => f.key === key)?.kind === 'page'

export default function FormsGallery() {
    const [selected, setSelected] = useState<FormKey | null>(null)
    // The expense form fetches categories (auth-gated API); seed them so the
    // exchange specimen can resolve its category offline
    const qc = useQueryClient()
    if (!qc.getQueryData(queryKeys.expenseCategories.list())) {
        qc.setQueryData(queryKeys.expenseCategories.list(), categoriesWithMeta)
    }

    const close = () => setSelected(null)

    const pageForm = (() => {
        switch (selected) {
            case 'expense-add':
            case 'expense-edit':
                return (
                    <TripDataProvider trip={trip} expenses={expenses}>
                        <ExpenseForm
                            key={selected}
                            mode={selected === 'expense-add' ? 'add' : 'edit'}
                            expense={
                                selected === 'expense-edit'
                                    ? expenses[0]
                                    : undefined
                            }
                            onCancel={close}
                            onSuccess={close}
                        />
                    </TripDataProvider>
                )
            case 'expense-custom':
            case 'expense-custom-all': {
                const custom = selected === 'expense-custom' ? customRestExpense : customSplitExpense
                return (
                    <TripDataProvider trip={trip} expenses={[...expenses, custom]}>
                        <ExpenseForm
                            key={selected}
                            mode="edit"
                            expense={custom}
                            onCancel={close}
                            onSuccess={close}
                        />
                    </TripDataProvider>
                )
            }
            case 'expense-exchange':
                return (
                    <TripDataProvider trip={trip} expenses={[...expenses, atmExchange]}>
                        <ExpenseForm
                            key={selected}
                            mode="edit"
                            expense={atmExchange}
                            onCancel={close}
                            onSuccess={close}
                        />
                    </TripDataProvider>
                )
            case 'trip-create':
            case 'trip-edit':
                return (
                    <TripForm
                        key={selected}
                        mode={selected === 'trip-create' ? 'create' : 'edit'}
                        trip={selected === 'trip-edit' ? trip : undefined}
                        onCancel={close}
                        onSuccess={close}
                    />
                )
            case 'workout-log':
            case 'workout-edit':
            case 'workout-dup':
                return (
                    <WorkoutForm
                        key={selected}
                        mode={
                            selected === 'workout-log'
                                ? 'add'
                                : selected === 'workout-edit'
                                  ? 'edit'
                                  : 'duplicate'
                        }
                        workout={selected === 'workout-log' ? undefined : workout}
                        muscleGroups={muscleGroups}
                        exercises={exercises}
                        presets={presets}
                        onCancel={close}
                        onSuccess={close}
                    />
                )
            case 'routine-new':
            case 'routine-edit':
                return (
                    <RoutineForm
                        key={selected}
                        mode={selected === 'routine-new' ? 'add' : 'edit'}
                        preset={selected === 'routine-edit' ? presets[0] : undefined}
                        muscleGroups={muscleGroups}
                        exercises={exercises}
                        onCancel={close}
                        onSuccess={close}
                    />
                )
            case 'exercise-new':
            case 'exercise-edit':
                return (
                    <ExerciseForm
                        key={selected}
                        mode={selected === 'exercise-new' ? 'add' : 'edit'}
                        exercise={selected === 'exercise-edit' ? exercises[0] : undefined}
                        muscleGroups={muscleGroups}
                        onCancel={close}
                        onSuccess={close}
                    />
                )
            case 'supp-log':
            case 'supp-log-edit':
                return (
                    <SupplementLogForm
                        key={selected}
                        mode={selected === 'supp-log' ? 'add' : 'edit'}
                        initialDate={
                            selected === 'supp-log-edit' ? GALLERY_TODAY : undefined
                        }
                        supplements={supplements}
                        allLogs={supplementLogs}
                        events={[]}
                        onCancel={close}
                        onSuccess={close}
                        onAddSupplements={noop}
                    />
                )
            case 'supp-new':
            case 'supp-edit':
                return (
                    <SupplementForm
                        key={selected}
                        mode={selected === 'supp-new' ? 'add' : 'edit'}
                        supplement={selected === 'supp-edit' ? supplements[0] : undefined}
                        onCancel={close}
                        onSuccess={close}
                    />
                )
            case 'supp-group-new':
            case 'supp-group-edit':
                return (
                    <SupplementGroupForm
                        key={selected}
                        mode={selected === 'supp-group-new' ? 'add' : 'edit'}
                        preset={
                            selected === 'supp-group-edit' ? supplementPresets[0] : undefined
                        }
                        supplements={supplements}
                        onCancel={close}
                        onSuccess={close}
                    />
                )
            case 'weight-log':
            case 'weight-edit':
                return (
                    <WeightForm
                        key={selected}
                        mode={selected === 'weight-log' ? 'add' : 'edit'}
                        log={selected === 'weight-edit' ? weightLog : undefined}
                        onCancel={close}
                        onSuccess={close}
                    />
                )
            case 'your-icon':
                return (
                    <IconForm
                        name="Ivan Wong"
                        initials="IW"
                        iconColor="#fbbc04"
                        onCancel={close}
                        onSave={async () => close()}
                    />
                )
            case 'category-new':
            case 'category-edit':
                return (
                    <CategoryForm
                        key={selected}
                        category={selected === 'category-edit' ? categoriesWithMeta[3] : undefined}
                        categories={categoriesWithMeta}
                        onCancel={close}
                        onSuccess={close}
                        onDeleted={close}
                    />
                )
            default:
                return null
        }
    })()

    return (
        <Box sx={{ minHeight: '100vh', backgroundColor: colors.secondaryYellow }}>
            {/* Fixed header with the form switcher. Above MUI Dialog (1300)
                so the chips stay tappable while a dialog is open. */}
            <Box
                sx={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: HEADER_HEIGHT,
                    zIndex: 1400,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                    px: 1.5,
                    backgroundColor: colors.primaryYellow,
                    borderBottom: `2px solid ${colors.primaryBlack}`,
                }}>
                <GusMenuButton />
                <Link href="/dev/gallery" style={{ display: 'flex', color: colors.primaryBlack }}>
                    <IconArrowLeft size={20} />
                </Link>
                <Typography sx={{ fontSize: 15, fontWeight: 700, flexShrink: 0 }}>
                    Forms
                </Typography>
                {/* Chips — single row, horizontal scroll, grouped by area */}
                <Box
                    sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1,
                        overflowX: 'auto',
                        flex: 1,
                        py: 1,
                        // room for the hard shadow so it isn't clipped
                        pr: 0.5,
                        scrollbarWidth: 'none',
                        '&::-webkit-scrollbar': { display: 'none' },
                    }}>
                    {GROUPS.map((group, gi) => (
                        <Box
                            key={group.title}
                            sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 1,
                                flexShrink: 0,
                                ...(gi > 0 && {
                                    pl: 1,
                                    borderLeft: `1px solid ${colors.primaryBlack}40`,
                                }),
                            }}>
                            <Typography
                                sx={{
                                    fontSize: 10,
                                    fontWeight: 700,
                                    textTransform: 'uppercase',
                                    letterSpacing: 0.5,
                                    color: colors.primaryBrown,
                                    userSelect: 'none',
                                }}>
                                {group.title}
                            </Typography>
                            {group.forms.map((f) => {
                                const active = selected === f.key
                                return (
                                    <Box
                                        key={f.key}
                                        onClick={() => setSelected(active ? null : f.key)}
                                        sx={{
                                            px: 1.25,
                                            py: 0.5,
                                            fontSize: 12,
                                            fontWeight: 700,
                                            whiteSpace: 'nowrap',
                                            flexShrink: 0,
                                            borderRadius: '4px',
                                            cursor: 'pointer',
                                            userSelect: 'none',
                                            backgroundColor: active ? colors.primaryBlack : colors.primaryWhite,
                                            color: active ? colors.primaryWhite : colors.primaryBlack,
                                            ...hardShadow,
                                            '&:active': { boxShadow: 'none', transform: 'translate(2px, 2px)' },
                                            transition: 'transform 0.1s, box-shadow 0.1s',
                                        }}>
                                        {f.label}
                                    </Box>
                                )
                            })}
                        </Box>
                    ))}
                </Box>
            </Box>

            {/* Page body — description when nothing (or a dialog) is open;
                page forms render inline as page bodies, like in the app */}
            {!isPageForm(selected) && (
                <Box sx={{ pt: `${HEADER_HEIGHT + 16}px`, px: 2, pb: 4 }}>
                    <Typography sx={{ fontSize: 12, color: 'text.secondary', maxWidth: 480 }}>
                        Tap a chip to open that form — the header stays on top, so you can flip
                        directly between forms to compare. Trip forms load dropdown data
                        (categories, users) from the local API — needs a signed-in browser.
                        Health forms run entirely on fixtures. Submitting writes to your local
                        dev DB; the delete buttons are no-ops.
                    </Typography>
                </Box>
            )}

            {pageForm && (
                <Box
                    sx={{
                        pt: `${HEADER_HEIGHT}px`,
                        // Clear the form's fixed PageActionBar (portaled to
                        // body) so the last fields are scrollable. The real app
                        // reserves this via #main-scroll's bottom inset.
                        pb: '140px',
                        display: 'flex',
                        justifyContent: 'center',
                    }}>
                    <Box sx={{ width: '100%', maxWidth: 450 }}>{pageForm}</Box>
                </Box>
            )}

            <DeleteExpenseDialog
                open={selected === 'delete-expense'}
                expense={expenses[0]}
                onClose={close}
                onConfirm={noop}
            />
            <DeleteTripDialog
                open={selected === 'delete-trip'}
                trip={trip}
                onClose={close}
                onConfirm={noop}
            />
        </Box>
    )
}
