'use client'

import { Box } from '@mui/material'
import { useMemo, useState } from 'react'

import { colors } from '@/lib/colors'
import { titleSlug } from '@/lib/watch/state'
import type { WatchItem, WatchState } from '@/lib/watch/types'
import { ClientOnly } from 'components/client-only'
import { TitleDetailSkeleton, WatchListSkeleton } from 'components/skeleton/watch-skeletons'
import { RatePromptBar } from 'components/watch/rate-prompt'
import { SearchResults } from 'components/watch/search-results'
import { TitleDetail } from 'components/watch/title-detail'
import { ToWatchSide } from 'components/watch/to-watch-side'
import { WatchedSide } from 'components/watch/watched-side'

import { GalleryPage, Specimen, SpecimenGroup } from '../gallery-ui'
import { andor, parasite, searchResults, watchItems } from '../watch-fixtures'

const Page = ({ children }: { children: React.ReactNode }) => (
    <Box sx={{ backgroundColor: colors.secondaryYellow, padding: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {children}
    </Box>
)

/** Taps change this copy of the fixtures only. */
function Lists() {
    const [items, setItems] = useState(watchItems)
    const onUpdate = (item: WatchItem, state: WatchState) =>
        setItems((list) => list.map((i) => (i.id === item.id ? { ...i, ...state } : i)))
    return (
        <>
            <Specimen label="To watch">
                <Page><ToWatchSide items={items} onUpdate={onUpdate} defaultFiltersOpen /></Page>
            </Specimen>
            <Specimen label="Watched">
                <Page><WatchedSide items={items} /></Page>
            </Specimen>
            <Specimen label="Empty">
                <Page><ToWatchSide items={[]} onUpdate={onUpdate} /><WatchedSide items={[]} /></Page>
            </Specimen>
        </>
    )
}

function Detail({ start, saved = true }: { start: WatchItem; saved?: boolean }) {
    const [item, setItem] = useState(start)
    const [isSaved, setSaved] = useState(saved)
    return (
        <Box sx={{ backgroundColor: colors.secondaryYellow }}>
            <TitleDetail
                item={item}
                saved={isSaved}
                onChange={(state) => {
                    setSaved(true)
                    setItem((i) => ({ ...i, ...state }))
                }}
            />
        </Box>
    )
}

export default function WatchGallery() {
    const bySlug = useMemo(() => new Map(watchItems.map((i) => [titleSlug(i.title), i])), [])
    return (
        <GalleryPage title="Watch">
            <ClientOnly>
                <SpecimenGroup title="Lists">
                    <Lists />
                </SpecimenGroup>
                <SpecimenGroup title="Title pages">
                    <Specimen label="Show, mid-season"><Detail start={andor} /></Specimen>
                    <Specimen label="Movie, watched"><Detail start={parasite} /></Specimen>
                    <Specimen label="Not saved, long name, little data">
                        <Detail start={watchItems[4]} saved={false} />
                    </Specimen>
                </SpecimenGroup>
                <SpecimenGroup title="Search and rating">
                    <Specimen label="Results — Save, Saved, Watched">
                        <Page><SearchResults results={searchResults} bySlug={bySlug} onSave={() => {}} onRemove={() => {}} /></Page>
                    </Specimen>
                    <Specimen label="Rating bar">
                        <Page><RatePromptBar title="Past Lives" onRate={() => {}} onUndo={() => {}} /></Page>
                    </Specimen>
                </SpecimenGroup>
                <SpecimenGroup title="Skeletons">
                    <Specimen label="List"><WatchListSkeleton /></Specimen>
                    <Specimen label="Title"><TitleDetailSkeleton /></Specimen>
                </SpecimenGroup>
            </ClientOnly>
        </GalleryPage>
    )
}
