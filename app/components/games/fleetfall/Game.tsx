import { useMediaQuery } from '@mui/material';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { greedyAction } from '@/lib/games/fleetfall/bots/greedy-bot';
import { def, shipDef } from '@/lib/games/fleetfall/engine/cards';
import { allocationSectors, applyAction, cardsOf, chargeNeed, legalActions, previewSectors, visibleSide } from '@/lib/games/fleetfall/engine/engine';
import type { Preview } from '@/lib/games/fleetfall/engine/engine';
import type { Action, GameState, MarketRef } from '@/lib/games/fleetfall/engine/types';
import { Tok } from './CardView';
import { Console, PLAYER_COLORS } from './Console';
import type { Fx } from './fx';
import { GameOver } from './GameOver';
import { ChargeCube, Die } from './icons';
import { StatRow } from './Stat';
import { FleetModal, Opponents } from './Opponents';
import { MiniFleet } from './MiniFleet';
import { ColoniesButton, ColonyGrid, Shipyard } from './Shipyard';
import { isKeyEvent, payTotals, summarize, totalsText } from './events';
import type { Totals } from './events';
import { actionGroup, decisionPrompt, groupLabel, optionLabel } from './labels';
import { useFleetfallSettings } from './settings-store';
import type { Pace } from './settings-store';
import { clearSave, writeSave } from '@/lib/games/fleetfall/save';

const ME = 0;

const BOT_DELAY: Record<Pace, number> = { fast: 120, watch: 380, step: 250 };
const DWELL = { roll: 700, pay: 1400, buy: 1600, ability: 1400, alloc: 0 } as const;
const FX_MS = 1700;

function previewText(p: Preview): string {
  return totalsText(p) || 'nothing';
}

function PreviewTokens({ p }: { p: Preview | Totals }) {
  if (!p.credits && !p.income && !p.vp && !p.charges) return <span className="pv-none">—</span>;
  return (
    <span className="pv">
      {p.credits > 0 && <Tok icon="credits" n={p.credits} />}
      {p.income > 0 && <Tok icon="income" n={p.income} />}
      {p.vp > 0 && <Tok icon="vp" n={p.vp} />}
      {p.charges > 0 && (
        <span className="tok">
          <ChargeCube filled color="blue" size={14} />
          <b>{p.charges}</b>
        </span>
      )}
    </span>
  );
}

function hitsFor(state: GameState, p: number): number[] {
  const a = state.alloc[p];
  if (!a || !state.dice) return [];
  return a.mode === 'sum' ? [a.target] : [state.dice[0], state.dice[1]];
}

const marketInst = (s: GameState, ref: MarketRef) => (ref.from === 'yard' ? s.yard[ref.level][ref.slot] : s.colonies[ref.sector - 1]);

/** Phones get a stacked layout: shipyard over a fleet dock, sheets instead of side panels. */
const NARROW = '(max-width: 760px)';

const deckTotal = (s: GameState) => s.decks[1].length + s.decks[2].length + s.decks[3].length;

/** Keyboard shortcuts for the common choices. */
const KEYS: Record<string, (a: Action) => boolean> = {
  r: a => a.kind === 'roll',
  s: a => a.kind === 'allocate' && a.mode === 'sum',
  d: a => a.kind === 'allocate' && a.mode === 'split',
  p: a => a.kind === 'pass',
};

let fxSeq = 0;

interface GameProps {
  initial: GameState;
  /** From a saved game, so the game-over chart covers the whole game. */
  initialVpHistory?: number[][];
  /** Leave the table — the game stays saved. */
  onQuit: () => void;
  onNewGame: () => void;
}

