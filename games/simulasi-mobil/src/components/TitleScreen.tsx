interface TitleScreenProps {
  onStart: () => void;
  onOpenLessons: () => void;
}

export function TitleScreen({ onStart, onOpenLessons }: TitleScreenProps) {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none"
      style={{
        background:
          'linear-gradient(180deg, rgba(9,14,26,0.68) 0%, rgba(9,14,26,0.12) 40%, rgba(9,14,26,0.22) 68%, rgba(9,14,26,0.82) 100%)',
      }}
    >
      {/* Top lockup */}
      <div className="safe-top safe-x pt-6 sm:pt-10 flex flex-col items-center text-center">
        <svg
          viewBox="0 0 500 104"
          className="w-[330px] sm:w-[460px] h-auto"
          role="img"
          aria-label="VEXEL DRIVE SCHOOL 3D"
        >
          {/* Emblem icon */}
          <g transform="translate(250, 26)">
            <circle cx="0" cy="0" r="19" fill="none" stroke="#f59e0b" strokeWidth="2.8" />
            <circle cx="0" cy="0" r="5" fill="#f8fafc" />
            <line x1="-15" y1="2" x2="-5" y2="0" stroke="#f8fafc" strokeWidth="2.8" strokeLinecap="round" />
            <line x1="15" y1="2" x2="5" y2="0" stroke="#f8fafc" strokeWidth="2.8" strokeLinecap="round" />
            <line x1="0" y1="16" x2="0" y2="5" stroke="#f8fafc" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M-8 -16 A18 18 0 0 1 8 -16" fill="none" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
          </g>
          <text
            x="250"
            y="72"
            textAnchor="middle"
            fill="#f8fafc"
            fontFamily="Chakra Petch, sans-serif"
            fontSize="29"
            fontWeight="700"
            letterSpacing="2"
            stroke="#090e1a"
            strokeWidth="4.5"
            paintOrder="stroke fill"
          >
            VEXEL DRIVE SCHOOL 3D
          </text>
          <text
            x="250"
            y="94"
            textAnchor="middle"
            fill="#f59e0b"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontSize="11"
            fontWeight="600"
            letterSpacing="2.4"
          >
            LEARN TO DRIVE. DRIVE WITH CONFIDENCE.
          </text>
        </svg>
      </div>

      {/* Bottom CTA region keeping center 3D live world completely visible */}
      <div className="safe-bottom safe-x pb-6 sm:pb-9 flex flex-col items-center gap-3 pointer-events-auto">
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full max-w-sm sm:max-w-md justify-center">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="w-full sm:w-auto px-8 py-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-display font-bold text-base tracking-wider shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          >
            Mulai Mengemudi
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenLessons();
            }}
            className="w-full sm:w-auto px-6 py-3.5 rounded-lg bg-slate-900/85 hover:bg-slate-800/90 border border-slate-400/35 text-slate-100 font-semibold text-sm tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-200"
          >
            Pilih Latihan
          </button>
        </div>

        <p className="text-[11px] sm:text-xs text-slate-200/85 hud-text-shadow text-center tracking-wide">
          WASD / Panah Kemudi · E Transmisi · Spasi Rem Tangan · H Klakson · Q/R Sein · I Mesin
        </p>
      </div>
    </div>
  );
}
