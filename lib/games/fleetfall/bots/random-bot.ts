// Random-legal-move bot. Used for fuzz testing the engine, not for play strength.
import type { Action, GameState } from '../engine/types';
import { legalActions } from '../engine/engine';

export function randomAction(state: GameState, rnd: () => number = Math.random): Action {
  const legal = legalActions(state);
  const nonPass = legal.filter(a => a.kind !== 'pass');
  // Lean towards doing things so games actually progress.
  if (nonPass.length && (legal.length === nonPass.length || rnd() < 0.7)) {
    return nonPass[Math.floor(rnd() * nonPass.length)];
  }
  return legal[Math.floor(rnd() * legal.length)];
}

export function seededRandom(seed: number): () => number {
  let t = seed | 0;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let x = Math.imul(t ^ (t >>> 15), t | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
