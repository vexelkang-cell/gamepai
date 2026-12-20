import { Pause, Settings, Volume2, VolumeX } from 'lucide-react';
import { DIFFICULTY_LABELS, GameSnapshot, SHOT_COLORS } from '../game/types';

interface GameHUDProps {
  snapshot: GameSnapshot;
  onPause: () => void;
  onOpenSettings: () => void;
  onToggleSound: () => void;
  onQuickServe: () => void;
}

export function GameHUD({
  snapshot,
  onPause,
  onOpenSettings,
  onToggleSound,
  onQuickServe,
}: GameHUDProps) {
  const { score, difficulty, phase, shotCallout, pointBanner, soundEnabled, aiName } = snapshot;
  const playerServing = score.server === 'player';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between">
      {/* Top Broadcast Strip: AI Info, Scoreboard & Compact Utility Controls */}
      <div className="flex items-start justify-between px-3 pt-2.5 sm:px-5 sm:pt-4 gap-2">
        {/* AI Info & Serve Indicator */}
        <div className="flex flex-col min-w-0 max-w-[116px] sm:max-w-[180px]">
          <span className="text-[11px] sm:text-xs font-semibold text-slate-100 truncate hud-text-shadow">
            {aiName}
          </span>
          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] text-slate-300/90 hud-text-shadow whitespace-nowrap">
            <span>{DIFFICULTY_LABELS[difficulty]}</span>
            <span aria-hidden="true">·</span>
            <span>Bo{score.bestOf}</span>
          </div>
          {!playerServing && phase !== 'point_over' && (
            <span className="text-[10px] text-amber-400 font-semibold hud-text-shadow leading-tight mt-0.5">
              Servis AI
            </span>
          )}
        </div>

        {/* Central Compact Broadcast Scoreboard */}
        <div
          className="flex items-center bg-[#091526]/92 border border-slate-700/75 rounded-lg overflow-hidden shadow-[0_6px_18px_rgba(2,6,18,0.55)] shrink-0"
          aria-label={`Skor AI ${score.aiPoints}, Kamu ${score.playerPoints}`}
        >
          {/* AI Games + Points */}
          <div className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1">
            <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
              G{score.aiGames}
            </span>
            <span
              key={`ai-${score.aiPoints}`}
              className="font-display text-2xl sm:text-3xl font-bold leading-none text-slate-100 tabular-nums animate-score-flash"
              data-testid="ai-score"
            >
              {score.aiPoints}
            </span>
          </div>

          <div className="w-px h-7 bg-slate-700/75" />

          {/* Player Points + Games */}
          <div className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 bg-[#143055]/65">
            <span
              key={`pl-${score.playerPoints}`}
              className="font-display text-2xl sm:text-3xl font-bold leading-none text-amber-300 tabular-nums animate-score-flash"
              data-testid="player-score"
            >
              {score.playerPoints}
            </span>
            <span className="text-[10px] font-semibold text-sky-200/80 tabular-nums">
              G{score.playerGames}
            </span>
          </div>
        </div>

        {/* Utility Square Buttons (Sound, Settings, Pause) */}
        <div className="flex items-center gap-1 pointer-events-auto shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleSound();
            }}
            aria-label={soundEnabled ? 'Matikan suara' : 'Nyalakan suara'}
            className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg bg-[#091526]/86 border border-slate-700/75 text-slate-200 hover:text-white hover:border-slate-500 transition-colors cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSettings();
            }}
            aria-label="Pengaturan"
            className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg bg-[#091526]/86 border border-slate-700/75 text-slate-200 hover:text-white hover:border-slate-500 transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Jeda permainan"
            className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg bg-[#091526]/86 border border-slate-700/75 text-slate-200 hover:text-white hover:border-slate-500 transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Compact Status Sub-Strip sits strictly ABOVE the table (never covering play area) */}
      <div className="flex flex-col items-center px-3 pt-1.5 min-h-[32px] pointer-events-none">
        {pointBanner ? (
          <div
            key={pointBanner.id}
            className="flex items-center gap-2 px-3 py-1 rounded-lg bg-[#07111F]/92 border border-slate-600/70 shadow-lg"
          >
            <span
              className={`font-display text-base sm:text-lg font-bold tracking-wide leading-none ${
                pointBanner.winner === 'player' ? 'text-amber-300' : 'text-slate-100'
              }`}
            >
              {pointBanner.title}
            </span>
            <span aria-hidden="true" className="text-slate-500 text-xs">
              ·
            </span>
            <span className="text-[11px] font-medium text-slate-300 leading-none">
              {pointBanner.reason}
            </span>
          </div>
        ) : shotCallout ? (
          <div
            key={shotCallout.id}
            className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#07111F]/78 animate-pop-in"
          >
            <span
              className="font-display text-sm sm:text-base font-bold tracking-wider leading-none"
              style={{ color: SHOT_COLORS[shotCallout.shotType] }}
            >
              {shotCallout.label}
            </span>
            <span aria-hidden="true" className="text-slate-500 text-[10px]">
              ·
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-slate-200 tabular-nums leading-none">
              {shotCallout.sublabel}
            </span>
          </div>
        ) : score.isMatchPoint && phase !== 'point_over' ? (
          <div className="text-[10px] sm:text-[11px] font-bold tracking-[0.18em] text-amber-300 hud-text-shadow">
            MATCH POINT
          </div>
        ) : score.isDeuce && phase !== 'point_over' ? (
          <div className="text-[10px] sm:text-[11px] font-bold tracking-[0.18em] text-sky-300 hud-text-shadow">
            DEUCE
          </div>
        ) : null}
      </div>

      {/* Empty flexible spacer keeping 100% of table & playing area completely unobstructed */}
      <div className="flex-1" />

      {/* Bottom Safe Strip: Player Serve Cue (minimal, never blocking table) */}
      <div className="flex items-end justify-between px-3 pb-3 sm:px-5 sm:pb-4 min-h-[44px]">
        <div className="flex items-center gap-2 text-xs text-slate-200 hud-text-shadow">
          <span className="font-semibold">Kamu</span>
          {playerServing && phase !== 'point_over' && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300 font-semibold">Giliran Servis</span>
            </>
          )}
          {score.rallyCount > 1 && phase === 'in_play' && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums text-slate-300">Reli {score.rallyCount}</span>
            </>
          )}
        </div>

        {/* Helpful non-permanent serve trigger only while waiting to serve */}
        {phase === 'serve_wait_player' && (
          <div className="flex items-center gap-2 pointer-events-auto">
            <span className="hidden sm:inline text-[11px] text-slate-200/85 hud-text-shadow">
              Swipe ke atas / samping / bawah
            </span>
            <button
              type="button"
              onClick={onQuickServe}
              className="min-h-[38px] px-3.5 rounded-lg bg-[#F59E0B]/92 hover:bg-[#F59E0B] text-slate-950 text-xs font-bold shadow-md transition-colors cursor-pointer whitespace-nowrap"
            >
              Servis
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
