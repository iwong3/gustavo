import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Only the '@/lib' alias, for tests that reach server modules
export default defineConfig({
    resolve: { alias: { '@/lib': fileURLToPath(new URL('./lib', import.meta.url)) } },
})
