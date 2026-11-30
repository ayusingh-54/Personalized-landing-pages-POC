export function FernMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="currentColor" />
      <path d="M16 26V8" stroke="var(--mark-fg, #F4F1E8)" strokeWidth="2" strokeLinecap="round" />
      {[11, 15, 19, 23].map((y, i) => (
        <g key={y} stroke="var(--mark-fg, #F4F1E8)" strokeWidth="2" strokeLinecap="round" fill="none">
          <path d={`M16 ${y} q-${6 - i} -1 -${8 - i * 1.5} -${4 - i * 0.5}`} />
          <path d={`M16 ${y} q${6 - i} -1 ${8 - i * 1.5} -${4 - i * 0.5}`} />
        </g>
      ))}
    </svg>
  );
}
