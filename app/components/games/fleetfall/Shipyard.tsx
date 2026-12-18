import type { CSSProperties } from 'react';
import { def } from '@/lib/games/fleetfall/engine/cards';
import type { Action, CardInst, GameState, Level, MarketRef } from '@/lib/games/fleetfall/engine/types';
import { CardView, LEVEL_TINT } from './CardView';

export interface MarketProps {
  state: GameState;
  /** Human's legal market actions, keyed by JSON of the ref. */
  marketActions: Map<string, Action[]>;
  onPick: (ref: MarketRef) => void;
  /** Cards costing more than this are dimmed, so you can plan between turns. */
  myCredits: number;
  /** Hovering a card previews where it would land on your board (card id, or null). */
  onHover: (cardId: string | null) => void;
  /** Phone: tapping any card selects it (preview + confirm) instead of buying straight away. */
  onSelect?: (ref: MarketRef, uid: string) => void;
  selectedUid?: string;
}

function MarketCell({ p, mref, inst, compact }: { p: MarketProps; mref: MarketRef; inst: CardInst | null; compact?: boolean }) {
  if (!inst) return <div className="card empty-slot" />;
  const can = p.marketActions.has(JSON.stringify(mref));
  return (
    <CardView
      inst={inst}
      show="market"
      n={p.state.n}
      highlight={can}
      dim={!can && def(inst.def).cost > p.myCredits}
      compact={compact}
      selected={inst.uid === p.selectedUid}
      onClick={p.onSelect ? () => p.onSelect!(mref, inst.uid) : can ? () => p.onPick(mref) : undefined}
      onHover={p.onSelect ? undefined : h => p.onHover(h ? inst.def : null)}
    />
  );
}

/** Colonies, as one top-bar button: count, cheapest price (not on phones), and a "can buy" flag. Opens the colony panel. */
export function ColoniesButton({ state, marketActions, onOpen, compact }: { state: GameState; marketActions: Map<string, Action[]>; onOpen: () => void; compact?: boolean }) {
  const left = state.colonies.filter((c): c is CardInst => !!c);
  const cheapest = left.length ? Math.min(...left.map(c => def(c.def).cost)) : null;
  const canBuy = state.colonies.some((_, i) => marketActions.has(JSON.stringify({ from: 'colony', sector: i + 1 })));
  return (
    <button
      className={`colony-btn${canBuy ? ' can-buy' : ''}`}
      onClick={e => {
        e.stopPropagation();
        onOpen();
      }}
      title={`${left.length} colonies left — VP on purchase`}
    >
      <span className="colony-btn-label">Colonies</span>
      <span className="colony-btn-meta">
        {left.length}
        {!compact && cheapest !== null && ` · ${cheapest}¢+`}
      </span>
      {canBuy && <span className="colony-btn-buy">buy</span>}
    </button>
  );
}

/** The three ship rows. Colonies are bought from their own panel (top-bar button). */
export function Shipyard(props: MarketProps) {
  const { state } = props;
  return (
    <section className="shipyard">
      <div className="yard-main">
        <h2 className="panel-title">Shipyard</h2>
        {([1, 2, 3] as Level[]).map(level => (
          <div key={level} className="yard-row">
            <div className="deck" style={{ '--tint': LEVEL_TINT[level] } as CSSProperties} title={`${state.decks[level].length} cards left in the level ${level} deck`}>
              <span className="deck-level">L{level}</span>
              <span className="deck-count">{state.decks[level].length}</span>
            </div>
            <div className="row-cards">
              {state.yard[level].map((c, slot) => (
                <MarketCell key={c?.uid ?? `empty-${slot}`} p={props} mref={{ from: 'yard', level, slot }} inst={c} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** All 12 colony slots (shown in the Colonies panel). */
export function ColonyGrid(props: MarketProps) {
  return (
    <div className="colony-grid">
      {props.state.colonies.map((c, i) => (
        <MarketCell key={c?.uid ?? `empty-${i}`} p={props} mref={{ from: 'colony', sector: i + 1 }} inst={c} />
      ))}
    </div>
  );
}
