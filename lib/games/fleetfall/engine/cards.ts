// Card data.
//
// PROVENANCE — read before changing numbers:
// - Levels, counts and each class's role follow the 2018 rulebook card list
//   (p.30-31): 48 L1, 48 L2, 36 L3, 12 colonies, 12 starting ships per player.
// - Names are Fleetfall's own: ships after stars, classes after constellations
//   (card-names.ts / CLASS_FULL below). Cosmetic only — cards are keyed by id.
// - The rulebook does NOT list costs, sectors or effects. Everything below marked
//   `verified: false` is a reconstruction: class archetypes from the rulebook's flavour
//   ("cargo vessels ... trade, mining vessels ... income, carriers ... influence"),
//   reward sizes scaled by the sector frequencies on p.29, and the worked examples on
//   p.14-23 (starting ship sectors 4/5/6/8/11, the arrow cards in 7/8/10/12, the pip
//   charge squares on the gun platform).
// - Costs are first-pass guesses to be re-tuned by bot self-play.
// - Starting player setup draws a random L1 card and pays for it from 5 credits, so
//   every L1 card must cost ≤ 5.

import { STAR_NAMES } from './card-names';
import type { Ability, CardDef, ChargeSpec, ColonyDef, Level, ShipDef, Side } from './types';

let nameCursor = 0;
function nextName(): string {
  const name = STAR_NAMES[nameCursor] ?? `Ship ${nameCursor + 1}`;
  nameCursor++;
  return name;
}

/** Class key → full class text. The role word drives the card art (shipKind). */
const CLASS_FULL: Record<string, string> = {
  Leo: 'Leo-class Cargo Carrier',
  Aquila: 'Aquila-class Cargo Vessel',
  Corvus: 'Corvus-class Mining Vessel',
  Lyra: 'Lyra-class Cargo Vessel',
  Cygnus: 'Cygnus-class Cargo Carrier',
  Draco: 'Draco-class Command Ship',
  Lupus: 'Lupus-class Mining Vessel',
  Pavo: 'Pavo-class Carrier',
  Vela: 'Vela-class Star Cruiser',
  Grus: 'Grus-class Cargo Cruiser',
  Phoenix: 'Phoenix-class Carrier',
  Fornax: 'Fornax-class Cargo Vessel',
  Hydra: 'Hydra-class Mining Vessel',
  Perseus: 'Perseus-class Command Cruiser',
  Eridanus: 'Eridanus-class Exploration Carrier',
  Musca: 'Musca-class Cargo Tug',
  Volans: 'Volans-class Jump Gate',
  Sagitta: 'Sagitta-class Command Tug',
  Pyxis: 'Pyxis-class Jump Gate',
  Norma: 'Norma-class Cargo Tug',
  Carina: 'Carina-class Dreadnought',
  Cetus: 'Cetus-class Mining Vessel',
  Columba: 'Columba-class Command Cruiser',
  Orion: 'Orion-class Carrier',
  Auriga: 'Auriga-class Cargo Vessel',
  Puppis: 'Puppis-class Tug',
  Scutum: 'Scutum-class Defender Tug',
  Bootes: 'Bootes-class Command Ship',
  Tucana: 'Tucana-class Freight Train',
  Lacerta: 'Lacerta-class Tanker',
  Mensa: 'Mensa-class Fast Tanker',
  Lynx: 'Lynx-class Gun Platform',
  Dorado: 'Dorado-class Destroyer',
};

const ships: ShipDef[] = [];

function ship(level: 0 | Level, cls: string, sector: number, cost: number, station: Side, deployed: Side): void {
  const id = level === 0 ? `S${sector}` : `L${level}-${String(ships.filter(s => s.level === level).length + 1).padStart(2, '0')}`;
  ships.push({
    id,
    type: 'ship',
    name: nextName(),
    cls: CLASS_FULL[cls],
    level,
    cost,
    sector,
    station,
    deployed,
    verified: false,
  });
}

// Small builders to keep the table readable.
const cr = (n: number): Side => ({ credits: n });
const inc = (n: number): Side => ({ income: n });
const vp = (n: number): Side => ({ vp: n });
const one: ChargeSpec = { squares: 1, linked: false };
const two: ChargeSpec = { squares: 2, linked: false };
const linked = (n: number): ChargeSpec => ({ squares: n, linked: true });
const ab = (color: Ability['color'], effect: Ability['effect']): Ability => ({ color, effect });

