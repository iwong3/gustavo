'use client'

import { Box } from '@mui/material'
import { type ComponentProps, useMemo, useState } from 'react'

import { withAgain, yourEntries } from '@/lib/watch/data'

import { withStatus } from '@/lib/watch/progress'
import { titleSlug } from '@/lib/watch/state'
import type { WatchEntry, WatchItem, WatchRating, WatchState } from '@/lib/watch/types'
import { ClientOnly } from 'components/client-only'
import { TitleDetailSkeleton, WatchListSkeleton, WatchListsSkeleton } from 'components/skeleton/watch-skeletons'
import { ListCard } from 'components/watch/list-card'
import { HeaderSlotProvider, HeaderSlotTarget } from 'components/header-slot'
import { HeaderTitle } from 'components/header-title'
import { roomBackground } from 'components/watch/room'
import { GusMedallion } from 'components/watch/sign-top'
import { signTitle } from 'components/watch/sign-title'
import { WatchSideRail } from 'components/watch/watch-side-rail'
import { RatePromptBar } from 'components/watch/rate-prompt'
import { SearchResults } from 'components/watch/search-results'
import { TitleDetail } from 'components/watch/title-detail'
import { ToWatchSide } from 'components/watch/to-watch-side'
import { WatchSearchField } from 'components/watch/watch-search'
import { useWatchViewStore } from 'components/watch/watch-view-store'
import { ToWatchRefinePanel, WatchedRefinePanel, WatchRefineButton } from 'components/watch/watch-refine'
import { WatchedSide } from 'components/watch/watched-side'

import { GalleryPage, Specimen, SpecimenGroup } from '../gallery-ui'
import { andor, horrorStory, ivan, jenny, lee, parasite, sam, searchResults, watchItems, watchLists } from '../watch-fixtures'

