'use client'

/** The logos on Watch: IMDb, Rotten Tomatoes' tomato, streaming services. */
import { Box } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { colors, pressIconSx, watchColors } from '@/lib/colors'
import { queryKeys, staleTimes } from '@/lib/query-keys'
import { serviceLink } from '@/lib/watch/services'
import type { MediaTitle } from '@/lib/watch/types'
import { fetchProviderLogos } from 'utils/api'
import { openApp } from 'utils/open-app'

/** Letters from Simple Icons (CC0), on IMDb's yellow. */
export function ImdbLogo({ height = 15 }: { height?: number }) {
    return (
        <svg role="img" aria-label="IMDb" width={height * 2} height={height} viewBox="1 6.4 22 11" style={{ display: 'block', flexShrink: 0 }}>
            <rect x="1" y="6.4" width="22" height="11" rx="1.6" fill={watchColors.imdb} />
            <path fill={colors.primaryBlack} d="M4.7954 8.2603v7.3636H2.8899V8.2603h1.9055zm6.5367 0v7.3636H9.6707v-4.9704l-.6711 4.9704H7.813l-.6986-4.8618-.0066 4.8618h-1.668V8.2603h2.468c.0748.4476.1492.9694.2307 1.5734l.2712 1.8713.4407-3.4447h2.4817zm2.9772 1.3289c.0742.0404.122.108.1417.2034.0279.0953.0345.3118.0345.6442v2.8548c0 .4881-.0345.7867-.0955.8954-.0609.1152-.2304.1695-.5018.1695V9.5211c.204 0 .3457.0205.4211.0681zm-.0211 6.0347c.4543 0 .8006-.0265 1.0245-.0742.2304-.0477.4204-.1357.5694-.2648.1556-.1218.2642-.298.3251-.5219.0611-.2238.1021-.6648.1021-1.3224v-2.5832c0-.6986-.0271-1.1668-.0742-1.4039-.041-.237-.1431-.4543-.3126-.6437-.1695-.1973-.4198-.3324-.7456-.421-.3191-.0808-.8542-.1285-1.7694-.1285h-1.4244v7.3636h2.3051zm5.14-1.7827c0 .3523-.0199.5762-.0544.6708-.033.0947-.1894.1424-.3046.1424-.1086 0-.19-.0477-.2238-.1351-.041-.0887-.0609-.2986-.0609-.6238v-1.9469c0-.3324.0199-.5423.0543-.6237.0338-.0808.1086-.122.2171-.122.1153 0 .2709.0412.3114.1425.041.0947.0609.2986.0609.6032v1.8926zm-2.4747-5.5809v7.3636h1.7157l.1152-.4675c.1556.1894.3251.3324.5152.4271.1828.0881.4608.1357.678.1357.3047 0 .5629-.0748.7802-.237.2165-.1562.3589-.3462.4198-.5628.0543-.2173.0887-.543.0887-.9841v-2.0675c0-.4409-.0139-.7324-.0344-.8681-.0199-.1357-.0742-.2781-.1695-.4204-.1021-.1425-.2437-.251-.4272-.3325-.1834-.0742-.3999-.1152-.6576-.1152-.2172 0-.4952.0477-.6846.1285-.1835.0887-.353.2238-.5086.4007V8.2603h-1.8309z" />
        </svg>
    )
}

const FRESH_FROM = 60

/** Red tomato from 60% up, green splat below, as on Rotten Tomatoes. */
export function TomatoIcon({ score, size = 17 }: { score: number; size?: number }) {
    const fresh = score >= FRESH_FROM
    const line = { stroke: colors.primaryBlack, strokeWidth: 1.4, strokeLinejoin: 'round', strokeLinecap: 'round' } as const
    return (
        <svg role="img" aria-label={`Rotten Tomatoes, ${fresh ? 'fresh' : 'rotten'}`} width={size} height={size} viewBox="0 0 24 24" style={{ display: 'block', flexShrink: 0 }}>
            {fresh ? (
                <>
                    <path {...line} fill={watchColors.tomato} d="M12 6.5c5.8-1.6 10 1.6 10 7.2 0 5.200-4.200 8.800-10 8.800S2 18.900 2 13.700c0-5.600 4.200-8.800 10-7.200z" />
                    <path {...line} fill={watchColors.leaf} d="M12 7.200 10.700 1.800l2.500-.6.500 3.600 4.400-1.400-1.900 3.300 2.600 1.900-4.400.1L12 11.300 9.600 8.700l-4.400-.1 2.600-1.900-1.900-3.300 4.700 1.700z" />
                </>
            ) : (
                <path {...line} fill={watchColors.splat} d="M12 2l2.200 4.600 4.700-2.300-1 4.900 4.600 1.300-3.700 3.100 2.700 4.300-5-.2-.6 4.700-3.900-3.200-3.900 3.200-.6-4.700-5 .2 2.700-4.300L1.500 10.500l4.600-1.300-1-4.900 4.700 2.300z" />
            )}
        </svg>
    )
}

/** Which logo each service has. Kept on the device; they hardly change. */
function useProviderLogos() {
    return useQuery({ queryKey: queryKeys.watch.providers, queryFn: fetchProviderLogos, staleTime: staleTimes.day }).data
}

/** A streaming service's logo; its name until there's one to show. */
export function ProviderLogo({ name, size = 20, onCover = false, besideName = false }: {
    name: string
    size?: number
    /** Its name needs a label behind it to be read. */
    onCover?: boolean
    /** Its name is written next to it: a gap until there's a logo. */
    besideName?: boolean
}) {
    const path = useProviderLogos()?.[name]
    const [failed, setFailed] = useState(false)
    if (!path || failed) {
        if (besideName) return <Box component="span" sx={{ width: size, height: size }} />
        const labelSx = { display: 'block', padding: '0 5px', fontSize: 10, lineHeight: '16px', borderRadius: '2px', color: colors.primaryWhite, backgroundColor: 'rgb(9 4 1 / 0.78)' }
        return <Box component="span" sx={{ fontSize: 12, color: `var(--watch-soft, ${colors.primaryBrown})`, whiteSpace: 'nowrap', ...(onCover && labelSx) }}>{name}</Box>
    }
    return (
        <img
            src={`https://image.tmdb.org/t/p/w92${path}`}
            alt={besideName ? '' : name}
            width={size}
            height={size}
            loading="lazy"
            decoding="async"
            onError={() => setFailed(true)}
            style={{ display: 'block', flexShrink: 0, borderRadius: size > 24 ? 6 : 4 }}
        />
    )
}

/** The logo, opening the title on that service, or just the service. */
export function ProviderLink({ name, title, size }: { name: string; title: MediaTitle; size: number }) {
    const link = serviceLink(name, title.servicePaths)
    const logo = <ProviderLogo name={name} size={size} />
    if (!link) return logo
    const { service, web, app } = link
    return (
        <Box
            component="a"
            href={web}
            target="_blank"
            rel="noopener"
            aria-label={`Open ${service}`}
            onClick={(e) => {
                // Computers have no app to open
                if (!app || !window.matchMedia('(pointer: coarse)').matches) return
                e.preventDefault()
                openApp(app, web)
            }}
            // A bigger tap area that takes no more room
            sx={{ ...pressIconSx, display: 'block', padding: '7px 3.5px', margin: '-7px -3.5px', color: 'inherit', textDecoration: 'none' }}>
            {logo}
        </Box>
    )
}
