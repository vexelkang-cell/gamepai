import { DIFFICULTY_LABELS, Difficulty, MatchFormat } from '../game/types';

interface TitleOverlayProps {
  difficulty: Difficulty;
  bestOf: MatchFormat;
  onSelectDifficulty: (d: Difficulty) => void;
  onSelectBestOf: (f: MatchFormat) => void;
  onStart: () => void;
}

export function TitleOverlay({
  difficulty,
  bestOf,
  onSelectDifficulty,
  onSelectBestOf,
  onStart,
}: TitleOverlayProps) {
  const difficulties: Difficulty[] = ['easy', 'medium', 'hard'];
  const formats: MatchFormat[] = [3, 5];

  return (
    <div className="fixed inset-0 z-20 flex flex-col items-center justify-between px-6 py-8 sm:py-10 pointer-events-none">
      {/* Upper Emblem Lockup sitting cleanly over calm arena space */}
      <div className="flex flex-col items-center text-center mt-2 sm:mt-4">
        {/* Bespoke inline SVG Title Lockup */}
        <svg
          viewBox="0 0 360 92"
          className="w-[290px] sm:w-[340px] h-auto drop-shadow-[0_10px_24px_rgba(4,9,20,0.85)]"
          role="img"
          aria-label="VEXEL PINGPONG"
        >
          {/* Subtle crossed-paddle / arc emblem behind wordmark */}
          <path
            d="M42 28 C120 4, 240 4, 318 28"
            fill="none"
            stroke="#DC2626"
            strokeWidth="3"
            strokeLinecap="round"
            opacity="0.88"
          />
          <circle cx="318" cy="28" r="5.5" fill="#F8FAFC" />
          <text
            x="180"
            y="62"
            textAnchor="middle"
            fill="#F8FAFC"
            fontFamily="Barlow Condensed, Arial Narrow, sans-serif"
            fontSize="58"
            fontWeight="800"
            letterSpacing="3"
          >
            VEXEL
          </text>
          <text
            x="180"
            y="86"
            textAnchor="middle"
            fill="#F59E0B"
            fontFamily="Barlow Condensed, Arial Narrow, sans-serif"
            fontSize="24"
            fontWeight="700"
            letterSpacing="9"
          >
            PINGPONG
          </text>
        </svg>

        <p className="mt-2 text-[11px] sm:text-xs font-semibold tracking-[0.22em] text-slate-200/90 hud-text-shadow">
          MASTER THE SPIN. CONTROL THE GAME.
        </p>
      </div>

      {/* Bottom Action Cluster sitting cleanly below table center */}
      <div className="w-full max-w-[330px] flex flex-col items-center gap-3.5 mb-1 pointer-events-auto">
        {/* Compact Segmented Controls for Difficulty & Format */}
        <div className="w-full flex flex-col gap-2 bg-[#091526]/88 border border-slate-700/70 rounded-xl p-2.5 shadow-[0_14px_32px_rgba(2,6,18,0.65)]">
          <div className="grid grid-cols-3 gap-1" role="group" aria-label="Tingkat Kesulitan">
            {difficulties.map((d) => {
              const active = difficulty === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => onSelectDifficulty(d)}
                  className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#1D63B8] text-white shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  {DIFFICULTY_LABELS[d]}
                </button>
              );
            })}
          </div>

          <div className="h-px bg-slate-700/50" />

          <div className="grid grid-cols-2 gap-1" role="group" aria-label="Format Pertandingan">
            {formats.map((f) => {
              const active = bestOf === f;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => onSelectBestOf(f)}
                  className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-slate-100 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  Best of {f}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          data-start="true"
          onClick={onStart}
          className="w-full min-h-[52px] rounded-xl bg-[#DC2626] hover:bg-[#EF4444] active:scale-[0.98] text-white font-display text-2xl font-bold tracking-wider shadow-[0_10px_28px_rgba(220,38,38,0.42)] transition-all cursor-pointer"
        >
          MAIN SEKARANG
        </button>

        {/* Flat borderless single-line control hint */}
        <p className="text-[11px] text-slate-300/85 text-center hud-text-shadow whitespace-nowrap">
          Geser jari untuk bet · Swipe cepat ke atas untuk Smash
        </p>
      </div>
    </div>
  );
}
