// Random bots play many full games; every state must satisfy the engine invariants.
import { describe, expect, it } from 'vitest';
import { randomAction, seededRandom } from '../../lib/games/fleetfall/bots/random-bot';
import { def } from '../../lib/games/fleetfall/engine/cards';
import { applyAction, cardsOf, chargeCap, createGame, visibleSide } from '../../lib/games/fleetfall/engine/engine';
import type { GameState } from '../../lib/games/fleetfall/engine/types';

function checkInvariants(s: GameState): void {
  const seen = new Set<string>();
  const add = (uid: string) => {
    expect(seen.has(uid), `duplicate card ${uid}`).toBe(false);
    seen.add(uid);
  };
  for (const lvl of [1, 2, 3] as const) {
    s.decks[lvl].forEach(c => add(c.uid));
    s.yard[lvl].forEach(c => c && add(c.uid));
  }
  s.colonies.forEach(c => c && add(c.uid));
  s.players.forEach(p => {
    expect(p.credits).toBeGreaterThanOrEqual(0);
    expect(p.sectors.length).toBe(12);
    for (const sec of p.sectors) {
      expect(sec.station).not.toBeNull();
      for (const d of sec.deployed) expect(def(d.def).type).toBe('ship'); // colonies never deploy
    }
    for (const loc of cardsOf(p)) {
      add(loc.inst.uid);
      expect(loc.inst.charges).toBeGreaterThanOrEqual(0);
      expect(loc.inst.charges).toBeLessThanOrEqual(chargeCap(visibleSide(loc)?.charge, s.n));
    }
  });
  // 132 ships + 12 colonies + 12 starters per player
  expect(seen.size).toBe(132 + 12 + 12 * s.n);
}

describe('fuzz: random games run to completion', () => {
  it('2–5 players, 120 games', () => {
    let finished = 0;
    for (let g = 0; g < 120; g++) {
      const n = 2 + (g % 4);
      const rnd = seededRandom(g + 1);
      let s = createGame({ players: Array.from({ length: n }, (_, i) => ({ name: `B${i}`, bot: true })), seed: 1000 + g });
      let steps = 0;
      while (s.phase !== 'gameOver' && steps < 20_000) {
        s = applyAction(s, randomAction(s, rnd), false);
        steps++;
        if (steps % 25 === 0) checkInvariants(s);
      }
      checkInvariants(s);
      if (s.phase === 'gameOver') {
        finished++;
        expect(s.winner).not.toBeNull();
      }
    }
    expect(finished).toBe(120);
  }, 120_000);
});
