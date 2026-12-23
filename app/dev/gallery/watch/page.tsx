'use client'

import { Box } from '@mui/material'
import { useMemo, useState } from 'react'

import { colors } from '@/lib/colors'
import { titleSlug } from '@/lib/watch/state'
import type { WatchItem, WatchRating, WatchState } from '@/lib/watch/types'
import { ClientOnly } from 'components/client-only'
import { TitleDetailSkeleton, WatchListSkeleton } from 'components/skeleton/watch-skeletons'
import { RatingPicker } from 'components/watch/rating-picker'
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

const me = { firstName: 'Ivan', initials: 'I', iconColor: '#f7cd83' }

function Ratings({ variant }: { variant: 'pill' | 'bare' }) {
    const [first, setFirst] = useState<WatchRating | null>('two_up')
    const [second, setSecond] = useState<WatchRating | null>('up')
    const [none, setNone] = useState<WatchRating | null>(null)
    return (
        <Page>
            <RatingPicker variant={variant} value={first} onChange={setFirst} />
            <RatingPicker variant={variant} value={second} onChange={setSecond} />
            <RatingPicker variant={variant} value={none} onChange={setNone} />
        </Page>
    )
}

function Detail({ start, saved = true, ratingVariant }: { start: WatchItem; saved?: boolean; ratingVariant?: 'pill' | 'bare' }) {
    const [item, setItem] = useState(start)
    const [isSaved, setSaved] = useState(saved)
    return (
        <Box sx={{ backgroundColor: colors.secondaryYellow }}>
            <TitleDetail
                item={item}
                saved={isSaved}
                me={me}
                ratingVariant={ratingVariant}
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
                <SpecimenGroup title="Rating: tap an icon to compare">
                    <Specimen label="A — one rounded box"><Detail start={parasite} ratingVariant="pill" /></Specimen>
                    <Specimen label="B — icons only"><Detail start={parasite} ratingVariant="bare" /></Specimen>
                    <Specimen label="A — each rating"><Ratings variant="pill" /></Specimen>
                    <Specimen label="B — each rating"><Ratings variant="bare" /></Specimen>
                </SpecimenGroup>
                <SpecimenGroup title="Lists">
                    <Lists />
                </SpecimenGroup>
                <SpecimenGroup title="Title pages">
                    <Specimen label="Show, mid-season"><Detail start={andor} /></Specimen>
                    <Specimen label="Movie, to watch"><Detail start={watchItems[2]} /></Specimen>
                    <Specimen label="Not saved, long name, little data">
                        <Detail start={watchItems[4]} saved={false} />
                    </Specimen>
                </SpecimenGroup>
                <SpecimenGroup title="Search and rating">
                    <Specimen label="Results from To watch — Add is one tap">
                        <Page><SearchResults results={searchResults} bySlug={bySlug} askWhen={false} onAdd={() => {}} /></Page>
                    </Specimen>
                    <Specimen label="Results from Watched — Add asks when">
                        <Page><SearchResults results={searchResults} bySlug={bySlug} askWhen onAdd={() => {}} /></Page>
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
