import { describe, expect, it } from 'vitest';
import { greedyAction } from '../../lib/games/fleetfall/bots/greedy-bot';
import { seededRandom } from '../../lib/games/fleetfall/bots/random-bot';
import { applyAction, createGame } from '../../lib/games/fleetfall/engine/engine';

describe('greedy bot', () => {
  it('plays full 2–5 player games to a winner', () => {
    const rounds: number[] = [];
    for (let g = 0; g < 8; g++) {
      const n = 2 + (g % 4);
      const rnd = seededRandom(g);
      let s = createGame({ players: Array.from({ length: n }, (_, i) => ({ name: `G${i}`, bot: true })), seed: 500 + g });
      let steps = 0;
      while (s.phase !== 'gameOver' && steps++ < 20_000) s = applyAction(s, greedyAction(s, rnd), false);
      expect(s.phase).toBe('gameOver');
      rounds.push(s.round);
    }
    console.log('greedy game lengths (rounds):', rounds.join(', '));
  }, 120_000);
});
