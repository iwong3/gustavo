// Fleetfall rules engine: a deterministic state machine.
//
//   createGame(opts)          → state paused at the first decision
//   legalActions(state)       → every legal action for state.decision.player
//   applyAction(state, a)     → new state (input is not mutated)
//
// Turn structure follows the Field Manual (p.12-13):
//   1 abilities · 2 roll · 3 allocate dice · 4 gain rewards · 5 abilities · 6 buy ·
//   7 abilities · 8 refill shipyard · 9 income
// Simultaneous steps (ability windows, allocation, rewards) are resolved one player at a
// time: active player first, then clockwise — the rulebook's tie-break order (p.22).

import { COLONIES, SHIPS, def, shipDef } from './cards';
import { randInt, rollDie, shuffle } from './rng';
import type {
  Ability,
  Action,
  CardInst,
  ChargeSpec,
  Decision,
  GameState,
  Level,
  MarketRef,
  PlayerState,
  Side,
  WindowPhase,
} from './types';

export const WIN_VP = 40;
const LEVELS: Level[] = [1, 2, 3];

// ── Setup (p.10) ────────────────────────────────────────────────────────────

export interface GameOptions {
  players: { name: string; bot: boolean }[];
  seed?: number;
}

export function createGame(opts: GameOptions): GameState {
  const n = opts.players.length;
  if (n < 2 || n > 5) throw new Error('Fleetfall is for 2–5 players');
  const state: GameState = {
    n,
    players: [],
    starter: 0,
    active: 0,
    turn: 1,
    round: 1,
    decks: { 1: [], 2: [], 3: [] },
    yard: { 1: [], 2: [], 3: [] },
    colonies: COLONIES.map(c => ({ uid: c.id, def: c.id, charges: 0 })),
    dice: null,
    setDice: [],
    phase: 'window1',
    queue: [],
    alloc: {},
    work: null,
    visited: {},
    noCharge: [],
    doubles: [],
    placeHigh: false,
    decision: null,
    endTriggered: false,
    winner: null,
    rng: opts.seed ?? Math.floor(Math.random() * 2 ** 31),
    forceDice: [],
    log: [],
    events: [],
  };

  // 1. Command consoles: 12 starting ships, credits at 5 (p.10 step 5).
  const starters = SHIPS.filter(s => s.level === 0);
  state.players = opts.players.map((p, i) => ({
    name: p.name,
    bot: p.bot,
    credits: 5,
    income: 0,
    vp: 0,
    sectors: starters.map(s => ({ station: { uid: `${s.id}-p${i}`, def: s.id, charges: 0 }, deployed: [] })),
  }));

  // 3. Shipyard: three shuffled decks, six face-up cards each.
  for (const lvl of LEVELS) {
    state.decks[lvl] = SHIPS.filter(s => s.level === lvl).map(s => ({ uid: s.id, def: s.id, charges: 0 }));
    shuffle(state, state.decks[lvl]);
    state.yard[lvl] = state.decks[lvl].splice(0, 6);
  }

  // 5. Each player draws a random level 1 card, pays for it and stations it.
  const drawnSector: number[] = [];
  state.players.forEach((p, i) => {
    const card = state.decks[1].shift()!;
    const d = shipDef(card.def);
    p.credits -= d.cost;
    placeCard(state, i, card, d.sector);
    drawnSector.push(d.sector);
    log(state, `${p.name} starts with ${d.name} (sector ${d.sector})`);
  });

  // Highest sector starts; ties roll the dice.
  let tied = drawnSector.map((s, i) => [s, i]).filter(([s]) => s === Math.max(...drawnSector)).map(([, i]) => i);
  while (tied.length > 1) {
    const rolls = tied.map(() => 2 + randInt(state, 6) + randInt(state, 6));
    const best = Math.max(...rolls);
    tied = tied.filter((_, k) => rolls[k] === best);
  }
  state.starter = state.active = tied[0];

  // Turn-order compensation: 2nd +1 credit, 3rd +2 credits, 4th/5th +1 income.
  for (let k = 1; k < n; k++) {
    const p = state.players[(state.starter + k) % n];
    if (k === 1) p.credits += 1;
    else if (k === 2) p.credits += 2;
    else p.income += 1;
  }
  log(state, `${state.players[state.starter].name} is the starting player`);

  startTurn(state);
  advance(state);
  return state;
}

