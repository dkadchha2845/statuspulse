const TONES = {
  default: 'text-slate-900',
  good: 'text-emerald-700',
  bad: 'text-red-700',
  muted: 'text-slate-500',
};

/** A single number with a label, e.g. "Uptime (24h) — 99.31%". */
export default function StatCard({ label, value, hint, tone = 'default' }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
      <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${TONES[tone]}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
