import React from 'react';
import { Banknote, Coins, X } from 'lucide-react';
import { formatRupiah } from '../game/boardData';
import type { IncomingPaymentNotice } from '../game/types';
import { AvatarBadge } from './LogoSvg';

interface Props {
  notices: IncomingPaymentNotice[];
  localClientId?: string;
  onDismiss: () => void;
}

export const MoneyInPopup: React.FC<Props> = ({ notices, localClientId, onDismiss }) => {
  if (notices.length === 0) return null;

  const isSingle = notices.length === 1;
  const primary = notices[0];
  const isForMe = Boolean(localClientId && notices.some((n) => n.toPlayerId === localClientId));
  const popupKey = notices.map((n) => n.id).join('|');

  return (
    <div
      key={popupKey}
      role="status"
      aria-live="polite"
      className="fixed top-14 sm:top-16 left-1/2 -translate-x-1/2 z-40 w-[calc(100vw-24px)] max-w-sm pointer-events-auto"
    >
      <div
        className="relative rounded-2xl border-2 border-[#c9922c] shadow-2xl overflow-hidden animate-money-popup"
        style={{ backgroundColor: 'rgba(248, 245, 239, 0.98)' }}
      >
        {/* Top Nusantara gold/emerald header strip */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 bg-[#0f766e] text-white batik-frame">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#c9922c] text-white shrink-0 shadow-sm">
              <Coins className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-extrabold tracking-wider uppercase truncate">
              {isForMe ? 'Uang Masuk ke Saldomu!' : 'Uang Masuk!'}
            </span>
          </div>
          <button
            type="button"
            aria-label="Tutup notifikasi uang masuk"
            onClick={onDismiss}
            className="p-1 rounded-lg hover:bg-white/20 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Body */}
        {isSingle ? (
          <div className="p-3.5 flex items-center gap-3">
            <div className="shrink-0">
              <AvatarBadge
                avatar={primary.toPlayerAvatar}
                color={primary.toPlayerColor}
                size={46}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[#1f2421] truncate">
                {primary.toPlayerName}
              </div>
              <div className="font-mono font-extrabold text-xl sm:text-2xl text-[#0f766e] tabular-nums leading-tight">
                +{formatRupiah(primary.amount)}
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[#5f665f] truncate">
                <Banknote className="w-3.5 h-3.5 text-[#c9922c] shrink-0" />
                <span className="truncate">
                  Dari <strong className="text-[#1f2421]">{primary.fromPlayerName}</strong> · {primary.reason}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-3 space-y-2">
            <div className="text-[11px] text-[#5f665f]">
              Dari <strong className="text-[#1f2421]">{primary.fromPlayerName}</strong> · {primary.reason}
            </div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto nusa-scroll">
              {notices.map((n) => (
                <div
                  key={n.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white border border-[#1f2421]/10"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <AvatarBadge avatar={n.toPlayerAvatar} color={n.toPlayerColor} size={26} />
                    <span className="text-xs font-bold text-[#1f2421] truncate">{n.toPlayerName}</span>
                  </div>
                  <span className="font-mono font-extrabold text-xs text-[#0f766e] tabular-nums whitespace-nowrap">
                    +{formatRupiah(n.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Auto-dismiss progress bar */}
        <div className="h-1 w-full bg-[#e6decb] overflow-hidden">
          <div className="h-full w-full bg-[#c9922c] animate-shrink-bar" />
        </div>
      </div>
    </div>
  );
};
