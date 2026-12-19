import { useState } from 'react';
import { X } from 'lucide-react';
import { CATALOG, CATEGORY_LABELS } from '../optics/catalog';
import type { ComponentCategory, OpticalKind } from '../optics/types';
import { OpticalIcon } from './OpticalIcon';

interface CatalogPanelProps {
  onAdd: (kind: OpticalKind) => void;
  onStartDrag: (kind: OpticalKind, clientX: number, clientY: number) => void;
  onClose?: () => void;
  layout: 'sidebar' | 'drawer';
}

const CATEGORIES: ComponentCategory[] = ['sources', 'mirrors', 'lenses', 'objects'];

const SHORT_TAB_LABELS: Record<ComponentCategory, string> = {
  sources: 'Sumber',
  mirrors: 'Cermin',
  lenses: 'Lensa',
  objects: 'Objek',
};

export function CatalogPanel({ onAdd, onStartDrag, onClose, layout }: CatalogPanelProps) {
  const [activeCat, setActiveCat] = useState<ComponentCategory>('sources');
  const filtered = CATALOG.filter((entry) => entry.category === activeCat);

  return (
    <div className="flex flex-col h-full bg-[#101827] text-slate-100">
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-800 shrink-0">
        <h2 className="text-xs font-semibold text-slate-200">
          Koleksi Komponen
        </h2>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel komponen"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Category tabs */}
      <div
        role="tablist"
        aria-label="Kategori komponen optik"
        className="grid grid-cols-4 gap-1 p-2 border-b border-slate-800 shrink-0"
      >
        {CATEGORIES.map((cat) => {
          const active = activeCat === cat;
          return (
            <button
              key={cat}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => setActiveCat(cat)}
              className={`min-h-[36px] px-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                active
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-slate-900/70 text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              {layout === 'drawer' ? SHORT_TAB_LABELS[cat] : CATEGORY_LABELS[cat].split(' ')[0]}
            </button>
          );
        })}
      </div>

      <div
        className={`flex-1 overflow-y-auto lab-scroll p-2.5 ${
          layout === 'drawer'
            ? 'grid grid-cols-2 sm:grid-cols-3 gap-2 content-start max-h-[36vh]'
            : 'space-y-1.5'
        }`}
      >
        {filtered.map((entry) => (
          <button
            key={entry.kind}
            type="button"
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('text/vexel-kind', entry.kind);
              e.dataTransfer.effectAllowed = 'copy';
            }}
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              // Allow dragging straight onto canvas on pointer devices
              if (layout === 'sidebar') {
                onStartDrag(entry.kind, e.clientX, e.clientY);
              }
            }}
            onClick={() => onAdd(entry.kind)}
            title={entry.shortDesc}
            className="w-full text-left flex items-center gap-2.5 px-2.5 py-2.5 min-h-[48px] rounded-xl bg-[#141f31] border border-slate-800/90 hover:border-sky-500/60 hover:bg-[#18253a] active:scale-[0.98] transition-all"
          >
            <div className="w-8 h-8 rounded-lg bg-[#0c1422] border border-slate-800 flex items-center justify-center shrink-0">
              <OpticalIcon kind={entry.kind} accent={entry.accent} size={22} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-100 truncate">
                {entry.name}
              </div>
              <div className="text-[10.5px] text-slate-400 truncate">
                {entry.shortDesc}
              </div>
            </div>
          </button>
        ))}
      </div>

      <div className="px-3.5 py-2 border-t border-slate-800 text-[10.5px] text-slate-400 shrink-0">
        {layout === 'drawer'
          ? 'Ketuk benda untuk menambah ke area eksperimen'
          : 'Klik atau seret komponen ke kanvas'}
      </div>
    </div>
  );
}