// ── Public API ──────────────────────────────────────────────────────────────

export function applyAction(prev: GameState, action: Action, validate = true): GameState {
  if (!prev.decision) throw new Error('No decision pending');
  if (validate) {
    const key = JSON.stringify(action);
    if (!legalActions(prev).some(a => JSON.stringify(a) === key)) {
      throw new Error(`Illegal action ${key} for ${JSON.stringify(prev.decision)}`);
    }
  }
  const state = structuredClone(prev);
  act(state, action);
  advance(state);
  return state;
}

export function legalActions(state: GameState): Action[] {
  const d = state.decision;
  if (!d) return [];
  const p = d.player;
  const out: Action[] = [];
  switch (d.kind) {
    case 'window':
      out.push(...windowAbilities(state, p));
      out.push({ kind: 'pass' });
      break;
    case 'preRoll':
      if (state.setDice.length < 2) {
        for (const c of usable(state, p, 'setDie')) for (let v = 1; v <= 6; v++) out.push({ kind: 'setDie', uid: c.uid, value: v });
      }
      out.push({ kind: 'roll' });
      break;
    case 'postRoll':
      for (const c of usable(state, p, 'reroll')) {
        for (const dice of [0, 1, 'both'] as const) out.push({ kind: 'reroll', uid: c.uid, dice });
      }
      out.push({ kind: 'pass' });
      break;
    case 'allocate':
      out.push({ kind: 'allocate', mode: 'sum' }, { kind: 'allocate', mode: 'split' });
      break;
    case 'shift': {
      const a = state.alloc[p];
      if (a.mode === 'sum') {
        for (const c of usable(state, p, 'diceShift')) {
          const max = (sideFor(state, p, c.uid)!.ability!.effect as { max: 1 | 2 }).max;
          for (let by = 1 as 1 | 2; by <= max; by++) if (a.target + by <= 12) out.push({ kind: 'shift', uid: c.uid, by });
        }
      }
      out.push({ kind: 'pass' });
      break;
    }
    case 'preGain':
      for (const c of usable(state, p, 'double')) {
        for (const s of allocatedSectors(state, p)) out.push({ kind: 'double', uid: c.uid, sector: s });
      }
      out.push({ kind: 'pass' });
      break;
    case 'arrow':
      out.push({ kind: 'arrow', dir: -1 }, { kind: 'arrow', dir: 1 });
      break;
    case 'claim':
      for (const t of marketTargets(state, p, { levels: [d.level], colonies: false, maxCost: Infinity })) {
        out.push({ kind: 'take', ...t });
      }
      out.push({ kind: 'pass' });
      break;
    case 'rewardBuy':
      for (const t of marketTargets(state, p, { levels: LEVELS, colonies: true, maxCost: state.players[p].credits })) {
        out.push({ kind: 'take', ...t });
      }
      out.push({ kind: 'pass' });
      break;
    case 'buy':
      for (const t of marketTargets(state, p, { levels: LEVELS, colonies: true, maxCost: state.players[p].credits })) {
        out.push({ kind: 'buy', ...t });
      }
      out.push({ kind: 'pass' });
      break;
  }
  return out;
}

// ── Card helpers ────────────────────────────────────────────────────────────

export function chargeNeed(spec: ChargeSpec, n: number): number {
  return spec.linked ? (spec.need?.[n] ?? spec.squares) : 1;
}

export function chargeCap(spec: ChargeSpec | undefined, n: number): number {
  if (!spec) return 0;
  return spec.linked ? chargeNeed(spec, n) : spec.squares;
}

export function isColony(inst: CardInst | null): boolean {
  return !!inst && def(inst.def).type === 'colony';
}

export interface Located {
  inst: CardInst;
  sector: number;
  station: boolean;
}

