import { useRef, useState } from 'react';
import {
  Copy,
  Download,
  FolderOpen,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CircuitData } from '../sim/types';
import {
  deleteCircuitRecord,
  duplicateCircuitRecord,
  exportCircuitJSON,
  listSavedCircuits,
  parseImportedJSON,
  renameCircuitRecord,
  SavedCircuitRecord,
  saveCircuitRecord,
} from '../sim/storage';

interface StorageModalProps {
  open: boolean;
  mode: 'save' | 'load';
  currentCircuit: CircuitData;
  onLoadCircuit: (data: CircuitData) => void;
  onRenameCurrent: (name: string) => void;
  onExportPNG: () => void;
  onClose: () => void;
}

export function StorageModal({
  open,
  mode,
  currentCircuit,
  onLoadCircuit,
  onRenameCurrent,
  onExportPNG,
  onClose,
}: StorageModalProps) {
  const [name, setName] = useState(currentCircuit.name);
  const [records, setRecords] = useState<SavedCircuitRecord[]>(() => listSavedCircuits());
  const [feedback, setFeedback] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const refresh = () => setRecords(listSavedCircuits());

  const handleSave = () => {
    const cleanName = name.trim() || 'Rangkaian Tanpa Nama';
    const data: CircuitData = { ...currentCircuit, name: cleanName };
    onRenameCurrent(cleanName);
    setRecords(saveCircuitRecord(data));
    setFeedback(`Tersimpan: "${cleanName}"`);
  };

  const handleImport = async (file: File) => {
    const text = await file.text();
    const parsed = parseImportedJSON(text);
    if (!parsed) {
      setFeedback('File JSON tidak valid.');
      return;
    }
    onLoadCircuit(parsed);
    setFeedback(`Berhasil mengimpor "${parsed.name}"`);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-label="Simpan & Muat Rangkaian"
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[84vh] bg-slate-900 border border-slate-700 rounded-xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            {mode === 'save' ? <Save className="w-4 h-4 text-sky-400" /> : <FolderOpen className="w-4 h-4 text-sky-400" />}
            <span>{mode === 'save' ? 'Simpan Rangkaian' : 'Rangkaian Tersimpan'}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog penyimpanan"
            className="w-8 h-8 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 border-b border-slate-800">
          <div className="flex gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama rangkaian..."
              className="flex-1 h-9 px-3 rounded-md bg-slate-800 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500"
            />
            <button
              type="button"
              onClick={handleSave}
              className="h-9 px-3.5 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => exportCircuitJSON({ ...currentCircuit, name })}
              className="h-8 px-2.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor JSON</span>
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="h-8 px-2.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Impor JSON</span>
            </button>
            <button
              type="button"
              onClick={() => { onExportPNG(); onClose(); }}
              className="h-8 px-2.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor PNG</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImport(f);
              }}
            />
          </div>
          {feedback && <div className="text-[11px] text-emerald-400">{feedback}</div>}
        </div>

        <div className="p-3 overflow-y-auto lab-scroll space-y-2 flex-1">
          {records.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-8">
              Belum ada rangkaian tersimpan di browser ini.
            </p>
          ) : (
            records.map((rec) => (
              <div
                key={rec.id}
                className="p-2.5 rounded-lg bg-slate-800/70 border border-slate-700 flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => {
                      onLoadCircuit(rec.data);
                      onClose();
                    }}
                    className="text-xs font-semibold text-white hover:text-sky-300 truncate block text-left w-full cursor-pointer"
                  >
                    {rec.name}
                  </button>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {rec.data.components.length} komponen · {rec.data.wires.length} kabel · {new Date(rec.updatedAt).toLocaleDateString('id-ID')}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title="Ubah nama"
                    onClick={() => {
                      const next = name.trim();
                      if (next && next !== rec.name) {
                        setRecords(renameCircuitRecord(rec.id, next));
                        setFeedback('Nama diperbarui.');
                      } else {
                        setName(rec.name);
                        setFeedback('Ketik nama baru di kotak atas lalu klik ikon simpan/rename.');
                      }
                    }}
                    className="h-7 px-2 rounded bg-slate-700 hover:bg-slate-600 text-[10px] text-slate-200 cursor-pointer"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    title="Duplikasi"
                    aria-label={`Duplikasi ${rec.name}`}
                    onClick={() => { setRecords(duplicateCircuitRecord(rec.id)); refresh(); }}
                    className="w-7 h-7 rounded bg-slate-700 hover:bg-slate-600 flex items-center justify-center text-slate-200 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Hapus"
                    aria-label={`Hapus ${rec.name}`}
                    onClick={() => setRecords(deleteCircuitRecord(rec.id))}
                    className="w-7 h-7 rounded bg-rose-600/20 hover:bg-rose-600/40 flex items-center justify-center text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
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
