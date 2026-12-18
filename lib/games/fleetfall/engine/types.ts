// Core types for the Fleetfall rules engine.
// Rule decisions cite page numbers of the original rulebook (June 2018 edition).

export type Color = 'blue' | 'red' | 'green';
export type Level = 1 | 2 | 3;
export type Resource = 'credits' | 'income' | 'vp';

/**
 * Charge squares on one side of a card (p.20-21).
 * - Unlinked squares: hold up to `squares` cubes, each use spends 1.
 * - Linked squares: the ability needs every required square filled and spends them all.
 *   Squares with pips are required only at that player count; `need` maps player count →
 *   required squares (missing counts default to `squares`).
 */
export interface ChargeSpec {
  squares: number;
  linked: boolean;
  need?: Partial<Record<number, number>>;
}

export type AbilityEffect =
  | { kind: 'gain'; credits?: number; income?: number; vp?: number } // phases 1/5/7
  | { kind: 'swap' } // swap all cards of two of your sectors — own turn, 1/5/7 (p.24)
  | { kind: 'buyCard' } // extra buy at exact cost — own turn, 1/5/7 (p.24)
  | { kind: 'claimCard'; level: Level; count: number } // take free — own turn, 1/5/7 (p.24)
  | { kind: 'reroll' } // reroll one or both dice — own turn, phase 2 after rolling (p.25)
  | { kind: 'setDie' } // set a die instead of rolling it — own turn, phase 2 before rolling (p.26)
  | { kind: 'chargeAnywhere' } // place 1 charge on any of your cards — any turn, 1/5/7 (p.25)
  | { kind: 'othersLose'; credits: number } // other players lose credits — own turn, 1/5/7 (p.25)
  | { kind: 'placeHigh' } // next card may go on any 7–12 sector — own turn, 1/5/7 (p.25)
  | { kind: 'youWin' } // game ends, you win — any turn, 1/5/7 (p.26)
  | { kind: 'exchange' } // swap this card with any station card — any turn, 1/5/7 (p.26)
  | { kind: 'double' } // gain one sector's rewards twice — phase 4 before rewards (p.27)
  | { kind: 'diceShift'; max: 1 | 2 }; // shift the summed sector right — phase 3, sum only (p.23)

export interface Ability {
  color: Color;
  effect: AbilityEffect;
}

/** One half of a ship card: the station (blue) half or the deployed (red) half. */
export interface Side {
  credits?: number;
  income?: number;
  vp?: number;
  /** Gain the rewards of the neighbouring sector (p.19). 'both' = your choice of direction. */
  arrow?: 'left' | 'right' | 'both';
  /** Text reward: take ship card(s) of a level from the shipyard for free (p.18). */
  claim?: { level: Level; count: number };
  /** Text reward: an extra buy paying the exact cost (p.18). */
  buy?: boolean;
  /** Charge squares — gaining this side's reward also places 1 charge cube (p.20). */
  charge?: ChargeSpec;
  ability?: Ability;
}

export interface ShipDef {
  id: string;
  type: 'ship';
  name: string;
  cls: string;
  level: 0 | Level; // 0 = starting ship
  cost: number;
  sector: number;
  station: Side;
  deployed: Side;
  /** true only when the stats were checked against a real card. */
  verified: boolean;
}

export interface ColonyDef {
  id: string;
  type: 'colony';
  name: string;
  sector: number;
  cost: number;
  vp: number;
  verified: boolean;
}

export type CardDef = ShipDef | ColonyDef;

export interface CardInst {
  uid: string;
  def: string;
  /** Charge cubes on the card's currently visible side. */
  charges: number;
}

export interface Sector {
  station: CardInst | null;
  deployed: CardInst[];
}

export interface PlayerState {
  name: string;
  bot: boolean;
  credits: number;
  income: number;
  vp: number;
  sectors: Sector[]; // index 0 = sector 1
}

export type Phase =
  | 'window1'
  | 'preRoll'
  | 'postRoll'
  | 'allocate'
  | 'gain'
  | 'window5'
  | 'buy'
  | 'window7'
  | 'gameOver';

