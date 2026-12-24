# Fonts

Woff2 files as served by Google Fonts (Dec 2026), split by character set so a
phone only downloads the ones a page uses.

- `index.ts` / `fleetfall.ts` / `watch.ts`: the Latin files, through `next/font/local`
  (preloaded, with a size-matched fallback).
- `extra.css` / `fleetfall-extra.css`: every other character set (₫ and ₱ are
  in `vietnamese` and `latin-ext`), under the same family names.

Don't go back to `next/font/google`: it fetches from Google on every build, and
builds failed on it.

Licenses: Roboto, IBM Plex Serif, JetBrains Mono, Exo 2, Orbitron and Limelight are all
under the SIL Open Font License 1.1 (https://openfontlicense.org).
