import type { GameState } from './types';

/** mulberry32 — the seed lives in the state so games replay deterministically. */
export function rand(state: GameState): number {
  let t = (state.rng = (state.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randInt(state: GameState, n: number): number {
  return Math.floor(rand(state) * n);
}

export function shuffle<T>(state: GameState, arr: T[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(state, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

export function rollDie(state: GameState): number {
  if (state.forceDice.length) return state.forceDice.shift()!;
  return 1 + randInt(state, 6);
}
