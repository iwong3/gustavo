'use client'

import { useState } from 'react'
import { MutationCache, QueryClient } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { del, get, set } from 'idb-keyval'

import { showToast } from 'components/toast-store'
import { PERSIST_KEY } from 'utils/query-persist'

// Bump when cached data shapes change (API responses / types) so old persisted
// caches are discarded on the next load instead of rehydrating a wrong shape.
const PERSIST_BUSTER = 'gustavo-cache-v3'

// How long a persisted cache may be restored on a cold open. Older than this and
// the whole blob is discarded, so a stale launch never shows day-old data —
// fresh data revalidates in the background regardless.
const PERSIST_MAX_AGE = 1000 * 60 * 60 * 24 // 24h

// IndexedDB-backed persister (via idb-keyval). Async so writes stay off the main
// thread, and far more headroom than localStorage's ~5MB cap — the trips list
// caches lean expense data for every trip, so the blob can get chunky.
function createIDBPersister() {
    return createAsyncStoragePersister({
        key: PERSIST_KEY,
        throttleTime: 1000,
        storage: {
            getItem: (key) => get<string>(key).then((v) => v ?? null),
            setItem: (key, value) => set(key, value),
            removeItem: (key) => del(key),
        },
    })
}

export function QueryProvider({ children }: { children: React.ReactNode }) {
    const [client] = useState(
        () =>
            new QueryClient({
                // Opt-in error toast: a mutation with meta.errorToast shows
                // that message when it fails (e.g. swipe deletes, which have
                // no dialog to put an inline error in)
                mutationCache: new MutationCache({
                    onError: (_error, _vars, _ctx, mutation) => {
                        const message = mutation.meta?.errorToast
                        if (typeof message === 'string') showToast(message)
                    },
                }),
                defaultOptions: {
                    queries: {
                        // Fresh for 1 min: while fresh, cached data is served
                        // instantly with no refetch. After that a revisit still
                        // renders instantly from cache and revalidates in the
                        // background (refetchOnWindowFocus catches shared edits).
                        staleTime: 60_000,
                        // Retain unused data in memory for the full persistence
                        // window so the dehydrated blob stays complete (a shorter
                        // gcTime would prune queries out of the persisted cache).
                        gcTime: PERSIST_MAX_AGE,
                        refetchOnWindowFocus: true,
                        refetchOnReconnect: true,
                        retry: 1,
                    },
                    mutations: {
                        retry: 0,
                    },
                },
            })
    )
    const [persister] = useState(() => createIDBPersister())

    return (
        <PersistQueryClientProvider
            client={client}
            persistOptions={{
                persister,
                maxAge: PERSIST_MAX_AGE,
                buster: PERSIST_BUSTER,
                dehydrateOptions: {
                    shouldDehydrateQuery: (query) => {
                        // Only persist settled, successful queries...
                        if (query.state.status !== 'success') return false
                        // ...and skip volatile, session-scoped lookups that
                        // shouldn't survive a restart (Google Places, TMDB search).
                        const root = query.queryKey[0]
                        return root !== 'places' && root !== 'watch-lookup'
                    },
                },
            }}>
            {children}
        </PersistQueryClientProvider>
    )
}
