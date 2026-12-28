import React from 'react';
import type { AvatarId } from '../game/types';

export const NusantaraLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  if (compact) {
    return (
      <div className="flex items-center gap-2 select-none">
        <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
          <rect x="2" y="2" width="32" height="32" rx="8" fill="#0f766e" stroke="#d49a20" strokeWidth="2.2" />
          <path d="M18 7 L25 19 L21 26 L15 26 L11 19 Z" fill="#f3c654" />
          <circle cx="18" cy="17" r="3" fill="#b84a32" />
        </svg>
        <span className="font-display font-bold text-base sm:text-lg tracking-tight text-[#1f2421] whitespace-nowrap">
          <span className="hidden sm:inline">Monopoli </span>Nusantara
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center select-none">
      <svg viewBox="0 0 420 128" className="w-full max-w-[390px] h-auto" role="img" aria-label="Monopoli Nusantara 3D">
        {/* Decorative Gunungan crest backdrop */}
        <path
          d="M210 4 L232 28 L224 44 L196 44 L188 28 Z"
          fill="#c9922c"
          stroke="#1f2421"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path d="M210 11 L220 26 L210 38 L200 26 Z" fill="#b84a32" />
        <circle cx="210" cy="25" r="3.5" fill="#f8f5ef" />

        {/* Side batik diamond accents */}
        <path d="M36 62 L52 50 L68 62 L52 74 Z" fill="#0f766e" stroke="#c9922c" strokeWidth="2" />
        <path d="M352 62 L368 50 L384 62 L368 74 Z" fill="#0f766e" stroke="#c9922c" strokeWidth="2" />
        <line x1="74" y1="62" x2="108" y2="62" stroke="#c9922c" strokeWidth="2" />
        <line x1="312" y1="62" x2="346" y2="62" stroke="#c9922c" strokeWidth="2" />

        {/* Main plaque */}
        <rect x="30" y="38" width="360" height="80" rx="14" fill="#f8f5ef" stroke="#1f2421" strokeWidth="3" />
        <rect x="36" y="44" width="348" height="68" rx="10" fill="none" stroke="#c9922c" strokeWidth="1.5" strokeDasharray="6 4" />

        <text
          x="210"
          y="74"
          textAnchor="middle"
          fontFamily="'Fraunces', Georgia, serif"
          fontWeight="700"
          fontSize="30"
          fill="#1f2421"
          letterSpacing="1.5"
        >
          MONOPOLI
        </text>
        <text
          x="210"
          y="102"
          textAnchor="middle"
          fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
          fontWeight="800"
          fontSize="20"
          fill="#b84a32"
          letterSpacing="3.2"
        >
          NUSANTARA 3D
        </text>
      </svg>
    </div>
  );
};

export const AvatarBadge: React.FC<{
  avatar: AvatarId;
  color: string;
  size?: number;
}> = ({ avatar, color, size = 32 }) => {
  return (
    <span
      className="inline-flex items-center justify-center rounded-lg shrink-0 border border-black/15"
      style={{ width: size, height: size, backgroundColor: color }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" width={size * 0.64} height={size * 0.64} fill="none">
        {avatar === 'garuda' && (
          <>
            <path d="M12 4 L15 9 L21 11 L15 14 L14 20 L12 17 L10 20 L9 14 L3 11 L9 9 Z" fill="#f8f5ef" />
            <circle cx="12" cy="10" r="1.4" fill={color} />
          </>
        )}
        {avatar === 'komodo' && (
          <>
            <path d="M4 15 Q9 8 15 10 L20 12 L17 15 L11 15 L7 18 Z" fill="#f8f5ef" />
            <circle cx="15.5" cy="11.5" r="1" fill={color} />
          </>
        )}
        {avatar === 'orangutan' && (
          <>
            <circle cx="12" cy="11" r="6" fill="#f8f5ef" />
            <circle cx="9.8" cy="10" r="1.1" fill={color} />
            <circle cx="14.2" cy="10" r="1.1" fill={color} />
            <path d="M9.5 13.5 Q12 15.2 14.5 13.5" stroke={color} strokeWidth="1.4" strokeLinecap="round" />
          </>
        )}
        {avatar === 'wayang' && (
          <>
            <path d="M12 3 Q19 10 17 20 L7 20 Q5 10 12 3 Z" fill="#f8f5ef" />
            <path d="M12 7 L14.5 12 L12 17 L9.5 12 Z" fill={color} />
          </>
        )}
        {avatar === 'becak' && (
          <>
            <path d="M6 12 A6 6 0 0 1 18 12 L18 15 L6 15 Z" fill="#f8f5ef" />
            <circle cx="8" cy="17.5" r="2.2" fill="#f8f5ef" />
            <circle cx="16" cy="17.5" r="2.2" fill="#f8f5ef" />
          </>
        )}
        {avatar === 'perahu' && (
          <>
            <path d="M4 16 L20 16 L17 20 L7 20 Z" fill="#f8f5ef" />
            <path d="M11 15 L11 5 L18 15 Z" fill="#f8f5ef" />
            <path d="M10 15 L10 8 L5.5 15 Z" fill="#f3c654" />
          </>
        )}
      </svg>
    </span>
  );
};
