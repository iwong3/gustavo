import type { CSSProperties } from 'react';
import { def } from '@/lib/games/fleetfall/engine/cards';
import type { CardInst, GameState, Side } from '@/lib/games/fleetfall/engine/types';
import { LEVEL_TINT } from './CardView';
import type { Fx } from './fx';
import { BoltIcon, CreditIcon, IncomeIcon, VpIcon } from './icons';

/**
 * Phone: your 12 sectors as a 6×2 strip, docked under the shipyard so you can
 * shop and see your fleet at once. Each tile sums what the sector pays — its
 * station card (blue, your turn) and every deployed card (red, others' turns).
 * A selected shipyard card previews the result in place (pink): the new station
 * rewards, and the outgoing station's deployed side added to the red total.
 */

interface Totals {
  credits: number;
  income: number;
  vp: number;
  /** Has an ability, arrow or text reward the numbers don't show. */
  extra: boolean;
}

const EMPTY: Totals = { credits: 0, income: 0, vp: 0, extra: false };

function add(t: Totals, side: Side): Totals {
  return {
    credits: t.credits + (side.credits ?? 0),
    income: t.income + (side.income ?? 0),
    vp: t.vp + (side.vp ?? 0),
    extra: t.extra || !!side.ability || !!side.arrow || !!side.claim || !!side.buy,
  };
}

function stationTotals(c: CardInst | null): Totals | 'colony' | null {
  if (!c) return null;
  const d = def(c.def);
  return d.type === 'colony' ? 'colony' : add(EMPTY, d.station);
}

function deployedTotals(cards: CardInst[]): Totals {
  return cards.reduce((t, c) => {
    const d = def(c.def);
    return d.type === 'ship' ? add(t, d.deployed) : t;
  }, EMPTY);
}

function Line({ t, kind }: { t: Totals; kind: 'station' | 'deployed' }) {
  const parts = [];
  if (t.credits) parts.push(<span key="c"><CreditIcon size={11} />{t.credits}</span>);
  if (t.income) parts.push(<span key="i"><IncomeIcon size={11} />{t.income}</span>);
  if (t.vp) parts.push(<span key="v"><VpIcon size={11} />{t.vp}</span>);
  if (t.extra) parts.push(<span key="x"><BoltIcon size={9} /></span>);
  return <div className={`mf-line mf-${kind}`}>{parts.length ? parts : <span className="mf-none">—</span>}</div>;
}

interface Props {
  state: GameState;
  p: number;
  hits: number[];
  options?: { sum: number[]; split: number[] };
  landing?: { sector: number; incoming: string };
  fx?: Fx[];
  /** Tap a tile: open the full fleet view. */
  onOpen: () => void;
}

export function MiniFleet({ state, p, hits, options, landing, fx = [], onOpen }: Props) {
  const pl = state.players[p];
  return (
    <div className="mini-fleet" role="button" tabIndex={0} onClick={onOpen} aria-label="Your fleet — tap for details">
      {pl.sectors.map((sec, i) => {
        const s = i + 1;
        const lands = landing?.sector === s;
        const blocked = lands && !!sec.station && def(sec.station.def).type === 'colony';
        const preview = lands && !blocked;
        // After the buy: the incoming card is the station; the old station tucks under.
        const station = preview ? stationTotals({ uid: 'preview', def: landing!.incoming, charges: 0 }) : stationTotals(sec.station);
        const deployed = preview && sec.station ? deployedTotals([...sec.deployed, sec.station]) : deployedTotals(sec.deployed);
        const tintDef = preview ? def(landing!.incoming) : sec.station ? def(sec.station.def) : null;
        const level = !tintDef ? '0' : tintDef.type === 'colony' ? 'colony' : String(tintDef.level);
        const paid = fx.some(f => f.p === p && f.sector === s);
        return (
          <div
            key={s}
            className={[
              'mf-tile',
              hits.includes(s) && 'hit',
              options?.sum.includes(s) && 'opt-sum',
              options?.split.includes(s) && 'opt-split',
              lands && (blocked ? 'blocked' : 'landing'),
              paid && 'paid',
            ]
              .filter(Boolean)
              .join(' ')}
            style={{ '--tint': LEVEL_TINT[level] } as CSSProperties}
          >
            <div className="mf-num">
              {s}
              {options?.sum.includes(s) && <i className="mf-tag sum">Σ</i>}
              {options?.split.includes(s) && <i className="mf-tag split">⚂</i>}
              {lands && <i className="mf-tag land">{blocked ? '✕' : '▼'}</i>}
            </div>
            {station === 'colony' ? <div className="mf-line mf-colony">colony</div> : station ? <Line t={station} kind="station" /> : <div className="mf-line mf-station"><span className="mf-none">—</span></div>}
            {deployed.credits || deployed.income || deployed.vp || deployed.extra ? <Line t={deployed} kind="deployed" /> : <div className="mf-line mf-deployed mf-empty" />}
          </div>
        );
      })}
    </div>
  );
}
