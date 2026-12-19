import { X, Check } from 'lucide-react';
import { PLANETS, type PlanetId } from '../sim/data';

interface PlanetModalProps {
  title: string;
  selectedPlanetId: PlanetId;
  onSelect: (planetId: PlanetId) => void;
  onClose: () => void;
}

export function PlanetModal({
  title,
  selectedPlanetId,
  onSelect,
  onClose,
}: PlanetModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(2, 6, 23, 0.68)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-md rounded-2xl border border-white/15 bg-slate-900/95 shadow-2xl overflow-hidden max-h-[85dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display font-bold text-lg text-white leading-tight">{title}</h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Gravitasi mengubah kecepatan jatuh &amp; pantulan secara nyata.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pilihan planet"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 panel-scroll grid grid-cols-1 gap-2">
          {PLANETS.map((planet) => {
            const active = planet.id === selectedPlanetId;
            return (
              <button
                key={planet.id}
                type="button"
                onClick={() => {
                  onSelect(planet.id);
                  onClose();
                }}
                className={`w-full flex items-center gap-3.5 px-3.5 py-3 rounded-xl text-left border transition-all cursor-pointer min-h-[64px] ${
                  active
                    ? 'bg-amber-400/15 border-amber-400/70 text-white'
                    : 'bg-slate-800/70 border-white/10 text-slate-100 hover:bg-slate-800 hover:border-white/25'
                }`}
              >
                {/* Orbital Planet Swatch SVG */}
                <svg width="42" height="42" viewBox="0 0 42 42" aria-hidden="true" className="shrink-0">
                  <defs>
                    <radialGradient id={`pl-${planet.id}`} cx="32%" cy="30%" r="72%">
                      <stop offset="0%" stopColor={planet.dustHighlight} />
                      <stop offset="45%" stopColor={planet.swatchColor} />
                      <stop offset="100%" stopColor="#0f172a" />
                    </radialGradient>
                  </defs>
                  <circle cx="21" cy="21" r="16" fill={`url(#pl-${planet.id})`} />
                  {planet.id === 'jupiter' && (
                    <>
                      <rect x="6" y="15" width="30" height="3" fill="#e5b887" opacity="0.5" clipPath="circle(16px at 21px 21px)" />
                      <rect x="6" y="23" width="30" height="3" fill="#8b4528" opacity="0.55" clipPath="circle(16px at 21px 21px)" />
                    </>
                  )}
                  {(planet.id === 'moon' || planet.id === 'mercury') && (
                    <>
                      <circle cx="16" cy="18" r="2.5" fill="rgba(0,0,0,0.22)" />
                      <circle cx="26" cy="24" r="3.2" fill="rgba(0,0,0,0.2)" />
                      <circle cx="23" cy="14" r="1.7" fill="rgba(0,0,0,0.18)" />
                    </>
                  )}
                </svg>

                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display font-bold text-base truncate">
                      {planet.name}{' '}
                      <span className="font-sans font-normal text-xs text-slate-400">
                        {planet.englishName}
                      </span>
                    </span>
                    <span className="font-mono-tabular font-semibold text-sm text-amber-300 shrink-0">
                      {planet.gravity.toFixed(2).replace('.', ',')} m/s²
                    </span>
                  </div>
                  <div className="text-xs text-slate-300 mt-0.5 flex items-center gap-1.5">
                    <span>{planet.earthRatio}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{planet.surfaceLabel}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 line-clamp-1">{planet.fact}</p>
                </div>

                {active && (
                  <Check className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
