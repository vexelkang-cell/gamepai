import { useEffect } from 'react';
import { Play, Grid } from 'lucide-react';

interface TitleScreenProps {
  completedCount: number;
  totalStars: number;
  maxStars: number;
  onStart: () => void;
  onOpenLevels: () => void;
}

export function TitleScreen({
  completedCount,
  totalStars,
  maxStars,
  onStart,
  onOpenLevels,
}: TitleScreenProps) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onStart]);

  return (
    <div className="fixed inset-0 z-20 flex flex-col items-center justify-between px-4 py-8 pointer-events-none">
      {/* Upper calm sky title emblem */}
      <div className="flex flex-col items-center text-center mt-2 sm:mt-5 pointer-events-auto">
        <svg
          viewBox="0 0 440 124"
          className="w-[330px] sm:w-[430px] h-auto drop-shadow-[0_6px_14px_rgba(15,23,42,0.34)]"
          role="img"
          aria-label="Vexel Bridge Builder"
        >
          {/* Steel truss arch emblem */}
          <path
            d="M42 44 Q220 -8 398 44"
            fill="none"
            stroke="#18222C"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M42 44 Q220 -8 398 44"
            fill="none"
            stroke="#F59E0B"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line x1="98" y1="29" x2="98" y2="46" stroke="#18222C" strokeWidth="4" />
          <line x1="158" y1="20" x2="158" y2="46" stroke="#18222C" strokeWidth="4" />
          <line x1="220" y1="16" x2="220" y2="46" stroke="#18222C" strokeWidth="4" />
          <line x1="282" y1="20" x2="282" y2="46" stroke="#18222C" strokeWidth="4" />
          <line x1="342" y1="29" x2="342" y2="46" stroke="#18222C" strokeWidth="4" />

          {/* Steel nameplate with generous rivet padding */}
          <rect
            x="16"
            y="44"
            width="408"
            height="62"
            rx="10"
            fill="#18222C"
            stroke="#F59E0B"
            strokeWidth="3"
          />
          <circle cx="29" cy="57" r="2.8" fill="#64748B" />
          <circle cx="411" cy="57" r="2.8" fill="#64748B" />
          <circle cx="29" cy="93" r="2.8" fill="#64748B" />
          <circle cx="411" cy="93" r="2.8" fill="#64748B" />
          <text
            x="220"
            y="84"
            textAnchor="middle"
            fill="#F8FAFC"
            fontFamily="'Barlow Condensed', sans-serif"
            fontWeight="800"
            fontSize="35"
            letterSpacing="2.4"
          >
            VEXEL BRIDGE BUILDER
          </text>
        </svg>
        <span className="mt-2 px-3 py-0.5 rounded bg-[#18222C]/82 text-[11px] font-bold tracking-[0.16em] text-[#F1F5F9] uppercase">
          Simulasi Konstruksi Jembatan 2D
        </span>
      </div>

      {/* Bottom clean action cluster over water negative space */}
      <div className="flex flex-col items-center gap-3 mb-2 pointer-events-auto">
        <div className="flex items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="flex items-center justify-center gap-2.5 px-8 py-3.5 min-h-[52px] rounded-xl bg-[#F59E0B] hover:bg-[#D97706] active:scale-95 text-[#111827] font-display font-extrabold text-xl tracking-wide shadow-[0_6px_0_#92400E,0_12px_24px_rgba(0,0,0,0.3)] transition-transform cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-5 h-5 fill-current" />
            MULAI
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenLevels();
            }}
            className="flex items-center justify-center gap-2 px-5 py-3.5 min-h-[52px] rounded-xl bg-[#18222C] hover:bg-[#243240] active:scale-95 text-[#F8FAFC] border border-[#3B4B5C] font-display font-bold text-lg tracking-wide shadow-[0_6px_0_#0D131A,0_12px_24px_rgba(0,0,0,0.28)] transition-transform cursor-pointer whitespace-nowrap shrink-0"
          >
            <Grid className="w-5 h-5" />
            LEVEL
          </button>
        </div>

        <p className="text-[11px] font-semibold text-[#F8FAFC] px-3 py-1 rounded bg-[#0F172A]/62 tracking-wide text-center">
          {completedCount}/20 Level · {totalStars}/{maxStars} Bintang · Tarik Titik untuk Membangun
        </p>
      </div>
    </div>
  );
}
