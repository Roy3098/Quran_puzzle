const BAR_PALETTE = [
  '#7cb518',
  '#4a9be0',
  '#ffd23f',
  '#8b5cf6',
  '#ff7a00',
  '#528807',
  '#e5484d',
];

export function BarChart({
  values,
  labels,
  maxBaseline = 0,
  ariaLabel = 'Grafik batang',
}: {
  values: number[];
  labels: (string | number)[];
  maxBaseline?: number;
  ariaLabel?: string;
}) {
  const W = 600;
  const H = 170;
  const n = values.length;
  const mx = Math.max(maxBaseline, ...values, 1);
  const bw = W / n;

  return (
    <svg viewBox={`0 0 ${W} ${H + 26}`} className="q-chart" role="img" aria-label={ariaLabel}>
      {[0, 0.5, 1].map((g) => (
        <line
          key={g}
          x1="0"
          x2={W}
          y1={H - g * (H - 22)}
          y2={H - g * (H - 22)}
          className="gl"
        />
      ))}
      {values.map((v, i) => {
        const bh = ((H - 22) * v) / mx;
        const w = bw * 0.62;
        const x = i * bw + (bw - w) / 2;
        const lab = labels[i];
        const fill = BAR_PALETTE[i % BAR_PALETTE.length];
        return (
          <g key={i}>
            <rect
              x={x}
              y={H - bh}
              width={w}
              height={Math.max(bh, 4)}
              rx={Math.min(10, w / 2)}
              style={{ fill: v > 0 ? fill : 'var(--line)' }}
            />
            {n <= 7 && v > 0 && (
              <text x={x + w / 2} y={H - bh - 6} className="val">
                {v}
              </text>
            )}
            {lab !== '' && lab != null && (
              <text x={x + w / 2} y={H + 18} className="lab">
                {lab}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function LineChart({
  values,
  labels,
  ariaLabel = 'Grafik garis akurasi',
}: {
  values: (number | null)[];
  labels: (string | number)[];
  ariaLabel?: string;
}) {
  const W = 600;
  const H = 160;
  const n = values.length;
  const X = (i: number) => (n > 1 ? 24 + (i * (W - 48)) / (n - 1) : W / 2);
  const Y = (v: number) => H - 8 - (v / 100) * (H - 26);

  const pts = values
    .map((v, i) => (v == null ? null : ([X(i), Y(v)] as [number, number])))
    .filter((p): p is [number, number] => p !== null);

  return (
    <svg viewBox={`0 0 ${W} ${H + 26}`} className="q-chart" role="img" aria-label={ariaLabel}>
      {[0, 50, 100].map((g) => (
        <g key={g}>
          <line x1="0" x2={W} y1={Y(g)} y2={Y(g)} className="gl" />
          <text x="2" y={Y(g) - 4} className="lab" style={{ textAnchor: 'start' }}>
            {g}%
          </text>
        </g>
      ))}
      {pts.length ? (
        <>
          <polyline className="lnp" points={pts.map((p) => p.join(',')).join(' ')} />
          {pts.map((p, idx) => (
            <circle key={idx} cx={p[0]} cy={p[1]} r="5" className="dot" />
          ))}
        </>
      ) : (
        <text x={W / 2} y={H / 2} className="lab">
          Belum ada data
        </text>
      )}
      {labels.map((l, i) =>
        l !== '' && l != null ? (
          <text key={i} x={X(i)} y={H + 18} className="lab">
            {l}
          </text>
        ) : null,
      )}
    </svg>
  );
}

export function ProgressRing({
  progress,
  valueText,
  subText,
}: {
  progress: number;
  valueText: string | number;
  subText: string;
}) {
  const clamped = Math.max(0, Math.min(1, progress));
  return (
    <svg
      viewBox="0 0 120 120"
      className="w-[104px] h-[104px] sm:w-[120px] sm:h-[120px] shrink-0"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="qp-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7cb518" />
          <stop offset="60%" stopColor="#4a9be0" />
          <stop offset="100%" stopColor="#ffd23f" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="50" fill="none" stroke="var(--line)" strokeWidth="12" />
      <circle
        cx="60"
        cy="60"
        r="50"
        fill="none"
        stroke="url(#qp-ring-grad)"
        strokeWidth="12"
        strokeLinecap="round"
        strokeDasharray={`${(314.16 * clamped).toFixed(1)} 314.16`}
        transform="rotate(-90 60 60)"
      />
      <text
        x="60"
        y="62"
        textAnchor="middle"
        fill="var(--ink)"
        fontFamily="var(--hd)"
        fontSize="26"
        fontWeight="800"
      >
        {valueText}
      </text>
      <text x="60" y="80" textAnchor="middle" fill="var(--mut)" fontSize="10">
        {subText}
      </text>
    </svg>
  );
}

export function Heatmap35({ counts }: { counts: number[] }) {
  return (
    <div className="heat-grid" role="img" aria-label="Peta aktivitas 35 hari terakhir">
      {counts.map((w, i) => {
        const cls = w >= 100 ? 'l4' : w >= 50 ? 'l3' : w >= 20 ? 'l2' : w > 0 ? 'l1' : '';
        return <i key={i} className={`heat-cell ${cls}`} title={`${w} kata`} />;
      })}
    </div>
  );
}
