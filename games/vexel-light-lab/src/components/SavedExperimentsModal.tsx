import { FolderOpen, Save, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { SavedExperiment } from '../optics/types';

interface SavedExperimentsModalProps {
  open: boolean;
  savedList: SavedExperiment[];
  onSaveNew: (name: string) => void;
  onLoad: (exp: SavedExperiment) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export function SavedExperimentsModal({
  open,
  savedList,
  onSaveNew,
  onLoad,
  onDelete,
  onClose,
}: SavedExperimentsModalProps) {
  const [name, setName] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    onSaveNew(trimmed || `Eksperimen ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`);
    setName('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[80vh] bg-[#101827] border border-slate-700/80 rounded-2xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 shrink-0">
          <div>
            <h2 id="save-modal-title" className="text-lg font-semibold text-slate-100">
              Simpan &amp; Buka Eksperimen
            </h2>
            <p className="text-xs text-slate-400">
              Tersimpan lokal di perangkat (localStorage)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog penyimpanan"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 border-b border-slate-800 flex gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nama eksperimen baru..."
            aria-label="Nama eksperimen baru"
            className="flex-1 min-h-[42px] rounded-lg bg-slate-900 border border-slate-700 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />
          <button
            type="submit"
            className="min-h-[42px] px-4 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" />
            Simpan
          </button>
        </form>

        <div className="flex-1 overflow-y-auto lab-scroll p-4 space-y-2">
          {savedList.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Belum ada eksperimen tersimpan.
            </div>
          ) : (
            savedList.map((exp) => (
              <div
                key={exp.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#141f31] border border-slate-800"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-100 truncate">
                    {exp.name}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                    {exp.items.length} objek ·{' '}
                    {new Date(exp.updatedAt).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onLoad(exp)}
                    aria-label={`Buka ${exp.name}`}
                    className="min-h-[38px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium flex items-center gap-1.5"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Buka
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(exp.id)}
                    aria-label={`Hapus ${exp.name}`}
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-300 hover:bg-rose-950/60"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
