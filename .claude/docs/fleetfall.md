# Fleetfall

Dice-and-fleet-building game vs bots under `/gustavo/games/fleetfall`. A
digital adaptation of an existing board game, renamed; gameplay should match
the original rules as closely as possible (fidelity beats graphics).

## Layout
- Engine (`lib/games/fleetfall/engine/`) is pure and deterministic:
  `createGame` → `legalActions` → `applyAction`. UI and bots only ever go
  through those three. RNG lives in the state (seeded mulberry32).
- Bots: `lib/games/fleetfall/bots/` (greedy one-step bot; random bot for fuzz).
- UI: `app/components/games/fleetfall/` — keeps its own dark space look, not the
  neo-brutalist theme. `fleetfall-app.tsx` portals a full-screen `.ff-root`
  layer to `<body>` over the shell. All CSS in `fleetfall.css` is scoped under
  `.ff-root` (keyframes prefixed `ff-`) so it can't leak into Gustavo; fonts
  come from `app/fonts/fleetfall.ts` as `--ff-exo` / `--ff-orbitron`.
- Save: one slot in localStorage (`lib/games/fleetfall/save.ts`, key
  `fleetfall:save`), debounced after each state change + flushed on
  hide/pagehide/unmount; cleared at game over. Bump `SAVE_VERSION` when
  GameState's shape changes (older saves are then ignored).
- Preferences (pace, auto dice, log, last setup): `settings-store.ts`
  (zustand persist, `fleetfall:settings`).
- Tests: `tests/fleetfall/` (rules tests cite rulebook pages + random-bot fuzz
  with invariants + greedy games finish). Pure — no docker needed.

## Rules notes
Page numbers refer to the original rulebook (June 2018 edition).

that they cover.

### Card data status

- **Levels, counts, class roles:** from the rulebook card list (p.30-31). Reliable.
- **Names** are Fleetfall's own (ships = stars, classes = constellations; `engine/card-names.ts` + `CLASS_FULL`). Cosmetic — cards are keyed by id, so renaming is safe.
- **Costs, sectors, effects:** NOT in any public source we found. `lib/games/fleetfall/engine/cards.ts`
  is a reconstruction (every card has `verified: false`). Anchors used:
  - starting ships: the worked examples on p.14-15 (sectors 4/5/6 = 1 credit,
    sector 8 = 3 credits, sector 11 = 1 non-credit resource on your turn / 4 credits deployed)
  - the arrow examples on p.19 (cards in sectors 7, 8, 10, 12)
  - the pip charge squares on p.21 (4 linked squares, 2 pip-marked) beside the gun platform
  - class flavour: cargo → credits, mining → income, carriers → VP (p.4)
  - sector frequencies on p.29 for reward size
- To replace with real values: edit the entries and flip `verified: true`.

### Judgment calls (rulebook is silent or ambiguous)

1. **Simultaneous steps** (ability windows, allocation, rewards) resolve one player at a
   time: active player first, then clockwise. The rulebook gives this as the order "if it
   becomes important" (p.22).
2. **Which ability is usable:** only the visible side's ability box (station side while
   stationed, deployed side once deployed).
3. **Charges on deploy:** move to the deployed side up to its square count; extras are lost
   (p.22 says "may be transferred … if possible").
4. **Pip squares:** a square whose pips don't match the player count can't hold a cube.
5. **"Place a card on any 7–12 sector":** applies to the next ship you place this turn
   (normal buy, extra buy, or claim). Colonies can't use it.
6. **Exchange ability:** can't target a colony (colonies can never be deployed, p.17).
7. **Swap sectors** moves everything in both sectors, colonies included.
8. **2x station / 2x deploy:** the repeated sector resolves as a fresh die (arrows can
   chain again); the 2x card itself can't gain a charge that phase (p.27).
9. **Arrow into an already-claimed card** is a legal choice that gains nothing (p.19
   example implies you'd just pick the other direction).
10. **Claim / extra-buy text rewards** pay the exact cost (buy) or nothing (claim) and
    may be declined. Claimed slots refill at phase 8 with the rest of the shipyard.
11. **Starting-player tie:** tied players roll 2d6, highest total; repeat if still tied.
