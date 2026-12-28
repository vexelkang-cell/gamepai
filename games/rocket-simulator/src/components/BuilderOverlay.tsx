import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  FlaskConical,
  Palette,
  Rocket,
  Save,
  Trash2,
} from 'lucide-react';
import { COLOR_THEMES, getPartsByCategory, PART_MAP } from '../game/catalog';
import { PartCategory, RocketDesign, RocketStats } from '../game/types';

interface BuilderOverlayProps {
  design: RocketDesign;
  stats: RocketStats;
  completedMissions: string[];
  showMarkers: boolean;
  onToggleMarkers: () => void;
  onBackTitle: () => void;
  onLaunch: () => void;
  onRename: (name: string) => void;
  onAddPart: (partId: string) => void;
  onRemovePart: (uid: string) => void;
  onDuplicatePart: (uid: string) => void;
  onMovePart: (uid: string, dir: 'up' | 'down') => void;
  onReplacePart: (uid: string, newPartId: string) => void;
  onSetColors: (primary: string, accent: string) => void;
  onSaveDesign: () => void;
}

const CATEGORIES: Array<{ id: PartCategory | 'warna' | 'susunan'; label: string }> = [
  { id: 'struktur', label: 'Struktur' },
  { id: 'mesin', label: 'Mesin' },
  { id: 'stabilitas', label: 'Stabilitas' },
  { id: 'muatan', label: 'Muatan' },
  { id: 'susunan', label: 'Susunan' },
  { id: 'warna', label: 'Warna' },
];