/** All of a player's cards, with the side that is currently visible. */
export function cardsOf(player: PlayerState): Located[] {
  const out: Located[] = [];
  player.sectors.forEach((sec, i) => {
    if (sec.station) out.push({ inst: sec.station, sector: i + 1, station: true });
    for (const d of sec.deployed) out.push({ inst: d, sector: i + 1, station: false });
  });
  return out;
}

export function visibleSide(loc: Located): Side | null {
  const d = def(loc.inst.def);
  if (d.type !== 'ship') return null;
  return loc.station ? d.station : d.deployed;
}

function locate(state: GameState, p: number, uid: string): Located {
  const loc = cardsOf(state.players[p]).find(l => l.inst.uid === uid);
  if (!loc) throw new Error(`Card ${uid} not on player ${p}'s console`);
  return loc;
}

function sideFor(state: GameState, p: number, uid: string): Side | null {
  return visibleSide(locate(state, p, uid));
}

/** Station a card in a sector; the old station card is deployed (p.7). Exported for tests. */
export function placeCard(state: GameState, p: number, inst: CardInst, sector: number): void {
  const player = state.players[p];
  const sec = player.sectors[sector - 1];
  if (isColony(sec.station)) throw new Error(`Sector ${sector} holds a colony`);
  const old = sec.station;
  if (old) {
    // Charges may move to the deployed side's squares, if it has room (p.22).
    old.charges = Math.min(old.charges, chargeCap(shipDef(old.def).deployed.charge, state.n));
    sec.deployed.push(old);
  }
  inst.charges = 0;
  sec.station = inst;
  const d = def(inst.def);
  if (d.type === 'colony') gainVp(state, p, d.vp);
}

function gainVp(state: GameState, p: number, n: number): void {
  state.players[p].vp += n;
  if (state.players[p].vp >= WIN_VP && !state.endTriggered) {
    state.endTriggered = true;
    log(state, `${state.players[p].name} reached ${WIN_VP} VP — the game ends after this round`);
  }
}

function gain(state: GameState, p: number, r: { credits?: number; income?: number; vp?: number }): void {
  const pl = state.players[p];
  if (r.credits) pl.credits += r.credits;
  if (r.income) pl.income += r.income;
  if (r.vp) gainVp(state, p, r.vp);
}

function canUseColor(state: GameState, p: number, color: Ability['color']): boolean {
  if (color === 'green') return true;
  return p === state.active ? color === 'blue' : color === 'red';
}

/** Charged cards whose visible ability has the given kind and may be used by p now. */
function usable(state: GameState, p: number, kind: string): CardInst[] {
  const out: CardInst[] = [];
  for (const loc of cardsOf(state.players[p])) {
    const side = visibleSide(loc);
    if (!side?.ability || !side.charge || side.ability.effect.kind !== kind) continue;
    if (!canUseColor(state, p, side.ability.color)) continue;
    if (loc.inst.charges < chargeNeed(side.charge, state.n)) continue;
    out.push(loc.inst);
  }
  return out;
}

function spendCharge(state: GameState, p: number, uid: string): Side {
  const side = sideFor(state, p, uid)!;
  const loc = locate(state, p, uid);
  loc.inst.charges -= chargeNeed(side.charge!, state.n);
  return side;
}

/** Sectors a ship may be placed in right now (printed sector, or 7–12 with placeHigh). */
function placementSectors(state: GameState, p: number, printed: number): number[] {
  const secs = state.players[p].sectors;
  const out = isColony(secs[printed - 1].station) ? [] : [printed];
  if (state.placeHigh && p === state.active) {
    for (let s = 7; s <= 12; s++) if (s !== printed && !isColony(secs[s - 1].station)) out.push(s);
  }
  return out;
}

