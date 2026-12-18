// Original SVG art: resource icons, dice, ship silhouettes. No game artwork is used.
import type { ReactNode } from 'react';

type IconProps = { size?: number };

export function CreditIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-label="credits">
      <defs>
        <linearGradient id="g-credit" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe27a" />
          <stop offset="1" stopColor="#d99a12" />
        </linearGradient>
      </defs>
      <polygon points="12,1.5 21.5,7 21.5,17 12,22.5 2.5,17 2.5,7" fill="url(#g-credit)" stroke="#7a4f00" strokeWidth="1.2" />
      <polygon points="12,6 16.8,8.8 16.8,15.2 12,18 7.2,15.2 7.2,8.8" fill="none" stroke="#7a4f00" strokeWidth="1.2" opacity="0.6" />
    </svg>
  );
}

export function IncomeIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-label="income">
      <defs>
        <radialGradient id="g-planet" cx="0.35" cy="0.35" r="0.8">
          <stop offset="0" stopColor="#a7f3d0" />
          <stop offset="0.6" stopColor="#10b981" />
          <stop offset="1" stopColor="#065f46" />
        </radialGradient>
      </defs>
      <clipPath id="c-ring-front">
        <rect x="0" y="12" width="24" height="12" />
      </clipPath>
      <ellipse cx="12" cy="12" rx="11" ry="3.6" fill="none" stroke="#6ee7b7" strokeWidth="1.4" transform="rotate(-18 12 12)" />
      <circle cx="12" cy="12" r="7" fill="url(#g-planet)" stroke="#064e3b" strokeWidth="0.8" />
      <ellipse cx="12" cy="12" rx="11" ry="3.6" fill="none" stroke="#6ee7b7" strokeWidth="1.4" transform="rotate(-18 12 12)" clipPath="url(#c-ring-front)" />
    </svg>
  );
}

export function VpIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-label="victory points">
      <defs>
        <linearGradient id="g-rocket" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#cbd5e1" />
        </linearGradient>
      </defs>
      <path d="M12 1.5 C16 5 16.5 10 15.5 15 H8.5 C7.5 10 8 5 12 1.5 Z" fill="url(#g-rocket)" stroke="#0f172a" strokeWidth="1" />
      <circle cx="12" cy="8.5" r="2" fill="#38bdf8" stroke="#0f172a" strokeWidth="0.8" />
      <path d="M8.5 11.5 L5 16.5 L8.8 15.5 Z M15.5 11.5 L19 16.5 L15.2 15.5 Z" fill="#f97316" stroke="#0f172a" strokeWidth="0.6" />
      <path d="M10 15.5 L12 21.5 L14 15.5 Z" fill="#fbbf24" />
    </svg>
  );
}

export function ChargeCube({ filled, color, size = 13 }: { filled: boolean; color: 'blue' | 'red'; size?: number }) {
  const stroke = color === 'blue' ? '#60a5fa' : '#f87171';
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" aria-label={filled ? 'charge' : 'empty charge square'}>
      <rect x="1" y="1" width="12" height="12" rx="2" fill="#0b1020" stroke={stroke} strokeWidth="1.5" />
      {filled && (
        <g>
          <polygon points="7,2.5 11.5,4.8 7,7.1 2.5,4.8" fill="#f5f3ff" />
          <polygon points="2.5,4.8 7,7.1 7,11.8 2.5,9.5" fill="#c4b5fd" />
          <polygon points="11.5,4.8 7,7.1 7,11.8 11.5,9.5" fill="#8b5cf6" />
        </g>
      )}
    </svg>
  );
}

export function BoltIcon({ size = 12 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden>
      <path d="M7 0.5 L2 7 H5.5 L4.5 11.5 L10 4.5 H6.5 Z" fill="currentColor" />
    </svg>
  );
}

const PIPS: Record<number, [number, number][]> = {
  1: [[2, 2]],
  2: [[1, 1], [3, 3]],
  3: [[1, 1], [2, 2], [3, 3]],
  4: [[1, 1], [3, 1], [1, 3], [3, 3]],
  5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]],
  6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]],
};

export function Die({ value, size = 40, rolling }: { value: number; size?: number; rolling?: boolean }) {
  return (
    <svg className={`die${rolling ? ' rolling' : ''}`} width={size} height={size} viewBox="0 0 40 40" aria-label={`die showing ${value}`}>
      <defs>
        <linearGradient id="g-die" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#c7d2fe" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="36" height="36" rx="8" fill="url(#g-die)" stroke="#312e81" strokeWidth="1.5" />
      {value === 1 ? (
        // The rocket face (a 1) from the physical dice, drawn as a small rocket.
        <g transform="translate(10 8) scale(0.85)">
          <path d="M12 1.5 C16 5 16.5 10 15.5 15 H8.5 C7.5 10 8 5 12 1.5 Z" fill="#ef4444" />
          <path d="M8.5 11.5 L5 16.5 L8.8 15.5 Z M15.5 11.5 L19 16.5 L15.2 15.5 Z" fill="#b91c1c" />
          <path d="M10 15.5 L12 21.5 L14 15.5 Z" fill="#f59e0b" />
        </g>
      ) : (
        PIPS[value]?.map(([x, y], i) => <circle key={i} cx={x * 9 + 2} cy={y * 9 + 2} r="3.4" fill="#1e1b4b" />)
      )}
    </svg>
  );
}

