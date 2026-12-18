import { useEffect } from 'react';
import type { CSSProperties } from 'react';
import { def } from '@/lib/games/fleetfall/engine/cards';
import { WIN_VP } from '@/lib/games/fleetfall/engine/engine';
import type { GameState } from '@/lib/games/fleetfall/engine/types';
import { LEVEL_TINT } from './CardView';
import { Console, PLAYER_COLORS } from './Console';
import type { Fx } from './fx';
import { StatRow } from './Stat';

/** The player's latest purchase / ability, for the summary card. */
function lastMove(state: GameState, p: number): string | null {
  const name = state.players[p].name;
  for (let i = state.log.length - 1; i >= 0; i--) {
    const line = state.log[i];
    if (line.startsWith(`${name} buys `) || line.startsWith(`${name} claims `) || line.startsWith(`${name} uses `)) {
      return line.slice(name.length + 1);
    }
  }
  return null;
}

interface SummaryProps {
  state: GameState;
  p: number;
  hits: number[];
  fx: Fx[];
  onOpen: () => void;
}

function OpponentSummary({ state, p, hits, fx, onOpen }: SummaryProps) {
  const pl = state.players[p];
  const active = state.active === p;
  const thinking = state.decision?.player === p;
  const last = lastMove(state, p);
  const mine = fx.filter(f => f.p === p);
  const paid = new Set(mine.flatMap(f => (f.sector ? [f.sector] : [])));
  return (
    <button
      className={`opp${active ? ' opp-active' : ''}`}
      style={{ '--pc': PLAYER_COLORS[p % PLAYER_COLORS.length] } as CSSProperties}
      onClick={onOpen}
      title={`View ${pl.name}'s fleet`}
    >
      <div className="opp-head">
        <span className="avatar">{pl.name.slice(0, 1)}</span>
        <span className="pname">{pl.name}</span>
        {thinking && <span className="thinking" />}
        <StatRow className="opp-res" player={pl} p={p} fx={fx} size="sm" />
      </div>
      <div className="vp-track wide">
        <span style={{ width: `${Math.min(100, (pl.vp / WIN_VP) * 100)}%` }} />
      </div>
      <div className="mini-board">
        {pl.sectors.map((sec, i) => {
          const d = sec.station ? def(sec.station.def) : null;
          const level = d ? (d.type === 'colony' ? 'colony' : String(d.level)) : '0';
          return (
            <span
              key={i}
              className={`mini-slot${hits.includes(i + 1) ? ' hit' : ''}${paid.has(i + 1) ? ' paid' : ''}`}
              style={{ '--tint': LEVEL_TINT[level] } as CSSProperties}
            >
              <span className="mini-deployed">
                {sec.deployed.slice(0, 4).map(c => (
                  <i key={c.uid} />
                ))}
              </span>
              <span className="mini-station">{i + 1}</span>
            </span>
          );
        })}
      </div>
      <div className="opp-last">{last ?? <span className="muted">no purchases yet</span>}</div>
    </button>
  );
}

interface OpponentsProps {
  state: GameState;
  me: number;
  hitsFor: (p: number) => number[];
  onOpen: (p: number) => void;
  fx: Fx[];
}

export function Opponents({ state, me, hitsFor, onOpen, fx }: OpponentsProps) {
  return (
    <div className="opponents">
      {state.players.map((_, p) =>
        p === me ? null : <OpponentSummary key={p} state={state} p={p} hits={hitsFor(p)} fx={fx} onOpen={() => onOpen(p)} />,
      )}
    </div>
  );
}

interface ModalProps {
  state: GameState;
  p: number;
  me: number;
  hits: number[];
  fx: Fx[];
  onClose: () => void;
}

export function FleetModal({ state, p, me, hits, fx, onClose }: ModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay" onClick={onClose}>
      <div className="fleet-modal" onClick={e => e.stopPropagation()}>
        <button className="close secondary" onClick={onClose} aria-label="Close">
          ✕
        </button>
        <Console state={state} p={p} me={me} hits={hits} fx={fx} />
        <p className="muted small">Station cards (blue) pay on {state.players[p].name}'s turns; tucked deployed cards (red) pay on everyone else's — including yours.</p>
      </div>
    </div>
  );
}
