import { describe, expect, it } from 'vitest';
import { COLONIES, SHIPS } from '../../lib/games/fleetfall/engine/cards';
import { createGame, legalActions } from '../../lib/games/fleetfall/engine/engine';
import { act, allocate, charge, fresh, marketDef, put, roll, ship } from './helpers';

describe('card data', () => {
  it('gives every ship its own name and a known class', () => {
    const names = SHIPS.map(s => s.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names.filter(n => n.startsWith('Ship '))).toEqual([]); // ran out of STAR_NAMES
    expect(SHIPS.filter(s => !s.cls)).toEqual([]);
  });
});

describe('setup (p.10)', () => {
  it('deals consoles, shipyard and turn-order bonuses', () => {
    for (let n = 2; n <= 5; n++) {
      const s = createGame({ players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, bot: true })), seed: n });
      expect(s.yard[1].length).toBe(6);
      expect(s.yard[2].length).toBe(6);
      expect(s.yard[3].length).toBe(6);
      expect(s.decks[1].length).toBe(48 - 6 - n);
      expect(s.colonies.filter(Boolean).length).toBe(12);
      // Every player stationed exactly one level 1 card, paid from 5 credits.
      s.players.forEach((p, i) => {
        const l1 = p.sectors.filter(x => SHIPS.find(d => d.id === x.station!.def)!.level === 1);
        expect(l1.length).toBe(1);
        const cost = SHIPS.find(d => d.id === l1[0].station!.def)!.cost;
        const k = (i - s.starter + n) % n;
        expect(p.credits).toBe(5 - cost + (k === 1 ? 1 : k === 2 ? 2 : 0));
        expect(p.income).toBe(k >= 3 ? 1 : 0);
      });
      // Starting player drew the highest sector.
      const sectorOf = (i: number) =>
        SHIPS.find(d => d.id === s.players[i].sectors.find(x => SHIPS.find(e => e.id === x.station!.def)!.level === 1)!.station!.def)!.sector;
      const best = Math.max(...s.players.map((_, i) => sectorOf(i)));
      expect(sectorOf(s.starter)).toBe(best);
    }
  });

  it('every level 1 card is affordable from 5 starting credits', () => {
    expect(SHIPS.filter(d => d.level === 1).every(d => d.cost <= 5)).toBe(true);
  });

  it('has the rulebook card counts', () => {
    expect(SHIPS.filter(d => d.level === 0).length).toBe(12);
    expect(SHIPS.filter(d => d.level === 1).length).toBe(48);
    expect(SHIPS.filter(d => d.level === 2).length).toBe(48);
    expect(SHIPS.filter(d => d.level === 3).length).toBe(36);
    expect(COLONIES.length).toBe(12);
  });
});

describe('allocating dice and gaining rewards (p.12-15)', () => {
  it('active player: separate dice give both station rewards', () => {
    let s = roll(fresh(), 5, 6);
    s = allocate(s, 'split', 'split');
    expect(s.players[0].credits).toBe(2); // starting ships 5 and 6: 1 credit each
  });

  it('active player: the sum gives the summed sector only', () => {
    let s = roll(fresh(), 5, 6);
    s = allocate(s, 'sum', 'split');
    expect(s.players[0].income).toBe(1); // starting ship 11: 1 income
    expect(s.players[0].credits).toBe(1); // no sector 5/6 credits; nothing affordable, so income raised 0 → 1
  });

  it('doubles taken separately pay the sector twice', () => {
    let s = roll(fresh(), 4, 4);
    s = allocate(s, 'split', 'split');
    expect(s.players[0].credits).toBe(2);
    s = roll(fresh(), 4, 4);
    s = allocate(s, 'sum', 'split');
    expect(s.players[0].credits).toBe(3); // starting ship 8
  });

  it('passive players gain only deployed (red) rewards, all of them in a stack', () => {
    let s = fresh();
    put(s, 1, ship('Lyra', 5)); // deploys P1's starting 5 (red: 1 credit)
    put(s, 1, ship('Lyra', 5)); // deploys the first Lyra (red: 1 credit)
    s = roll(s, 5, 6);
    s = allocate(s, 'split', 'split');
    expect(s.players[1].credits).toBe(2); // two deployed cards in sector 5; nothing deployed in 6
    expect(s.players[1].income).toBe(0);
  });

  it('allocation choices are independent per player', () => {
    let s = fresh();
    put(s, 1, ship('Lyra', 11)); // P1's starting 11 deployed: red 4 credits
    s = roll(s, 5, 6);
    s = allocate(s, 'split', 'sum');
    expect(s.players[0].credits).toBe(2);
    expect(s.players[1].credits).toBe(4);
  });
});

