import type { ObjectDef } from '../sim/data';

export function ObjectIcon({ def, size = 34 }: { def: ObjectDef; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      aria-hidden="true"
      className="shrink-0"
    >
      {def.id === 'basketball' && (
        <g>
          <circle cx="20" cy="20" r="15" fill="#ea580c" stroke="#1c1917" strokeWidth="1.8" />
          <path d="M5 20h30M20 5v30M10 9c5 6 5 16 0 22M30 9c-5 6-5 16 0 22" stroke="#1c1917" strokeWidth="1.6" fill="none" />
        </g>
      )}
      {def.id === 'soccer' && (
        <g>
          <circle cx="20" cy="20" r="15" fill="#f8fafc" stroke="#1e293b" strokeWidth="1.8" />
          <polygon points="20,13 26,18 24,25 16,25 14,18" fill="#0f172a" />
          <circle cx="20" cy="7" r="3" fill="#0f172a" />
          <circle cx="32" cy="18" r="3" fill="#0f172a" />
          <circle cx="8" cy="18" r="3" fill="#0f172a" />
        </g>
      )}
      {def.id === 'tennis' && (
        <g>
          <circle cx="20" cy="20" r="13" fill="#c8ec2f" stroke="#719109" strokeWidth="1.4" />
          <path d="M11 11c5 5 5 13 0 18M29 11c-5 5-5 13 0 18" stroke="#fefce8" strokeWidth="2.2" fill="none" />
        </g>
      )}
      {def.id === 'bowling' && (
        <g>
          <circle cx="20" cy="20" r="15" fill="#1e293b" stroke="#020617" strokeWidth="1.5" />
          <ellipse cx="14" cy="13" rx="4" ry="2.2" transform="rotate(-35 14 13)" fill="#38bdf8" opacity="0.4" />
          <circle cx="17" cy="16" r="1.8" fill="#020617" />
          <circle cx="23" cy="16" r="1.8" fill="#020617" />
          <circle cx="20" cy="21" r="1.8" fill="#020617" />
        </g>
      )}
      {def.id === 'iron_ball' && (
        <g>
          <defs>
            <radialGradient id="ib" cx="35%" cy="32%" r="65%">
              <stop offset="0%" stopColor="#e2e8f0" />
              <stop offset="50%" stopColor="#64748b" />
              <stop offset="100%" stopColor="#1e293b" />
            </radialGradient>
          </defs>
          <circle cx="20" cy="20" r="14" fill="url(#ib)" stroke="#0f172a" strokeWidth="1.4" />
        </g>
      )}
      {(def.id === 'pebble' || def.id === 'boulder') && (
        <g>
          <polygon
            points={def.id === 'boulder' ? '6,24 12,10 26,8 35,20 31,32 14,33' : '11,24 16,15 26,15 30,24 25,30 15,30'}
            fill={def.color}
            stroke={def.secondaryColor}
            strokeWidth="1.8"
          />
          <polygon
            points={def.id === 'boulder' ? '13,11 25,10 22,19 10,20' : '16,16 25,16 22,21 14,22'}
            fill={def.accentColor}
          />
        </g>
      )}
      {def.id === 'apple' && (
        <g>
          <path d="M20 12 Q22 6 26 6" stroke="#78350f" strokeWidth="2.2" fill="none" />
          <ellipse cx="25" cy="10" rx="4.5" ry="2.2" transform="rotate(-25 25 10)" fill="#22c55e" />
          <circle cx="16.5" cy="22" r="9.5" fill="#dc2626" />
          <circle cx="23.5" cy="22" r="9.5" fill="#dc2626" />
          <ellipse cx="14" cy="18" rx="2.2" ry="4" fill="#fff" opacity="0.35" />
        </g>
      )}
      {def.id === 'banana' && (
        <path
          d="M7 17 Q20 35 33 15 Q21 24 7 17 Z"
          fill="#facc15"
          stroke="#a16207"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      )}
      {def.id === 'watermelon' && (
        <g>
          <ellipse cx="20" cy="21" rx="15" ry="13" fill="#15803d" stroke="#052e16" strokeWidth="1.6" />
          <ellipse cx="20" cy="21" rx="7.5" ry="12.5" fill="none" stroke="#052e16" strokeWidth="2.2" />
          <line x1="20" y1="8" x2="20" y2="34" stroke="#052e16" strokeWidth="2.2" />
        </g>
      )}
      {def.id === 'wood_box' && (
        <g>
          <rect x="7" y="7" width="26" height="26" rx="2.5" fill="#c08245" stroke="#5c3310" strokeWidth="2" />
          <rect x="11" y="11" width="18" height="18" fill="none" stroke="#8b5320" strokeWidth="2" />
          <line x1="11" y1="29" x2="29" y2="11" stroke="#8b5320" strokeWidth="2.5" />
        </g>
      )}
      {def.id === 'iron_box' && (
        <g>
          <rect x="7" y="7" width="26" height="26" rx="2.5" fill="#475569" stroke="#0f172a" strokeWidth="2" />
          <circle cx="11.5" cy="11.5" r="1.8" fill="#cbd5e1" />
          <circle cx="28.5" cy="11.5" r="1.8" fill="#cbd5e1" />
          <circle cx="11.5" cy="28.5" r="1.8" fill="#cbd5e1" />
          <circle cx="28.5" cy="28.5" r="1.8" fill="#cbd5e1" />
        </g>
      )}
      {(def.id === 'plastic_bottle' || def.id === 'glass_bottle') && (
        <g>
          <rect x="16" y="4" width="8" height="4" rx="1" fill={def.id === 'glass_bottle' ? '#b45309' : '#0369a1'} />
          <rect x="16" y="8" width="8" height="8" fill={def.color} opacity="0.8" />
          <rect x="12" y="14" width="16" height="22" rx="4" fill={def.color} stroke={def.secondaryColor} strokeWidth="1.6" />
          <rect x="12.8" y="21" width="14.4" height="6" fill="#fff" opacity="0.78" />
        </g>
      )}
      {def.id === 'cup' && (
        <g>
          <polygon points="10,9 30,9 27,32 13,32" fill="#bae6fd" fillOpacity="0.7" stroke="#0284c7" strokeWidth="1.8" />
          <polygon points="11.8,20 28.2,20 26.5,31 13.5,31" fill="#38bdf8" fillOpacity="0.55" />
        </g>
      )}
      {def.id === 'book' && (
        <g>
          <rect x="7" y="9" width="26" height="22" rx="2.5" fill="#1d4ed8" stroke="#1e3a8a" strokeWidth="1.6" />
          <rect x="7" y="9" width="5" height="22" fill="#3b82f6" />
          <rect x="11" y="27" width="21" height="3.5" fill="#fef3c7" />
          <rect x="15" y="15" width="13" height="2.6" rx="1" fill="#fde68a" />
        </g>
      )}
      {def.id === 'pencil' && (
        <g transform="rotate(-25 20 20)">
          <rect x="6" y="16" width="5" height="8" rx="1.5" fill="#f472b6" />
          <rect x="11" y="16" width="3.5" height="8" fill="#cbd5e1" />
          <rect x="14.5" y="16" width="14" height="8" fill="#f59e0b" />
          <polygon points="28.5,16 35,20 28.5,24" fill="#fde68a" />
          <polygon points="32.5,18.4 35,20 32.5,21.6" fill="#1e293b" />
        </g>
      )}
      {def.id === 'coin' && (
        <g>
          <circle cx="20" cy="20" r="12.5" fill="#eab308" stroke="#a16207" strokeWidth="2" />
          <circle cx="20" cy="20" r="8.2" fill="#fef08a" />
          <text x="20" y="24" textAnchor="middle" fontSize="12" fontWeight="700" fill="#a16207" fontFamily="IBM Plex Mono, monospace">
            g
          </text>
        </g>
      )}
      {def.id === 'toy_car' && (
        <g>
          <rect x="6" y="19" width="28" height="10" rx="3" fill="#ef4444" stroke="#991b1b" strokeWidth="1.5" />
          <path d="M12 19 L15 12 H25 L28 19 Z" fill="#dc2626" stroke="#991b1b" strokeWidth="1.5" />
          <rect x="15" y="14" width="10" height="4" fill="#bae6fd" />
          <circle cx="13" cy="29" r="4.5" fill="#0f172a" />
          <circle cx="13" cy="29" r="2" fill="#cbd5e1" />
          <circle cx="27" cy="29" r="4.5" fill="#0f172a" />
          <circle cx="27" cy="29" r="2" fill="#cbd5e1" />
        </g>
      )}
      {def.id === 'rubber_duck' && (
        <g>
          <ellipse cx="18" cy="25" rx="12" ry="8.5" fill="#fde047" stroke="#ca8a04" strokeWidth="1.4" />
          <circle cx="24" cy="14" r="6.8" fill="#fde047" stroke="#ca8a04" strokeWidth="1.4" />
          <polygon points="30,13 36,15 30,17.5" fill="#f97316" />
          <circle cx="26" cy="12.5" r="1.4" fill="#0f172a" />
        </g>
      )}
    </svg>
  );
}
