import type { OpticalKind } from '../optics/types';

interface OpticalIconProps {
  kind: OpticalKind;
  accent?: string;
  size?: number;
}

export function OpticalIcon({ kind, accent = '#38bdf8', size = 24 }: OpticalIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {kind === 'laser-red' || kind === 'laser-green' || kind === 'laser-blue' ? (
        <>
          <rect x="2" y="10" width="12" height="8" rx="2" fill="#243248" stroke="#94a3b8" strokeWidth="1.2" />
          <rect x="14" y="12" width="3" height="4" fill="#64748b" />
          <line x1="17" y1="14" x2="26" y2="14" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
        </>
      ) : kind === 'bulb' ? (
        <>
          <circle cx="14" cy="11" r="6" fill={`${accent}33`} stroke={accent} strokeWidth="1.4" />
          <path d="M11 17h6l-1 4h-4l-1-4Z" fill="#475569" stroke="#94a3b8" strokeWidth="1" />
          <path d="M14 2v2M5 11H3M25 11h-2M7.5 4.5l1.5 1.5M20.5 4.5L19 6" stroke={accent} strokeWidth="1.3" strokeLinecap="round" />
        </>
      ) : kind === 'point' ? (
        <>
          <circle cx="14" cy="14" r="3" fill={accent} />
          <path d="M14 3v5M14 20v5M3 14h5M20 14h5M6.2 6.2l3.4 3.4M18.4 18.4l3.4 3.4M21.8 6.2l-3.4 3.4M9.6 18.4l-3.4 3.4" stroke={accent} strokeWidth="1.3" strokeLinecap="round" />
        </>
      ) : kind === 'flashlight' || kind === 'spotlight' || kind === 'led' ? (
        <>
          <path d="M3 10h7l4-3v14l-4-3H3V10Z" fill="#243248" stroke="#94a3b8" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M15 10l10-3M15 14h10M15 18l10 3" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
        </>
      ) : kind === 'multi-ray' || kind === 'adjustable-beam' ? (
        <>
          <rect x="2" y="6" width="7" height="16" rx="2" fill="#243248" stroke="#94a3b8" strokeWidth="1.2" />
          <path d="M10 9h16M10 14h16M10 19h16" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />
        </>
      ) : kind === 'flat-mirror' ? (
        <>
          <line x1="12" y1="4" x2="12" y2="24" stroke="#e2e8f0" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M12 6l4-2M12 11l4-2M12 16l4-2M12 21l4-2" stroke="#64748b" strokeWidth="1.2" strokeLinecap="round" />
        </>
      ) : kind === 'concave-mirror' || kind === 'semicircle-mirror' ? (
        <>
          <path d="M18 4C11 9 11 19 18 24" stroke="#e2e8f0" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M17 6l3-1M14 14h4M17 22l3 1" stroke="#64748b" strokeWidth="1.2" strokeLinecap="round" />
        </>
      ) : kind === 'convex-mirror' ? (
        <>
          <path d="M11 4C18 9 18 19 11 24" stroke="#e2e8f0" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M12 6L9 5M14 14h-4M12 22l-3 1" stroke="#64748b" strokeWidth="1.2" strokeLinecap="round" />
        </>
      ) : kind === 'curved-mirror' ? (
        <>
          <path d="M18 4C9 10 10 19 19 24" stroke={accent} strokeWidth="2.3" strokeLinecap="round" />
          <circle cx="11" cy="14" r="2" fill="#f59e0b" />
        </>
      ) : kind === 'biconvex-lens' || kind === 'cylindrical-lens' ? (
        <path d="M14 3C20 8 20 20 14 25C8 20 8 8 14 3Z" fill={`${accent}33`} stroke={accent} strokeWidth="1.5" />
      ) : kind === 'biconcave-lens' ? (
        <path d="M8 4H20C16 9 16 19 20 24H8C12 19 12 9 8 4Z" fill={`${accent}33`} stroke={accent} strokeWidth="1.5" strokeLinejoin="round" />
      ) : kind === 'plano-convex-lens' ? (
        <path d="M10 4H14C20 9 20 19 14 24H10V4Z" fill={`${accent}33`} stroke={accent} strokeWidth="1.5" strokeLinejoin="round" />
      ) : kind === 'plano-concave-lens' ? (
        <path d="M10 4H19C14 9 14 19 19 24H10V4Z" fill={`${accent}33`} stroke={accent} strokeWidth="1.5" strokeLinejoin="round" />
      ) : kind === 'meniscus-lens' ? (
        <path d="M12 4C19 8 21 19 12 24C15 19 15 9 12 4Z" fill={`${accent}33`} stroke={accent} strokeWidth="1.5" strokeLinejoin="round" />
      ) : kind === 'prism-triangle' ? (
        <>
          <polygon points="14,4 24,23 4,23" fill="rgba(226,232,240,0.16)" stroke="#cbd5e1" strokeWidth="1.5" strokeLinejoin="round" />
          <line x1="2" y1="15" x2="10" y2="13" stroke="#ffffff" strokeWidth="1.4" />
          <line x1="18" y1="14" x2="26" y2="11" stroke="#ff3b30" strokeWidth="1.2" />
          <line x1="18" y1="15" x2="26" y2="15" stroke="#2ee56e" strokeWidth="1.2" />
          <line x1="18" y1="16" x2="26" y2="19" stroke="#a855f7" strokeWidth="1.2" />
        </>
      ) : kind === 'water-tank' ? (
        <>
          <rect x="3" y="8" width="22" height="14" rx="2" fill="rgba(14,165,233,0.3)" stroke="#38bdf8" strokeWidth="1.5" />
          <path d="M4 12q5-2 10 0t10 0" stroke="#bae6fd" strokeWidth="1.2" />
        </>
      ) : kind === 'optical-fiber' ? (
        <>
          <path d="M3 18C9 7 19 7 25 18" stroke="#22d3ee" strokeWidth="6" strokeLinecap="round" strokeOpacity="0.35" />
          <path d="M3 18C9 7 19 7 25 18" stroke="#a5f3fc" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M4 18l5-8 5 3 5-5 5 10" stroke="#38bdf8" strokeWidth="1.1" strokeLinejoin="round" />
        </>
      ) : kind === 'slit-barrier' ? (
        <>
          <line x1="14" y1="3" x2="14" y2="11" stroke="#94a3b8" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="14" y1="17" x2="14" y2="25" stroke="#94a3b8" strokeWidth="3.5" strokeLinecap="round" />
        </>
      ) : kind === 'opaque-barrier' ? (
        <line x1="14" y1="3" x2="14" y2="25" stroke="#64748b" strokeWidth="4" strokeLinecap="round" />
      ) : kind === 'white-screen' ? (
        <>
          <line x1="14" y1="3" x2="14" y2="25" stroke="#f8fafc" strokeWidth="4" strokeLinecap="round" />
          <circle cx="14" cy="14" r="2.2" fill="#38bdf8" />
        </>
      ) : kind === 'object-arrow' ? (
        <>
          <line x1="14" y1="24" x2="14" y2="7" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
          <polygon points="14,3 9,10 19,10" fill={accent} />
        </>
      ) : kind === 'object-circle' ? (
        <circle cx="14" cy="14" r="7" fill={`${accent}44`} stroke={accent} strokeWidth="2" />
      ) : kind === 'object-letter' ? (
        <text x="14" y="20" textAnchor="middle" fill={accent} fontSize="18" fontWeight="700">
          F
        </text>
      ) : (
        <rect
          x="6"
          y="7"
          width="16"
          height="14"
          rx="1.5"
          fill={`${accent}33`}
          stroke={accent}
          strokeWidth="1.5"
        />
      )}
    </svg>
  );
}
