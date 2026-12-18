// Human-readable text for cards, actions and decisions.
import { def } from '@/lib/games/fleetfall/engine/cards';
import { cardsOf, chargeCap, chargeNeed, visibleSide } from '@/lib/games/fleetfall/engine/engine';
import type { Ability, Action, AbilityEffect, GameState, MarketRef, Side } from '@/lib/games/fleetfall/engine/types';

export function abilityText(e: AbilityEffect): string {
  switch (e.kind) {
    case 'gain':
      return [e.credits && `+${e.credits}¢`, e.income && `+${e.income} income`, e.vp && `+${e.vp} VP`].filter(Boolean).join(' ');
    case 'swap':
      return 'swap two of your sectors';
    case 'buyCard':
      return 'buy a card (exact cost)';
    case 'claimCard':
      return `claim ${e.count > 1 ? `${e.count}× ` : ''}L${e.level} ship`;
    case 'reroll':
      return 'reroll dice';
    case 'setDie':
      return 'set a die before rolling';
    case 'chargeAnywhere':
      return 'charge any of your cards';
    case 'othersLose':
      return `others lose ${e.credits}¢`;
    case 'placeHigh':
      return 'next ship → any sector 7–12';
    case 'youWin':
      return 'YOU WIN THE GAME';
    case 'exchange':
      return 'exchange with a station card';
    case 'double':
      return '2× one sector';
    case 'diceShift':
      return e.max === 2 ? 'sum +1 or +2' : 'sum +1';
  }
}

export function rewardParts(side: Side): string[] {
  const out: string[] = [];
  if (side.credits) out.push(`+${side.credits}¢`);
  if (side.income) out.push(`+${side.income} inc`);
  if (side.vp) out.push(`+${side.vp} VP`);
  if (side.arrow) out.push(side.arrow === 'left' ? '← sector' : side.arrow === 'right' ? 'sector →' : '← / → sector');
  if (side.claim) out.push(`claim L${side.claim.level}`);
  if (side.buy) out.push('extra buy');
  return out;
}

export function squaresText(side: Side, n: number, charges: number | null): string {
  if (!side.charge) return '';
  const cap = chargeCap(side.charge, n);
  const full = charges ?? 0;
  const boxes = Array.from({ length: cap }, (_, i) => (i < full ? '■' : '□'));
  if (side.charge.linked) return boxes.join('-');
  const need = chargeNeed(side.charge, n);
  return boxes.join(' ') + (need > 1 ? ` (${need})` : '');
}

export const COLOR_NAME = { blue: 'your turn', red: "others' turns", green: 'any turn' } as const;

export function cardName(id: string): string {
  return def(id).name;
}

export function marketName(s: GameState, ref: MarketRef): string {
  const inst = ref.from === 'yard' ? s.yard[ref.level][ref.slot] : s.colonies[ref.sector - 1];
  return inst ? def(inst.def).name : '?';
}

function cardByUid(s: GameState, uid: string): string {
  for (const p of s.players) {
    for (const sec of p.sectors) {
      for (const c of [sec.station, ...sec.deployed]) if (c?.uid === uid) return def(c.def).name;
    }
  }
  return uid;
}

/** The ability on a card's currently visible side. */
function abilityByUid(s: GameState, uid: string): Ability | undefined {
  for (const p of s.players) {
    const loc = cardsOf(p).find(l => l.inst.uid === uid);
    if (loc) return visibleSide(loc)?.ability;
  }
  return undefined;
}

export function actionGroup(a: Action): string {
  switch (a.kind) {
    case 'ability':
    case 'setDie':
    case 'reroll':
    case 'shift':
    case 'double':
      return `${a.kind}:${a.uid}`;
    case 'buy':
    case 'take':
      return `${a.kind}:${JSON.stringify(a.ref)}`;
    default:
      return JSON.stringify(a);
  }
}

/** Label for a group of actions (the button the player clicks first). */
export function groupLabel(s: GameState, a: Action): string {
  switch (a.kind) {
    case 'pass':
      return s.decision?.kind === 'buy' ? 'Skip buy' : 'Pass';
    case 'roll':
      return 'Roll';
    case 'allocate':
      return a.mode === 'sum' ? 'Sum' : 'Each die';
    case 'arrow': {
      const from = s.decision?.kind === 'arrow' ? s.decision.from : 0;
      return a.dir < 0 ? `◀ ${from - 1}` : `${from + 1} ▶`;
    }
    case 'ability':
    case 'setDie':
    case 'reroll':
    case 'shift':
    case 'double': {
      const ability = abilityByUid(s, a.uid);
      return ability ? `⚡ ${abilityText(ability.effect)}` : `Use ${cardByUid(s, a.uid)}`;
    }
    case 'buy':
      return `Buy ${marketName(s, a.ref)}`;
    case 'take':
      return `${s.decision?.kind === 'claim' ? 'Claim' : 'Buy'} ${marketName(s, a.ref)}`;
  }
}

/** Label for one option inside a group (the parameter choice). */
export function optionLabel(s: GameState, a: Action): string {
  switch (a.kind) {
    case 'setDie':
      return `Set a die to ${a.value}`;
    case 'reroll':
      return a.dice === 'both' ? 'Reroll both' : `Reroll die ${a.dice + 1} (${s.dice?.[a.dice]})`;
    case 'shift':
      return `Shift +${a.by}`;
    case 'double':
      return `Sector ${a.sector} twice`;
    case 'buy':
    case 'take':
      return a.sector ? `Place in sector ${a.sector}` : 'Place in its own sector';
    case 'ability':
      if (a.sectors) return `Swap ${a.sectors[0]} ↔ ${a.sectors[1]}`;
      if (a.ref) return `${marketName(s, a.ref)}${a.tsector ? ` → sector ${a.tsector}` : ''}`;
      if (a.target) return cardByUid(s, a.target);
      return 'Use it';
    default:
      return groupLabel(s, a);
  }
}

export function decisionPrompt(s: GameState, me: number): string {
  const d = s.decision;
  if (!d) return s.phase === 'gameOver' ? 'Game over' : '';
  const who = d.player === me ? 'You' : s.players[d.player].name;
  const yours = d.player === me;
  switch (d.kind) {
    case 'window':
      return yours ? 'Use an ability?' : `${who}: abilities…`;
    case 'preRoll':
      return yours ? 'Your roll' : `${who} rolling…`;
    case 'postRoll':
      return yours ? 'Reroll?' : `${who} rerolling…`;
    case 'allocate':
      return yours ? 'Sum or each die?' : `${who} choosing…`;
    case 'shift':
      return yours ? 'Shift the sum?' : `${who} shifting…`;
    case 'preGain':
      return yours ? 'Use 2×?' : `${who} collecting…`;
    case 'arrow':
      return yours ? `Arrow from ${d.from}` : `${who}: arrow…`;
    case 'claim':
      return yours ? `Claim a free L${d.level} ship` : `${who} claiming…`;
    case 'rewardBuy':
      return yours ? 'Extra buy (exact cost)' : `${who} buying…`;
    case 'buy':
      return yours ? 'Buy a ship — spends all ¢' : `${who} shopping…`;
  }
}
