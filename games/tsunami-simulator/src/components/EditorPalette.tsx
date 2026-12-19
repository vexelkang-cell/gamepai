import React from 'react';
import {
  Building2,
  Car,
  Home,
  MousePointer2,
  RadioTower,
  RotateCcw,
  Sailboat,
  Shield,
  Trash2,
  TreePalm,
  Trees,
  Truck,
  X,
} from 'lucide-react';
import { ENTITY_BLUEPRINTS, EditorTool, EntityKind, PLACEABLE_KINDS } from '../sim/types';

interface EditorPaletteProps {
  activeTool: EditorTool;
  onSelectTool: (tool: EditorTool) => void;
  selectedLabel: string | null;
  onDeleteSelected: () => void;
  onRestoreDefault: () => void;
  onClose: () => void;
}

function getToolIcon(kind: EntityKind) {
  const cls = 'w-5 h-5';
  switch (kind) {
    case 'house_small':
      return <Home className={cls} />;
    case 'house_big':
      return <Home className="w-5 h-5 stroke-[2.4]" />;
    case 'building':
      return <Building2 className={cls} />;
    case 'tree_palm':
      return <TreePalm className={cls} />;
    case 'tree_big':
      return <Trees className={cls} />;
    case 'car':
      return <Car className={cls} />;
    case 'truck':
      return <Truck className={cls} />;
    case 'boat':
      return <Sailboat className={cls} />;
    case 'bridge':
      return (
        <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M2 12h20M4 12v6M20 12v6M6 12c2-4 10-4 12 0" strokeLinecap="round" />
        </svg>
      );
    case 'tower':
      return <RadioTower className={cls} />;
    case 'seawall':
      return <Shield className={cls} />;
    default:
      return <Home className={cls} />;
  }
}

export const EditorPalette: React.FC<EditorPaletteProps> = ({
  activeTool,
  onSelectTool,
  selectedLabel,
  onDeleteSelected,
  onRestoreDefault,
  onClose,
}) => {
  return (
    <div
      className="bg-[#0c1d2e] border border-sky-200/20 rounded-t-2xl md:rounded-2xl shadow-xl text-slate-100 p-3.5 md:p-4 w-full md:w-[340px]"
      role="region"
      aria-label="Mode Editor Lingkungan"
    >
      <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-sky-200/15">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold tracking-wide text-white leading-tight">
            Editor Lingkungan
          </h2>
          <p className="text-[11px] text-sky-200/70 truncate">
            {activeTool === 'select'
              ? 'Ketuk atau seret objek untuk memindahkan'
              : `Ketuk area pantai/laut untuk menaruh ${ENTITY_BLUEPRINTS[activeTool].label}`}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup Editor"
          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Tool Grid */}
      <div className="grid grid-cols-4 gap-1.5 max-h-[210px] overflow-y-auto pr-0.5">
        <button
          type="button"
          onClick={() => onSelectTool('select')}
          className={`min-h-[54px] px-1 py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors cursor-pointer ${
            activeTool === 'select'
              ? 'bg-cyan-500 text-slate-950'
              : 'bg-white/5 text-slate-200 hover:bg-white/10'
          }`}
        >
          <MousePointer2 className="w-4 h-4" />
          <span className="truncate max-w-full">Geser</span>
        </button>

        {PLACEABLE_KINDS.map((kind) => {
          const bp = ENTITY_BLUEPRINTS[kind];
          const active = activeTool === kind;
          return (
            <button
              key={kind}
              type="button"
              onClick={() => onSelectTool(kind)}
              title={bp.label}
              className={`min-h-[54px] px-1 py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              {getToolIcon(kind)}
              <span className="truncate max-w-full">{bp.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Contextual Actions */}
      <div className="mt-3 pt-2.5 border-t border-sky-200/15 flex items-center justify-between gap-2">
        {selectedLabel ? (
          <button
            type="button"
            onClick={onDeleteSelected}
            className="flex-1 min-h-[40px] px-3 rounded-lg bg-red-600/90 hover:bg-red-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" />
            <span className="truncate">Hapus {selectedLabel}</span>
          </button>
        ) : (
          <span className="text-[11px] text-slate-400">Pilih objek untuk menghapus</span>
        )}

        <button
          type="button"
          onClick={onRestoreDefault}
          className="min-h-[40px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Desa Awal</span>
        </button>
      </div>
    </div>
  );
};
