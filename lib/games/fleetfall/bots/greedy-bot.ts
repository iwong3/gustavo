// Greedy one-step bot: scores each legal action by the resulting position.
// Good enough to play against while the rules are being checked; phase 3 replaces it.
import { def } from '../engine/cards';
import { WIN_VP, allocationSectors, applyAction, cardsOf, legalActions, previewSectors } from '../engine/engine';
import type { Preview } from '../engine/engine';
import type { Action, GameState, Side } from '../engine/types';

/** Chance per roll that a sector can be claimed (p.29: 12..17 of 36 for 1–6, 6..1 for 7–12). */
const REACH = [12, 13, 14, 15, 16, 17, 6, 5, 4, 3, 2, 1].map(x => x / 36);

function horizon(state: GameState): number {
  const lead = Math.max(...state.players.map(p => p.vp));
  return Math.min(10, Math.max(1.5, (WIN_VP - lead) / 4));
}

function vpWeight(state: GameState): number {
  const lead = Math.max(...state.players.map(p => p.vp));
  return 2 + (4 * lead) / WIN_VP;
}

function sideValue(side: Side, vpw: number): number {
  let v = (side.credits ?? 0) + (side.income ?? 0) * 3 + (side.vp ?? 0) * vpw;
  if (side.charge) v += 1.5;
  if (side.arrow) v += 1.5;
  if (side.claim) v += 4 * side.claim.level;
  if (side.buy) v += 2;
  return v;
}

/** Rough worth of player p's position, in credits. */
export function evaluate(state: GameState, p: number): number {
  if (state.phase === 'gameOver') return state.winner === p ? 1e6 : -1e6;
  const pl = state.players[p];
  const h = horizon(state);
  const vpw = vpWeight(state);
  let board = 0;
  for (const loc of cardsOf(pl)) {
    const d = def(loc.inst.def);
    if (d.type !== 'ship') continue;
    const reach = REACH[loc.sector - 1];
    board += loc.station ? sideValue(d.station, vpw) * reach : sideValue(d.deployed, vpw) * reach * (state.n - 1);
    board += loc.inst.charges * 0.8;
  }
  return pl.credits * 0.9 + pl.income * h * 0.7 + pl.vp * vpw + board * h;
}

function score(state: GameState, p: number): number {
  const others = state.players.map((_, i) => i).filter(i => i !== p);
  const rival = Math.max(...others.map(i => evaluate(state, i)));
  return evaluate(state, p) - 0.3 * rival;
}

function previewValue(state: GameState, pv: Preview): number {
  return pv.credits + pv.income * horizon(state) * 0.7 + pv.vp * vpWeight(state) + pv.charges * 1.2;
}

export function greedyAction(state: GameState, rnd: () => number = Math.random): Action {
  const d = state.decision!;
  const p = d.player;
  const legal = legalActions(state);
  if (legal.length === 1) return legal[0];

  const sectorsValue = (sectors: number[]) => previewValue(state, previewSectors(state, p, sectors));

  switch (d.kind) {
    case 'allocate': {
      const sum = sectorsValue(allocationSectors(state, 'sum'));
      const split = sectorsValue(allocationSectors(state, 'split'));
      return { kind: 'allocate', mode: sum > split ? 'sum' : 'split' };
    }
    case 'shift': {
      const alloc = state.alloc[p];
      if (alloc.mode !== 'sum') return { kind: 'pass' };
      let best: Action = { kind: 'pass' };
      let bestV = sectorsValue([alloc.target]);
      for (const a of legal) {
        if (a.kind !== 'shift') continue;
        const v = sectorsValue([alloc.target + a.by]) - 0.5;
        if (v > bestV) [best, bestV] = [a, v];
      }
      return best;
    }
    case 'preGain': {
      let best: Action = { kind: 'pass' };
      let bestV = 0.5;
      for (const a of legal) {
        if (a.kind !== 'double') continue;
        const v = sectorsValue([a.sector]);
        if (v > bestV) [best, bestV] = [a, v];
      }
      return best;
    }
    case 'arrow': {
      const v = (dir: number) => sectorsValue([d.from + dir]);
      return { kind: 'arrow', dir: v(1) >= v(-1) ? 1 : -1 };
    }
    case 'preRoll':
      return { kind: 'roll' }; // dice setting needs lookahead — phase 3
    case 'postRoll':
      return { kind: 'pass' };
  }

  // Everything else: try it and score the result.
  let best = legal[0];
  let bestV = -Infinity;
  for (const a of legal) {
    const v = score(applyAction(state, a, false), p) + rnd() * 0.5;
    if (v > bestV) [best, bestV] = [a, v];
  }
  return best;
}
