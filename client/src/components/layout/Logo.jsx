import { Link } from 'react-router';

/** `compact`: show only the icon on very narrow phones (used in the crowded app header). */
export default function Logo({ compact = false }) {
  return (
    <Link
      to="/"
      aria-label="StatusPulse home"
      className="flex shrink-0 items-center gap-2 font-semibold text-slate-900"
    >
      <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="#0f766e" />
        <path
          d="M5 17h6l3-7 4 13 3-6h6"
          fill="none"
          stroke="#fff"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className={compact ? 'hidden min-[420px]:inline' : undefined}>StatusPulse</span>
    </Link>
  );
}
