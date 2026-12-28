import { BookOpen, FolderOpen, Rocket, Settings, Target, Wrench } from 'lucide-react';

interface TitleScreenProps {
  onQuickLaunch: () => void;
  onOpenBuilder: () => void;
  onOpenHangar: () => void;
  onOpenMissions: () => void;
  onOpenGuide: () => void;
  onOpenSettings: () => void;
  completedCount: number;
  totalMissions: number;
}

export function TitleScreen({
  onQuickLaunch,
  onOpenBuilder,
  onOpenHangar,
  onOpenMissions,
  onOpenGuide,
  onOpenSettings,
  completedCount,
  totalMissions,
}: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-5 sm:p-10 lg:p-14 bg-gradient-to-r from-[#040814]/88 via-[#040814]/38 to-transparent">
      {/* Top quiet utility row */}
      <div className="flex items-center justify-end gap-2 pointer-events-auto">
        <button
          type="button"
          onClick={onOpenMissions}
          className="hud-panel-subtle px-3 py-2 rounded-lg text-xs font-medium text-slate-200 hover:border-sky-400/60 hover:text-white transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          aria-label="Buka daftar misi"
        >
          <Target className="w-4 h-4 text-sky-400" />
          <span>
            Misi {completedCount}/{totalMissions}
          </span>
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="hud-panel-subtle p-2 rounded-lg text-slate-200 hover:border-sky-400/60 hover:text-white transition-colors cursor-pointer"
          aria-label="Pengaturan"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>

      {/* Main left-anchored title lockup over deep-space negative space */}
      <div className="max-w-lg pointer-events-auto my-auto">
        {/* Bespoke inline SVG emblem lockup */}
        <svg
          viewBox="0 0 380 120"
          className="w-full max-w-[360px] h-auto mb-4"
          role="img"
          aria-label="Rocket Builder: Journey to Space"
        >
          {/* Minimal orbital arc + emblem mark */}
          <path
            d="M 10 92 Q 70 18 168 38"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2"
            strokeOpacity="0.55"
          />
          <circle cx="168" cy="38" r="4" fill="#f97316" />
          <path
            d="M 18 54 L 30 14 L 42 54 L 30 46 Z"
            fill="#f8fafc"
          />
          <path d="M 24 46 L 30 58 L 36 46 Z" fill="#f97316" />
          <text
            x="54"
            y="48"
            fill="#f8fafc"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="40"
            letterSpacing="2"
          >
            ROCKET
          </text>
          <text
            x="16"
            y="90"
            fill="#38bdf8"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="40"
            letterSpacing="3"
          >
            BUILDER
          </text>
          <line x1="16" y1="102" x2="290" y2="102" stroke="#334155" strokeWidth="1.5" />
          <text
            x="16"
            y="117"
            fill="#cbd5e1"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="600"
            fontSize="12.5"
            letterSpacing="4.2"
          >
            JOURNEY TO SPACE
          </text>
        </svg>

        <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-7 max-w-md">
          Rakit roket multi-tahap dari bawah ke atas, uji kestabilan fisika, nyalakan mesin, dan tembus atmosfer menuju orbit Bumi.
        </p>

        {/* Primary & secondary menu actions */}
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <button
            type="button"
            data-start="true"
            onClick={onQuickLaunch}
            className="px-6 py-3.5 rounded-lg bg-orange-500 hover:bg-orange-400 active:bg-orange-600 text-slate-950 font-display font-bold text-base tracking-wide transition-colors flex items-center justify-center gap-2.5 whitespace-nowrap cursor-pointer min-h-[48px]"
          >
            <Rocket className="w-5 h-5" />
            Peluncuran Cepat
          </button>
          <button
            type="button"
            onClick={onOpenBuilder}
            className="px-6 py-3.5 rounded-lg hud-panel hover:border-sky-400/70 text-white font-display font-semibold text-base tracking-wide transition-colors flex items-center justify-center gap-2.5 whitespace-nowrap cursor-pointer min-h-[48px]"
          >
            <Wrench className="w-5 h-5 text-sky-400" />
            Rakit Roket
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenHangar}
            className="hud-panel-subtle px-4 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:border-sky-400/60 hover:text-white transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer min-h-[42px]"
          >
            <FolderOpen className="w-4 h-4 text-sky-400" />
            Hanggar Saya
          </button>
          <button
            type="button"
            onClick={onOpenGuide}
            className="hud-panel-subtle px-4 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:border-sky-400/60 hover:text-white transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer min-h-[42px]"
          >
            <BookOpen className="w-4 h-4 text-sky-400" />
            Panduan
          </button>
        </div>
      </div>

      {/* Single flat bottom control hint */}
      <div className="text-xs text-slate-400/90 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>Spasi / Enter Mulai</span>
        <span aria-hidden="true">·</span>
        <span>A / D atau Panah Kemudi</span>
        <span aria-hidden="true">·</span>
        <span>X Pisah Tahap</span>
        <span aria-hidden="true">·</span>
        <span>C Ganti Kamera</span>
      </div>
    </div>
  );
}
