import {
  DIFFICULTY_LABELS,
  Difficulty,
  GameSnapshot,
  MatchFormat,
} from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onTitle: () => void;
}

export function PauseModal({
  onResume,
  onRestart,
  onOpenSettings,
  onTitle,
}: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-5 bg-[#040A14]/72">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Permainan Dijeda"
        className="w-full max-w-[320px] rounded-2xl bg-[#0B192C] border border-slate-700/80 p-5 shadow-2xl flex flex-col gap-3"
      >
        <h2 className="font-display text-3xl font-bold text-center text-white tracking-wide">
          DIJEDA
        </h2>

        <button
          type="button"
          onClick={onResume}
          className="w-full min-h-[46px] rounded-xl bg-[#DC2626] hover:bg-[#EF4444] text-white font-semibold text-sm transition-colors cursor-pointer"
        >
          Lanjutkan
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm transition-colors cursor-pointer"
        >
          Pengaturan
        </button>

        <button
          type="button"
          onClick={onRestart}
          className="w-full min-h-[44px] rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 font-medium text-sm transition-colors cursor-pointer"
        >
          Ulangi Pertandingan
        </button>

        <button
          type="button"
          onClick={onTitle}
          className="w-full min-h-[40px] rounded-xl text-slate-400 hover:text-white text-sm font-medium transition-colors cursor-pointer"
        >
          Menu Utama
        </button>
      </div>
    </div>
  );
}

interface SettingsModalProps {
  snapshot: GameSnapshot;
  onSelectDifficulty: (d: Difficulty) => void;
  onSelectBestOf: (f: MatchFormat) => void;
  onToggleSound: () => void;
  onToggleGuides: () => void;
  onClose: () => void;
  onRestartWithSettings: () => void;
}

export function SettingsModal({
  snapshot,
  onSelectDifficulty,
  onSelectBestOf,
  onToggleSound,
  onToggleGuides,
  onClose,
  onRestartWithSettings,
}: SettingsModalProps) {
  const difficulties: Difficulty[] = ['easy', 'medium', 'hard'];
  const formats: MatchFormat[] = [3, 5];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-5 bg-[#040A14]/78">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pengaturan"
        className="w-full max-w-[340px] rounded-2xl bg-[#0B192C] border border-slate-700/80 p-5 shadow-2xl flex flex-col gap-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-white tracking-wide">
            PENGATURAN
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-slate-400 hover:text-white px-2 py-1 cursor-pointer"
          >
            Tutup
          </button>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-slate-300">Tingkat Kesulitan AI</span>
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#07111F] rounded-lg">
            {difficulties.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onSelectDifficulty(d)}
                className={`min-h-[38px] rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  snapshot.difficulty === d
                    ? 'bg-[#1D63B8] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {DIFFICULTY_LABELS[d]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-slate-300">Format Pertandingan</span>
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#07111F] rounded-lg">
            {formats.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => onSelectBestOf(f)}
                className={`min-h-[38px] rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  snapshot.bestOf === f
                    ? 'bg-slate-100 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Best of {f}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-1 border-t border-slate-800">
          <button
            type="button"
            onClick={onToggleSound}
            className="flex items-center justify-between min-h-[42px] px-3 rounded-lg bg-[#07111F] text-xs font-medium text-slate-200 hover:bg-slate-900 cursor-pointer"
          >
            <span>Efek Suara</span>
            <span className={snapshot.soundEnabled ? 'text-emerald-400 font-semibold' : 'text-slate-500'}>
              {snapshot.soundEnabled ? 'Aktif' : 'Mati'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleGuides}
            className="flex items-center justify-between min-h-[42px] px-3 rounded-lg bg-[#07111F] text-xs font-medium text-slate-200 hover:bg-slate-900 cursor-pointer"
          >
            <span>Panduan Servis</span>
            <span className={snapshot.showGuides ? 'text-emerald-400 font-semibold' : 'text-slate-500'}>
              {snapshot.showGuides ? 'Tampil' : 'Sembunyi'}
            </span>
          </button>
        </div>

        {/* Concise Swipe Gesture Legend */}
        <div className="text-[11px] text-slate-400 leading-relaxed bg-[#07111F]/75 rounded-lg p-3 space-y-0.5">
          <div className="text-slate-200 font-semibold mb-1">Panduan Pukulan Swipe</div>
          <div>Atas cepat &amp; lurus · Smash</div>
          <div>Atas menggesek · Topspin</div>
          <div>Bawah · Backspin</div>
          <div>Kiri / Kanan · Sidespin</div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-medium cursor-pointer"
          >
            Lanjutkan
          </button>
          <button
            type="button"
            onClick={onRestartWithSettings}
            className="min-h-[44px] rounded-xl bg-[#DC2626] hover:bg-[#EF4444] text-white text-sm font-semibold cursor-pointer"
          >
            Mulai Ulang
          </button>
        </div>
      </div>
    </div>
  );
}

interface MatchOverModalProps {
  snapshot: GameSnapshot;
  onPlayAgain: () => void;
  onTitle: () => void;
}

export function MatchOverModal({ snapshot, onPlayAgain, onTitle }: MatchOverModalProps) {
  const { score } = snapshot;
  const playerWon = score.matchWinner === 'player';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-5 bg-[#040A14]/80">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={playerWon ? 'Kemenangan' : 'Pertandingan Selesai'}
        className="w-full max-w-[336px] rounded-2xl bg-[#0B192C] border border-slate-700/80 p-6 shadow-2xl flex flex-col items-center gap-4 text-center"
      >
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-slate-400">
            HASIL PERTANDINGAN
          </p>
          <h2
            className={`font-display text-4xl font-extrabold tracking-wide mt-1 ${
              playerWon ? 'text-amber-300' : 'text-slate-100'
            }`}
          >
            {playerWon ? 'KAMU MENANG!' : 'KALAH'}
          </h2>
          <p className="text-sm text-slate-300 mt-1 tabular-nums">
            Set {score.playerGames} – {score.aiGames} · {DIFFICULTY_LABELS[snapshot.difficulty]}
          </p>
        </div>

        <div className="w-full grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-[#07111F] p-2.5">
            <div className="font-display text-2xl font-bold text-white tabular-nums">
              {score.maxRally}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">Reli Terbaik</div>
          </div>
          <div className="rounded-xl bg-[#07111F] p-2.5">
            <div className="font-display text-2xl font-bold text-amber-300 tabular-nums">
              {score.smashesHit}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">Smash</div>
          </div>
          <div className="rounded-xl bg-[#07111F] p-2.5">
            <div className="font-display text-2xl font-bold text-sky-300 tabular-nums">
              {score.spinsHit}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">Spin</div>
          </div>
        </div>

        <button
          type="button"
          data-start="true"
          onClick={onPlayAgain}
          className="w-full min-h-[48px] rounded-xl bg-[#DC2626] hover:bg-[#EF4444] text-white font-display text-xl font-bold tracking-wider transition-colors cursor-pointer"
        >
          MAIN LAGI
        </button>

        <button
          type="button"
          onClick={onTitle}
          className="w-full min-h-[40px] rounded-xl text-slate-400 hover:text-white text-sm font-medium transition-colors cursor-pointer"
        >
          Menu Utama
        </button>
      </div>
    </div>
  );
}
