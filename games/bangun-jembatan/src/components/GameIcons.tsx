import { MaterialId, VehicleId } from '../game/types';

export function MaterialIcon({ id, className = 'w-6 h-6' }: { id: MaterialId; className?: string }) {
  switch (id) {
    case 'road':
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
          <rect x="2" y="10" width="24" height="9" rx="1.5" fill="#3B424C" stroke="#0F172A" strokeWidth="1.5" />
          <line x1="5" y1="14.5" x2="9" y2="14.5" stroke="#EAB308" strokeWidth="2" strokeLinecap="round" />
          <line x1="12" y1="14.5" x2="16" y2="14.5" stroke="#EAB308" strokeWidth="2" strokeLinecap="round" />
          <line x1="19" y1="14.5" x2="23" y2="14.5" stroke="#EAB308" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'steel_short':
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
          <line x1="7" y1="19" x2="21" y2="9" stroke="#0F172A" strokeWidth="6" strokeLinecap="round" />
          <line x1="7" y1="19" x2="21" y2="9" stroke="#D97706" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="7" cy="19" r="3" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1.5" />
          <circle cx="21" cy="9" r="3" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1.5" />
        </svg>
      );
    case 'steel_med':
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
          <line x1="4" y1="20" x2="24" y2="8" stroke="#0F172A" strokeWidth="7" strokeLinecap="round" />
          <line x1="4" y1="20" x2="24" y2="8" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
          <line x1="4" y1="20" x2="24" y2="8" stroke="#CBD5E1" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="4" cy="20" r="2.8" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1.4" />
          <circle cx="24" cy="8" r="2.8" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1.4" />
        </svg>
      );
    case 'steel_long':
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
          <line x1="3" y1="22" x2="25" y2="6" stroke="#0F172A" strokeWidth="7.5" strokeLinecap="round" />
          <line x1="3" y1="22" x2="25" y2="6" stroke="#334155" strokeWidth="4.5" strokeLinecap="round" />
          <line x1="3" y1="22" x2="25" y2="6" stroke="#93C5FD" strokeWidth="1.3" strokeLinecap="round" />
          <circle cx="4" cy="21" r="2.5" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1.3" />
          <circle cx="24" cy="7" r="2.5" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1.3" />
        </svg>
      );
    case 'cable':
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
          <path d="M4 9 Q14 23 24 9" stroke="#0F172A" strokeWidth="4" strokeLinecap="round" />
          <path d="M4 9 Q14 23 24 9" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="3 2" strokeLinecap="round" />
          <circle cx="4" cy="9" r="2.6" fill="#10B981" stroke="#0F172A" strokeWidth="1.3" />
          <circle cx="24" cy="9" r="2.6" fill="#10B981" stroke="#0F172A" strokeWidth="1.3" />
        </svg>
      );
    case 'pillar':
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
          <rect x="10" y="3" width="8" height="22" rx="1" fill="#7B8794" stroke="#0F172A" strokeWidth="1.5" />
          <line x1="10" y1="9" x2="18" y2="9" stroke="#1F2933" strokeWidth="1.4" />
          <line x1="10" y1="14" x2="18" y2="14" stroke="#1F2933" strokeWidth="1.4" />
          <line x1="10" y1="19" x2="18" y2="19" stroke="#1F2933" strokeWidth="1.4" />
        </svg>
      );
  }
}

export function VehicleIcon({ id, className = 'w-6 h-6' }: { id: VehicleId; className?: string }) {
  switch (id) {
    case 'bicycle':
      return (
        <svg viewBox="0 0 32 20" className={className} fill="none" aria-hidden="true">
          <circle cx="7" cy="14" r="4.5" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="25" cy="14" r="4.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M7 14L13 6H21L25 14M13 6L15 14H7" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      );
    case 'motorcycle':
      return (
        <svg viewBox="0 0 32 20" className={className} fill="none" aria-hidden="true">
          <circle cx="7" cy="14" r="4.2" stroke="currentColor" strokeWidth="2" />
          <circle cx="25" cy="14" r="4.2" stroke="currentColor" strokeWidth="2" />
          <path d="M7 12H19L23 7L27 10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'car_small':
      return (
        <svg viewBox="0 0 32 20" className={className} fill="none" aria-hidden="true">
          <path d="M4 13H28V9L23 8L19 4H10L7 8L4 9V13Z" fill="currentColor" />
          <circle cx="9" cy="14" r="3" fill="#0F172A" stroke="#F8FAFC" strokeWidth="1.3" />
          <circle cx="23" cy="14" r="3" fill="#0F172A" stroke="#F8FAFC" strokeWidth="1.3" />
        </svg>
      );
    case 'car_large':
      return (
        <svg viewBox="0 0 32 20" className={className} fill="none" aria-hidden="true">
          <path d="M3 13H29V8L25 7L22 3H5L3 8V13Z" fill="currentColor" />
          <circle cx="9" cy="14.5" r="3" fill="#0F172A" stroke="#F8FAFC" strokeWidth="1.3" />
          <circle cx="23" cy="14.5" r="3" fill="#0F172A" stroke="#F8FAFC" strokeWidth="1.3" />
        </svg>
      );
    case 'truck':
      return (
        <svg viewBox="0 0 34 20" className={className} fill="none" aria-hidden="true">
          <rect x="2" y="3" width="19" height="10" rx="1" fill="currentColor" />
          <path d="M22 6H29L32 10V13H22V6Z" fill="currentColor" />
          <circle cx="7" cy="14.5" r="2.8" fill="#0F172A" stroke="#F8FAFC" strokeWidth="1.2" />
          <circle cx="15" cy="14.5" r="2.8" fill="#0F172A" stroke="#F8FAFC" strokeWidth="1.2" />
          <circle cx="27" cy="14.5" r="2.8" fill="#0F172A" stroke="#F8FAFC" strokeWidth="1.2" />
        </svg>
      );
    case 'truck_heavy':
      return (
        <svg viewBox="0 0 36 20" className={className} fill="none" aria-hidden="true">
          <rect x="1.5" y="2" width="21" height="11" rx="1" fill="currentColor" />
          <path d="M24 5H31L34.5 9.5V13H24V5Z" fill="currentColor" />
          <circle cx="6" cy="15" r="2.6" fill="#0F172A" stroke="#F8FAFC" strokeWidth="1.2" />
          <circle cx="12.5" cy="15" r="2.6" fill="#0F172A" stroke="#F8FAFC" strokeWidth="1.2" />
          <circle cx="20" cy="15" r="2.6" fill="#0F172A" stroke="#F8FAFC" strokeWidth="1.2" />
          <circle cx="29.5" cy="15" r="2.6" fill="#0F172A" stroke="#F8FAFC" strokeWidth="1.2" />
        </svg>
      );
  }
}
