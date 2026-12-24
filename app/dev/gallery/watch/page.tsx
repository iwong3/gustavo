'use client'

import { Box } from '@mui/material'
import { useMemo, useState } from 'react'

import { yourEntries } from '@/lib/watch/data'

import { colors } from '@/lib/colors'
import type { WatchEntry, WatchItem, WatchRating, WatchState } from '@/lib/watch/types'
import { ClientOnly } from 'components/client-only'
import { TitleDetailSkeleton, WatchListSkeleton, WatchListsSkeleton } from 'components/skeleton/watch-skeletons'
import { ListCard } from 'components/watch/list-card'
import { RatingPicker } from 'components/watch/rating-picker'
import { RatePromptBar } from 'components/watch/rate-prompt'
import { SearchResults } from 'components/watch/search-results'
import { TitleDetail } from 'components/watch/title-detail'
import { ToWatchSide } from 'components/watch/to-watch-side'
import { WatchSearchField } from 'components/watch/watch-search'
import { WatchedSide } from 'components/watch/watched-side'

import { GalleryPage, Specimen, SpecimenGroup } from '../gallery-ui'
import { andor, horrorStory, ivan, jenny, parasite, searchResults, watchItems, watchLists } from '../watch-fixtures'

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
                <Page><WatchedSide items={items} people={null} /></Page>
            </Specimen>
            <Specimen label="Watched, shared — each person's rating">
                <Page>
                    <WatchedSide
                        people={[ivan, jenny]}
                        items={items.map((i, n) => (n % 2 ? i : { ...i, ratings: [...i.ratings, { userId: '2', rating: 'up' as const }] }))}
                    />
                </Page>
            </Specimen>
            <Specimen label="Just looking"><Page><ToWatchSide items={items} /></Page></Specimen>
            <Specimen label="Empty">
                <Page><ToWatchSide items={[]} onUpdate={onUpdate} /><WatchedSide items={[]} people={null} /></Page>
            </Specimen>
        </>
    )
}

function Ratings() {
    const [first, setFirst] = useState<WatchRating | null>('two_up')
    const [second, setSecond] = useState<WatchRating | null>('up')
    const [none, setNone] = useState<WatchRating | null>(null)
    return (
        <Page>
            <RatingPicker value={first} onChange={setFirst} />
            <RatingPicker value={second} onChange={setSecond} />
            <RatingPicker value={none} onChange={setNone} />
        </Page>
    )
}

type DetailProps = { start: WatchItem; saved?: boolean; shared?: boolean; canEdit?: boolean; lists?: boolean }

function Detail({ start, saved = true, shared = false, canEdit = true, lists = false }: DetailProps) {
    const [item, setItem] = useState(shared ? { ...start, ratings: [{ userId: '2', rating: 'up' as const }] } : start)
    const [entries, setEntries] = useState<WatchEntry[]>([{ ...start, listId: '1' }])
    const [isSaved, setSaved] = useState(saved)
    return (
        <Box sx={{ backgroundColor: colors.secondaryYellow }}>
            <TitleDetail
                item={item}
                saved={isSaved}
                me={ivan}
                people={shared ? [jenny] : []}
                canEdit={canEdit}
                isMember={canEdit}
                addTo={lists ? [watchLists[0], watchLists[4]] : []}
                entries={entries}
                onRate={(rating) => setItem((i) => ({ ...i, rating }))}
                onAddTo={(l) => setEntries((e) => [...e, { ...start, listId: l.id }])}
                onChange={(state) => {
                    setSaved(true)
                    setItem((i) => ({ ...i, ...state }))
                }}
            />
        </Box>
    )
}

export default function WatchGallery() {
    // Everything on the Watchlist; two more on the one shared with Jenny
    const yours = useMemo(
        () =>
            yourEntries({
                userId: '1', pinnedId: null, titles: {}, ratings: [], lists: watchLists,
                entries: [...watchItems, { ...watchItems[2], id: '99', listId: '5', slug: 'movie-693134' }, { ...parasite, id: '98', listId: '5', slug: 'movie-666277' }],
            }),
        []
    )
    const search = { results: searchResults, listId: '1', yours, lists: watchLists }
    return (
        <GalleryPage title="Watch">
            <ClientOnly>
                <SpecimenGroup title="Lists">
                    <Lists />
                </SpecimenGroup>
                <SpecimenGroup title="Lists page">
                    <Specimen label="Pinned, shared, long name + 4 people, looking only, shared Watchlist">
                        <Page>
                            {watchLists.map((l, i) => (
                                <ListCard key={l.id} list={l} items={i === 1 ? [] : watchItems.slice(i)} href="#" pinned={i === 0} onPin={() => {}} />
                            ))}
                        </Page>
                    </Specimen>
                </SpecimenGroup>
                <SpecimenGroup title="Title pages">
                    <Specimen label="Show, mid-season"><Detail start={andor} /></Specimen>
                    <Specimen label="Show, some seasons seen"><Detail start={horrorStory} /></Specimen>
                    <Specimen label="Movie, watched"><Detail start={parasite} /></Specimen>
                    <Specimen label="Shared list, two ratings, two lists"><Detail start={parasite} shared lists /></Specimen>
                    <Specimen label="Shared list, not rated yet"><Detail start={{ ...parasite, rating: null }} shared /></Specimen>
                    <Specimen label="Jenny's list, just looking"><Detail start={{ ...andor, rating: null }} shared canEdit={false} lists /></Specimen>
                    <Specimen label="Movie, to watch"><Detail start={watchItems[2]} /></Specimen>
                    <Specimen label="Not saved, long name, little data">
                        <Detail start={watchItems[4]} saved={false} />
                    </Specimen>
                </SpecimenGroup>
                <SpecimenGroup title="Search and rating">
                    <Specimen label="Field — tap it for where to search">
                        <Page><WatchSearchField canAdd several /></Page>
                    </Specimen>
                    <Specimen label="Results from To watch — Add is one tap">
                        <Page><SearchResults {...search} askWhen={false} onAdd={() => {}} /></Page>
                    </Specimen>
                    <Specimen label="Results from Watched — Add asks when">
                        <Page><SearchResults {...search} askWhen onAdd={() => {}} /></Page>
                    </Specimen>
                    <Specimen label="Rating — loved, liked, not rated"><Ratings /></Specimen>
                    <Specimen label="Rating bar">
                        <Page><RatePromptBar title="Past Lives" onRate={() => {}} onUndo={() => {}} /><RatePromptBar title="Severance" season={1} onRate={() => {}} onUndo={() => {}} /></Page>
                    </Specimen>
                </SpecimenGroup>
                <SpecimenGroup title="Skeletons">
                    <Specimen label="List"><WatchListSkeleton /></Specimen>
                    <Specimen label="Lists"><WatchListsSkeleton /></Specimen>
                    <Specimen label="Title"><TitleDetailSkeleton /></Specimen>
                </SpecimenGroup>
            </ClientOnly>
        </GalleryPage>
    )
}
