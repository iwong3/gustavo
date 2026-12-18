import { SHIPS, def } from '../../lib/games/fleetfall/engine/cards';
import { applyAction, createGame, placeCard } from '../../lib/games/fleetfall/engine/engine';
import type { Action, CardDef, GameState, MarketRef } from '../../lib/games/fleetfall/engine/types';

const STARTERS = SHIPS.filter(s => s.level === 0).map(s => s.id);

/** Fresh game: starting ships only, 0 resources, player 0 about to roll. */
export function fresh(n = 2, seed = 1): GameState {
  const s = createGame({ players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, bot: true })), seed });
  s.players.forEach((p, i) => {
    p.credits = 0;
    p.income = 0;
    p.vp = 0;
    p.sectors = STARTERS.map(id => ({ station: { uid: `${id}-p${i}`, def: id, charges: 0 }, deployed: [] }));
  });
  s.starter = 0;
  s.active = 0;
  s.phase = 'preRoll';
  s.queue = [];
  s.decision = { kind: 'preRoll', player: 0 };
  s.log = [];
  return s;
}

let uidCounter = 0;

/** Station a copy of a card on a player's console (deploying what was there). Returns its uid. */
export function put(s: GameState, p: number, defId: string, sector?: number): string {
  const d = SHIPS.find(x => x.id === defId) ?? { sector: Number(defId.slice(1)) };
  const uid = `${defId}-t${uidCounter++}`;
  placeCard(s, p, { uid, def: defId, charges: 0 }, sector ?? d.sector);
  return uid;
}

/** Find a ship definition id by class name fragment and sector. */
export function ship(cls: string, sector: number, level?: number): string {
  const d = SHIPS.find(x => x.cls.includes(cls) && x.sector === sector && (level === undefined || x.level === level));
  if (!d) throw new Error(`No ${cls} in sector ${sector}`);
  return d.id;
}

/** The card definition a market reference points at. */
export function marketDef(s: GameState, ref: MarketRef): CardDef {
  const inst = ref.from === 'yard' ? s.yard[ref.level][ref.slot] : s.colonies[ref.sector - 1];
  return def(inst!.def);
}

export function act(s: GameState, a: Action): GameState {
  return applyAction(s, a);
}

export function roll(s: GameState, d1: number, d2: number): GameState {
  s.forceDice = [d1, d2];
  return act(s, { kind: 'roll' });
}

/** Allocate for every player in turn order; then the rewards resolve. */
export function allocate(s: GameState, ...modes: ('sum' | 'split')[]): GameState {
  for (const mode of modes) {
    if (s.decision?.kind === 'shift') s = act(s, { kind: 'pass' });
    s = act(s, { kind: 'allocate', mode });
  }
  if (s.decision?.kind === 'shift') s = act(s, { kind: 'pass' });
  return s;
}

export function charge(s: GameState, p: number, uid: string, n: number): void {
  for (const sec of s.players[p].sectors) {
    for (const c of [sec.station, ...sec.deployed]) if (c?.uid === uid) c.charges = n;
  }
}