describe('arrows (p.19)', () => {
  it('chains without claiming any reward twice for one die', () => {
    let s = fresh();
    put(s, 0, ship('Vela', 7)); // station: 1 credit + arrow right
    put(s, 0, ship('Vela', 8)); // station: arrow both
    s = roll(s, 3, 4);
    s = allocate(s, 'sum', 'split');
    expect(s.decision?.kind).toBe('arrow');
    // Going back to 7 gains nothing (already claimed); going on to 9 gains the starting 9 (1 income).
    const back = act(s, { kind: 'arrow', dir: -1 });
    const fwd = act(s, { kind: 'arrow', dir: 1 });
    expect(back.players[0].credits).toBe(1);
    expect(back.players[0].income).toBe(0);
    expect(fwd.players[0].credits).toBe(1);
    expect(fwd.players[0].income).toBe(1);
  });

  it('a deployed arrow pulls in every deployed card of the neighbour sector', () => {
    let s = fresh();
    put(s, 1, ship('Vela', 12)); // P1 deploys starting 12 (red 5 credits); Vela red: 1 credit + arrow left
    put(s, 1, ship('Lyra', 12)); // deploys the Vela too
    put(s, 1, ship('Lyra', 11)); // deploys starting 11 (red 4 credits)
    s = roll(s, 6, 6);
    s = allocate(s, 'split', 'sum');
    // Sector 12 deployed: starting 12 (5) + Vela (1, arrow ←) → sector 11 deployed: starting 11 (4)
    expect(s.players[1].credits).toBe(10);
  });

  it('arrows into a colony give nothing on your own turn', () => {
    let s = fresh();
    put(s, 0, ship('Vela', 12));
    put(s, 0, 'C11');
    s = roll(s, 6, 6);
    s = allocate(s, 'sum', 'split');
    expect(s.players[0].credits).toBe(3); // Vela station 3 credits; colony 11 gives nothing
  });
});

describe('buying (p.13, p.15)', () => {
  it('spends all credits, stations the card, deploys the old one, then income tops up', () => {
    let s = fresh();
    s.players[0].credits = 9;
    s.players[0].income = 2;
    s = roll(s, 1, 1);
    s = allocate(s, 'split', 'split'); // +2 credits from starting ship 1 twice → 11
    expect(s.decision?.kind).toBe('buy');
    const opts = legalActions(s).filter(a => a.kind === 'buy');
    const pick = opts.find(a => a.kind === 'buy' && a.ref.from === 'yard' && a.ref.level === 1)!;
    if (pick.kind !== 'buy' || pick.ref.from !== 'yard') throw new Error();
    const bought = s.yard[1][pick.ref.slot]!;
    const sector = SHIPS.find(d => d.id === bought.def)!.sector;
    const old = s.players[0].sectors[sector - 1].station!;
    s = act(s, pick);
    const p = s.players[0];
    expect(p.sectors[sector - 1].station!.uid).toBe(bought.uid);
    expect(p.sectors[sector - 1].deployed.map(c => c.uid)).toContain(old.uid);
    expect(p.credits).toBe(2); // 0 after buying, raised to income 2
    expect(s.yard[1].every(Boolean)).toBe(true); // refilled
    expect(s.active).toBe(1);
  });

  it('cannot buy cards that cost more than your credits', () => {
    let s = fresh();
    s.players[0].credits = 0;
    s = roll(s, 1, 2);
    s = allocate(s, 'split', 'split'); // 2 credits
    const costs = legalActions(s).flatMap(a => (a.kind === 'buy' ? [marketDef(s, a.ref).cost] : []));
    expect(costs.every(c => c <= 2)).toBe(true);
  });

  it('income does nothing when credits are already at or above it', () => {
    let s = fresh();
    s.players[0].income = 1;
    s.players[0].credits = 0;
    s = roll(s, 3, 3);
    s = allocate(s, 'split', 'split'); // 2 credits, can't afford much — pass the buy
    if (s.decision?.kind === 'buy') s = act(s, { kind: 'pass' });
    expect(s.players[0].credits).toBe(2);
  });
});

