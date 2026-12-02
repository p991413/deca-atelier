import type { CSSProperties, ReactNode } from 'react';

export type IconName =
  | 'pulse' | 'users' | 'gear' | 'bolt' | 'box' | 'ship'
  | 'grid' | 'calendar' | 'shield' | 'search' | 'filter'
  | 'up' | 'check' | 'alert' | 'plus' | 'clock' | 'layers' | 'wave';

export type IconStyle = 'line' | 'duo' | 'solid' | 'pixel' | 'geo';

const PATH: Record<IconName, string> = {
  pulse: 'M2 13h4l2.5-6 3.5 12 3-8 2.4 4H22',
  users: 'M4 20v-1a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4v1M15.5 20v-1a4 4 0 0 0-2-3.4M16.8 6.4a3 3 0 0 1 0 5.5',
  gear: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4',
  bolt: 'M13 2 4 14h6l-1 8 9-12h-6l1-8z',
  box: 'M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM4 7.5l8 4.5 8-4.5M12 12v9',
  ship: 'M3 15l1.8 4.5h14.4L21 15M6 15V8h12v7M12 4v4M9 15v-4h6v4',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  calendar: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4',
  shield: 'M12 3l7 3v5c0 4-3 7-7 9-4-2-7-5-7-9V6l7-3z',
  search: 'M16.5 16.5 21 21',
  filter: 'M3 5h18l-7 8v6l-4 2v-8L3 5z',
  up: 'M12 19V5M5 12l7-7 7 7',
  check: 'M4 13l5 5L20 6',
  alert: 'M12 3 2.5 20h19L12 3zM12 9v4M12 17h.01',
  plus: 'M12 5v14M5 12h14',
  clock: 'M12 7v5l3.5 2',
  layers: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5',
  wave: 'M2 12c2 0 2-5 4-5s2 10 4 10 2-8 4-8 2 5 4 5',
};

const CIRCLE: Partial<Record<IconName, [number, number, number]>> = {
  users: [8, 9, 3],
  gear: [12, 12, 3],
  search: [11, 11, 6.2],
  clock: [12, 12, 8.2],
};

/* 8×8 dot matrices — a deliberately coarse, digital icon voice */
const MASK: Partial<Record<IconName, string[]>> = {
  pulse: ['........', '........', '..#.....', '..#..#..', '.##.#.#.', '##..#..#', '....#...', '........'],
  users: ['.##.....', '.##.##..', '....##..', '..####..', '.##.##..', '.##.##.#', '........', '........'],
  gear: ['..#..#..', '..###...', '.##.##..', '#.###.#.', '#.###.#.', '.##.##..', '..###...', '..#..#..'],
  bolt: ['....##..', '...##...', '..####..', '.####...', '....##..', '...##...', '..##....', '........'],
  box: ['..####..', '.##..##.', '##....##', '##....##', '##....##', '.##..##.', '..####..', '........'],
  grid: ['#######.', '#.....#.', '#.###.#.', '#.#.#.#.', '#.#.#.#.', '#.###.#.', '#.....#.', '#######.'],
  up: ['...##...', '..####..', '.######.', '...##...', '...##...', '...##...', '...##...', '........'],
  check: ['........', '......##', '.....##.', '....##..', '##.##...', '.####...', '..##....', '........'],
};