function marketTargets(
  state: GameState,
  p: number,
  o: { levels: Level[]; colonies: boolean; maxCost: number },
): { ref: MarketRef; sector?: number }[] {
  const out: { ref: MarketRef; sector?: number }[] = [];
  for (const level of o.levels) {
    state.yard[level].forEach((c, slot) => {
      if (!c) return;
      const d = shipDef(c.def);
      if (d.cost > o.maxCost) return;
      for (const s of placementSectors(state, p, d.sector)) {
        out.push(s === d.sector ? { ref: { from: 'yard', level, slot } } : { ref: { from: 'yard', level, slot }, sector: s });
      }
    });
  }
  if (o.colonies) {
    state.colonies.forEach((c, i) => {
      if (!c || def(c.def).cost > o.maxCost) return;
      if (isColony(state.players[p].sectors[i].station)) return;
      out.push({ ref: { from: 'colony', sector: i + 1 } });
    });
  }
  return out;
}

function takeFromMarket(state: GameState, p: number, ref: MarketRef, sector: number | undefined, pay: 'exact' | 'all' | 'free'): void {
  let inst: CardInst;
  if (ref.from === 'yard') {
    inst = state.yard[ref.level][ref.slot]!;
    state.yard[ref.level][ref.slot] = null;
  } else {
    inst = state.colonies[ref.sector - 1]!;
    state.colonies[ref.sector - 1] = null;
  }
  const d = def(inst.def);
  const pl = state.players[p];
  if (pay === 'all') pl.credits = 0;
  else if (pay === 'exact') pl.credits -= d.cost;
  const target = sector ?? d.sector;
  if (target !== d.sector) state.placeHigh = false;
  placeCard(state, p, inst, target);
  log(state, `${pl.name} ${pay === 'free' ? 'claims' : 'buys'} ${d.name} → sector ${target}`);
  state.events.push({ t: 'buy', p, card: d.id, sector: target, free: pay === 'free' });
}

function windowAbilities(state: GameState, p: number): Action[] {
  const out: Action[] = [];
  const own = p === state.active;
  const pl = state.players[p];
  for (const loc of cardsOf(pl)) {
    const side = visibleSide(loc);
    if (!side?.ability || !side.charge) continue;
    if (!canUseColor(state, p, side.ability.color)) continue;
    if (loc.inst.charges < chargeNeed(side.charge, state.n)) continue;
    const uid = loc.inst.uid;
    const e = side.ability.effect;
    switch (e.kind) {
      case 'gain':
      case 'youWin':
        out.push({ kind: 'ability', uid });
        break;
      case 'othersLose':
        if (own) out.push({ kind: 'ability', uid });
        break;
      case 'placeHigh':
        if (own && !state.placeHigh) out.push({ kind: 'ability', uid });
        break;
      case 'claimCard':
        if (own && marketTargets(state, p, { levels: [e.level], colonies: false, maxCost: Infinity }).length) {
          out.push({ kind: 'ability', uid });
        }
        break;
      case 'swap':
        if (own) for (let a = 1; a <= 12; a++) for (let b = a + 1; b <= 12; b++) out.push({ kind: 'ability', uid, sectors: [a, b] });
        break;
      case 'buyCard':
        if (own) {
          for (const t of marketTargets(state, p, { levels: LEVELS, colonies: true, maxCost: pl.credits })) {
            out.push(t.sector ? { kind: 'ability', uid, ref: t.ref, tsector: t.sector } : { kind: 'ability', uid, ref: t.ref });
          }
        }
        break;
      case 'chargeAnywhere':
        for (const t of cardsOf(pl)) {
          const ts = visibleSide(t);
          const cap = chargeCap(ts?.charge, state.n);
          const after = t.inst.uid === uid ? t.inst.charges - chargeNeed(side.charge, state.n) : t.inst.charges;
          if (after < cap) out.push({ kind: 'ability', uid, target: t.inst.uid });
        }
        break;
      case 'exchange':
        pl.sectors.forEach(sec => {
          const st = sec.station;
          if (!st || isColony(st) || st.uid === uid) return;
          out.push({ kind: 'ability', uid, target: st.uid });
        });
        break;
      // setDie / reroll / diceShift / double have their own steps.
    }
  }
  return out;
}

