// Turning engine events into short summaries and totals for the UI.
import { def } from '@/lib/games/fleetfall/engine/cards';
import type { GameEvent, GameState } from '@/lib/games/fleetfall/engine/types';
import { abilityText } from './labels';

export interface Totals {
  credits: number;
  income: number;
  vp: number;
  charges: number;
}

export function payTotals(events: GameEvent[], p: number): Totals {
  const t = { credits: 0, income: 0, vp: 0, charges: 0 };
  for (const e of events) {
    if (e.t !== 'pay' || e.p !== p) continue;
    t.credits += e.credits;
    t.income += e.income;
    t.vp += e.vp;
    t.charges += e.charge ? 1 : 0;
  }
  return t;
}

export function totalsText(t: Totals): string {
  return [t.credits && `+${t.credits}¢`, t.income && `+${t.income} inc`, t.vp && `+${t.vp} VP`, t.charges && `+${t.charges}⚡`].filter(Boolean).join(' ');
}

const shortName = (id: string) => def(id).name;

/** Key moments worth pausing on: a roll, rewards paid, a purchase, an ability. */
export function isKeyEvent(e: GameEvent): boolean {
  return e.t === 'roll' || e.t === 'pay' || e.t === 'buy' || e.t === 'ability';
}

/** One line per moment: "Valor rolled 4 + 3", "Valor +3¢ · You +1¢", "Valor bought Klimuk → 5". */
export function summarize(state: GameState, events: GameEvent[], me: number): string[] {
  const name = (p: number) => (p === me ? 'You' : state.players[p].name);
  const out: string[] = [];
  const pays = events.filter(e => e.t === 'pay');
  for (const e of events) {
    if (e.t === 'roll') out.push(`${name(e.p)} ${e.reroll ? 'rerolled' : 'rolled'} ${e.dice[0]} + ${e.dice[1]}`);
    if (e.t === 'buy') out.push(`${name(e.p)} ${e.free ? 'claimed' : 'bought'} ${shortName(e.card)} → ${e.sector}`);
    if (e.t === 'ability') {
      const d = def(e.card);
      const side = d.type === 'ship' ? [d.station, d.deployed].find(s => s.ability?.effect.kind === e.kind) : undefined;
      out.push(`${name(e.p)} ⚡ ${side?.ability ? abilityText(side.ability.effect) : e.kind}`);
    }
  }
  if (pays.length) {
    const parts = state.players
      .map((_, p) => [p, totalsText(payTotals(pays, p))] as const)
      .filter(([, t]) => t)
      .map(([p, t]) => `${name(p)} ${t}`);
    if (parts.length) out.push(parts.join(' · '));
  }
  return out;
}