// ── Ship silhouettes ──────────────────────────────────────────────────────────

export type ShipKind = 'cargo' | 'mining' | 'carrier' | 'warship' | 'tug' | 'gate' | 'gun' | 'colony';

export function shipKind(cls: string): ShipKind {
  if (/Gate/.test(cls)) return 'gate';
  if (/Gun/.test(cls)) return 'gun';
  if (/Tug/.test(cls)) return 'tug';
  if (/Mining/.test(cls)) return 'mining';
  if (/Carrier/.test(cls) && !/Cargo/.test(cls)) return 'carrier';
  if (/Cargo|Tanker|Train/.test(cls)) return 'cargo';
  return 'warship';
}

const HULLS: Record<ShipKind, ReactNode> = {
  cargo: (
    <>
      <path d="M14 20 L70 17 L84 20 L84 26 L70 29 L14 26 Z" />
      <rect x="22" y="11" width="12" height="7" rx="1" />
      <rect x="36" y="11" width="12" height="7" rx="1" />
      <rect x="22" y="28" width="12" height="7" rx="1" />
      <rect x="36" y="28" width="12" height="7" rx="1" />
      <rect x="50" y="12" width="10" height="6" rx="1" />
    </>
  ),
  mining: (
    <>
      <path d="M18 18 L60 16 L72 20 L72 26 L60 30 L18 28 Z" />
      <path d="M72 21 L88 23 L72 25 Z" />
      <circle cx="40" cy="23" r="9" />
      <rect x="26" y="8" width="4" height="10" />
      <rect x="26" y="28" width="4" height="10" />
    </>
  ),
  carrier: (
    <>
      <path d="M8 19 L80 16 L90 21 L90 25 L80 30 L8 27 Z" />
      <path d="M30 16 L40 8 L52 8 L56 16 Z" />
      <rect x="14" y="22" width="60" height="1.6" fill="#0008" />
    </>
  ),
  warship: (
    <>
      <path d="M12 23 L36 14 L80 19 L92 23 L80 27 L36 32 Z" />
      <path d="M30 15 L22 5 L40 13 Z M30 31 L22 41 L40 33 Z" />
      <path d="M50 17 L58 10 L66 18 Z" />
    </>
  ),
  tug: (
    <>
      <path d="M28 15 L62 15 L70 23 L62 31 L28 31 Z" />
      <path d="M70 17 L84 13 L84 18 L74 21 Z M70 29 L84 33 L84 28 L74 25 Z" />
      <rect x="36" y="11" width="16" height="4" />
    </>
  ),
  gate: (
    <>
      <circle cx="50" cy="23" r="17" fill="none" strokeWidth="5" stroke="currentColor" />
      <circle cx="50" cy="23" r="10" fill="none" strokeWidth="1.5" stroke="currentColor" opacity="0.6" />
      <rect x="47" y="2" width="6" height="6" />
      <rect x="47" y="38" width="6" height="6" />
    </>
  ),
  gun: (
    <>
      <path d="M10 18 L50 16 L60 20 L60 26 L50 30 L10 28 Z" />
      <rect x="58" y="21" width="34" height="4" />
      <circle cx="36" cy="23" r="7" />
    </>
  ),
  colony: (
    <>
      <circle cx="50" cy="40" r="26" />
      <rect x="40" y="6" width="5" height="10" />
      <rect x="48" y="2" width="6" height="14" />
      <rect x="57" y="8" width="5" height="8" />
    </>
  ),
};

/** Silhouette with engine glow over a starfield; tint by level. */
export function ShipArt({ kind, tint, height = 46 }: { kind: ShipKind; tint: string; height?: number }) {
  return (
    <svg className="ship-art" viewBox="0 0 100 46" height={height} preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <radialGradient id={`neb-${tint.slice(1)}`} cx="0.7" cy="0.3" r="0.9">
          <stop offset="0" stopColor={tint} stopOpacity="0.55" />
          <stop offset="1" stopColor="#05070f" stopOpacity="1" />
        </radialGradient>
        <linearGradient id="g-hull" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e2e8f0" />
          <stop offset="1" stopColor="#64748b" />
        </linearGradient>
      </defs>
      <rect width="100" height="46" fill={`url(#neb-${tint.slice(1)})`} />
      {[[8, 6], [27, 40], [44, 4], [63, 37], [88, 8], [93, 33], [15, 33], [75, 42]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 0.9 : 0.5} fill="#fff" opacity={0.7} />
      ))}
      {kind !== 'gate' && kind !== 'colony' && (
        <ellipse cx="10" cy="23" rx="7" ry="3" fill="#7dd3fc" opacity="0.8" />
      )}
      <g fill="url(#g-hull)" color="#cbd5e1" stroke="#0f172a" strokeWidth="0.6">
        {HULLS[kind]}
      </g>
    </svg>
  );
}