function allocatedSectors(state: GameState, p: number): number[] {
  const a = state.alloc[p];
  if (!a) return [];
  if (a.mode === 'sum') return [a.target];
  const [d1, d2] = state.dice!;
  return d1 === d2 ? [d1] : [d1, d2];
}

// ── Turn flow ───────────────────────────────────────────────────────────────

function order(state: GameState): number[] {
  return Array.from({ length: state.n }, (_, k) => (state.active + k) % state.n);
}

function startTurn(state: GameState): void {
  state.phase = 'window1';
  state.queue = order(state);
  state.dice = null;
  state.setDice = [];
  state.alloc = {};
  state.work = null;
  state.visited = {};
  state.noCharge = [];
  state.placeHigh = false;
  log(state, `— Turn ${state.turn}: ${state.players[state.active].name} —`);
}

/** Run automatic steps until a player has a real choice to make (or the game ends). */
function advance(state: GameState): void {
  for (let guard = 0; guard < 10_000; guard++) {
    if (state.phase === 'gameOver') {
      state.decision = null;
      return;
    }
    if (!state.decision) state.decision = nextDecision(state);
    if (!state.decision) continue; // nextDecision moved the phase on
    const legal = legalActions(state);
    // Skip decisions where passing is the only option.
    if (legal.length === 1 && legal[0].kind === 'pass') {
      act(state, legal[0]);
      continue;
    }
    return;
  }
  throw new Error('advance(): runaway loop');
}

/** The next decision for the current phase, or null after moving to the next phase. */
function nextDecision(state: GameState): Decision | null {
  const head = state.queue[0];
  switch (state.phase) {
    case 'window1':
    case 'window5':
    case 'window7':
      if (state.queue.length) return { kind: 'window', player: head };
      return afterWindow(state, state.phase), null;
    case 'preRoll':
      return { kind: 'preRoll', player: state.active };
    case 'postRoll':
      return { kind: 'postRoll', player: state.active };
    case 'allocate':
      if (state.queue.length) return { kind: 'allocate', player: head };
      state.phase = 'gain';
      state.queue = order(state);
      state.work = null;
      return null;
    case 'gain':
      if (!state.queue.length) {
        state.phase = 'window5';
        state.queue = order(state);
        return null;
      }
      if (state.work === null) return { kind: 'preGain', player: head };
      return processWork(state, head);
    case 'buy':
      return { kind: 'buy', player: state.active };
    default:
      return null;
  }
}

function afterWindow(state: GameState, phase: WindowPhase): void {
  if (phase === 'window1') {
    state.phase = 'preRoll';
  } else if (phase === 'window5') {
    state.phase = 'buy';
  } else {
    endTurn(state);
  }
}

function endTurn(state: GameState): void {
  // 8. Refill the shipyard.
  for (const lvl of LEVELS) {
    state.yard[lvl] = state.yard[lvl].map(c => c ?? state.decks[lvl].shift() ?? null);
  }
  // 9. Income.
  const pl = state.players[state.active];
  if (pl.credits < pl.income) pl.credits = pl.income;

  // End of round: the player to the right of the starting player has just played (p.16).
  if (state.active === (state.starter + state.n - 1) % state.n) {
    if (state.endTriggered) {
      const best = Math.max(...state.players.map(x => x.vp));
      const leaders = state.players.map((x, i) => [x.vp, i]).filter(([v]) => v === best);
      if (leaders.length === 1) {
        state.winner = leaders[0][1];
        state.phase = 'gameOver';
        log(state, `${state.players[state.winner].name} wins with ${best} VP`);
        return;
      }
      log(state, 'Tied for the lead — playing another round');
    }
    state.round++;
  }
  state.active = (state.active + 1) % state.n;
  state.turn++;
  startTurn(state);
}