export function BuilderOverlay({
  design,
  stats,
  completedMissions,
  showMarkers,
  onToggleMarkers,
  onBackTitle,
  onLaunch,
  onRename,
  onAddPart,
  onRemovePart,
  onDuplicatePart,
  onMovePart,
  onReplacePart,
  onSetColors,
  onSaveDesign,
}: BuilderOverlayProps) {
  const [activeTab, setActiveTab] = useState<PartCategory | 'warna' | 'susunan'>('struktur');
  const [dockOpen, setDockOpen] = useState(true);
  const [showTestPanel, setShowTestPanel] = useState(false);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const ratingColor =
    stats.rating === 'Sangat Baik'
      ? 'text-emerald-300'
      : stats.rating === 'Baik'
        ? 'text-sky-300'
        : stats.rating === 'Cukup'
          ? 'text-amber-300'
          : 'text-rose-300';

  const handleSaveClick = () => {
    onSaveDesign();
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* Top compact builder bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pointer-events-auto">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackTitle}
            className="hud-panel px-3 py-2 rounded-lg text-slate-200 hover:border-sky-400/60 hover:text-white transition-colors flex items-center gap-1.5 text-sm cursor-pointer min-h-[40px]"
            aria-label="Kembali ke menu utama"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Menu</span>
          </button>
          <input
            type="text"
            value={design.name}
            onChange={(e) => onRename(e.target.value)}
            maxLength={32}
            aria-label="Nama desain roket"
            className="hud-panel px-3 py-2 rounded-lg text-sm font-display font-semibold text-white bg-transparent focus:outline-none focus:border-sky-400 w-40 sm:w-56 min-h-[40px]"
          />
          <button
            type="button"
            onClick={handleSaveClick}
            className="hud-panel px-3 py-2 rounded-lg text-xs font-medium text-slate-200 hover:border-sky-400/60 hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer min-h-[40px]"
            aria-label="Simpan desain roket"
          >
            <Save className="w-4 h-4 text-sky-400" />
            <span className="hidden sm:inline">{savedFeedback ? 'Tersimpan' : 'Simpan'}</span>
          </button>
        </div>

        {/* Action buttons right */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMarkers}
            className={`hud-panel px-3 py-2 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer min-h-[40px] ${
              showMarkers ? 'border-amber-400/60 text-amber-200' : 'text-slate-300'
            }`}
            aria-label="Tampilkan garis CoM dan CoP"
            title="Garis Pusat Massa (Kuning) & Tekanan (Biru)"
          >
            <Eye className="w-4 h-4" />
            <span className="hidden md:inline">CoM/CoP</span>
          </button>
          <button
            type="button"
            onClick={() => setShowTestPanel((v) => !v)}
            className="hud-panel px-3.5 py-2 rounded-lg text-xs sm:text-sm font-display font-semibold text-sky-300 hover:border-sky-400/70 transition-colors flex items-center gap-1.5 cursor-pointer min-h-[40px]"
          >
            <FlaskConical className="w-4 h-4" />
            Uji Roket
          </button>
          <button
            type="button"
            data-start="true"
            onClick={onLaunch}
            className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 active:bg-orange-600 text-slate-950 text-xs sm:text-sm font-display font-bold tracking-wide transition-colors flex items-center gap-1.5 cursor-pointer min-h-[40px]"
          >
            <Rocket className="w-4 h-4" />
            Luncurkan
          </button>
        </div>
      </div>

      {/* Live rocket specs strip (compact top-left under header, unobtrusive) */}
      <div className="flex items-start justify-between gap-3 my-auto pointer-events-none">
        <div className="hud-panel-subtle rounded-lg px-3 py-2.5 text-xs space-y-1.5 max-w-[175px] sm:max-w-[210px] pointer-events-auto">
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-400">Penilaian</span>
            <span className={`font-display font-bold ${ratingColor}`}>{stats.rating}</span>
          </div>
          <div className="h-px bg-slate-700/60" />
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">Tinggi</span>
            <span className="font-mono-num text-white">{stats.height.toFixed(1)} m</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">Diameter</span>
            <span className="font-mono-num text-white">{stats.maxDiameter.toFixed(1)} m</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">Massa</span>
            <span className="font-mono-num text-white">{(stats.totalMass / 1000).toFixed(1)} t</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">B. Bakar</span>
            <span className="font-mono-num text-white">{(stats.fuelMass / 1000).toFixed(1)} t</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">Dorong</span>
            <span className="font-mono-num text-white">{Math.round(stats.liftoffThrustSea)} kN</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">TWR</span>
            <span
              className={`font-mono-num font-semibold ${
                stats.twr < 1 ? 'text-rose-400' : stats.twr < 1.25 ? 'text-amber-300' : 'text-emerald-300'
              }`}
            >
              {stats.twr.toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">Tahap</span>
            <span className="font-mono-num text-white">{stats.stageCount}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">Δv Est.</span>
            <span className="font-mono-num text-sky-300">{Math.round(stats.totalDeltaV)} m/s</span>
          </div>
          <div className="pt-1 text-[10px] text-slate-400 leading-tight">
            Seret layar untuk memutar roket. Scroll / cubit untuk zoom.
          </div>
        </div>

        {/* Pre-flight Analysis Panel (opens on "Uji Roket") */}
        {showTestPanel && (
          <div className="hud-panel rounded-xl p-4 w-[280px] sm:w-[330px] max-h-[58vh] overflow-y-auto thin-scroll pointer-events-auto">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-display font-bold text-base text-white">Analisis Uji Roket</h2>
              <button
                type="button"
                onClick={() => setShowTestPanel(false)}
                className="text-xs text-slate-400 hover:text-white px-2 py-1 cursor-pointer"
                aria-label="Tutup panel analisis"
              >
                Tutup
              </button>
            </div>
            <div className="flex items-baseline justify-between mb-3 pb-2 border-b border-slate-700/60">
              <span className="text-xs text-slate-300">Kesiapan Terbang</span>
              <span className={`font-display font-bold text-lg ${ratingColor}`}>{stats.rating}</span>
            </div>

            {stats.issues.length > 0 && (
              <div className="mb-3 space-y-1.5">
                <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Catatan & Peringatan
                </div>
                {stats.issues.map((msg, i) => (
                  <p key={i} className="text-xs text-slate-200 leading-snug">
                    • {msg}
                  </p>
                ))}
              </div>
            )}

            {stats.strengths.length > 0 && (
              <div className="space-y-1.5 mb-3">
                <div className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Kelebihan Desain
                </div>
                {stats.strengths.map((msg, i) => (
                  <p key={i} className="text-xs text-slate-300 leading-snug">
                    • {msg}
                  </p>
                ))}
              </div>
            )}

            {/* Stage breakdown */}
            <div className="pt-2 border-t border-slate-700/60 space-y-1.5">
              <div className="text-xs font-semibold text-slate-300">Rincian per Tahap</div>
              {stats.stages.map((st, idx) => (
                <div
                  key={st.stageNumber}
                  className="text-[11px] flex items-center justify-between text-slate-300 font-mono-num"
                >
                  <span className="text-slate-200 font-sans font-medium">{st.label}</span>
                  <span>
                    {(idx > 0 ? st.thrustVac : st.thrustSea).toFixed(0)} kN{idx > 0 ? ' (vak)' : ''} · Δv {Math.round(st.deltaV)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Unified Collapsible Bottom Component Dock */}
      <div className="pointer-events-auto flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="hud-panel px-4 py-1 rounded-t-lg border-b-0 text-[11px] font-medium text-slate-200 hover:text-white flex items-center gap-1.5 cursor-pointer"
          aria-expanded={dockOpen}
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {dockOpen ? 'Sembunyikan Komponen' : 'Buka Komponen'}
        </button>

        {dockOpen && (
          <div className="hud-panel rounded-xl w-full max-w-[980px] p-2.5 sm:p-3">
            {/* Category Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto thin-scroll pb-2 mb-2 border-b border-slate-700/50">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveTab(cat.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[34px] ${
                    activeTab === cat.id
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  {cat.label}
                  {cat.id === 'susunan' ? ` (${design.parts.length})` : ''}
                </button>
              ))}
            </div>

            {/* Active Tab Content */}
            {activeTab === 'warna' ? (
              <div className="flex flex-wrap items-center gap-3 py-1">
                {COLOR_THEMES.map((theme) => {
                  const locked =
                    Boolean(theme.unlockMissionId) &&
                    !completedMissions.includes(theme.unlockMissionId!);
                  const active =
                    design.primaryColor === theme.primary && design.accentColor === theme.accent;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      disabled={locked}
                      onClick={() => onSetColors(theme.primary, theme.accent)}
                      className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 transition-colors min-h-[40px] ${
                        locked
                          ? 'opacity-45 cursor-not-allowed border-slate-700 text-slate-400'
                          : active
                            ? 'border-sky-400 bg-sky-500/15 text-white cursor-pointer'
                            : 'border-slate-700 hover:border-slate-500 text-slate-200 cursor-pointer'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-sm border border-white/30"
                        style={{ backgroundColor: theme.primary }}
                      />
                      <span
                        className="w-4 h-4 rounded-sm border border-white/30"
                        style={{ backgroundColor: theme.accent }}
                      />
                      <span>{locked ? `${theme.name} (Misi)` : theme.name}</span>
                    </button>
                  );
                })}
                <div className="flex items-center gap-2 ml-auto text-xs text-slate-300">
                  <Palette className="w-4 h-4 text-sky-400" />
                  <label className="flex items-center gap-1.5">
                    Bodi
                    <input
                      type="color"
                      value={design.primaryColor}
                      onChange={(e) => onSetColors(e.target.value, design.accentColor)}
                      className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                      aria-label="Warna bodi roket"
                    />
                  </label>
                  <label className="flex items-center gap-1.5">
                    Aksen
                    <input
                      type="color"
                      value={design.accentColor}
                      onChange={(e) => onSetColors(design.primaryColor, e.target.value)}
                      className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                      aria-label="Warna aksen roket"
                    />
                  </label>
                </div>
              </div>
            ) : activeTab === 'susunan' ? (
              <div className="flex items-center gap-2 overflow-x-auto thin-scroll pb-1">
                {design.parts
                  .slice()
                  .reverse()
                  .map((inst) => {
                    const def = PART_MAP[inst.partId];
                    if (!def) return null;
                    const isSel = selectedUid === inst.uid;
                    return (
                      <div
                        key={inst.uid}
                        className={`shrink-0 rounded-lg border px-2.5 py-2 text-xs min-w-[148px] transition-colors ${
                          isSel
                            ? 'border-sky-400 bg-sky-500/15'
                            : 'border-slate-700/80 bg-slate-900/70'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedUid(isSel ? null : inst.uid)}
                          className="w-full text-left font-medium text-white truncate cursor-pointer"
                        >
                          {def.shortName}
                        </button>
                        <div className="text-[10px] text-slate-400 mb-1.5">
                          {def.dryMass + def.fuelMass} kg {def.isRadial ? '· Radial' : ''}
                        </div>
                        <div className="flex items-center gap-1">
                          {!def.isRadial && (
                            <>
                              <button
                                type="button"
                                onClick={() => onMovePart(inst.uid, 'up')}
                                className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                                aria-label={`Naikkan ${def.shortName}`}
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onMovePart(inst.uid, 'down')}
                                className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                                aria-label={`Turunkan ${def.shortName}`}
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => onDuplicatePart(inst.uid)}
                            className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 cursor-pointer"
                            aria-label={`Duplikasi ${def.shortName}`}
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onRemovePart(inst.uid);
                              if (isSel) setSelectedUid(null);
                            }}
                            className="p-1.5 rounded bg-slate-800 hover:bg-rose-900/70 text-rose-300 cursor-pointer ml-auto"
                            aria-label={`Hapus ${def.shortName}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <div className="flex items-stretch gap-2 overflow-x-auto thin-scroll pb-1">
                {getPartsByCategory(activeTab).map((part) => {
                  const canReplace =
                    selectedUid !== null && PART_MAP[design.parts.find((p) => p.uid === selectedUid)?.partId ?? '']?.kind === part.kind;
                  return (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => {
                        if (canReplace && selectedUid) {
                          onReplacePart(selectedUid, part.id);
                        } else {
                          onAddPart(part.id);
                        }
                      }}
                      className="shrink-0 w-[156px] text-left rounded-lg border border-slate-700/80 hover:border-sky-400/75 bg-slate-900/75 hover:bg-slate-800/90 p-2.5 transition-colors cursor-pointer flex flex-col justify-between min-h-[76px]"
                    >
                      <div>
                        <div className="text-xs font-display font-semibold text-white leading-tight mb-0.5">
                          {part.shortName}
                        </div>
                        <div className="text-[10px] text-slate-400 leading-snug line-clamp-2">
                          {part.description}
                        </div>
                      </div>
                      <div className="flex items-center justify-between mt-1.5 pt-1 border-t border-slate-800 text-[10px] font-mono-num text-sky-300">
                        <span>
                          {part.thrustSea
                            ? `${part.thrustSea}/${part.thrustVac} kN`
                            : part.fuelMass > 0
                              ? `+${(part.fuelMass / 1000).toFixed(1)}t BB`
                              : `${part.dryMass} kg`}
                        </span>
                        <span className="text-slate-400 font-sans">
                          {canReplace ? 'Ganti' : '+ Tambah'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