// ── Starting ships (one identical set per player) ─────────────────────────────
// Rulebook examples: sectors 4/5/6 give 1 credit, sector 8 gives 3 credits, sector 11
// gives a single non-credit resource (income) on your turn (p.14); sector 11 deployed
// gives 4 credits (p.15).
for (let s = 1; s <= 6; s++) ship(0, 'Aquila', s, 0, cr(1), cr(1));
ship(0, 'Aquila', 7, 0, cr(3), cr(2));
ship(0, 'Aquila', 8, 0, cr(3), cr(2));
ship(0, 'Corvus', 9, 0, inc(1), cr(3));
ship(0, 'Corvus', 10, 0, inc(1), cr(3));
ship(0, 'Corvus', 11, 0, inc(1), cr(4));
ship(0, 'Corvus', 12, 0, inc(2), cr(5));

// ── Level 1 (48: four per sector) ─────────────────────────────────────────────
// Lyra cargo vessels — credits. Two per sector 1–6, one per sector 7–12.
for (let s = 1; s <= 6; s++) {
  ship(1, 'Lyra', s, 2, cr(2), cr(1));
  ship(1, 'Lyra', s, 3, s <= 3 ? cr(3) : cr(2), s <= 3 ? cr(1) : cr(2));
}
const lyraHigh: [number, number, number][] = [
  // sector, station credits, deployed credits
  [7, 4, 2], [8, 5, 2], [9, 5, 3], [10, 6, 3], [11, 7, 4], [12, 8, 5],
];
for (const [s, st, dp] of lyraHigh) ship(1, 'Lyra', s, 3, cr(st), cr(dp));

// Cygnus cargo carriers — credits + influence. Sectors 1–8.
for (let s = 1; s <= 6; s++) ship(1, 'Cygnus', s, 4, vp(1), cr(1));
ship(1, 'Cygnus', 7, 4, { credits: 2, vp: 1 }, vp(1));
ship(1, 'Cygnus', 8, 5, { credits: 2, vp: 2 }, vp(1));

// Draco command ships — the first charge abilities. Sectors 1–6.
ship(1, 'Draco', 1, 2, { charge: one, ability: ab('green', { kind: 'diceShift', max: 1 }) }, cr(1));
ship(1, 'Draco', 2, 3,
  { charge: one, ability: ab('green', { kind: 'diceShift', max: 1 }) },
  { charge: one, ability: ab('green', { kind: 'diceShift', max: 1 }) });
ship(1, 'Draco', 3, 2, { charge: linked(2), ability: ab('blue', { kind: 'gain', credits: 4 }) }, cr(1));
ship(1, 'Draco', 4, 2, { charge: one, ability: ab('green', { kind: 'diceShift', max: 1 }) }, cr(1));
ship(1, 'Draco', 5, 3, { charge: linked(3), ability: ab('blue', { kind: 'gain', vp: 2 }) }, cr(1));
ship(1, 'Draco', 6, 3, { credits: 1 }, { charge: one, ability: ab('red', { kind: 'gain', credits: 2 }) });

// Lupus mining vessels — income. Sectors 7–12.
const lupus: [number, number, number][] = [
  // sector, cost, station income
  [7, 3, 1], [8, 3, 1], [9, 4, 1], [10, 4, 2], [11, 4, 2], [12, 5, 2],
];
for (const [s, c, st] of lupus) ship(1, 'Lupus', s, c, inc(st), inc(1));

// Vela star cruisers — command & control arrows (the arrow examples on p.19 use
// cards in sectors 7, 8, 10 and 12).
ship(1, 'Vela', 7, 3, { credits: 1, arrow: 'right' }, { credits: 1, arrow: 'right' });
ship(1, 'Vela', 8, 3, { arrow: 'both' }, { arrow: 'both' });
ship(1, 'Vela', 10, 3, { arrow: 'both' }, { arrow: 'both' });
ship(1, 'Vela', 12, 4, { credits: 3, arrow: 'left' }, { credits: 1, arrow: 'left' });

// Pavo carriers — influence with a little cargo (p.3 flavour). Sectors 9–12.
ship(1, 'Pavo', 9, 4, { vp: 2, credits: 1 }, vp(1));
ship(1, 'Pavo', 10, 4, { vp: 2, credits: 2 }, vp(1));
ship(1, 'Pavo', 11, 5, { vp: 3, credits: 1 }, vp(1));
ship(1, 'Pavo', 11, 4, { vp: 2, credits: 3 }, cr(2));
ship(1, 'Pavo', 12, 5, { vp: 3, credits: 2 }, vp(2));