const GEO: Partial<Record<IconName, ReactNode>> = {
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" />
      <rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" />
    </>
  ),
  bolt: <polygon points="13,2 4,14 10,14 9,22 20,10 14,10 15,2" />,
  pulse: <polyline points="2,14 7,14 10,6 14,19 17,11 22,11" />,
  users: (
    <>
      <circle cx="8" cy="8" r="3.4" /><path d="M2.5 20.5a5.5 5.5 0 0 1 11 0" />
      <circle cx="17" cy="10" r="2.6" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3.4" />
      <rect x="10.6" y="2" width="2.8" height="4" /><rect x="10.6" y="18" width="2.8" height="4" />
      <rect x="2" y="10.6" width="4" height="2.8" /><rect x="18" y="10.6" width="4" height="2.8" />
    </>
  ),
  ship: (
    <>
      <path d="M3 15h18l-2 5H5z" /><rect x="6" y="7" width="12" height="6" /><rect x="11" y="2" width="2" height="5" />
    </>
  ),
  box: <path d="M12 2 21 7v10l-9 5-9-5V7z" />,
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" /><path d="M3 10h18M8 2v5M16 2v5" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" /><path d="M12 6v6l4 2" />
    </>
  ),
  layers: <path d="M12 2 22 8l-10 6L2 8zM2 14l10 6 10-6" />,
  filter: <path d="M2 4h20l-8 9v7l-4 2v-9z" />,
  up: <path d="M12 21V3M3 12l9-9 9 9" />,
  check: <path d="M2 13l5 6L22 4" />,
  alert: <path d="M12 2 23 21H1z" />,
  plus: <path d="M10 2h4v8h8v4h-8v8h-4v-8H2v-4h8z" />,
  shield: <path d="M12 2l8 3.5V11c0 5-4 8.5-8 11-4-2.5-8-6-8-11V5.5z" />,
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="7" /><rect x="15" y="17" width="7" height="2.6" transform="rotate(45 15 17)" />
    </>
  ),
  wave: <path d="M2 15c3 0 3-8 6-8s3 12 6 12 3-10 5-10 2 6 3 6" />,
};

export function Icon({
  name,
  style = 'line',
  size = 20,
  strokeWidth = 1.5,
  color,
  className,
  title,
}: {
  name: IconName;
  style?: IconStyle;
  size?: number;
  strokeWidth?: number;
  color?: string;
  className?: string;
  title?: string;
}) {
  const s: CSSProperties = { width: size, height: size, display: 'block', flex: '0 0 auto' };
  const common = {
    viewBox: '0 0 24 24',
    style: s,
    className,
    role: title ? 'img' : 'presentation',
    'aria-hidden': title ? undefined : true,
    'aria-label': title,
  } as const;
  const stroke = color ?? 'currentColor';

  if (style === 'pixel') {
    const rows = MASK[name] ?? MASK.grid!;
    return (
      <svg {...common} viewBox="0 0 8 8" shapeRendering="crispEdges">
        {rows.flatMap((row, y) =>
          row.split('').map((c, x) =>
            c === '#' ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={stroke} /> : null,
          ),
        )}
      </svg>
    );
  }

  if (style === 'solid') {
    return (
      <svg {...common} fill="none" stroke={stroke} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
        {CIRCLE[name] && <circle cx={CIRCLE[name]![0]} cy={CIRCLE[name]![1]} r={CIRCLE[name]![2]} fill={stroke} stroke="none" />}
        <path d={PATH[name]} />
      </svg>
    );
  }

  if (style === 'geo') {
    const node = GEO[name];
    return (
      <svg {...common} fill="none" stroke={stroke} strokeWidth={1.2} strokeLinecap="square" strokeLinejoin="miter">
        {node ?? <path d={PATH[name]} />}
      </svg>
    );
  }

  if (style === 'duo') {
    return (
      <svg {...common} fill="none">
        <circle cx="12" cy="12" r="10.4" fill={stroke} opacity={0.12} />
        <circle cx="12" cy="12" r="10.4" stroke={stroke} strokeOpacity={0.22} strokeWidth={0.9} />
        <path
          d={PATH[name]}
          stroke={stroke}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          transform="translate(12 12) scale(0.62) translate(-12 -12)"
        />
      </svg>
    );
  }

  const c = CIRCLE[name];
  return (
    <svg {...common} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {c && <circle cx={c[0]} cy={c[1]} r={c[2]} />}
      <path d={PATH[name]} />
    </svg>
  );
}

export const ICON_STYLES: { key: IconStyle; label: string; note: string }[] = [
  { key: 'line', label: '线性', note: '1.5px 描边，导航与表格默认' },
  { key: 'duo', label: '双色', note: '低透明度底 + 强调色描线' },
  { key: 'solid', label: '粗描', note: '3.2px 圆头，用于状态灯与主操作' },
  { key: 'pixel', label: '像素', note: '8×8 点阵，指标角标' },
  { key: 'geo', label: '几何', note: '1.2px 直角构图，图表容器' },
];

export const ICON_RAIL: IconName[] = ['pulse', 'users', 'grid'];