import React from 'react';
import { BookOpen, Globe, Play, RotateCcw, Settings, Users } from 'lucide-react';
import { NusantaraLogo } from './LogoSvg';

interface Props {
  hasSavedGame: boolean;
  onQuickStart: () => void;
  onContinue: () => void;
  onLocalSetup: () => void;
  onOnlineOpen: () => void;
  onSettingsOpen: () => void;
  onGuideOpen: () => void;
}

export const MainMenu: React.FC<Props> = ({
  hasSavedGame,
  onQuickStart,
  onContinue,
  onLocalSetup,
  onOnlineOpen,
  onSettingsOpen,
  onGuideOpen,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col items-center justify-between p-5 sm:p-8 pointer-events-none">
      {/* Top title crest anchored cleanly above the 3D centerpiece */}
      <div className="w-full max-w-md pt-2 sm:pt-4 pointer-events-auto animate-pop-in">
        <NusantaraLogo />
      </div>

      {/* Bottom compact action hub leaving the center 3D Nusantara board completely unobstructed */}
      <div className="w-full max-w-2xl pointer-events-auto animate-pop-in">
        <div
          className="rounded-2xl border border-[#c9922c]/45 p-4 sm:p-5 shadow-xl batik-frame"
          style={{ backgroundColor: 'rgba(248, 245, 239, 0.94)' }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={onQuickStart}
              className="flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl font-bold text-sm text-[#fff9eb] bg-[#0f766e] hover:bg-[#0b5d57] transition-colors cursor-pointer whitespace-nowrap shadow-sm"
            >
              <Play className="w-4 h-4 fill-current shrink-0" />
              MULAI PERMAINAN
            </button>

            <button
              type="button"
              disabled={!hasSavedGame}
              onClick={onContinue}
              className="flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl font-bold text-sm text-[#1f2421] bg-[#efe7d3] hover:bg-[#e5d9bc] disabled:opacity-45 disabled:cursor-not-allowed border border-[#c9922c]/40 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              LANJUTKAN PERMAINAN
            </button>

            <button
              type="button"
              onClick={onLocalSetup}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm text-[#1f2421] bg-white hover:bg-[#f2eee4] border border-[#1f2421]/15 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Users className="w-4 h-4 shrink-0 text-[#b84a32]" />
              MULTIPLAYER LOKAL
            </button>

            <button
              type="button"
              onClick={onOnlineOpen}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm text-[#1f2421] bg-white hover:bg-[#f2eee4] border border-[#1f2421]/15 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-4 h-4 shrink-0 text-[#1e3a5f]" />
              MULTIPLAYER ONLINE
            </button>
          </div>

          <div className="mt-3 pt-3 border-t border-[#1f2421]/10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5f665f]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onSettingsOpen}
                className="inline-flex items-center gap-1.5 font-semibold text-[#1f2421] hover:text-[#0f766e] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Settings className="w-3.5 h-3.5" />
                Pengaturan
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onGuideOpen}
                className="inline-flex items-center gap-1.5 font-semibold text-[#1f2421] hover:text-[#0f766e] transition-colors cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Panduan Bermain
              </button>
            </div>
            <span className="hidden sm:inline text-[#5f665f] whitespace-nowrap">
              2–6 Pemain · 40 Petak Nusantara · Rupiah
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
