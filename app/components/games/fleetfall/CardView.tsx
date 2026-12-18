import type { CSSProperties } from 'react';
import { def } from '@/lib/games/fleetfall/engine/cards';
import { chargeCap } from '@/lib/games/fleetfall/engine/engine';
import type { CardInst, Side } from '@/lib/games/fleetfall/engine/types';
import { BoltIcon, ChargeCube, CreditIcon, IncomeIcon, ShipArt, VpIcon, shipKind } from './icons';
import { COLOR_NAME, abilityText } from './labels';

export const LEVEL_TINT: Record<string, string> = {
  '0': '#64748b',
  '1': '#14b8a6',
  '2': '#8b5cf6',
  '3': '#f59e0b',
  colony: '#84cc16',
};

export function Tok({ icon, n }: { icon: 'credits' | 'income' | 'vp'; n: number }) {
  const Icon = icon === 'credits' ? CreditIcon : icon === 'income' ? IncomeIcon : VpIcon;
  return (
    <span className={`tok tok-${icon}`}>
      <Icon size={16} />
      <b>{n}</b>
    </span>
  );
}

function Rewards({ side }: { side: Side }) {
  const items = [];
  if (side.credits) items.push(<Tok key="c" icon="credits" n={side.credits} />);
  if (side.income) items.push(<Tok key="i" icon="income" n={side.income} />);
  if (side.vp) items.push(<Tok key="v" icon="vp" n={side.vp} />);
  if (side.arrow) {
    items.push(
      <span key="a" className="arrow-tok" title="Also gain the rewards of the neighbouring sector">
        {side.arrow === 'left' ? '◀' : side.arrow === 'right' ? '▶' : '◀▶'}
      </span>,
    );
  }
  if (side.claim) items.push(<span key="cl" className="text-tok">Claim L{side.claim.level}</span>);
  if (side.buy) items.push(<span key="b" className="text-tok">Extra buy</span>);
  return items.length ? <div className="rewards">{items}</div> : null;
}

function Squares({ side, n, charges, color }: { side: Side; n: number; charges: number | null; color: 'blue' | 'red' }) {
  if (!side.charge) return null;
  const cap = chargeCap(side.charge, n);
  return (
    <div className={`squares${side.charge.linked ? ' linked' : ''}`} title={side.charge.linked ? 'Linked: fill all to use' : 'Each charge is one use'}>
      {Array.from({ length: cap }, (_, i) => (
        <ChargeCube key={i} filled={i < (charges ?? 0)} color={color} />
      ))}
    </div>
  );
}

function SideBand({ side, kind, n, charges }: { side: Side; kind: 'station' | 'deployed'; n: number; charges: number | null }) {
  const color = kind === 'station' ? 'blue' : 'red';
  const empty = !side.credits && !side.income && !side.vp && !side.arrow && !side.claim && !side.buy && !side.charge;
  return (
    <div className={`band band-${kind}`}>
      <Rewards side={side} />
      <Squares side={side} n={n} charges={charges} color={color} />
      {side.ability && (
        <div className={`ability ability-${side.ability.color}`} title={`Ability — usable on ${COLOR_NAME[side.ability.color]}`}>
          <BoltIcon /> {abilityText(side.ability.effect)}
        </div>
      )}
      {empty && !side.ability && <div className="muted small">no reward</div>}
    </div>
  );
}

interface Props {
  inst: CardInst;
  /** market: full card; station: the card in a console slot; deployed: the tucked red strip. */
  show: 'market' | 'station' | 'deployed';
  n: number;
  onClick?: () => void;
  highlight?: boolean;
  compact?: boolean;
  dim?: boolean;
  /** ready: ability charged · usable: can be used right now (click). */
  glow?: 'ready' | 'usable';
  /** Phone: the shipyard card you tapped. */
  selected?: boolean;
  onHover?: (hovering: boolean) => void;
}

export function CardView({ inst, show, n, onClick, highlight, compact, dim, glow, selected, onHover }: Props) {
  const d = def(inst.def);
  const level = d.type === 'colony' ? 'colony' : String(d.level);
  const tint = LEVEL_TINT[level];
  const cls = `card card-${show} lv-${level}${onClick ? ' clickable' : ''}${highlight ? ' highlight' : ''}${compact ? ' compact' : ''}${dim ? ' dim' : ''}${glow ? ` glow-${glow}` : ''}${selected ? ' selected' : ''}`;
  const hoverProps = onHover ? { onMouseEnter: () => onHover(true), onMouseLeave: () => onHover(false) } : {};
  const style = { '--tint': tint } as CSSProperties;

  if (d.type === 'colony') {
    const shortName = d.name;
    return (
      <div className={`${cls} colony`} style={style} onClick={onClick} title={d.name} {...hoverProps}>
        <div className="card-top">
          {show === 'market' && <span className="cost-badge">{d.cost}</span>}
          <span className="cname">{shortName}</span>
          {show === 'market' && <span className="sector-badge">{d.sector}</span>}
        </div>
        {!compact && <ShipArt kind="colony" tint={tint} height={show === 'market' ? 40 : 22} />}
        <div className="colony-vp">
          <Tok icon="vp" n={d.vp} />
          <span className="small">{show === 'market' ? 'on purchase' : 'colony'}</span>
        </div>
      </div>
    );
  }

  const name = d.name;
  if (show === 'deployed') {
    return (
      <div className={cls} style={style} onClick={onClick} title={`${d.name} (deployed) — ${d.cls}`}>
        <SideBand side={d.deployed} kind="deployed" n={n} charges={inst.charges} />
      </div>
    );
  }

  return (
    <div className={cls} style={style} onClick={onClick} title={`${d.name} — ${d.cls}`} {...hoverProps}>
      <div className="card-top">
        {show === 'market' && <span className="cost-badge">{d.cost}</span>}
        <span className="cname">{name}</span>
        {show === 'market' && <span className="sector-badge">{d.sector}</span>}
      </div>
      {!compact && <ShipArt kind={shipKind(d.cls)} tint={tint} height={show === 'market' ? 24 : 18} />}
      <SideBand side={d.station} kind="station" n={n} charges={show === 'station' ? inst.charges : null} />
      {show === 'market' && <SideBand side={d.deployed} kind="deployed" n={n} charges={null} />}
    </div>
  );
}
