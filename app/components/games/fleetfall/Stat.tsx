import type { PlayerState } from '@/lib/games/fleetfall/engine/types';
import type { Fx } from './fx';
import { CreditIcon, IncomeIcon, VpIcon } from './icons';

/**
 * A player's credits / income / VP — one look everywhere they appear
 * (opponent chips, fleet headers, the phone dock): icon + number in the
 * resource's colour, floating "+N" on change. Two sizes: md (yours, fleet
 * panels) and sm (opponent chips). Card rewards use Tok (CardView) instead.
 */

export type StatKind = 'credits' | 'income' | 'vp';
type Size = 'md' | 'sm';

const ICON = { credits: CreditIcon, income: IncomeIcon, vp: VpIcon };
const ICON_PX: Record<Size, number> = { md: 18, sm: 13 };
const TITLE: Record<StatKind, string> = {
  credits: 'Credits',
  income: 'Income — credits are topped up to this at the end of your turn',
  vp: 'Victory points',
};
const KINDS: StatKind[] = ['credits', 'income', 'vp'];

export function Stat({ kind, value, size = 'md', fx = [] }: { kind: StatKind; value: number; size?: Size; fx?: Fx[] }) {
  const Icon = ICON[kind];
  return (
    <span className={`stat stat-${kind} stat-${size}`} title={TITLE[kind]}>
      <Icon size={ICON_PX[size]} />
      <b>{value}</b>
      {fx.length > 0 && (
        <span className="fx-stack">
          {fx.map(f => (
            <span key={f.id} className={`fx-float${f.neg ? ' neg' : ''}`}>
              {f.text}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

/** All three stats for player `p`, with that player's floating changes. */
export function StatRow({ player, p, fx = [], size = 'md', className = '' }: { player: PlayerState; p: number; fx?: Fx[]; size?: Size; className?: string }) {
  return (
    <span className={`stat-row stat-row-${size} ${className}`}>
      {KINDS.map(k => (
        <Stat key={k} kind={k} value={player[k]} size={size} fx={fx.filter(f => f.p === p && f.res === k)} />
      ))}
    </span>
  );
}