/** Resolve phase-4 reward work for player p until a choice is needed. */
function processWork(state: GameState, p: number): Decision | null {
  const work = state.work!;
  while (work.length) {
    const w = work.shift()!;
    switch (w.t) {
      case 'visit':
        visitSector(state, p, w.sector, w.key);
        break;
      case 'arrow': {
        const dirs = [-1, 1].filter(d => w.from + d >= 1 && w.from + d <= 12);
        if (dirs.length === 1) work.unshift({ t: 'visit', sector: w.from + dirs[0], key: w.key });
        else return { kind: 'arrow', player: p, from: w.from, key: w.key };
        break;
      }
      case 'claim':
        if (marketTargets(state, p, { levels: [w.level], colonies: false, maxCost: Infinity }).length) {
          return { kind: 'claim', player: p, level: w.level, left: w.left, source: 'reward' };
        }
        break;
      case 'rewardBuy':
        return { kind: 'rewardBuy', player: p };
    }
  }
  // This player is done; next player's 2x choice.
  state.queue.shift();
  state.work = null;
  state.visited = {};
  state.noCharge = [];
  return null;
}

/** Gain the rewards of one sector: station card on your turn, all deployed cards otherwise. */
function visitSector(state: GameState, p: number, sector: number, key: string): void {
  const sec = state.players[p].sectors[sector - 1];
  const activeTurn = p === state.active;
  const cards = activeTurn ? (sec.station && !isColony(sec.station) ? [sec.station] : []) : sec.deployed;
  const seen = (state.visited[key] ??= []);
  for (const c of cards) {
    // Each reward at most once per die (or once for the sum) — no infinite loops (p.19).
    if (seen.includes(c.uid)) continue;
    seen.push(c.uid);
    const side = activeTurn ? shipDef(c.def).station : shipDef(c.def).deployed;
    gain(state, p, side);
    const charged = !!side.charge && !state.noCharge.includes(c.uid) && c.charges < chargeCap(side.charge, state.n);
    if (charged) c.charges++;
    const got = [
      side.credits && `+${side.credits}¢`,
      side.income && `+${side.income} income`,
      side.vp && `+${side.vp} VP`,
      charged && '+1 charge',
      side.arrow && 'arrow',
    ].filter(Boolean);
    log(state, `  ${state.players[p].name} · ${sector}${activeTurn ? '' : ' deployed'} ${shipDef(c.def).name}: ${got.join(', ') || 'nothing'}`);
    state.events.push({
      t: 'pay',
      p,
      sector,
      deployed: !activeTurn,
      card: c.def,
      credits: side.credits ?? 0,
      income: side.income ?? 0,
      vp: side.vp ?? 0,
      charge: charged,
    });
    if (side.arrow === 'left' && sector > 1) state.work!.push({ t: 'visit', sector: sector - 1, key });
    if (side.arrow === 'right' && sector < 12) state.work!.push({ t: 'visit', sector: sector + 1, key });
    if (side.arrow === 'both') state.work!.push({ t: 'arrow', from: sector, key });
    if (side.claim) state.work!.push({ t: 'claim', level: side.claim.level, left: side.claim.count });
    if (side.buy) state.work!.push({ t: 'rewardBuy' });
  }
}

export interface Preview {
  credits: number;
  income: number;
  vp: number;
  charges: number;
}

/**
 * What player p would gain from these sectors this roll (UI hints and bots).
 * Two-way arrows are guessed (right unless at sector 12); claims and extra buys are ignored.
 */
export function previewSectors(state: GameState, p: number, sectors: number[]): Preview {
  const s = structuredClone(state);
  s.log = [];
  const before = s.players[p];
  const b = { credits: before.credits, income: before.income, vp: before.vp, charges: totalCharges(before) };
  s.work = sectors.map((sector, i) => ({ t: 'visit', sector, key: `p${i}` }));
  s.visited = {};
  while (s.work.length) {
    const w = s.work.shift()!;
    if (w.t === 'visit') visitSector(s, p, w.sector, w.key);
    else if (w.t === 'arrow') s.work.unshift({ t: 'visit', sector: w.from + (w.from < 12 ? 1 : -1), key: w.key });
  }
  const a = s.players[p];
  return { credits: a.credits - b.credits, income: a.income - b.income, vp: a.vp - b.vp, charges: totalCharges(a) - b.charges };
}

function totalCharges(p: PlayerState): number {
  return cardsOf(p).reduce((sum, l) => sum + l.inst.charges, 0);
}

