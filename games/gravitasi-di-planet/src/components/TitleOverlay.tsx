import { Play } from 'lucide-react';
import { PLANETS } from '../sim/data';

export type LabMode = 'free' | 'compare' | 'challenge' | 'multi';

interface TitleOverlayProps {
  onStart: (mode?: LabMode) => void;
}

export function TitleOverlay({ onStart }: TitleOverlayProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex flex-col items-center justify-between px-6 py-8 sm:py-12 pointer-events-none"
      style={{
        background:
          'linear-gradient(180deg, rgba(6, 12, 26, 0.30) 0%, rgba(6, 12, 26, 0.08) 46%, rgba(6, 12, 26, 0.34) 100%)',
      }}
    >
      {/* Top calm margin: subtle orbit mark */}
      <div className="w-full flex justify-center pt-1">
        <div className="flex items-center gap-3 text-xs font-medium tracking-wider text-amber-200/90 uppercase">
          {PLANETS.map((planet) => (
            <span key={planet.id} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block w-2 h-2 rounded-full"
                style={{ backgroundColor: planet.swatchColor }}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">{planet.name}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Center-upper negative-space lockup */}
      <div className="flex flex-col items-center text-center max-w-xl pointer-events-auto -mt-6 sm:-mt-10">
        {/* Bespoke SVG Science Emblem */}
        <svg
          width="88"
          height="88"
          viewBox="0 0 88 88"
          className="mb-3 drop-shadow-[0_6px_24px_rgba(0,0,0,0.45)]"
          aria-hidden="true"
        >
          {/* Orbital ring */}
          <ellipse
            cx="44"
            cy="46"
            rx="36"
            ry="12"
            transform="rotate(-18 44 46)"
            fill="none"
            stroke="#fbbf24"
            strokeWidth="2.4"
            strokeDasharray="6 4"
            opacity="0.9"
          />
          {/* Planet sphere */}
          <defs>
            <radialGradient id="logoPlanet" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#7dd3fc" />
              <stop offset="55%" stopColor="#0284c7" />
              <stop offset="100%" stopColor="#0c4a6e" />
            </radialGradient>
          </defs>
          <circle cx="44" cy="46" r="21" fill="url(#logoPlanet)" stroke="#0f172a" strokeWidth="2" />
          {/* Continent swoop */}
          <path d="M32 39 Q40 34 49 41 Q45 48 34 47 Z" fill="#4ade80" opacity="0.88" />
          <path d="M46 53 Q55 51 58 58 Q49 62 43 58 Z" fill="#4ade80" opacity="0.8" />
          {/* Falling golden apple / test sphere */}
          <line x1="44" y1="6" x2="44" y2="17" stroke="#fde68a" strokeWidth="2" strokeDasharray="2 3" />
          <circle cx="44" cy="21" r="5.5" fill="#f59e0b" stroke="#0f172a" strokeWidth="1.6" />
          {/* Front orbital arc */}
          <path
            d="M12 56 A36 12 -18 0 0 76 36"
            fill="none"
            stroke="#fbbf24"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </svg>

        <h1
          className="font-display font-extrabold tracking-tight text-white leading-[0.98]"
          style={{
            fontSize: 'clamp(2.35rem, 6.5vw, 4.1rem)',
            textShadow: '0 4px 20px rgba(2, 6, 23, 0.72)',
            textWrap: 'balance',
          }}
        >
          PLANET GRAVITY LAB
        </h1>

        <p
          className="mt-3 text-sm sm:text-base font-medium text-slate-100/95 max-w-md"
          style={{ textShadow: '0 2px 10px rgba(2, 6, 23, 0.8)' }}
        >
          Drop It. Explore Gravity. Discover the Universe!
        </p>

        <button
          type="button"
          data-start="true"
          onClick={() => onStart('free')}
          className="mt-7 inline-flex items-center gap-2.5 min-h-[52px] px-8 py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.97] text-slate-950 font-display font-bold text-lg shadow-[0_10px_30px_rgba(245,158,11,0.38)] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300/60"
        >
          <Play className="w-5 h-5 fill-slate-950" aria-hidden="true" />
          <span>Mulai Eksperimen</span>
        </button>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs sm:text-sm font-medium text-slate-100/90">
          <button
            type="button"
            onClick={() => onStart('compare')}
            className="underline decoration-amber-300/60 underline-offset-4 hover:text-amber-300 transition-colors cursor-pointer min-h-[36px] px-1"
          >
            Bandingkan 2 Planet
          </button>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onStart('challenge')}
            className="underline decoration-amber-300/60 underline-offset-4 hover:text-amber-300 transition-colors cursor-pointer min-h-[36px] px-1"
          >
            Mode Tantangan
          </button>
        </div>
      </div>

      {/* Bottom flat control hint */}
      <p
        className="text-xs font-medium text-slate-100/95 tracking-wide text-center whitespace-nowrap"
        style={{ textShadow: '0 2px 8px rgba(2, 6, 23, 0.85)' }}
      >
        Seret &amp; Lepas · Ayunkan untuk Lempar
      </p>
    </div>
  );
}
