import React from 'react';
import { Play } from 'lucide-react';

interface TitleOverlayProps {
  onStart: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({ onStart }) => {
  return (
    <div
      className="fixed inset-0 z-30 flex flex-col items-center justify-between pointer-events-none safe-pt safe-pb px-6 py-8 md:py-12"
      aria-label="Layar Judul Tsunami Simulator 2D"
    >
      {/* Title Lockup floating cleanly over open sky negative space */}
      <div className="flex flex-col items-center text-center mt-2 md:mt-6">
        <svg
          width="68"
          height="38"
          viewBox="0 0 64 36"
          fill="none"
          aria-hidden="true"
          className="mb-2"
        >
          <path
            d="M4 28C16 28 19 8 36 8C44 8 47 13 47 18C47 22 42 24 38 22C34 20 35 14 40 14"
            stroke="#f8fafc"
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M6 31C22 31 32 23 58 29"
            stroke="#0284c7"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
          <circle cx="48" cy="9" r="2.2" fill="#f8fafc" />
          <circle cx="54" cy="14" r="1.6" fill="#f8fafc" />
        </svg>

        <h1
          className="font-display font-extrabold tracking-tight text-slate-900 leading-none"
          style={{
            fontSize: 'clamp(2.6rem, 7vw, 4.75rem)',
            textShadow: '0 2px 16px rgba(255, 255, 255, 0.72), 0 1px 0 rgba(255,255,255,0.9)',
          }}
        >
          TSUNAMI SIMULATOR 2D
        </h1>

        <p
          className="mt-2 font-mono text-xs sm:text-sm font-semibold tracking-[0.16em] text-slate-800 uppercase"
          style={{ textShadow: '0 1px 10px rgba(255, 255, 255, 0.8)' }}
        >
          CREATE THE WAVE. WATCH THE IMPACT.
        </p>

        <button
          type="button"
          data-start="true"
          onClick={(e) => {
            e.currentTarget.blur();
            onStart();
          }}
          className="pointer-events-auto mt-6 inline-flex items-center gap-2.5 min-h-[52px] px-8 py-3 rounded-xl bg-[#0c2d48] hover:bg-[#144368] active:scale-[0.98] text-white font-semibold text-base tracking-wide shadow-[0_8px_24px_rgba(12,45,72,0.38)] border border-sky-200/30 transition-all cursor-pointer whitespace-nowrap shrink-0"
        >
          <Play className="w-5 h-5 fill-current" />
          <span>MULAI SIMULASI</span>
        </button>
      </div>

      {/* Subtle borderless bottom hint */}
      <p
        className="text-[11px] sm:text-xs font-medium tracking-wide text-white/90 text-center"
        style={{ textShadow: '0 1px 4px rgba(0,0,0,0.65)' }}
      >
        Coastal Disaster Physics Laboratory · Tekan Enter atau tombol untuk mulai
      </p>
    </div>
  );
};