/** Sectors each allocation mode would reward for the current dice. */
export function allocationSectors(state: GameState, mode: 'sum' | 'split'): number[] {
  const [d1, d2] = state.dice!;
  return mode === 'sum' ? [d1 + d2] : [d1, d2];
}

// ── Applying actions ────────────────────────────────────────────────────────

function act(state: GameState, a: Action): void {
  const d = state.decision!;
  const p = d.player;
  const pl = state.players[p];
  state.decision = null;

  switch (d.kind) {
    case 'window':
      if (a.kind === 'pass') state.queue.shift();
      else if (a.kind === 'ability') applyAbility(state, p, a);
      return;

    case 'preRoll':
      if (a.kind === 'setDie') {
        spendCharge(state, p, a.uid);
        state.setDice.push(a.value);
        log(state, `${pl.name} sets a die to ${a.value}`);
      } else {
        state.dice = [state.setDice[0] ?? rollDie(state), state.setDice[1] ?? rollDie(state)];
        log(state, `${pl.name} rolls ${state.dice[0]} + ${state.dice[1]}`);
        state.events.push({ t: 'roll', p, dice: [...state.dice], reroll: false });
        state.phase = 'postRoll';
      }
      return;

    case 'postRoll':
      if (a.kind === 'reroll') {
        spendCharge(state, p, a.uid);
        const dice = state.dice!;
        if (a.dice === 0 || a.dice === 'both') dice[0] = rollDie(state);
        if (a.dice === 1 || a.dice === 'both') dice[1] = rollDie(state);
        log(state, `${pl.name} rerolls: ${dice[0]} + ${dice[1]}`);
        state.events.push({ t: 'roll', p, dice: [dice[0], dice[1]], reroll: true });
      } else {
        state.phase = 'allocate';
        state.queue = order(state);
      }
      return;

    case 'allocate':
      if (a.kind !== 'allocate') return;
      log(state, `${pl.name} takes ${a.mode === 'sum' ? `the sum (${state.dice![0] + state.dice![1]})` : `each die (${state.dice![0]} & ${state.dice![1]})`}`);
      state.events.push({ t: 'alloc', p, mode: a.mode, sectors: allocationSectors(state, a.mode) });
      if (a.mode === 'split') {
        state.alloc[p] = { mode: 'split' };
        state.queue.shift();
      } else {
        state.alloc[p] = { mode: 'sum', target: state.dice![0] + state.dice![1] };
        state.decision = { kind: 'shift', player: p };
      }
      return;

    case 'shift': {
      const alloc = state.alloc[p];
      if (a.kind === 'shift' && alloc.mode === 'sum') {
        spendCharge(state, p, a.uid);
        alloc.target += a.by;
        log(state, `${pl.name} shifts the sum to sector ${alloc.target}`);
        state.events.push({ t: 'alloc', p, mode: 'sum', sectors: [alloc.target] });
        state.decision = { kind: 'shift', player: p };
      } else {
        state.queue.shift();
      }
      return;
    }

    case 'preGain':
      if (a.kind === 'double') {
        // 2x: gain this sector's rewards a second time; the card can't charge itself (p.27).
        spendCharge(state, p, a.uid);
        state.noCharge.push(a.uid);
        state.doubles.push(a.sector);
      } else {
        const alloc = state.alloc[p];
        state.work =
          alloc.mode === 'sum'
            ? [{ t: 'visit', sector: alloc.target, key: 's' }]
            : [
                { t: 'visit', sector: state.dice![0], key: 'a' },
                { t: 'visit', sector: state.dice![1], key: 'b' },
              ];
        state.doubles.forEach((s, i) => state.work!.push({ t: 'visit', sector: s, key: `x2-${i}` }));
        state.doubles = [];
      }
      return;

    case 'arrow':
      if (a.kind === 'arrow') state.work!.unshift({ t: 'visit', sector: d.from + a.dir, key: d.key });
      return;

    case 'claim':
      if (a.kind === 'take') {
        takeFromMarket(state, p, a.ref, a.sector, 'free');
        if (d.left > 1 && marketTargets(state, p, { levels: [d.level], colonies: false, maxCost: Infinity }).length) {
          state.decision = { ...d, left: d.left - 1 };
        }
      }
      return;

    case 'rewardBuy':
      if (a.kind === 'take') takeFromMarket(state, p, a.ref, a.sector, 'exact');
      return;

    case 'buy':
      if (a.kind === 'buy') takeFromMarket(state, p, a.ref, a.sector, 'all');
      state.phase = 'window7';
      state.queue = order(state);
      return;
  }
}