describe('colonies (p.17)', () => {
  it('scores immediately, blocks the sector, but deployed cards still pay', () => {
    let s = fresh();
    s.players[0].credits = 20;
    s = roll(s, 6, 6);
    s = allocate(s, 'split', 'split');
    s = act(s, { kind: 'buy', ref: { from: 'colony', sector: 1 } });
    const p0 = s.players[0];
    expect(p0.vp).toBe(COLONIES[0].vp);
    expect(p0.sectors[0].deployed.length).toBe(1);
    expect(s.colonies[0]).toBeNull(); // not replaced

    // Next own turn: sector 1 station gives nothing; buying sector 1 cards is not allowed.
    s.active = 0;
    s.phase = 'preRoll';
    s.queue = [];
    s.decision = { kind: 'preRoll', player: 0 };
    s.players[0].credits = 50;
    s = roll(s, 1, 1);
    s = allocate(s, 'split', 'split');
    expect(s.players[0].credits).toBe(50);
    const sectors = legalActions(s).flatMap(a => (a.kind === 'buy' ? [a.sector ?? marketDef(s, a.ref).sector] : []));
    expect(sectors.length).toBeGreaterThan(0);
    expect(sectors).not.toContain(1);
  });

  it("an opponent's roll still pays your deployed cards in a colony sector", () => {
    let s = fresh();
    put(s, 1, 'C1'); // deploys P1's starting 1 (red: 1 credit)
    s = roll(s, 1, 2);
    s = allocate(s, 'split', 'split');
    expect(s.players[1].credits).toBe(1);
  });
});

describe('charges and abilities (p.20-27)', () => {
  it('gaining a charge reward places one cube, up to the squares available', () => {
    let s = fresh();
    const uid = put(s, 0, ship('Perseus', 1)); // 2 unlinked blue squares
    s = roll(s, 1, 1);
    s = allocate(s, 'split', 'split');
    const card = s.players[0].sectors[0].station!;
    expect(card.uid).toBe(uid);
    expect(card.charges).toBe(2);
  });

  it('linked squares with pips need different charges per player count', () => {
    const lynx = ship('Lynx', 12);
    for (const [n, need] of [[2, 4], [3, 3], [4, 2], [5, 2]] as const) {
      const s = fresh(n);
      s.decision = { kind: 'window', player: 0 };
      s.phase = 'window1';
      s.queue = [0];
      const uid = put(s, 0, lynx);
      charge(s, 0, uid, need - 1);
      expect(legalActions(s).some(a => a.kind === 'ability')).toBe(false);
      charge(s, 0, uid, need);
      const win = legalActions(s).find(a => a.kind === 'ability')!;
      const after = act(s, win);
      expect(after.phase).toBe('gameOver');
      expect(after.winner).toBe(0);
    }
  });

  it('charges move to the deployed side on deploy, capped by its squares', () => {
    const s = fresh();
    const uid = put(s, 0, ship('Perseus', 2)); // blue 2 squares, red 1 square
    charge(s, 0, uid, 2);
    put(s, 0, ship('Eridanus', 2));
    const deployed = s.players[0].sectors[1].deployed.find(c => c.uid === uid)!;
    expect(deployed.charges).toBe(1);
  });

  it('dice shift: with the sum, moves the rewarded sector to the right', () => {
    let s = fresh();
    const uid = put(s, 0, ship('Perseus', 1));
    charge(s, 0, uid, 2);
    s = roll(s, 3, 4);
    s = act(s, { kind: 'allocate', mode: 'sum' });
    expect(s.decision?.kind).toBe('shift');
    s = act(s, { kind: 'shift', uid, by: 2 }); // 7 → 9
    s = act(s, { kind: 'pass' });
    s = act(s, { kind: 'allocate', mode: 'split' });
    expect(s.players[0].income).toBe(1); // starting 9
    expect(s.players[0].credits).toBe(1); // not 3 (starting 7) — only income's top-up
  });

  it('dice shift is not offered when taking the dice separately', () => {
    let s = fresh();
    const uid = put(s, 0, ship('Perseus', 1));
    charge(s, 0, uid, 2);
    s = roll(s, 3, 4);
    s = act(s, { kind: 'allocate', mode: 'split' });
    expect(s.decision?.kind).toBe('allocate');
    expect(s.decision?.player).toBe(1);
  });

  it('set dice before rolling', () => {
    let s = fresh();
    const uid = put(s, 0, ship('Columba', 5));
    charge(s, 0, uid, 2);
    s = act(s, { kind: 'setDie', uid, value: 6 });
    s = act(s, { kind: 'setDie', uid, value: 6 });
    s = act(s, { kind: 'roll' });
    expect(s.dice).toEqual([6, 6]);
  });

  it('swap sectors moves station and deployed cards together', () => {
    let s = fresh();
    s.phase = 'window1';
    s.queue = [0, 1];
    s.decision = { kind: 'window', player: 0 };
    const uid = put(s, 0, ship('Musca', 5));
    charge(s, 0, uid, 1);
    const uids = (i: number) => [s.players[0].sectors[i].station!.uid, ...s.players[0].sectors[i].deployed.map(c => c.uid)];
    const before5 = uids(4);
    const before8 = uids(7);
    s = act(s, { kind: 'ability', uid, sectors: [5, 8] });
    expect(uids(7)).toEqual(before5);
    expect(uids(4)).toEqual(before8);
  });

  it('others lose credits, never below zero', () => {
    let s = fresh(3);
    s.phase = 'window1';
    s.queue = [0, 1, 2];
    s.decision = { kind: 'window', player: 0 };
    s.players[1].credits = 10;
    s.players[2].credits = 2;
    const uid = put(s, 0, ship('Scutum', 5));
    charge(s, 0, uid, 2);
    s = act(s, { kind: 'ability', uid });
    expect(s.players[1].credits).toBe(6);
    expect(s.players[2].credits).toBe(0);
  });

  it('blue abilities cannot be used on opponents’ turns, red ones only then', () => {
    const s = fresh();
    s.phase = 'window1';
    s.queue = [1];
    s.decision = { kind: 'window', player: 1 };
    const blue = put(s, 1, ship('Draco', 3)); // blue: gain 4 credits (2 linked)
    charge(s, 1, blue, 2);
    expect(legalActions(s).some(a => a.kind === 'ability')).toBe(false);
    const red = put(s, 1, ship('Draco', 6)); // deploys nothing useful; station side has no ability
    put(s, 1, ship('Lyra', 6)); // deploy Draco 6: red ability gain 2 credits
    charge(s, 1, red, 1);
    expect(legalActions(s).some(a => a.kind === 'ability' && a.uid === red)).toBe(true);
  });

  it('2x station gains one sector twice and does not charge itself', () => {
    let s = fresh();
    const uid = put(s, 0, ship('Carina', 12)); // blue 2x, 1 square; station 3 VP
    charge(s, 0, uid, 1);
    s = roll(s, 6, 6);
    s = act(s, { kind: 'allocate', mode: 'sum' });
    s = act(s, { kind: 'allocate', mode: 'split' });
    expect(s.decision?.kind).toBe('preGain');
    s = act(s, { kind: 'double', uid, sector: 12 });
    expect(s.players[0].vp).toBe(6);
    expect(s.players[0].sectors[11].station!.charges).toBe(0);
  });
});