export type WindowPhase = 'window1' | 'window5' | 'window7';

/** Something a card reference in the market can point at. */
export type MarketRef = { from: 'yard'; level: Level; slot: number } | { from: 'colony'; sector: number };

export type Allocation = { mode: 'split' } | { mode: 'sum'; target: number };

/** Pending reward work for one player in phase 4. */
export type Work =
  | { t: 'visit'; sector: number; key: string }
  | { t: 'arrow'; from: number; key: string }
  | { t: 'claim'; level: Level; left: number }
  | { t: 'rewardBuy' };

export type Decision =
  | { kind: 'window'; player: number }
  | { kind: 'preRoll'; player: number }
  | { kind: 'postRoll'; player: number }
  | { kind: 'allocate'; player: number }
  | { kind: 'shift'; player: number }
  | { kind: 'preGain'; player: number }
  | { kind: 'arrow'; player: number; from: number; key: string }
  | { kind: 'claim'; player: number; level: Level; left: number; source: 'reward' | 'ability' }
  | { kind: 'rewardBuy'; player: number }
  | { kind: 'buy'; player: number };

export type Action =
  | { kind: 'pass' }
  | { kind: 'roll' }
  | { kind: 'setDie'; uid: string; value: number }
  | { kind: 'reroll'; uid: string; dice: 0 | 1 | 'both' }
  | { kind: 'allocate'; mode: 'sum' | 'split' }
  | { kind: 'shift'; uid: string; by: 1 | 2 }
  | { kind: 'double'; uid: string; sector: number }
  | { kind: 'arrow'; dir: -1 | 1 }
  | { kind: 'take'; ref: MarketRef; sector?: number } // claim / reward-buy / ability-buy target
  | { kind: 'buy'; ref: MarketRef; sector?: number }
  | {
      kind: 'ability';
      uid: string;
      // effect-specific parameters
      sectors?: [number, number]; // swap
      target?: string; // chargeAnywhere: card uid; exchange: station card uid
      ref?: MarketRef; // buyCard
      tsector?: number; // buyCard with placeHigh active
    };

/** Structured record of what happened, for the UI (animations, summaries, stats). */
export type GameEvent =
  | { t: 'roll'; p: number; dice: [number, number]; reroll: boolean }
  | { t: 'alloc'; p: number; mode: 'sum' | 'split'; sectors: number[] }
  | { t: 'pay'; p: number; sector: number; deployed: boolean; card: string; credits: number; income: number; vp: number; charge: boolean }
  | { t: 'buy'; p: number; card: string; sector: number; free: boolean }
  | { t: 'ability'; p: number; card: string; kind: AbilityEffect['kind'] };

export interface GameState {
  n: number;
  players: PlayerState[];
  starter: number;
  active: number;
  turn: number; // 1-based turn counter
  round: number;
  decks: Record<Level, CardInst[]>;
  yard: Record<Level, (CardInst | null)[]>;
  colonies: (CardInst | null)[]; // index = sector - 1
  dice: [number, number] | null;
  setDice: number[]; // dice values set by setDie abilities before the roll
  phase: Phase;
  /** Players still to act in the current simultaneous step (active first, then clockwise). */
  queue: number[];
  alloc: Record<number, Allocation>;
  /** Phase-4 reward work for the player at the head of `queue`; null until their 2x choice is made. */
  work: Work[] | null;
  visited: Record<string, string[]>; // key → card uids already rewarded this resolution
  noCharge: string[]; // uids that may not charge this phase (2x abilities can't charge themselves)
  doubles: number[]; // sectors chosen by 2x abilities for the player now gaining rewards
  placeHigh: boolean; // active player's next placed ship may go on any 7–12 sector
  decision: Decision | null;
  endTriggered: boolean;
  winner: number | null;
  rng: number;
  /** Test hook: forced dice results, consumed in order. */
  forceDice: number[];
  log: string[];
  events: GameEvent[];
}