function applyAbility(state: GameState, p: number, a: Extract<Action, { kind: 'ability' }>): void {
  const side = spendCharge(state, p, a.uid);
  const e = side.ability!.effect;
  const pl = state.players[p];
  const cardId = locate(state, p, a.uid).inst.def;
  const name = def(cardId).name;
  state.events.push({ t: 'ability', p, card: cardId, kind: e.kind });
  switch (e.kind) {
    case 'gain':
      gain(state, p, e);
      log(state, `${pl.name} uses ${name}: +${[e.credits && `${e.credits} credits`, e.income && `${e.income} income`, e.vp && `${e.vp} VP`].filter(Boolean).join(', ')}`);
      break;
    case 'youWin':
      state.winner = p;
      state.phase = 'gameOver';
      log(state, `${pl.name} uses ${name} — and wins the game!`);
      break;
    case 'othersLose':
      state.players.forEach((o, i) => {
        if (i !== p) o.credits = Math.max(0, o.credits - e.credits);
      });
      log(state, `${pl.name} uses ${name}: everyone else loses ${e.credits} credits`);
      break;
    case 'placeHigh':
      state.placeHigh = true;
      log(state, `${pl.name} uses ${name}: next ship may go on any 7–12 sector`);
      break;
    case 'claimCard':
      log(state, `${pl.name} uses ${name}`);
      state.decision = { kind: 'claim', player: p, level: e.level, left: e.count, source: 'ability' };
      break;
    case 'swap': {
      const [x, y] = a.sectors!;
      const secs = pl.sectors;
      [secs[x - 1], secs[y - 1]] = [secs[y - 1], secs[x - 1]];
      log(state, `${pl.name} uses ${name}: swaps sectors ${x} and ${y}`);
      break;
    }
    case 'buyCard':
      log(state, `${pl.name} uses ${name}`);
      takeFromMarket(state, p, a.ref!, a.tsector, 'exact');
      break;
    case 'chargeAnywhere': {
      const t = locate(state, p, a.target!);
      t.inst.charges++;
      log(state, `${pl.name} uses ${name}: charges ${def(t.inst.def).name}`);
      break;
    }
    case 'exchange': {
      const other = def(locate(state, p, a.target!).inst.def).name;
      exchange(state, p, a.uid, a.target!);
      log(state, `${pl.name} uses ${name}: exchanges places with ${other}`);
      break;
    }
  }
}

/** Exchange this card's position with a station card (p.26). Cards changing side keep charges up to the new side's capacity. */
function exchange(state: GameState, p: number, uid: string, targetUid: string): void {
  const pl = state.players[p];
  const me = locate(state, p, uid);
  const other = locate(state, p, targetUid);
  const meSec = pl.sectors[me.sector - 1];
  const otherSec = pl.sectors[other.sector - 1];
  if (me.station) {
    meSec.station = other.inst;
    otherSec.station = me.inst;
    return;
  }
  // me is deployed in its sector: it becomes the station card in the target's sector,
  // and the target becomes deployed where me was.
  const idx = meSec.deployed.findIndex(c => c.uid === uid);
  meSec.deployed[idx] = other.inst;
  otherSec.station = me.inst;
  me.inst.charges = Math.min(me.inst.charges, chargeCap(shipDef(me.inst.def).station.charge, state.n));
  other.inst.charges = Math.min(other.inst.charges, chargeCap(shipDef(other.inst.def).deployed.charge, state.n));
}

function log(state: GameState, msg: string): void {
  state.log.push(msg);
}
