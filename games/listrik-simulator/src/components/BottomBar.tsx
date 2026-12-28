import {
  Activity,
  Cable,
  Cpu,
  MoreHorizontal,
  Pause,
  Play,
} from 'lucide-react';
import { ToolMode } from '../sim/types';

interface BottomBarProps {
  activeTool: ToolMode;
  drawerOpen: boolean;
  running: boolean;
  measureOpen: boolean;
  moreOpen: boolean;
  onToggleComponents: () => void;
  onToggleWire: () => void;
  onToggleMeasure: () => void;
  onToggleRun: () => void;
  onToggleMore: () => void;
}

export function BottomBar({
  activeTool,
  drawerOpen,
  running,
  measureOpen,
  moreOpen,
  onToggleComponents,
  onToggleWire,
  onToggleMeasure,
  onToggleRun,
  onToggleMore,
}: BottomBarProps) {
  return (
    <nav
      aria-label="Toolbar utama simulator"
      className="h-[52px] bg-slate-900 border-t border-slate-700/80 px-1.5 flex items-center justify-center shrink-0 z-30"
    >
      <div className="w-full max-w-xl grid grid-cols-5 items-center gap-1">
        <NavItem
          label="Komponen"
          active={drawerOpen}
          onClick={onToggleComponents}
          icon={<Cpu className="w-[18px] h-[18px]" />}
        />
        <NavItem
          label="Kabel"
          active={activeTool === 'wire'}
          onClick={onToggleWire}
          icon={<Cable className="w-[18px] h-[18px]" />}
        />
        <NavItem
          label="Ukur"
          active={measureOpen || activeTool === 'probe_a' || activeTool === 'probe_b'}
          onClick={onToggleMeasure}
          icon={<Activity className="w-[18px] h-[18px]" />}
        />
        <NavItem
          label={running ? 'Pause' : 'Run'}
          active={running}
          accent={running ? 'amber' : 'emerald'}
          onClick={onToggleRun}
          icon={
            running ? (
              <Pause className="w-[18px] h-[18px]" />
            ) : (
              <Play className="w-[18px] h-[18px]" />
            )
          }
        />
        <NavItem
          label="Lainnya"
          active={moreOpen}
          onClick={onToggleMore}
          icon={<MoreHorizontal className="w-[18px] h-[18px]" />}
        />
      </div>
    </nav>
  );
}

function NavItem({
  label,
  icon,
  active,
  accent,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  accent?: 'emerald' | 'amber';
  onClick: () => void;
}) {
  const activeColor =
    accent === 'emerald'
      ? 'text-emerald-400 bg-emerald-500/15'
      : accent === 'amber'
        ? 'text-amber-400 bg-amber-500/15'
        : 'text-sky-400 bg-sky-500/15';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-11 rounded-md flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer whitespace-nowrap ${
        active ? activeColor : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
      }`}
    >
      {icon}
      <span className="text-[10px] font-medium leading-none">{label}</span>
    </button>
  );
}