export function Game({ initial, initialVpHistory, onQuit, onNewGame }: GameProps) {
  const [state, setState] = useState(initial);
  const [group, setGroup] = useState<string | null>(null);
  const pace = useFleetfallSettings(s => s.pace);
  const autoDice = useFleetfallSettings(s => s.autoDice);
  const showLog = useFleetfallSettings(s => s.showLog);
  const fleetDetail = useFleetfallSettings(s => s.fleetDetail);
  const setSettings = useFleetfallSettings(s => s.set);
  const setPace = (p: Pace) => setSettings({ pace: p });
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState<{ id: number; lines: string[] } | null>(null);
  const [inspect, setInspect] = useState<number | null>(null);
  const [hover, setHover] = useState<number[] | null>(null);
  const [marketHover, setMarketHover] = useState<string | null>(null);
  const [fx, setFx] = useState<Fx[]>([]);
  const [undoStack, setUndoStack] = useState<GameState[]>([]);
  const [away, setAway] = useState<Totals | null>(null);
  const narrow = useMediaQuery(NARROW);
  const [sheet, setSheet] = useState<null | 'menu' | 'log'>(null);
  const [coloniesOpen, setColoniesOpen] = useState(false);
  /** Phone: a tapped shipyard card (uid guards against the slot refilling). */
  const [selected, setSelected] = useState<{ ref: MarketRef; uid: string } | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const prevRef = useRef<GameState>(initial);
  const awayFrom = useRef(0);
  const vpHistory = useRef<number[][]>(initialVpHistory ?? [initial.players.map(p => p.vp)]);
  /** Snapshot of vpHistory for the end screen — refs can't be read during render. */
  const [finalVp, setFinalVp] = useState<number[][] | null>(null);

  // Autosave: shortly after each change (bots move several times a second, so
  // debounce), and right away when the app is hidden or closed. A finished
  // game clears the slot.
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  useEffect(() => {
    if (state.phase === 'gameOver') {
      clearSave();
      return;
    }
    const t = setTimeout(() => writeSave(state, vpHistory.current), 400);
    return () => clearTimeout(t);
  }, [state]);
  useEffect(() => {
    const flush = () => {
      if (stateRef.current.phase !== 'gameOver') writeSave(stateRef.current, vpHistory.current);
    };
    const onVis = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  const d = state.decision;
  const myTurnToDecide = !!d && d.player === ME;
  // On opponents' turns, don't ask when neither choice pays anything (or auto-dice is on).
  const pointlessChoice = useMemo(() => {
    if (d?.kind !== 'allocate' || d.player !== ME || state.active === ME) return false;
    const empty = (mode: 'sum' | 'split') => Object.values(previewSectors(state, ME, allocationSectors(state, mode))).every(v => v === 0);
    return empty('sum') && empty('split');
  }, [state, d]);
  const botDecides =
    !!d &&
    (state.players[d.player].bot || ((autoDice || pointlessChoice) && d.kind === 'allocate' && d.player === ME && state.active !== ME));
  const humanDecides = myTurnToDecide && !botDecides;

  // React to every state change: floating rewards, key-moment pauses, away summary, VP history.
  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = state;
    if (prev === state || state.events.length < prev.events.length) return; // first render or undo
    const evs = state.events.slice(prev.events.length);

    vpHistory.current[state.turn - 1] = state.players.map(p => p.vp);
    if (state.phase === 'gameOver') setFinalVp(vpHistory.current.map(row => [...row]));

    // Floating numbers: per paying slot, and per changed resource counter.
    const items: Fx[] = [];
    for (const e of evs) {
      if (e.t !== 'pay') continue;
      const text = totalsText({ credits: e.credits, income: e.income, vp: e.vp, charges: e.charge ? 1 : 0 });
      if (text) items.push({ id: ++fxSeq, p: e.p, sector: e.sector, text });
    }
    state.players.forEach((pl, p) => {
      for (const res of ['credits', 'income', 'vp'] as const) {
        const delta = pl[res] - prev.players[p][res];
        if (delta) items.push({ id: ++fxSeq, p, res, text: `${delta > 0 ? '+' : ''}${delta}`, neg: delta < 0 });
      }
    });
    if (items.length) {
      const ids = new Set(items.map(i => i.id));
      setFx(f => [...f, ...items]);
      setTimeout(() => setFx(f => f.filter(x => !ids.has(x.id))), FX_MS);
    }

    // "While you were away": what your deployed ships earned between your turns.
    if (prev.active === ME && state.active !== ME) awayFrom.current = state.events.length;
    if (prev.active !== ME && state.active === ME) setAway(payTotals(state.events.slice(awayFrom.current), ME));
    if (evs.some(e => e.t === 'roll' && e.p === ME)) setAway(null);

    // Give the table time to read what opponents did.
    const key = evs.filter(isKeyEvent);
    if (pace !== 'fast' && key.some(e => e.p !== ME)) {
      const id = ++fxSeq;
      setHeld({ id, lines: summarize(state, evs, ME) });
      if (pace === 'watch') {
        const dwell = Math.max(...key.map(e => DWELL[e.t]));
        setTimeout(() => setHeld(h => (h?.id === id ? null : h)), dwell);
      }
    }
  }, [state, pace]);

  // Bots (and auto-dice) act on a timer, held back while a key moment is on screen.
  useEffect(() => {
    if (!botDecides || paused || held) return;
    const t = setTimeout(() => setState(s => (s.decision ? applyAction(s, greedyAction(s), false) : s)), BOT_DELAY[pace]);
    return () => clearTimeout(t);
  }, [state, botDecides, paused, held, pace]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [state.log.length, showLog, sheet]);

  const legal = useMemo(() => (humanDecides ? legalActions(state) : []), [state, humanDecides]);
  const groups = useMemo(() => {
    const m = new Map<string, Action[]>();
    for (const a of legal) m.set(actionGroup(a), [...(m.get(actionGroup(a)) ?? []), a]);
    return m;
  }, [legal]);
  const marketActions = useMemo(() => {
    const m = new Map<string, Action[]>();
    for (const a of legal) {
      if (a.kind === 'buy' || a.kind === 'take') m.set(JSON.stringify(a.ref), [...(m.get(JSON.stringify(a.ref)) ?? []), a]);
    }
    return m;
  }, [legal]);

  const act = useCallback(
    (a: Action) => {
      setUndoStack(u => [...u.slice(-30), state]);
      setGroup(null);
      setHover(null);
      setHeld(null);
      setSelected(null);
      setState(applyAction(state, a));
    },
    [state],
  );
  const choose = useCallback(
    (key: string) => {
      const opts = groups.get(key)!;
      if (opts.length === 1) act(opts[0]);
      else setGroup(key);
    },
    [groups, act],
  );
  const pickMarket = (ref: MarketRef) => {
    const opts = marketActions.get(JSON.stringify(ref))!;
    if (opts.length === 1) act(opts[0]);
    else setGroup(actionGroup(opts[0]));
  };

  // Undo is allowed only until something new is revealed (a roll or a shipyard refill).
  const lastSnap = undoStack[undoStack.length - 1];
  const canUndo = !!lastSnap && state.phase !== 'gameOver' && lastSnap.rng === state.rng && deckTotal(lastSnap) === deckTotal(state);
  const undo = useCallback(() => {
    if (!canUndo) return;
    setState(lastSnap);
    setUndoStack(u => u.slice(0, -1));
    setGroup(null);
    setHeld(null);
    setFx([]);
  }, [canUndo, lastSnap]);

  const stepBot = () => setState(s => (s.decision && s.players[s.decision.player].bot ? applyAction(s, greedyAction(s), false) : s));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (coloniesOpen) return e.key === 'Escape' && setColoniesOpen(false);
      if (inspect !== null || sheet || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if ((e.key === 'z' && (e.ctrlKey || e.metaKey)) || e.key.toLowerCase() === 'u') return undo();
      if (e.key === ' ' && held) {
        e.preventDefault();
        return setHeld(null);
      }
      const match = KEYS[e.key.toLowerCase()];
      const a = match && legal.find(match);
      if (a) act(a);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [legal, act, inspect, undo, held, sheet, coloniesOpen]);

  // Your charged abilities: glowing when charged, clickable when usable right now.
  const ready = useMemo(() => {
    const set = new Set<string>();
    for (const loc of cardsOf(state.players[ME])) {
      const side = visibleSide(loc);
      if (side?.ability && side.charge && loc.inst.charges >= chargeNeed(side.charge, state.n)) set.add(loc.inst.uid);
    }
    return set;
  }, [state]);
  const usable = useMemo(() => {
    const m = new Map<string, () => void>();
    if (group) return m;
    groups.forEach((opts, key) => {
      const a = opts[0];
      if ('uid' in a) m.set(a.uid, () => choose(key));
    });
    return m;
  }, [groups, group, choose]);

  const allocating = humanDecides && d?.kind === 'allocate' && !group;
  const canRoll = humanDecides && d?.kind === 'preRoll' && !group;
  // Phone: the selection is live only while that card is still in its slot.
  const sel = selected && marketInst(state, selected.ref)?.uid === selected.uid ? selected : null;
  const selDef = sel ? marketInst(state, sel.ref)!.def : null;
  const focusCard = narrow ? selDef : marketHover;
  const landing = useMemo(() => {
    if (!focusCard) return undefined;
    const sector = focusCard.startsWith('C') ? Number(focusCard.slice(1)) : shipDef(focusCard).sector;
    return { sector, incoming: focusCard };
  }, [focusCard]);

  // Phone: the shipyard is the main view, your fleet docked under it — a
  // strip, or (fleetDetail) the full fleet sharing the screen. A tapped card
  // previews its landing in whichever is showing.
  const buyingNow = humanDecides && marketActions.size > 0;
  const selectCard = (ref: MarketRef, uid: string) => setSelected({ ref, uid });
  // Full fleet in the dock: bring the landing sector into view when you pick a card.
  const dockRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!landing || !fleetDetail) return;
    dockRef.current?.querySelector('.slot.landing, .slot.blocked')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [landing, fleetDetail]);

  // Sum / split buttons flank the dice: Σ on the left, the two dice on the right.
  const allocButton = (mode: 'sum' | 'split') => {
    const secs = allocationSectors(state, mode);
    const pv = previewSectors(state, ME, secs);
    return (
      <button
        className={`alloc-btn alloc-${mode}`}
        onClick={() => act({ kind: 'allocate', mode })}
        onMouseEnter={() => setHover(secs)}
        onMouseLeave={() => setHover(null)}
        title={`${mode === 'sum' ? 'Take the sum' : 'Take each die'} (${mode === 'sum' ? 'S' : 'D'}) — ${previewText(pv)}`}
      >
        <span className="alloc-label">{mode === 'sum' ? `Σ ${secs[0]}` : `${secs[0]} + ${secs[1]}`}</span>
        <PreviewTokens p={pv} />
        <kbd>{mode === 'sum' ? 'S' : 'D'}</kbd>
      </button>
    );
  };

  const logLines = state.log.map((line, i) => {
    const cls = line.startsWith('—')
      ? 'log-turn'
      : line.startsWith('  ')
        ? 'log-pay'
        : / (buys|claims|uses|wins|reached) /.test(line)
          ? 'log-key'
          : '';
    return (
      <div key={i} className={cls}>
        {line}
      </div>
    );
  });

  const paceButtons = (
    <div className="pace" role="group" aria-label="Bot pace">
      {(['fast', 'watch', 'step'] as Pace[]).map(p => (
        <button
          key={p}
          className={pace === p ? 'on' : 'secondary'}
          onClick={() => setPace(p)}
          title={
            p === 'fast' ? 'Bots play without pausing' : p === 'watch' ? 'Pause briefly on rolls, payouts and purchases' : 'Wait for Continue (Space) at each key moment'
          }
        >
          {p}
        </button>
      ))}
    </div>
  );

  // Phone: what the tapped shipyard card would do.
  const selPanel = (() => {
    if (!sel || !selDef || !landing) return null;
    const cardDef = def(selDef);
    const canBuy = marketActions.has(JSON.stringify(sel.ref));
    const tooPoor = state.players[ME].credits < cardDef.cost;
    return (
      <div className="sel-panel">
        <span className="sel-name">
          {cardDef.name} <span className="muted">· {cardDef.cost}¢ → sector {landing.sector}</span>
        </span>
        {canBuy ? (
          <button onClick={() => pickMarket(sel.ref)}>{d?.kind === 'claim' ? 'Claim' : 'Buy'}</button>
        ) : (
          <span className="muted small">{buyingNow ? (tooPoor ? `need ${cardDef.cost}¢` : "can't take this one") : 'preview'}</span>
        )}
        <button
          className="secondary"
          onClick={() => setSelected(null)}
        >
          Back
        </button>
      </div>
    );
  })();

  const turnOrder = state.players.map((_, k) => (state.starter + k) % state.n);
  const lastOfRound = turnOrder[turnOrder.length - 1];

  const finalText =
    state.endTriggered && state.phase !== 'gameOver'
      ? `FINAL ROUND · ends after ${lastOfRound === ME ? 'your turn' : `${state.players[lastOfRound].name}'s turn`}`
      : null;

  const myConsole = (
    <Console
      state={state}
      p={ME}
      me={ME}
      hits={hitsFor(state, ME)}
      preview={hover ?? []}
      options={allocating ? { sum: allocationSectors(state, 'sum'), split: allocationSectors(state, 'split') } : undefined}
      landing={landing}
      ready={ready}
      usable={usable}
      fx={fx}
      mine
    />
  );

  const marketProps = {
    state,
    marketActions,
    onPick: pickMarket,
    onHover: setMarketHover,
    onSelect: narrow ? selectCard : undefined,
    selectedUid: sel?.uid,
    myCredits: state.players[ME].credits,
  };
  const shipyard = <Shipyard {...marketProps} />;

  // Colonies live in a panel (the shipyard shows a one-line summary). Picking
  // one closes it, so the landing preview / purchase is visible right away.
  const coloniesPanel = coloniesOpen && (
    <div className="overlay" onClick={() => setColoniesOpen(false)}>
      <div className="fleet-modal colony-modal" onClick={e => e.stopPropagation()}>
        <button className="close secondary" onClick={() => setColoniesOpen(false)} aria-label="Close">
          ✕
        </button>
        <h2 className="panel-title">Colonies</h2>
        <p className="muted small">VP when bought. A colony takes its sector for good — it never deploys, and nothing can be placed there after.</p>
        <ColonyGrid
          {...marketProps}
          onHover={() => {}}
          onPick={ref => {
            setColoniesOpen(false);
            pickMarket(ref);
          }}
          onSelect={
            narrow
              ? (ref, uid) => {
                  setColoniesOpen(false);
                  selectCard(ref, uid);
                }
              : undefined
          }
        />
      </div>
    </div>
  );

  return (
    <div className={`game${narrow ? ' narrow' : ''}`}>
      <div className="topbar">
        {!narrow && (
          <div className="logo">
            FLEET<span>FALL</span>
          </div>
        )}
        <div className="turn-strip" title="Turn order">
          <span className="round">R{state.round}</span>
          {turnOrder.map((p, k) => (
            <span key={p} className="turn-chip-wrap">
              {k > 0 && <span className="turn-sep">›</span>}
              <span
                className={`turn-chip${state.active === p ? ' now' : ''}`}
                style={{ '--pc': PLAYER_COLORS[p % PLAYER_COLORS.length] } as CSSProperties}
                title={state.players[p].name}
              >
                {p === ME ? 'You' : state.players[p].name.slice(0, 1)}
              </span>
            </span>
          ))}
        </div>
        {!narrow && finalText && <div className="final-round">{finalText}</div>}
        <ColoniesButton state={state} marketActions={marketActions} onOpen={() => setColoniesOpen(true)} compact={narrow} />
        {narrow ? (
          <div className="controls">
            {paused && (
              <button className="secondary" onClick={() => setPaused(false)}>
                ▶ Bots
              </button>
            )}
            <button className="secondary icon-btn" onClick={undo} disabled={!canUndo} aria-label="Undo">
              ↶
            </button>
            <button className="secondary icon-btn" onClick={() => setSheet('menu')} aria-label="Menu">
              ☰
            </button>
          </div>
        ) : (
          <div className="controls">
            {paceButtons}
            <button className="secondary" onClick={() => setPaused(v => !v)} title="Pause bots">
              {paused ? '▶' : '❚❚'}
            </button>
            {paused && (
              <button className="secondary" onClick={stepBot} disabled={!botDecides} title="Let the next bot make one move">
                Step
              </button>
            )}
            <button className="secondary" onClick={undo} disabled={!canUndo} title="Undo your last choice (U). Not possible once dice are rolled or the shipyard refills.">
              ↶ Undo
            </button>
            <label title="On opponents’ turns, pick sum vs. separate dice for you automatically">
              <input type="checkbox" checked={autoDice} onChange={e => setSettings({ autoDice: e.target.checked })} /> Auto dice
            </label>
            <button className="secondary" onClick={() => setSettings({ showLog: !showLog })}>
              {showLog ? 'Hide log' : 'Log'}
            </button>
            <button className="secondary" onClick={onQuit} title="Leave the table — your game is saved">
              Leave
            </button>
          </div>
        )}
      </div>
      {narrow && finalText && <div className="final-strip">{finalText}</div>}

      <div className="table-area">
        <div className="table">
          <Opponents state={state} me={ME} hitsFor={p => hitsFor(state, p)} onOpen={setInspect} fx={fx} />

          {narrow ? (
            <>
              <div className="center">{shipyard}</div>
              <div className={`fleet-dock${fleetDetail ? ' open' : ''}`}>
                <div className="dock-head" role="button" tabIndex={0} onClick={() => setSettings({ fleetDetail: !fleetDetail })}>
                  <StatRow player={state.players[ME]} p={ME} fx={fx} />
                  <span className="dock-toggle">{fleetDetail ? 'Less ▾' : 'Details ▴'}</span>
                </div>
                <div className="dock-body" ref={dockRef}>
                  {fleetDetail ? (
                    myConsole
                  ) : (
                    <MiniFleet
                      state={state}
                      p={ME}
                      hits={hitsFor(state, ME)}
                      options={allocating ? { sum: allocationSectors(state, 'sum'), split: allocationSectors(state, 'split') } : undefined}
                      landing={landing}
                      fx={fx}
                      onOpen={() => setSettings({ fleetDetail: true })}
                    />
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="center">{shipyard}</div>
          )}

          <div className={`action-bar${humanDecides ? ' yours' : ''}`}>
            <div className="ab-left">
              {held && (
                <div className={`moment${humanDecides ? ' small' : ''}`}>
                  {held.lines.map((l, i) => (
                    <div key={i}>{l}</div>
                  ))}
                </div>
              )}
              {(!held || humanDecides) && (
                <div className="prompt">
                  {!humanDecides && d && <span className="thinking" />}
                  {decisionPrompt(state, ME)}
                  {away && canRoll && (
                    <span className="away" title="Earned by your deployed ships since your last turn">
                      while away <PreviewTokens p={away} />
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="ab-center">
              {allocating && allocButton('sum')}
              {canRoll ? (
                <button className="roll-btn" onClick={() => act({ kind: 'roll' })} title="Shortcut: R">
                  <Die value={state.setDice[0] ?? 6} size={narrow ? 34 : 40} />
                  <Die value={state.setDice[1] ?? 6} size={narrow ? 34 : 40} />
                  <span>Roll</span>
                  <kbd>R</kbd>
                </button>
              ) : (
                <div className="dice" key={`${state.turn}-${state.dice?.join('')}`}>
                  {state.dice ? (
                    <>
                      <Die value={state.dice[0]} rolling size={narrow ? 36 : 44} />
                      <Die value={state.dice[1]} rolling size={narrow ? 36 : 44} />
                    </>
                  ) : (
                    <span className="muted dice-wait">—</span>
                  )}
                </div>
              )}
              {allocating && allocButton('split')}
            </div>

            <div className="ab-right">
              {held && pace === 'step' && !humanDecides && (
                <button className="continue" onClick={() => setHeld(null)}>
                  Continue <kbd>␣</kbd>
                </button>
              )}
              {narrow && !group && selPanel}
              {humanDecides && !(narrow && !group && selPanel) && (
                <div className="actions">
                  {group && groups.get(group) ? (
                    <>
                      <span className="muted">{groupLabel(state, groups.get(group)![0])}:</span>
                      {groups.get(group)!.map((a, i) => (
                        <button key={i} onClick={() => act(a)}>
                          {optionLabel(state, a)}
                        </button>
                      ))}
                      <button className="secondary" onClick={() => setGroup(null)}>
                        Back
                      </button>
                    </>
                  ) : (
                    Array.from(groups.entries()).map(([key, opts]) => {
                      const a = opts[0];
                      // Market picks are made by clicking cards; roll and allocation live by the dice.
                      if (a.kind === 'buy' || a.kind === 'take' || a.kind === 'roll' || a.kind === 'allocate') return null;
                      const shortcut = Object.entries(KEYS).find(([, m]) => m(a))?.[0];
                      return (
                        <button
                          key={key}
                          className={a.kind === 'pass' ? 'secondary' : 'ability-btn'}
                          onClick={() => choose(key)}
                          onMouseEnter={() => {
                            if (a.kind === 'arrow' && d?.kind === 'arrow') setHover([d.from + a.dir]);
                          }}
                          onMouseLeave={() => setHover(null)}
                          title={shortcut ? `Shortcut: ${shortcut.toUpperCase()}` : undefined}
                        >
                          {groupLabel(state, a)}
                          {opts.length > 1 ? ' …' : ''}
                          {shortcut && <kbd>{shortcut.toUpperCase()}</kbd>}
                        </button>
                      );
                    })
                  )}
                  {marketActions.size > 0 && !group && (
                    <span className="muted">{narrow ? 'tap a highlighted card' : '↑ pick a highlighted card'}</span>
                  )}
                </div>
              )}
            </div>
          </div>

          {!narrow && myConsole}
        </div>

        {showLog && !narrow && (
          <aside className="log" ref={logRef}>
            <h2 className="panel-title">Ship’s log</h2>
            {logLines}
          </aside>
        )}
      </div>

      {narrow && sheet && (
        <div className="overlay sheet-overlay" onClick={() => setSheet(null)}>
          <div className={`sheet sheet-${sheet}`} onClick={e => e.stopPropagation()} ref={sheet === 'log' ? logRef : undefined}>
            {sheet === 'menu' ? (
              <>
                <h2 className="panel-title">Bot pace</h2>
                {paceButtons}
                <div className="sheet-row">
                  <button className="secondary wide" onClick={() => setPaused(v => !v)}>
                    {paused ? '▶ Resume bots' : '❚❚ Pause bots'}
                  </button>
                  {paused && (
                    <button className="secondary wide" onClick={stepBot} disabled={!botDecides}>
                      Step one move
                    </button>
                  )}
                </div>
                <label className="sheet-row">
                  <span>
                    Auto dice
                    <span className="btn-hint muted">On opponents’ turns, pick sum vs. each die for you</span>
                  </span>
                  <input type="checkbox" checked={autoDice} onChange={e => setSettings({ autoDice: e.target.checked })} />
                </label>
                <button className="secondary wide" onClick={() => setSheet('log')}>
                  Ship’s log
                </button>
                <button className="secondary wide" onClick={onQuit}>
                  Leave table
                </button>
                <p className="muted small">Your game saves automatically.</p>
              </>
            ) : (
              <>
                <h2 className="panel-title">Ship’s log</h2>
                <div className="log-lines">{logLines}</div>
              </>
            )}
          </div>
        </div>
      )}

      {coloniesPanel}

      {inspect !== null && (
        <FleetModal state={state} p={inspect} me={ME} hits={hitsFor(state, inspect)} fx={fx} onClose={() => setInspect(null)} />
      )}

      {state.phase === 'gameOver' && finalVp && <GameOver state={state} me={ME} vpHistory={finalVp} onQuit={onQuit} onNewGame={onNewGame} />}
    </div>
  );
}
