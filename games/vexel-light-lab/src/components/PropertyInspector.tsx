import { Copy, Power, Trash2, X } from 'lucide-react';
import { PRESET_COLORS } from '../optics/catalog';
import type {
  ExtraOpticalItem,
  LensItem,
  LensKind,
  LightSourceItem,
  MirrorItem,
  MirrorKind,
  OpticalItem,
} from '../optics/types';
import { degToRad, normalizeAngleDeg, radToDeg } from '../optics/vec2';

interface PropertyInspectorProps {
  selectedItems: OpticalItem[];
  onUpdate: (id: string, patch: Partial<OpticalItem>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
  compactMobile?: boolean;
}

const MIRROR_OPTIONS: { value: MirrorKind; label: string }[] = [
  { value: 'flat-mirror', label: 'Datar' },
  { value: 'concave-mirror', label: 'Cekung' },
  { value: 'convex-mirror', label: 'Cembung' },
  { value: 'semicircle-mirror', label: 'Setengah Lingkaran' },
  { value: 'curved-mirror', label: 'Lengkung Bebas' },
];

const LENS_OPTIONS: { value: LensKind; label: string }[] = [
  { value: 'biconvex-lens', label: 'Cembung Ganda' },
  { value: 'biconcave-lens', label: 'Cekung Ganda' },
  { value: 'plano-convex-lens', label: 'Datar Cembung' },
  { value: 'plano-concave-lens', label: 'Datar Cekung' },
  { value: 'meniscus-lens', label: 'Meniskus' },
  { value: 'cylindrical-lens', label: 'Silinder' },
];

function SliderField({
  label,
  value,
  display,
  min,
  max,
  step = 1,
  onChange,
  id,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step?: number;
  onChange: (val: number) => void;
  id: string;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <label htmlFor={id} className="text-slate-300 font-medium">
          {label}
        </label>
        <span className="font-mono tabular-nums text-sky-300">{display}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="optics-slider"
      />
    </div>
  );
}

export function PropertyInspector({
  selectedItems,
  onUpdate,
  onDuplicate,
  onDelete,
  onClose,
  compactMobile = false,
}: PropertyInspectorProps) {
  if (selectedItems.length === 0) return null;

  // Multi-selection batch controls
  if (selectedItems.length > 1) {
    return (
      <div className="flex flex-col h-full">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              {selectedItems.length} objek dipilih
            </h3>
            <p className="text-xs text-slate-400">Geser bersama di kanvas</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel properti"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 flex gap-2">
          <button
            type="button"
            onClick={onDuplicate}
            className="flex-1 min-h-[42px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium flex items-center justify-center gap-2"
          >
            <Copy className="w-4 h-4" />
            Gandakan
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="flex-1 min-h-[42px] px-3 rounded-lg bg-rose-950/80 hover:bg-rose-900 text-rose-200 border border-rose-800/60 text-xs font-medium flex items-center justify-center gap-2"
          >
            <Trash2 className="w-4 h-4" />
            Hapus
          </button>
        </div>
      </div>
    );
  }

  const item = selectedItems[0];
  const angleDeg = Math.round(normalizeAngleDeg(radToDeg(item.angle)));

  const renderSpecificControls = () => {
    if (item.category === 'sources') {
      const s = item as LightSourceItem;
      return (
        <>
          <div className="flex items-center justify-between gap-2 pb-1">
            <span className="text-xs font-medium text-slate-300">Status Daya</span>
            <button
              type="button"
              onClick={() => onUpdate(s.id, { enabled: !s.enabled })}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                s.enabled
                  ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              {s.enabled ? 'Aktif' : 'Mati'}
            </button>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-300 block">Warna Cahaya</span>
            <div className="flex flex-wrap gap-2">
              {PRESET_COLORS.map((c) => {
                const active = s.color.toLowerCase() === c.toLowerCase();
                return (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Pilih warna ${c}`}
                    onClick={() => onUpdate(s.id, { color: c })}
                    style={{ backgroundColor: c }}
                    className={`w-7 h-7 rounded-full border-2 transition-transform ${
                      active ? 'border-sky-400 scale-110' : 'border-slate-700 hover:scale-105'
                    }`}
                  />
                );
              })}
              <input
                type="color"
                aria-label="Warna cahaya kustom"
                value={s.color}
                onChange={(e) => onUpdate(s.id, { color: e.target.value })}
                className="w-7 h-7 rounded cursor-pointer bg-transparent border border-slate-700"
              />
            </div>
          </div>

          <SliderField
            id="prop-intensity"
            label="Intensitas"
            value={s.intensity}
            display={`${Math.round(s.intensity * 100)}%`}
            min={0.15}
            max={1.5}
            step={0.05}
            onChange={(val) => onUpdate(s.id, { intensity: val })}
          />

          <SliderField
            id="prop-spread"
            label="Sudut Penyebaran"
            value={s.spread}
            display={`${Math.round(s.spread)}°`}
            min={0}
            max={360}
            step={1}
            onChange={(val) => onUpdate(s.id, { spread: val })}
          />

          <SliderField
            id="prop-range"
            label="Jarak Jangkauan"
            value={s.range}
            display={`${Math.round(s.range)} px`}
            min={250}
            max={2200}
            step={25}
            onChange={(val) => onUpdate(s.id, { range: val })}
          />

          <SliderField
            id="prop-rays"
            label="Jumlah Sinar"
            value={s.rayCount}
            display={`${Math.round(s.rayCount)}`}
            min={1}
            max={32}
            step={1}
            onChange={(val) => onUpdate(s.id, { rayCount: val })}
          />

          {(s.kind === 'multi-ray' || s.kind === 'adjustable-beam') && (
            <SliderField
              id="prop-beam-w"
              label="Lebar Berkas"
              value={s.beamWidth}
              display={`${Math.round(s.beamWidth)} px`}
              min={6}
              max={160}
              step={2}
              onChange={(val) => onUpdate(s.id, { beamWidth: val })}
            />
          )}
        </>
      );
    }

    if (item.category === 'mirrors') {
      const m = item as MirrorItem;
      return (
        <>
          <div className="space-y-1.5">
            <label htmlFor="prop-mirror-kind" className="text-xs font-medium text-slate-300">
              Jenis Cermin
            </label>
            <select
              id="prop-mirror-kind"
              value={m.kind}
              onChange={(e) => onUpdate(m.id, { kind: e.target.value as MirrorKind })}
              className="w-full min-h-[38px] rounded-lg bg-slate-900 border border-slate-700 px-2.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
            >
              {MIRROR_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <SliderField
            id="prop-mirror-len"
            label="Panjang Cermin"
            value={m.length}
            display={`${Math.round(m.length)} px`}
            min={60}
            max={480}
            step={4}
            onChange={(val) => onUpdate(m.id, { length: val })}
          />

          {(m.kind === 'concave-mirror' || m.kind === 'convex-mirror') && (
            <SliderField
              id="prop-mirror-curv"
              label="Kelengkungan"
              value={Math.abs(m.curvature)}
              display={`${Math.round(Math.abs(m.curvature) * 100)}%`}
              min={0.08}
              max={0.9}
              step={0.02}
              onChange={(val) =>
                onUpdate(m.id, {
                  curvature: m.kind === 'concave-mirror' ? val : -val,
                })
              }
            />
          )}

          {m.kind === 'curved-mirror' && (
            <SliderField
              id="prop-mirror-bend"
              label="Lengkung Bebas"
              value={m.curveOffset}
              display={`${Math.round(m.curveOffset)} px`}
              min={-120}
              max={120}
              step={2}
              onChange={(val) => onUpdate(m.id, { curveOffset: val })}
            />
          )}

          <SliderField
            id="prop-mirror-refl"
            label="Reflektivitas"
            value={m.reflectivity}
            display={`${Math.round(m.reflectivity * 100)}%`}
            min={0.2}
            max={1}
            step={0.02}
            onChange={(val) => onUpdate(m.id, { reflectivity: val })}
          />
        </>
      );
    }

    if (item.category === 'lenses') {
      const l = item as LensItem;
      return (
        <>
          <div className="space-y-1.5">
            <label htmlFor="prop-lens-kind" className="text-xs font-medium text-slate-300">
              Jenis Lensa
            </label>
            <select
              id="prop-lens-kind"
              value={l.kind}
              onChange={(e) => onUpdate(l.id, { kind: e.target.value as LensKind })}
              className="w-full min-h-[38px] rounded-lg bg-slate-900 border border-slate-700 px-2.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
            >
              {LENS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <SliderField
            id="prop-lens-f"
            label="Jarak Fokus (f)"
            value={l.focalLength}
            display={`${Math.round(l.focalLength)} px`}
            min={70}
            max={380}
            step={5}
            onChange={(val) => onUpdate(l.id, { focalLength: val })}
          />

          <SliderField
            id="prop-lens-n"
            label="Indeks Bias (n)"
            value={l.refractiveIndex}
            display={l.refractiveIndex.toFixed(2)}
            min={1.15}
            max={2.1}
            step={0.02}
            onChange={(val) => onUpdate(l.id, { refractiveIndex: val })}
          />

          <SliderField
            id="prop-lens-thick"
            label="Ketebalan Visual"
            value={l.thickness}
            display={`${Math.round(l.thickness)} px`}
            min={14}
            max={64}
            step={2}
            onChange={(val) => onUpdate(l.id, { thickness: val })}
          />

          <SliderField
            id="prop-lens-h"
            label="Ukuran Bukaan"
            value={l.height}
            display={`${Math.round(l.height)} px`}
            min={90}
            max={280}
            step={4}
            onChange={(val) => onUpdate(l.id, { height: val })}
          />
        </>
      );
    }

    // Extra optical objects
    const o = item as ExtraOpticalItem;
    const isRefractive =
      o.kind === 'prism-triangle' ||
      o.kind === 'prism-rect' ||
      o.kind === 'glass-clear' ||
      o.kind === 'glass-colored' ||
      o.kind === 'block-transparent' ||
      o.kind === 'water-tank' ||
      o.kind === 'optical-fiber';

    return (
      <>
        {isRefractive && (
          <SliderField
            id="prop-obj-n"
            label="Indeks Bias (n)"
            value={o.refractiveIndex}
            display={o.refractiveIndex.toFixed(3)}
            min={1.05}
            max={2.2}
            step={0.01}
            onChange={(val) => onUpdate(o.id, { refractiveIndex: val })}
          />
        )}

        {(o.kind === 'prism-triangle' ||
          o.kind === 'prism-rect' ||
          o.kind === 'glass-clear' ||
          o.kind === 'block-transparent') && (
          <SliderField
            id="prop-obj-disp"
            label="Dispersi Warna"
            value={o.dispersion}
            display={o.dispersion.toFixed(3)}
            min={0}
            max={0.12}
            step={0.005}
            onChange={(val) => onUpdate(o.id, { dispersion: val })}
          />
        )}

        {o.kind === 'slit-barrier' && (
          <SliderField
            id="prop-slit-w"
            label="Lebar Celah"
            value={o.slitWidth}
            display={`${Math.round(o.slitWidth)} px`}
            min={8}
            max={120}
            step={2}
            onChange={(val) => onUpdate(o.id, { slitWidth: val })}
          />
        )}

        {o.kind === 'optical-fiber' && (
          <SliderField
            id="prop-fiber-bend"
            label="Kelengkungan Serat"
            value={o.bendAmount}
            display={`${Math.round(o.bendAmount)} px`}
            min={-150}
            max={150}
            step={4}
            onChange={(val) => onUpdate(o.id, { bendAmount: val })}
          />
        )}

        {(o.kind === 'glass-colored' ||
          o.kind === 'object-arrow' ||
          o.kind === 'object-circle' ||
          o.kind === 'object-letter') && (
          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-300 block">Warna</span>
            <div className="flex flex-wrap gap-2">
              {PRESET_COLORS.slice(1).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Pilih warna objek ${c}`}
                  onClick={() => onUpdate(o.id, { tintColor: c })}
                  style={{ backgroundColor: c }}
                  className={`w-7 h-7 rounded-full border-2 ${
                    o.tintColor.toLowerCase() === c.toLowerCase()
                      ? 'border-sky-400 scale-110'
                      : 'border-slate-700'
                  }`}
                />
              ))}
            </div>
          </div>
        )}

        {o.kind === 'object-letter' && (
          <div className="space-y-1.5">
            <label htmlFor="prop-letter" className="text-xs font-medium text-slate-300">
              Huruf Objek
            </label>
            <input
              id="prop-letter"
              type="text"
              maxLength={2}
              value={o.letter}
              onChange={(e) => onUpdate(o.id, { letter: e.target.value.toUpperCase() || 'F' })}
              className="w-full min-h-[38px] rounded-lg bg-slate-900 border border-slate-700 px-3 text-sm font-bold text-slate-100 focus:outline-none focus:border-sky-400"
            />
          </div>
        )}

        <SliderField
          id="prop-obj-scale"
          label="Ukuran (Skala)"
          value={o.scale}
          display={`${Math.round(o.scale * 100)}%`}
          min={0.45}
          max={2.0}
          step={0.05}
          onChange={(val) => onUpdate(o.id, { scale: val })}
        />
      </>
    );
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 shrink-0">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-100 truncate">{item.name}</h3>
          <p className="text-[11px] font-mono tabular-nums text-slate-400">
            x:{Math.round(item.x)} · y:{Math.round(item.y)} · {angleDeg}°
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel properti"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div
        className={`flex-1 overflow-y-auto lab-scroll px-4 py-3.5 space-y-4 ${
          compactMobile ? 'max-h-[42vh]' : ''
        }`}
      >
        <SliderField
          id="prop-angle"
          label="Sudut Rotasi"
          value={angleDeg}
          display={`${angleDeg}°`}
          min={-180}
          max={180}
          step={1}
          onChange={(val) => onUpdate(item.id, { angle: degToRad(val) })}
        />

        {renderSpecificControls()}
      </div>

      <div className="px-4 py-3 border-t border-slate-800 flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onDuplicate}
          className="flex-1 min-h-[40px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium flex items-center justify-center gap-1.5"
        >
          <Copy className="w-3.5 h-3.5" />
          Gandakan
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="flex-1 min-h-[40px] px-3 rounded-lg bg-rose-950/75 hover:bg-rose-900 text-rose-200 border border-rose-800/60 text-xs font-medium flex items-center justify-center gap-1.5"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Hapus
        </button>
      </div>
    </div>
  );
}
