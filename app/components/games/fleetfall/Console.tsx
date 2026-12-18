import type { CSSProperties } from 'react';
import { def } from '@/lib/games/fleetfall/engine/cards';
import { WIN_VP, isColony } from '@/lib/games/fleetfall/engine/engine';
import type { CardInst, GameState } from '@/lib/games/fleetfall/engine/types';
import { CardView } from './CardView';
import type { Fx } from './fx';
import { StatRow } from './Stat';

const REACH = [12, 13, 14, 15, 16, 17, 6, 5, 4, 3, 2, 1];
export const PLAYER_COLORS = ['#38bdf8', '#f472b6', '#a3e635', '#fb923c', '#c084fc'];

interface Props {
  state: GameState;
  p: number;
  me: number;
  /** Sectors this player allocated dice to on the current roll. */
  hits: number[];
  /** Sectors a hovered choice would reward (preview outline). */
  preview?: number[];
  /** While choosing dice: the sectors each option would pay, marked Σ (sum) and ⚂ (each die). */
  options?: { sum: number[]; split: number[] };
  /** A hovered shipyard card: where it would land, and which card it would deploy. */
  landing?: { sector: number; incoming: string };
  /** Cards whose ability is charged (glow) and those usable right now (click to use). */
  ready?: Set<string>;
  usable?: Map<string, () => void>;
  fx?: Fx[];
  compact?: boolean;
  /** The human's own fleet, docked at the bottom of the table. */
  mine?: boolean;
}

function FxFloat({ items }: { items: Fx[] }) {
  if (!items.length) return null;
  return (
    <span className="fx-stack">
      {items.map(f => (
        <span key={f.id} className={`fx-float${f.neg ? ' neg' : ''}`}>
          {f.text}
        </span>
      ))}
    </span>
  );
}

export function Console({ state, p, me, hits, preview = [], options, landing, ready, usable, fx = [], compact, mine }: Props) {
  const pl = state.players[p];
  const active = state.active === p;
  const color = PLAYER_COLORS[p % PLAYER_COLORS.length];
  const myFx = fx.filter(f => f.p === p);

  const card = (c: CardInst, show: 'station' | 'deployed') => (
    <CardView
      key={c.uid}
      inst={c}
      show={show}
      n={state.n}
      compact={compact && show === 'station'}
      glow={usable?.has(c.uid) ? 'usable' : ready?.has(c.uid) ? 'ready' : undefined}
      onClick={usable?.get(c.uid)}
    />
  );

  return (
    <section
      className={`console${active ? ' console-active' : ''}${p === me ? ' console-me' : ''}${compact ? ' console-compact' : ''}${mine ? ' console-mine' : ''}`}
      style={{ '--pc': color } as CSSProperties}
    >
      <header className="console-head">
        <span className="avatar">{pl.name.slice(0, 1)}</span>
        <span className="pname">{mine ? 'Your fleet' : `${pl.name}'s fleet`}</span>
        {active && <span className="badge">Active</span>}
        {state.starter === p && <span className="badge ghost">1st player</span>}
        <div className="res">
          <StatRow player={pl} p={p} fx={fx} />
          <span className="vp-track" title={`${pl.vp} of ${WIN_VP} VP`}>
            <span style={{ width: `${Math.min(100, (pl.vp / WIN_VP) * 100)}%` }} />
          </span>
        </div>
      </header>
      <div className="board">
        {pl.sectors.map((sec, i) => {
          const s = i + 1;
          const slotFx = myFx.filter(f => f.sector === s);
          const lands = landing?.sector === s;
          const blocked = lands && isColony(sec.station);
          return (
            <div
              key={i}
              className={[
                'slot',
                hits.includes(s) && 'hit',
                preview.includes(s) && 'preview',
                options?.sum.includes(s) && 'opt-sum',
                options?.split.includes(s) && 'opt-split',
                lands && (blocked ? 'blocked' : 'landing'),
                slotFx.length > 0 && 'paid',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {options && (options.sum.includes(s) || options.split.includes(s)) && (
                <span className="opt-tags">
                  {options.sum.includes(s) && <span className="opt-tag sum">Σ</span>}
                  {options.split.includes(s) && <span className="opt-tag split">⚂</span>}
                </span>
              )}
              <FxFloat items={slotFx} />
              <div className="tucked">
                {sec.deployed.map(c => card(c, 'deployed'))}
                {/* Preview: the current station card tucks up here when the hovered ship is bought. */}
                {lands && !blocked && sec.station && (
                  <div className="ghost" title="Would be deployed">
                    <CardView inst={sec.station} show="deployed" n={state.n} />
                  </div>
                )}
              </div>
              <div className="dock">
                {lands && (
                  <div className="landing-tag">
                    {blocked ? 'colony — blocked' : `▼ ${def(landing!.incoming).name}`}
                  </div>
                )}
                {sec.station && card(sec.station, 'station')}
              </div>
              <div className="slot-num" title={`Reachable in ${REACH[i]} of 36 rolls`}>
                <span>{s}</span>
                <span className="reach">
                  {Array.from({ length: Math.ceil(REACH[i] / 3) }, (_, k) => (
                    <i key={k} />
                  ))}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