const Page = ({ children }: { children: React.ReactNode }) => (
    <Box sx={{ background: roomBackground(56), padding: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {children}
    </Box>
)

/** The app header as Watch pages have it. */
function Header({ title, color, rail }: { title: string; color?: string; rail?: boolean }) {
    return (
        <HeaderSlotProvider>
            <Box sx={{ height: 56, paddingX: 2, display: 'flex', alignItems: 'center', gap: '10px', background: roomBackground() }}>
                <GusMedallion size={36} />
                <HeaderSlotTarget />
                <HeaderTitle title={title} look={signTitle(color)} onTitleClick={rail ? () => {} : undefined} />
                {rail && <WatchSideRail />}
            </Box>
        </HeaderSlotProvider>
    )
}

/** The field's button swaps the list for the filter/sort menu. */
function WatchedPage({ items }: { items: WatchItem[] }) {
    const refining = useWatchViewStore((s) => s.refining)
    return (
        <Page>
            <WatchSearchField canAdd several choose beside={<WatchRefineButton side="watched" shown />} />
            {refining ? <WatchedRefinePanel items={items} /> : <WatchedSide items={items} people={null} />}
        </Page>
    )
}

function ToWatchPage({ items, onUpdate }: { items: WatchItem[]; onUpdate: (item: WatchItem, state: WatchState) => void }) {
    const refining = useWatchViewStore((s) => s.refining)
    return (
        <Page>
            <WatchSearchField canAdd several beside={<WatchRefineButton side="to_watch" shown />} />
            {refining ? <ToWatchRefinePanel items={items} /> : <ToWatchSide items={items} onUpdate={onUpdate} />}
        </Page>
    )
}

/** Taps change this copy of the fixtures only. */
function Lists() {
    const [items, setItems] = useState(watchItems)
    const onUpdate = (item: WatchItem, state: WatchState) =>
        setItems((list) => list.map((i) => (i.id === item.id ? { ...i, ...state } : i)))
    return (
        <>
            <Specimen label="To watch">
                <ToWatchPage items={items} onUpdate={onUpdate} />
            </Specimen>
            <Specimen label="Watched">
                <WatchedPage items={items} />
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

type DetailProps = { start: WatchItem; saved?: boolean; shared?: boolean; crowd?: boolean; canEdit?: boolean; lists?: boolean }

function Detail({ start, saved = true, shared = false, crowd = false, canEdit = true, lists = false }: DetailProps) {
    const [item, setItem] = useState(
        crowd ? { ...start, ratings: ['2', '3', '4'].map((userId, i) => ({ userId, rating: (['up', 'down', 'two_up'] as const)[i] })) }
        : shared ? { ...start, ratings: [{ userId: '2', rating: 'up' as const }] } : start
    )
    const [entries, setEntries] = useState<WatchEntry[]>([{ ...start, listId: '1' }])
    const [isSaved, setSaved] = useState(saved)
    return (
        <Box sx={{ background: roomBackground(56) }}>
            <TitleDetail
                item={item}
                saved={isSaved}
                me={ivan}
                people={crowd ? [jenny, sam, lee] : shared ? [jenny] : []}
                canEdit={canEdit}
                isMember={canEdit}
                addTo={lists ? [watchLists[0], watchLists[4]] : []}
                entries={entries}
                onList="Watchlist"
                onUnwatch={() => setItem((i) => ({ ...i, ...withStatus(i, 'to_watch', null) }))}
                onAgain={(on) => setItem((i) => ({ ...i, ...withAgain(i, on) }))}
                onRemove={(l) => {
                    if (!l || l.id === '1') setSaved(false)
                    setEntries((e) => e.filter((x) => x.listId !== (l?.id ?? '1')))
                }}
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

function toggleList(yours: Map<string, WatchEntry[]>, slug: string, listId: string, on: boolean) {
    const others = (yours.get(slug) ?? []).filter((e) => e.listId !== listId)
    const here = yours.get(slug)?.find((e) => e.listId === listId)
    // Seen: only its place on the watchlist changes
    if (here?.status === 'watched' && (on || here.againAt)) return new Map(yours).set(slug, [...others, { ...here, ...withAgain(here, on) }])
    const added: WatchEntry = { id: `${listId}:${slug}`, slug, listId, createdAt: '', status: 'to_watch', watchedOn: null, progress: null }
    return new Map(yours).set(slug, on ? [...others, added] : others)
}

function LogResults({ yours, ...search }: Omit<ComponentProps<typeof SearchResults>, 'log' | 'onAdd'>) {
    const [mine, setMine] = useState(yours)
    const [ratings, setRatings] = useState(new Map<string, WatchRating | null>())
    const put = (slug: string, entries: WatchEntry[]) => setMine((m) => new Map(m).set(slug, entries))
    return (
        <Page>
            <SearchResults
                {...search}
                yours={mine}
                onList={(t, list, on) => setMine((m) => toggleList(m, titleSlug(t), list.id, on))}
                log={{
                    ratings,
                    onRate: (t, rating) => setRatings((r) => new Map(r).set(titleSlug(t), rating)),
                    onTakeBack: (t, before) => put(titleSlug(t), before),
                    onWatched: (t, watchedOn) => {
                        const slug = titleSlug(t)
                        const others = (mine.get(slug) ?? []).filter((e) => e.listId !== search.listId)
                        put(slug, [...others, { id: slug, slug, listId: search.listId, createdAt: '', status: 'watched', watchedOn, progress: null }])
                    },
                }}
            />
        </Page>
    )
}

function AddResults({ yours, ...search }: Omit<ComponentProps<typeof SearchResults>, 'log' | 'onList'>) {
    const [mine, setMine] = useState(yours)
    return (
        <Page>
            <SearchResults
                {...search}
                yours={mine}
                onList={(t, list, on) => setMine((m) => toggleList(m, titleSlug(t), list.id, on))}
            />
        </Page>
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
                <SpecimenGroup title="Header">
                    <Specimen label="A list — tap the switch"><Header title="Watchlist" rail /></Specimen>
                    <Specimen label="Long name, in the list's color"><Header title="Horror nights with Jenny" color="#a9d8f2" rail /></Specimen>
                    <Specimen label="Lists page"><Header title="Lists" /></Specimen>
                </SpecimenGroup>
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
                    <Specimen label="Shared list, four ratings"><Detail start={parasite} crowd /></Specimen>
                    <Specimen label="Shared list, not rated yet"><Detail start={{ ...parasite, rating: null }} shared /></Specimen>
                    <Specimen label="Jenny's list, just looking"><Detail start={{ ...andor, rating: null }} shared canEdit={false} lists /></Specimen>
                    <Specimen label="Movie, to watch"><Detail start={{ ...parasite, status: 'to_watch', watchedOn: null, rating: null }} /></Specimen>
                    <Specimen label="Show, partway, set aside"><Detail start={watchItems[2]} /></Specimen>
                    <Specimen label="Not saved, long name, little data">
                        <Detail start={watchItems[4]} saved={false} />
                    </Specimen>
                </SpecimenGroup>
                <SpecimenGroup title="Search and rating">
                    <Specimen label="Field — tap it for where to search">
                        <Page><WatchSearchField canAdd several /><WatchSearchField canAdd several choose /></Page>
                    </Specimen>
                    <Specimen label="Results from To watch — Add is one tap">
                        <Page><SearchResults {...search} onAdd={() => {}} /></Page>
                    </Specimen>
                    <Specimen label="Results from To watch, several lists — Add opens them">
                        <AddResults {...search} />
                    </Specimen>
                    <Specimen label="Results from Watched — Add opens rating and day">
                        <LogResults {...search} />
                    </Specimen>
                    <Specimen label="Rating bar">
                        <Page><RatePromptBar title="Past Lives" onRate={() => {}} onUndo={() => {}} /><RatePromptBar title="Severance" season={1} onRate={() => {}} onUndo={() => {}} /></Page>
                    </Specimen>
                </SpecimenGroup>
                <SpecimenGroup title="Skeletons">
                    <Specimen label="List"><Box sx={{ background: roomBackground(56) }}><WatchListSkeleton /></Box></Specimen>
                    <Specimen label="Lists"><Box sx={{ background: roomBackground(56) }}><WatchListsSkeleton /></Box></Specimen>
                    <Specimen label="Title"><Box sx={{ background: roomBackground(56) }}><TitleDetailSkeleton /></Box></Specimen>
                </SpecimenGroup>
            </ClientOnly>
        </GalleryPage>
    )
}
