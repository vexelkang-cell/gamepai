import {
  FolderOpen,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  Save,
  Undo2,
  Zap,
} from 'lucide-react';

interface TopBarProps {
  circuitName: string;
  running: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSave: () => void;
  onLoad: () => void;
  onReset: () => void;
  onToggleRun: () => void;
  onOpenExamples: () => void;
}

export function TopBar({
  circuitName,
  running,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSave,
  onLoad,
  onReset,
  onToggleRun,
  onOpenExamples,
}: TopBarProps) {
  return (
    <header className="h-11 bg-slate-900 border-b border-slate-700/80 px-2.5 sm:px-3.5 flex items-center justify-between gap-2 shrink-0 z-30">
      {/* Brand mark */}
      <button
        type="button"
        onClick={onOpenExamples}
        title="Buka Contoh Rangkaian"
        className="flex items-center gap-2 min-w-0 shrink-0 hover:opacity-90 transition-opacity cursor-pointer"
      >
        <span className="w-7 h-7 rounded-md bg-sky-600 flex items-center justify-center shrink-0">
          <Zap className="w-4 h-4 text-white" strokeWidth={2.2} />
        </span>
        <span className="text-xs sm:text-sm font-semibold tracking-tight text-white whitespace-nowrap">
          VEXEL <span className="hidden sm:inline text-sky-400">ELECTRIC LAB</span>
          <span className="text-slate-400 font-mono text-[10px] ml-1.5 hidden md:inline">2D</span>
        </span>
      </button>

      {/* Active circuit name (quiet unboxed metadata) */}
      <span className="hidden lg:inline text-xs text-slate-400 truncate max-w-[220px]">
        {circuitName}
      </span>

      {/* Compact icon actions */}
      <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
        <TopIconBtn title="Undo (Ctrl+Z)" onClick={onUndo} disabled={!canUndo}>
          <Undo2 className="w-4 h-4" />
        </TopIconBtn>
        <TopIconBtn title="Redo (Ctrl+Y)" onClick={onRedo} disabled={!canRedo}>
          <Redo2 className="w-4 h-4" />
        </TopIconBtn>
        <span className="w-px h-5 bg-slate-700 mx-0.5 hidden sm:block" aria-hidden="true" />
        <TopIconBtn title="Simpan Rangkaian" onClick={onSave}>
          <Save className="w-4 h-4" />
        </TopIconBtn>
        <TopIconBtn title="Muat Rangkaian" onClick={onLoad}>
          <FolderOpen className="w-4 h-4" />
        </TopIconBtn>
        <TopIconBtn title="Reset Simulasi" onClick={onReset}>
          <RotateCcw className="w-4 h-4" />
        </TopIconBtn>
        <button
          type="button"
          onClick={onToggleRun}
          aria-label={running ? 'Jeda Simulasi' : 'Jalankan Simulasi'}
          className={`ml-1 h-8 px-2.5 sm:px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            running
              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              : 'bg-emerald-600 hover:bg-emerald-500 text-white'
          }`}
        >
          {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span>{running ? 'Pause' : 'Run'}</span>
        </button>
      </div>
    </header>
  );
}

function TopIconBtn({
  title,
  onClick,
  disabled,
  children,
}: {
  title: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className="w-8 h-8 rounded-md flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
    >
      {children}
    </button>
  );
}