ship(1, 'Grus', 9, 4, cr(5), cr(2));

// ── Level 2 (48: four per sector) ─────────────────────────────────────────────
// Phoenix carriers — influence. One per sector.
const phoenix: [number, number, number, number][] = [
  // sector, cost, station VP, deployed VP
  [1, 7, 2, 1], [2, 7, 2, 1], [3, 7, 2, 1], [4, 7, 2, 1], [5, 7, 2, 1], [6, 7, 2, 1],
  [7, 7, 4, 2], [8, 7, 4, 2], [9, 7, 5, 2], [10, 8, 5, 3], [11, 8, 6, 3], [12, 8, 7, 4],
];
for (const [s, c, st, dp] of phoenix) ship(2, 'Phoenix', s, c, vp(st), vp(dp));

// Fornax cargo vessels — credits. One per sector.
const fornax: [number, number, number, number][] = [
  [1, 5, 4, 2], [2, 5, 4, 2], [3, 5, 4, 2], [4, 5, 4, 2], [5, 6, 4, 2], [6, 6, 4, 2],
  [7, 5, 6, 3], [8, 5, 7, 3], [9, 6, 8, 4], [10, 6, 9, 4], [11, 6, 10, 5], [12, 6, 12, 6],
];
for (const [s, c, st, dp] of fornax) ship(2, 'Fornax', s, c, cr(st), cr(dp));

// Hydra mining vessels — income. Sectors 7–12.
const hydra: [number, number, number, number][] = [
  [7, 6, 2, 1], [8, 6, 2, 1], [9, 7, 3, 1], [10, 7, 3, 2], [11, 7, 3, 2], [12, 8, 4, 2],
];
for (const [s, c, st, dp] of hydra) ship(2, 'Hydra', s, c, inc(st), inc(dp));

// Eridanus exploration carriers — influence + claim a level 1 ship. Sectors 1–4.
for (let s = 1; s <= 4; s++) {
  ship(2, 'Eridanus', s, 6,
    { vp: 1, charge: linked(2), ability: ab('blue', { kind: 'claimCard', level: 1, count: 1 }) },
    vp(1));
}

// Perseus command cruisers — dice shifting. Sectors 1–4.
for (let s = 1; s <= 4; s++) {
  ship(2, 'Perseus', s, 5,
    { charge: two, ability: ab('green', { kind: 'diceShift', max: 2 }) },
    { charge: one, ability: ab('green', { kind: 'diceShift', max: 1 }) });
}

// Musca cargo tugs — swap sectors (p.24 notes many swap cards also give credits).
for (const s of [5, 6, 7]) {
  ship(2, 'Musca', s, 5, { credits: 2, charge: one, ability: ab('blue', { kind: 'swap' }) }, cr(2));
}

ship(2, 'Columba', 5, 7,
  { charge: two, ability: ab('blue', { kind: 'setDie' }) },
  { credits: 1, charge: one, ability: ab('green', { kind: 'diceShift', max: 1 }) });
ship(2, 'Cetus', 6, 8,
  { income: 1, charge: linked(3), ability: ab('blue', { kind: 'gain', income: 3 }) },
  inc(1));
ship(2, 'Volans', 8, 6, { credits: 2, charge: one, ability: ab('blue', { kind: 'buyCard' }) }, cr(2));
ship(2, 'Pyxis', 9, 7,
  { charge: linked(2), ability: ab('blue', { kind: 'claimCard', level: 2, count: 1 }) },
  cr(3));
ship(2, 'Sagitta', 10, 6, { credits: 3, charge: one, ability: ab('blue', { kind: 'placeHigh' }) }, cr(3));
ship(2, 'Norma', 11, 7,
  { credits: 5, charge: one, ability: ab('green', { kind: 'exchange' }) },
  { credits: 4, charge: one, ability: ab('green', { kind: 'exchange' }) });
ship(2, 'Carina', 12, 9, { vp: 3, charge: one, ability: ab('blue', { kind: 'double' }) }, vp(2));

// ── Level 3 (36: three per sector) ────────────────────────────────────────────
// Orion carriers — big influence. One per sector.
const orion: [number, number, number, number][] = [
  [1, 12, 3, 2], [2, 12, 3, 2], [3, 12, 3, 2], [4, 12, 3, 2], [5, 12, 3, 2], [6, 12, 3, 2],
  [7, 12, 6, 3], [8, 12, 6, 3], [9, 13, 7, 3], [10, 13, 8, 4], [11, 14, 9, 4], [12, 14, 10, 5],
];
for (const [s, c, st, dp] of orion) ship(3, 'Orion', s, c, vp(st), vp(dp));

