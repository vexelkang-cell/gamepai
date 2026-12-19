import { ChevronDown, ChevronUp, ArrowDownToLine } from 'lucide-react';
import {
  CATEGORY_LABELS,
  MULTI_PRESETS,
  OBJECT_DEFS,
  type ObjectCategory,
  type ObjectDef,
} from '../sim/data';
import { ObjectIcon } from './ObjectIcon';
import type { LabMode } from './TitleOverlay';

interface ObjectDrawerProps {
  mode: LabMode;
  category: ObjectCategory;
  onCategoryChange: (cat: ObjectCategory) => void;
  minimized: boolean;
  onToggleMinimized: () => void;
  selectedCompareDefId: string;
  onSpawnObject: (def: ObjectDef, clientX?: number, clientY?: number) => void;
  onApplyPreset: (presetId: string) => void;
  onDropAll: () => void;
  hasFrozenBodies: boolean;
}

export function ObjectDrawer({
  mode,
  category,
  onCategoryChange,
  minimized,
  onToggleMinimized,
  selectedCompareDefId,
  onSpawnObject,
  onApplyPreset,
  onDropAll,
  hasFrozenBodies,
}: ObjectDrawerProps) {
  const filtered =
    category === 'all' ? OBJECT_DEFS : OBJECT_DEFS.filter((o) => o.category === category);

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-30 pointer-events-none flex flex-col items-center safe-bottom"
    >
      {/* Pull/Minimize handle & contextual quick action bar */}
      <div className="pointer-events-auto flex items-center gap-2 mb-1.5 px-2">
        <button
          type="button"
          onClick={onToggleMinimized}
          aria-expanded={!minimized}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-t-xl rounded-b-lg border border-white/15 text-xs font-semibold text-slate-100 hover:text-white transition-colors cursor-pointer min-h-[36px]"
          style={{ backgroundColor: 'rgba(11, 17, 32, 0.92)' }}
        >
          {minimized ? <ChevronUp className="w-4 h-4 text-amber-400" /> : <ChevronDown className="w-4 h-4 text-amber-400" />}
          <span>{minimized ? 'Buka Koleksi Benda (20)' : 'Tutup Rak Benda'}</span>
        </button>

        {(hasFrozenBodies || mode === 'compare' || mode === 'multi' || mode === 'challenge') && (
          <button
            type="button"
            onClick={onDropAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 active:scale-[0.97] text-slate-950 font-display font-bold text-xs shadow-lg transition-all cursor-pointer min-h-[36px]"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{mode === 'compare' ? 'Jatuhkan Bersamaan' : 'Jatuhkan Semua'}</span>
          </button>
        )}
      </div>

      {/* Collapsible tray body */}
      {!minimized && (
        <div
          className="pointer-events-auto w-full border-t border-white/15 shadow-2xl"
          style={{ backgroundColor: 'rgba(11, 17, 32, 0.93)' }}
        >
          <div className="max-w-6xl mx-auto px-2 sm:px-4 pt-2 pb-2.5">
            {/* Multi-object presets bar when in Multi mode */}
            {mode === 'multi' ? (
              <div className="flex items-center gap-1.5 mb-2 tray-scroll pb-0.5">
                {MULTI_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onApplyPreset(preset.id)}
                    className="whitespace-nowrap shrink-0 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-amber-400/20 border border-white/15 hover:border-amber-400/60 text-xs font-medium text-slate-100 transition-colors cursor-pointer min-h-[36px]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            ) : (
              /* Category filter tabs */
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1 tray-scroll">
                  {CATEGORY_LABELS.map((cat) => {
                    const active = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => onCategoryChange(cat.id)}
                        className={`whitespace-nowrap shrink-0 px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-[32px] ${
                          active
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
                <span className="hidden sm:inline text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                  {mode === 'compare'
                    ? 'Ketuk benda untuk membandingkan di 2 planet'
                    : 'Ketuk atau seret ke area eksperimen'}
                </span>
              </div>
            )}

            {/* Horizontal scrollable collection of 20 objects */}
            <div className="flex items-stretch gap-2 tray-scroll pb-1">
              {filtered.map((def) => {
                const activeCompare = mode === 'compare' && def.id === selectedCompareDefId;
                return (
                  <button
                    key={def.id}
                    type="button"
                    onClick={() => onSpawnObject(def)}
                    onPointerDown={(e) => {
                      // Allow drag-out on primary mouse/touch without blocking horizontal scroll unnecessarily
                      if (mode !== 'compare' && e.pointerType === 'mouse' && e.button === 0) {
                        const startX = e.clientX;
                        const startY = e.clientY;
                        let spawned = false;
                        const onMove = (ev: PointerEvent) => {
                          if (!spawned && startY - ev.clientY > 18) {
                            spawned = true;
                            cleanup();
                            onSpawnObject(def, ev.clientX, ev.clientY);
                          } else if (Math.abs(ev.clientX - startX) > 26) {
                            cleanup();
                          }
                        };
                        const cleanup = () => {
                          window.removeEventListener('pointermove', onMove);
                          window.removeEventListener('pointerup', cleanup);
                          window.removeEventListener('pointercancel', cleanup);
                        };
                        window.addEventListener('pointermove', onMove);
                        window.addEventListener('pointerup', cleanup);
                        window.addEventListener('pointercancel', cleanup);
                      }
                    }}
                    aria-label={`${def.name} (${def.mass} kg)`}
                    className={`shrink-0 w-[90px] sm:w-[96px] flex flex-col items-center justify-between px-1.5 py-2 rounded-xl border transition-all cursor-pointer active:scale-[0.96] min-h-[78px] ${
                      activeCompare
                        ? 'bg-amber-400/20 border-amber-400 text-white'
                        : 'bg-slate-800/80 border-white/10 hover:border-amber-300/60 hover:bg-slate-800 text-slate-100'
                    }`}
                  >
                    <ObjectIcon def={def} size={32} />
                    <span className="text-[11px] font-semibold leading-tight text-center whitespace-nowrap w-full truncate mt-1">
                      {def.name}
                    </span>
                    <span className="font-mono-tabular text-[10px] text-slate-400 leading-none mt-0.5">
                      {def.mass < 0.1 ? `${(def.mass * 1000).toFixed(0)} g` : `${def.mass} kg`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