describe('end of game (p.16)', () => {
  it('reaching 40 VP finishes the round; most VP wins', () => {
    let s = fresh(3);
    s.players[1].vp = 39;
    put(s, 1, ship('Phoenix', 6)); // deploy starting 6; Phoenix red is VP only when deployed — use a deployed VP card instead
    put(s, 1, ship('Lyra', 6)); // Phoenix 6 now deployed: red 1 VP
    s = roll(s, 6, 1);
    s = allocate(s, 'split', 'split', 'split');
    expect(s.players[1].vp).toBe(40);
    expect(s.endTriggered).toBe(true);
    expect(s.phase).not.toBe('gameOver');
    // Play out the round with passes.
    let guard = 0;
    while (s.phase !== 'gameOver' && guard++ < 100) {
      const legal = legalActions(s);
      s = act(s, legal.find(a => a.kind === 'roll') ?? legal.find(a => a.kind === 'pass') ?? legal[legal.length - 1]);
    }
    expect(s.phase).toBe('gameOver');
    expect(s.round).toBe(1);
  });

  it('ties play another full round', () => {
    let s = fresh(2);
    s.players[0].vp = 40;
    s.players[1].vp = 40;
    s.endTriggered = true;
    s.active = 1; // last player of the round
    s.decision = { kind: 'preRoll', player: 1 };
    s = roll(s, 1, 2);
    s = allocate(s, 'split', 'split');
    if (s.decision?.kind === 'buy') s = act(s, { kind: 'pass' });
    expect(s.phase).not.toBe('gameOver');
    expect(s.round).toBe(2);
  });
});
