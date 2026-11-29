'use client'

import { Autocomplete, TextField } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import type { Ref } from 'react'

import { queryKeys, staleTimes } from '@/lib/query-keys'
import {
    dropdownMenuItemSx,
    dropdownPaperSx,
    dropdownPopperProps,
    errorFieldSx,
    fieldSx,
} from '@/lib/form-styles'
import { TAX_REFUND_COMPANY_MAX } from '@/lib/tax-refund'
import { fetchTaxRefundCompanies } from 'utils/api'

/**
 * Tax-free company picker: the names already used on any trip, or type a new
 * one. The typed text IS the value (freeSolo) — no "add" step. The server snaps
 * a differently-cased match onto the existing spelling.
 */
export function TaxRefundCompanyField({
    value,
    onChange,
    inputRef,
    error = false,
}: {
    value: string
    onChange: (company: string) => void
    inputRef?: Ref<HTMLInputElement>
    error?: boolean
}) {
    const { data: companies = [] } = useQuery({
        queryKey: queryKeys.taxRefundCompanies.list(),
        queryFn: fetchTaxRefundCompanies,
        staleTime: staleTimes.medium,
    })

    return (
        <Autocomplete
            freeSolo
            options={companies}
            inputValue={value}
            onInputChange={(_, v) => onChange(v.slice(0, TAX_REFUND_COMPANY_MAX))}
            // Keep the list open on focus even when it's short — picking beats typing
            openOnFocus
            size="small"
            slotProps={{
                popper: dropdownPopperProps,
                listbox: {
                    sx: {
                        'maxHeight': 220,
                        '& .MuiAutocomplete-option': dropdownMenuItemSx,
                    },
                },
                paper: { sx: dropdownPaperSx },
            }}
            renderInput={(params) => (
                <TextField
                    {...params}
                    inputRef={inputRef}
                    placeholder="None"
                    slotProps={{
                        htmlInput: {
                            ...params.inputProps,
                            autoCapitalize: 'words',
                        },
                    }}
                    sx={error ? errorFieldSx : fieldSx}
                />
            )}
        />
    )
}
