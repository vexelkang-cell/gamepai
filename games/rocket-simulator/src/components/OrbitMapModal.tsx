import { X } from 'lucide-react';
import {
  ATMO_HEIGHT,
  EARTH_RADIUS,
  MOON_POS,
  MOON_RADIUS,
  predictTrajectory,
} from '../game/physics';
import { FlightState } from '../game/types';

interface OrbitMapModalProps {
  flight: FlightState;
  onClose: () => void;
}

export function OrbitMapModal({ flight, onClose }: OrbitMapModalProps) {
  const trajectory = predictTrajectory(flight, 110);
  const size = 340;
  const half = size / 2;

  // Dynamic zoom to fit rocket + predicted orbit + Moon if rocket is far out
  const distFromCenter = Math.hypot(flight.x, flight.y);
  const maxViewR = Math.max(
    EARTH_RADIUS + ATMO_HEIGHT * 2.8,
    distFromCenter * 1.45,
    flight.moonDistance < 240_000 ? Math.hypot(MOON_POS.x, MOON_POS.y) * 1.2 : 0,
  );
  const scale = (half - 24) / maxViewR;
  const toSvg = (wx: number, wy: number) => ({
    x: half + wx * scale,
    y: half - wy * scale,
  });

  const earthR = Math.max(8, EARTH_RADIUS * scale);
  const atmoR = (EARTH_RADIUS + ATMO_HEIGHT) * scale;
  const rocketPt = toSvg(flight.x, flight.y);
  const moonPt = toSvg(MOON_POS.x, MOON_POS.y);
  const moonR = Math.max(4, MOON_RADIUS * scale);

  const pathD = trajectory
    .map((pt, i) => {
      const p = toSvg(pt.x, pt.y);
      return `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75">
      <div className="hud-panel rounded-2xl w-full max-w-[440px] p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display font-bold text-lg text-white">Peta Lintasan Orbit</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
            aria-label="Tutup peta orbit"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex justify-center bg-[#040814] rounded-xl border border-slate-800 p-2 mb-3">
          <svg
            viewBox={`0 0 ${size} ${size}`}
            className="w-full max-w-[330px] h-auto"
            role="img"
            aria-label="Diagram orbit Bumi dan lintasan roket"
          >
            {/* Atmosphere shell */}
            <circle
              cx={half}
              cy={half}
              r={atmoR}
              fill="rgba(56, 189, 248, 0.12)"
              stroke="rgba(56, 189, 248, 0.4)"
              strokeDasharray="4 4"
            />
            {/* Earth disc */}
            <circle cx={half} cy={half} r={earthR} fill="#1d4ed8" stroke="#60a5fa" strokeWidth="1.5" />
            <circle cx={half - earthR * 0.22} cy={half - earthR * 0.18} r={earthR * 0.42} fill="#166534" opacity="0.6" />

            {/* Moon */}
            {moonPt.x > 0 && moonPt.x < size && moonPt.y > 0 && moonPt.y < size && (
              <g>
                <circle cx={moonPt.x} cy={moonPt.y} r={moonR} fill="#cbd5e1" />
                <text x={moonPt.x + moonR + 4} y={moonPt.y + 4} fill="#cbd5e1" fontSize="10">
                  Bulan
                </text>
              </g>
            )}

            {/* Predicted orbital trajectory */}
            {trajectory.length > 1 && (
              <path d={pathD} fill="none" stroke="#38bdf8" strokeWidth="2" strokeDasharray="5 3" />
            )}

            {/* Rocket position dot */}
            <circle cx={rocketPt.x} cy={rocketPt.y} r="5" fill="#f97316" stroke="#fff" strokeWidth="1.5" />
          </svg>
        </div>

        {/* Live orbital parameters */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="bg-slate-900/75 rounded-lg p-2.5 border border-slate-800">
            <div className="text-slate-400">Status Lintasan</div>
            <div className="font-display font-semibold text-sky-300 text-sm">{flight.orbitStatus}</div>
          </div>
          <div className="bg-slate-900/75 rounded-lg p-2.5 border border-slate-800">
            <div className="text-slate-400">Ketinggian</div>
            <div className="font-mono-num text-white text-sm">
              {(flight.altitude / 1000).toFixed(2)} km
            </div>
          </div>
          <div className="bg-slate-900/75 rounded-lg p-2.5 border border-slate-800">
            <div className="text-slate-400">Apoapsis (Puncak)</div>
            <div className="font-mono-num text-white text-sm">
              {flight.apoapsis > 900_000 ? 'Lepas' : `${Math.max(0, flight.apoapsis / 1000).toFixed(1)} km`}
            </div>
          </div>
          <div className="bg-slate-900/75 rounded-lg p-2.5 border border-slate-800">
            <div className="text-slate-400">Periapsis (Terendah)</div>
            <div className="font-mono-num text-white text-sm">
              {flight.periapsis < 0 ? 'Permukaan' : `${(flight.periapsis / 1000).toFixed(1)} km`}
            </div>
          </div>
          <div className="bg-slate-900/75 rounded-lg p-2.5 border border-slate-800">
            <div className="text-slate-400">Kec. Horizontal</div>
            <div className="font-mono-num text-white text-sm">
              {Math.round(flight.horizontalSpeed)} m/s
            </div>
          </div>
          <div className="bg-slate-900/75 rounded-lg p-2.5 border border-slate-800">
            <div className="text-slate-400">Jarak ke Bulan</div>
            <div className="font-mono-num text-white text-sm">
              {(flight.moonDistance / 1000).toFixed(0)} km
            </div>
          </div>
        </div>
        <p className="text-[11px] text-slate-400 mt-2.5">
          Tips: Miringkan roket perlahan ke kanan saat mendaki agar kecepatan horizontal mencapai sekitar 840 m/s di atas 55 km untuk orbit stabil.
        </p>
      </div>
    </div>
  );
}
