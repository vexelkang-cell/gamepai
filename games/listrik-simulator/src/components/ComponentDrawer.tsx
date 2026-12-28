import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { CATALOG, CATEGORIES } from '../sim/catalog';
import { ComponentCategory, ComponentType } from '../sim/types';
import { ComponentIcon } from './ComponentIcon';

interface ComponentDrawerProps {
  open: boolean;
  onClose: () => void;
  onSelectComponent: (type: ComponentType) => void;
}

export function ComponentDrawer({
  open,
  onClose,
  onSelectComponent,
}: ComponentDrawerProps) {
  const [category, setCategory] = useState<ComponentCategory>('sources');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      return CATALOG.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.shortName.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.prefix.toLowerCase().includes(q)
      );
    }
    return CATALOG.filter((c) => c.category === category);
  }, [category, query]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Perpustakaan Komponen Listrik"
      className="fixed left-0 right-0 bottom-[52px] z-40 bg-slate-900/98 backdrop-blur-md border-t border-slate-700 shadow-2xl max-h-[54vh] flex flex-col md:left-3 md:right-auto md:bottom-[64px] md:w-[440px] md:rounded-xl md:border"
    >
      {/* Header + Search */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-800 shrink-0">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari komponen (resistor, LED, motor...)"
            aria-label="Cari komponen"
            className="w-full h-8 pl-8 pr-3 bg-slate-800 border border-slate-700 rounded-md text-xs text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-sky-500"
          />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel komponen"
          className="w-8 h-8 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Category tabs (A - J) */}
      {!query && (
        <div className="flex items-center gap-1 px-2.5 py-1.5 overflow-x-auto lab-scroll border-b border-slate-800 shrink-0">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                category === cat.id
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {cat.code}. {cat.shortName}
            </button>
          ))}
        </div>
      )}

      {/* Component Grid */}
      <div className="p-2.5 grid grid-cols-3 sm:grid-cols-4 gap-2 overflow-y-auto lab-scroll">
        {filtered.map((item) => (
          <button
            key={item.type}
            type="button"
            title={item.description}
            onClick={() => onSelectComponent(item.type)}
            className="group p-2 rounded-lg bg-slate-800/70 hover:bg-slate-800 border border-slate-700/70 hover:border-sky-500/70 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer min-h-[68px]"
          >
            <ComponentIcon
              type={item.type}
              className="w-9 h-6 text-slate-200 group-hover:text-sky-300 transition-colors"
            />
            <span className="text-[10px] font-medium text-slate-200 leading-tight text-center truncate w-full">
              {item.shortName}
            </span>
          </button>
        ))}
        {filtered.length === 0 && (
          <p className="col-span-full text-center text-xs text-slate-400 py-6">
            Tidak ada komponen yang cocok.
          </p>
        )}
      </div>
    </div>
  );
}
