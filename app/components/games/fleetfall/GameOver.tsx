import { def } from '@/lib/games/fleetfall/engine/cards';
import { WIN_VP } from '@/lib/games/fleetfall/engine/engine';
import type { GameState } from '@/lib/games/fleetfall/engine/types';
import { PLAYER_COLORS } from './Console';

interface Props {
  state: GameState;
  me: number;
  /** VP of every player at the end of each turn (index = turn - 1). */
  vpHistory: number[][];
  onQuit: () => void;
  onNewGame: () => void;
}

function VpChart({ state, history }: { state: GameState; history: number[][] }) {
  const W = 520;
  const H = 200;
  const pad = { l: 30, r: 10, t: 10, b: 22 };
  const rows = history.filter(Boolean);
  const maxVp = Math.max(WIN_VP, ...rows.flat());
  const x = (i: number) => pad.l + (i / Math.max(1, rows.length - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => H - pad.b - (v / maxVp) * (H - pad.t - pad.b);
  return (
    <svg className="vp-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Victory points over the game">
      {[0, 10, 20, 30, 40].map(v => (
        <g key={v}>
          <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke={v === WIN_VP ? '#fbbf24' : '#2f3a5c'} strokeDasharray={v === WIN_VP ? '4 3' : undefined} />
          <text x={pad.l - 6} y={y(v) + 4} textAnchor="end" fontSize="10" fill="#8b95b5">
            {v}
          </text>
        </g>
      ))}
      <text x={W / 2} y={H - 4} textAnchor="middle" fontSize="10" fill="#8b95b5">
        turns
      </text>
      {state.players.map((_, p) => (
        <polyline
          key={p}
          fill="none"
          stroke={PLAYER_COLORS[p % PLAYER_COLORS.length]}
          strokeWidth={2.5}
          strokeLinejoin="round"
          points={rows.map((r, i) => `${x(i)},${y(r[p])}`).join(' ')}
        />
      ))}
    </svg>
  );
}

export function GameOver({ state, me, vpHistory, onQuit, onNewGame }: Props) {
  const winner = state.winner!;
  const buys = (p: number) => state.events.filter(e => e.t === 'buy' && e.p === p);
  const earned = (p: number) => state.events.filter(e => e.t === 'pay' && e.p === p).reduce((s, e) => s + (e.t === 'pay' ? e.credits : 0), 0);
  const ranked = state.players.map((pl, i) => ({ ...pl, i })).sort((a, b) => b.vp - a.vp);
  return (
    <div className="overlay">
      <div className="dialog gameover">
        <h2>{winner === me ? 'You win! Promoted to Admiral.' : `${state.players[winner].name} wins.`}</h2>
        <p className="muted">
          {state.round} rounds · {state.turn} turns
        </p>
        <VpChart state={state} history={vpHistory} />
        <table className="stats">
          <thead>
            <tr>
              <th />
              <th>VP</th>
              <th>Income</th>
              <th>Ships</th>
              <th>Colonies</th>
              <th>¢ earned</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map(p => (
              <tr key={p.i} className={p.i === winner ? 'win' : ''}>
                <td>
                  <span className="dot" style={{ background: PLAYER_COLORS[p.i % PLAYER_COLORS.length] }} />
                  {p.i === me ? 'You' : p.name}
                </td>
                <td>{p.vp}</td>
                <td>{p.income}</td>
                <td>{buys(p.i).filter(e => e.t === 'buy' && def(e.card).type === 'ship').length}</td>
                <td>{buys(p.i).filter(e => e.t === 'buy' && def(e.card).type === 'colony').length}</td>
                <td>{earned(p.i)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="gameover-actions">
          <button className="secondary" onClick={onQuit}>
            Back to games
          </button>
          <button onClick={onNewGame}>New game</button>
        </div>
      </div>
    </div>
  );
}