// Auriga cargo vessels — big credits. Sectors 1–4 and 7–10.
for (let s = 1; s <= 4; s++) ship(3, 'Auriga', s, 10, cr(6), cr(3));
const auriga: [number, number, number][] = [[7, 10, 5], [8, 11, 5], [9, 12, 6], [10, 13, 6]];
for (const [s, st, dp] of auriga) ship(3, 'Auriga', s, 10, cr(st), cr(dp));

// Puppis tugs — influence + swap. Sectors 1–4.
for (let s = 1; s <= 4; s++) {
  ship(3, 'Puppis', s, 10,
    { vp: 2, charge: one, ability: ab('blue', { kind: 'swap' }) },
    { vp: 1, charge: one, ability: ab('red', { kind: 'gain', credits: 2 }) });
}

// Scutum defender tugs — make opponents lose credits (p.25 "all players lose 4").
for (const s of [5, 6]) {
  ship(3, 'Scutum', s, 11,
    { vp: 2, charge: linked(2), ability: ab('blue', { kind: 'othersLose', credits: 4 }) },
    cr(2));
}

// Bootes command ships — 2x station / 2x deploy (p.27).
for (const s of [5, 6]) {
  ship(3, 'Bootes', s, 11,
    { vp: 1, charge: linked(2), ability: ab('blue', { kind: 'double' }) },
    { vp: 1, charge: linked(2), ability: ab('red', { kind: 'double' }) });
}

ship(3, 'Tucana', 7, 11, cr(12), cr(5));
ship(3, 'Lacerta', 8, 11,
  { income: 2, charge: one, ability: ab('green', { kind: 'chargeAnywhere' }) },
  { income: 1, charge: one, ability: ab('green', { kind: 'chargeAnywhere' }) });
ship(3, 'Mensa', 9, 12, inc(4), inc(2));
ship(3, 'Leo', 10, 13, { credits: 8, vp: 4 }, { credits: 4, vp: 2 });
ship(3, 'Pyxis', 11, 13,
  { vp: 3, charge: linked(2), ability: ab('blue', { kind: 'claimCard', level: 2, count: 1 }) },
  vp(3));
ship(3, 'Dorado', 11, 13, { vp: 6, charge: one, ability: ab('blue', { kind: 'reroll' }) }, vp(4));
// The pip squares example on p.21 sits beside the gun carriage: 4 linked squares,
// 2 of them pip-marked (needed only at 3 or 2 players).
const pips: ChargeSpec = { squares: 4, linked: true, need: { 2: 4, 3: 3, 4: 2, 5: 2 } };
ship(3, 'Lynx', 12, 14,
  { charge: pips, ability: ab('green', { kind: 'youWin' }) },
  { charge: pips, ability: ab('green', { kind: 'youWin' }) });
ship(3, 'Cetus', 12, 14, { income: 5, vp: 2 }, inc(3));

// ── Colonies (12: one per sector) ─────────────────────────────────────────────
// Outposts take the busy low sectors (clogging them hurts most), bases the rare ones.
const colonyNames = [
  'Frisch Outpost', 'Kuznets Outpost', 'Samuelson Outpost', 'Tinbergen Outpost',
  'Friedman Colony', 'Hayek Colony', 'Kantorovich Colony', 'Koopmans Colony',
  'Arrow Base', 'Hicks Base', 'Leontief Base', 'Myrdal Base',
];
const colonies: ColonyDef[] = colonyNames.map((name, i) => {
  const sector = i + 1;
  const [cost, vpGain] = sector <= 4 ? [8, 4] : sector <= 8 ? [11, 5] : [14, 6];
  return { id: `C${sector}`, type: 'colony', name, sector, cost, vp: vpGain, verified: false };
});

export const SHIPS: readonly ShipDef[] = ships;
export const COLONIES: readonly ColonyDef[] = colonies;
export const CARDS: Readonly<Record<string, CardDef>> = Object.fromEntries(
  [...ships, ...colonies].map(c => [c.id, c]),
);

export function def(id: string): CardDef {
  const d = CARDS[id];
  if (!d) throw new Error(`Unknown card ${id}`);
  return d;
}

export function shipDef(id: string): ShipDef {
  const d = def(id);
  if (d.type !== 'ship') throw new Error(`${id} is not a ship`);
  return d;
}
