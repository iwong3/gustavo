import { execSync } from 'child_process'
import withPWA from 'next-pwa'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const isDev = process.env.NODE_ENV !== 'production'

const commitHash =
    process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ??
    (() => {
        try {
            return execSync('git rev-parse --short HEAD').toString().trim()
        } catch {
            return 'unknown'
        }
    })()

const buildTime = new Date().toISOString()

/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: false,
    devIndicators: false,
    // Don't bundle pg on the server — resolves at runtime like a normal Node
    // module. Silences the "Can't resolve 'pg-native'" warning on every compile.
    serverExternalPackages: ['pg'],
    experimental: {
        // Retain visited/prefetched route segments in the client router cache so
        // switching between a trip's tools (Expenses/Debts/Insights/...) is
        // instant instead of re-fetching the route's RSC on every tap. Default
        // `dynamic` is 0 (no reuse), which caused the ~0.5s switch lag. Safe here:
        // these pages get all their data from react-query, so the cached RSC
        // payloads carry only the data-free component shell — react-query still
        // governs data freshness.
        staleTimes: {
            dynamic: 300,
            static: 300,
        },
        optimizePackageImports: [
            '@mui/material',
            '@mui/icons-material',
            '@tabler/icons-react',
            '@phosphor-icons/react',
            '@visx/annotation',
            '@visx/axis',
            '@visx/brush',
            '@visx/curve',
            '@visx/group',
            '@visx/scale',
            '@visx/shape',
        ],
    },
    env: {
        NEXT_PUBLIC_COMMIT_HASH: commitHash,
        NEXT_PUBLIC_BUILD_TIME: buildTime,
    },
    eslint: {
        // Lint runs as a separate step (pnpm lint); not during build
        ignoreDuringBuilds: true,
    },
    // Ensure proper asset handling for production
    assetPrefix: process.env.NODE_ENV === 'production' ? '' : '',

    // Custom webpack config to resolve our folder structure
    webpack: (config, { isServer }) => {
        // Add aliases for clean imports
        config.resolve.alias = {
            ...config.resolve.alias,
            '@/backend': path.resolve(__dirname, 'backend'),
        }

        // Handle static assets
        config.module.rules.push({
            test: /\.(png|jpe?g|gif|svg)$/i,
            type: 'asset/resource',
            generator: {
                filename: 'static/images/[hash][ext][query]',
            },
        })

        // pg-cloudflare uses cloudflare:sockets which isn't available outside Cloudflare Workers.
        // This is only needed when pg is dynamically imported in auth.ts (signIn callback).
        // The middleware (Edge) bundle hits this path during static analysis — stub it out.
        if (!isServer || config.name === 'middleware') {
            config.resolve.fallback = {
                ...config.resolve.fallback,
                'pg-native': false,
            }
        }
        // Ignore cloudflare:sockets scheme that pg-cloudflare tries to import
        config.plugins.push({
            apply(compiler) {
                compiler.hooks.normalModuleFactory.tap('IgnoreCloudflare', (nmf) => {
                    nmf.hooks.beforeResolve.tap('IgnoreCloudflare', (result) => {
                        if (result.request === 'cloudflare:sockets') {
                            return false
                        }
                    })
                })
            },
        })

        return config
    },

    // Redirect API calls to our backend folder structure
    async rewrites() {
        return [
            {
                source: '/api/:path*',
                destination: '/api/:path*', // Keep API routes in app/api but they can import from backend/
            },
        ]
    },

    // Ensure proper trailing slash handling
    trailingSlash: false,
}

// Only use PWA in development to avoid deployment issues
const pwaConfig = isDev
    ? nextConfig
    : withPWA({
          dest: 'public',
          disable: process.env.NODE_ENV === 'development',
          // components/app-update.tsx registers sw.js — next-pwa's injected
          // register script targets the Pages Router's main.js, which App
          // Router pages never load (it silently never ran).
          register: false,
          // A new version installs in the background and WAITS: the old
          // page keeps its own cached chunks until app-update.tsx switches
          // over at a safe moment (posts SKIP_WAITING). See code-guide § PWA.
          skipWaiting: false,
          fallbacks: {
              document: '/offline',
          },
          runtimeCaching: [
              {
                  urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
                  handler: 'CacheFirst',
                  options: {
                      cacheName: 'google-fonts',
                      expiration: {
                          maxEntries: 4,
                          maxAgeSeconds: 365 * 24 * 60 * 60, // 365 days
                      },
                  },
              },
              {
                  urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
                  handler: 'CacheFirst',
                  options: {
                      cacheName: 'google-fonts-static',
                      expiration: {
                          maxEntries: 4,
                          maxAgeSeconds: 365 * 24 * 60 * 60, // 365 days
                      },
                  },
              },
              {
                  urlPattern: /\.(?:jpg|jpeg|gif|png|svg|ico|webp)$/i,
                  handler: 'StaleWhileRevalidate',
                  options: {
                      cacheName: 'static-image-assets',
                      expiration: {
                          maxEntries: 64,
                          maxAgeSeconds: 24 * 60 * 60, // 24 hours
                      },
                  },
              },
              {
                  urlPattern: /\/_next\/image\?url=.+$/i,
                  handler: 'StaleWhileRevalidate',
                  options: {
                      cacheName: 'next-image',
                      expiration: {
                          maxEntries: 64,
                          maxAgeSeconds: 24 * 60 * 60, // 24 hours
                      },
                  },
              },
              {
                  urlPattern: /\.(?:js)$/i,
                  handler: 'StaleWhileRevalidate',
                  options: {
                      cacheName: 'static-js-assets',
                      expiration: {
                          maxEntries: 32,
                          maxAgeSeconds: 24 * 60 * 60, // 24 hours
                      },
                  },
              },
              {
                  urlPattern: /\.(?:css|less)$/i,
                  handler: 'StaleWhileRevalidate',
                  options: {
                      cacheName: 'static-style-assets',
                      expiration: {
                          maxEntries: 32,
                          maxAgeSeconds: 24 * 60 * 60, // 24 hours
                      },
                  },
              },
              {
                  urlPattern: /^\/api\/.*/i,
                  handler: 'NetworkFirst',
                  method: 'GET',
                  options: {
                      cacheName: 'apis',
                      expiration: {
                          maxEntries: 16,
                          maxAgeSeconds: 24 * 60 * 60, // 24 hours
                      },
                      cacheableResponse: {
                          statuses: [0, 200],
                      },
                  },
              },
          ],
      })(nextConfig)

export default pwaConfig
