import { Link } from "wouter";

export default function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="mw-brand" aria-label="Movie Witcher">
      <svg viewBox="0 0 44 44" className="mw-brand__symbol" aria-hidden="true">
        <defs><linearGradient id="mw-mark-gradient" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#A78BFA" /><stop offset="1" stopColor="#22D3EE" /></linearGradient></defs>
        <path d="M22 2 40 12.5v19L22 42 4 31.5v-19L22 2Z" fill="url(#mw-mark-gradient)" />
        <path d="m11 14 5.5 15 5.5-9 5.5 9L33 14h-4.8l-2.7 8-3.5-6-3.5 6-2.7-8H11Z" fill="#10141C" />
      </svg>
      {!compact && <span className="mw-brand__name" dir="ltr">Movie<span>Witcher</span></span>}
    </Link>
  );
}
