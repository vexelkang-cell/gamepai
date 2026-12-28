import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, X } from 'lucide-react';
import { formatRupiah, getTile } from '../game/boardData';
import { getActivePlayers, getPlayerOwnedTileIds } from '../game/rules';
import type { GameState, TradeOffer } from '../game/types';
import { AvatarBadge } from './LogoSvg';

interface Props {
  state: GameState;
  initiatorId: string;
  incomingOffer?: TradeOffer | null;
  onPropose: (offer: {
    toPlayerId: string;
    giveCash: number;
    givePropertyIds: number[];
    requestCash: number;
    requestPropertyIds: number[];
  }) => void;
  onAcceptIncoming?: () => void;
  onRejectIncoming?: () => void;
  onCounterIncoming?: (counter: {
    giveCash: number;
    givePropertyIds: number[];
    requestCash: number;
    requestPropertyIds: number[];
  }) => void;
  onClose: () => void;
  errorMessage?: string | null;
}

export const TradeModal: React.FC<Props> = ({
  state,
  initiatorId,
  incomingOffer,
  onPropose,
  onAcceptIncoming,
  onRejectIncoming,
  onCounterIncoming,
  onClose,
  errorMessage,
}) => {
  const partners = useMemo(
    () => getActivePlayers(state).filter((p) => p.id !== initiatorId),
    [state, initiatorId],
  );
  const [partnerId, setPartnerId] = useState<string>(
    incomingOffer?.fromPlayerId ?? partners[0]?.id ?? '',
  );
  const [giveCash, setGiveCash] = useState<number>(incomingOffer?.requestCash ?? 0);
  const [requestCash, setRequestCash] = useState<number>(incomingOffer?.giveCash ?? 0);
  const [giveProps, setGiveProps] = useState<number[]>(incomingOffer?.requestPropertyIds ?? []);
  const [reqProps, setReqProps] = useState<number[]>(incomingOffer?.givePropertyIds ?? []);
  const [counterMode, setCounterMode] = useState(false);

  const me = state.players.find((p) => p.id === initiatorId);
  const partner = state.players.find((p) => p.id === (incomingOffer ? incomingOffer.fromPlayerId : partnerId));
  const myOwned = getPlayerOwnedTileIds(state, initiatorId);
  const partnerOwned = partner ? getPlayerOwnedTileIds(state, partner.id) : [];

  const toggle = (list: number[], id: number, setter: (next: number[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  if (!me) return null;

  const isResponding = Boolean(incomingOffer && !counterMode);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6 bg-black/45">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-[#c9922c]/45 bg-[#f8f5ef] text-[#1f2421] shadow-2xl overflow-hidden animate-pop-in">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1f2421]/10 bg-[#efe7d3]">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="w-5 h-5 text-[#0f766e]" />
            <h2 className="font-display font-bold text-lg">
              {isResponding ? 'Tawaran Perdagangan Masuk' : 'Perdagangan & Negosiasi'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog perdagangan"
            className="p-2 rounded-lg hover:bg-black/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto nusa-scroll p-5 space-y-4">
          {errorMessage && (
            <div className="px-3.5 py-2 rounded-xl bg-[#b84a32]/10 border border-[#b84a32]/30 text-xs font-semibold text-[#8c321f]">
              {errorMessage}
            </div>
          )}

          {incomingOffer?.note && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#d49a20]/15 border border-[#c9922c]/35 text-xs font-semibold text-[#5a3d0a]">
              Catatan: &ldquo;{incomingOffer.note}&rdquo;
            </div>
          )}

          {isResponding && partner ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-xl bg-white border border-[#1f2421]/12 space-y-2">
                  <div className="flex items-center gap-2">
                    <AvatarBadge avatar={partner.avatar} color={partner.color} size={28} />
                    <span className="font-bold text-sm">{partner.name} Menawarkan</span>
                  </div>
                  <div className="font-mono text-base font-bold text-[#0f766e] tabular-nums">
                    {formatRupiah(incomingOffer!.giveCash)}
                  </div>
                  {incomingOffer!.givePropertyIds.length === 0 ? (
                    <p className="text-xs text-[#5f665f]">Tidak ada properti.</p>
                  ) : (
                    <ul className="space-y-1 text-xs font-semibold">
                      {incomingOffer!.givePropertyIds.map((tid) => (
                        <li key={tid} className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: getTile(tid).colorHex ?? '#1e3a5f' }} />
                          {getTile(tid).name}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-white border border-[#1f2421]/12 space-y-2">
                  <div className="flex items-center gap-2">
                    <AvatarBadge avatar={me.avatar} color={me.color} size={28} />
                    <span className="font-bold text-sm">Meminta Dari Kamu</span>
                  </div>
                  <div className="font-mono text-base font-bold text-[#b84a32] tabular-nums">
                    {formatRupiah(incomingOffer!.requestCash)}
                  </div>
                  {incomingOffer!.requestPropertyIds.length === 0 ? (
                    <p className="text-xs text-[#5f665f]">Tidak ada properti.</p>
                  ) : (
                    <ul className="space-y-1 text-xs font-semibold">
                      {incomingOffer!.requestPropertyIds.map((tid) => (
                        <li key={tid} className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: getTile(tid).colorHex ?? '#1e3a5f' }} />
                          {getTile(tid).name}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onRejectIncoming}
                  className="px-4 py-2.5 rounded-xl text-sm font-bold text-[#b84a32] border border-[#b84a32]/35 hover:bg-[#b84a32]/10 cursor-pointer"
                >
                  Tolak
                </button>
                <button
                  type="button"
                  onClick={() => setCounterMode(true)}
                  className="px-4 py-2.5 rounded-xl text-sm font-bold text-[#1f2421] bg-[#efe7d3] hover:bg-[#e5d9bc] cursor-pointer"
                >
                  Tawaran Balasan
                </button>
                <button
                  type="button"
                  onClick={onAcceptIncoming}
                  className="px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-[#0f766e] hover:bg-[#0b5d57] cursor-pointer"
                >
                  Terima Tawaran
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {!incomingOffer && (
                <div>
                  <label htmlFor="trade-partner" className="block text-xs font-bold text-[#5f665f] mb-1">
                    Pilih Partner Perdagangan
                  </label>
                  <select
                    id="trade-partner"
                    value={partnerId}
                    onChange={(e) => {
                      setPartnerId(e.target.value);
                      setReqProps([]);
                    }}
                    className="w-full px-3 py-2 rounded-lg text-sm font-semibold border border-[#1f2421]/18 bg-white"
                  >
                    {partners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.isAI ? `AI ${p.aiDifficulty}` : 'Manusia'}) — {formatRupiah(p.cash)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* My side */}
                <div className="p-3.5 rounded-xl bg-white border border-[#1f2421]/12 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs uppercase tracking-wide text-[#0f766e]">
                      Yang Kamu Berikan
                    </span>
                    <span className="text-[11px] font-mono text-[#5f665f] tabular-nums">
                      Maks {formatRupiah(me.cash)}
                    </span>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={me.cash}
                    step={100_000}
                    value={giveCash}
                    aria-label="Uang yang ditawarkan"
                    onChange={(e) => setGiveCash(Math.max(0, Math.min(me.cash, Number(e.target.value) || 0)))}
                    className="w-full px-2.5 py-1.5 rounded-lg font-mono text-sm font-bold border border-[#1f2421]/15 bg-[#f8f5ef] tabular-nums"
                  />
                  <div className="max-h-40 overflow-y-auto nusa-scroll space-y-1">
                    {myOwned.length === 0 ? (
                      <p className="text-xs text-[#5f665f]">Tidak punya properti.</p>
                    ) : (
                      myOwned.map((tid) => {
                        const tile = getTile(tid);
                        const selected = giveProps.includes(tid);
                        return (
                          <button
                            key={tid}
                            type="button"
                            onClick={() => toggle(giveProps, tid, setGiveProps)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                              selected
                                ? 'bg-[#0f766e]/12 border-[#0f766e] text-[#0b5d57]'
                                : 'bg-[#f8f5ef] border-transparent text-[#1f2421]'
                            }`}
                          >
                            <span className="flex items-center gap-2 truncate">
                              <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: tile.colorHex ?? '#1e3a5f' }} />
                              {tile.name}
                            </span>
                            <span className="font-mono tabular-nums">{formatRupiah(tile.price ?? 0)}</span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Partner side */}
                <div className="p-3.5 rounded-xl bg-white border border-[#1f2421]/12 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs uppercase tracking-wide text-[#b84a32]">
                      Yang Kamu Minta
                    </span>
                    <span className="text-[11px] font-mono text-[#5f665f] tabular-nums">
                      Maks {formatRupiah(partner?.cash ?? 0)}
                    </span>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={partner?.cash ?? 0}
                    step={100_000}
                    value={requestCash}
                    aria-label="Uang yang diminta"
                    onChange={(e) =>
                      setRequestCash(Math.max(0, Math.min(partner?.cash ?? 0, Number(e.target.value) || 0)))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg font-mono text-sm font-bold border border-[#1f2421]/15 bg-[#f8f5ef] tabular-nums"
                  />
                  <div className="max-h-40 overflow-y-auto nusa-scroll space-y-1">
                    {partnerOwned.length === 0 ? (
                      <p className="text-xs text-[#5f665f]">Partner tidak punya properti.</p>
                    ) : (
                      partnerOwned.map((tid) => {
                        const tile = getTile(tid);
                        const selected = reqProps.includes(tid);
                        return (
                          <button
                            key={tid}
                            type="button"
                            onClick={() => toggle(reqProps, tid, setReqProps)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                              selected
                                ? 'bg-[#b84a32]/12 border-[#b84a32] text-[#8c321f]'
                                : 'bg-[#f8f5ef] border-transparent text-[#1f2421]'
                            }`}
                          >
                            <span className="flex items-center gap-2 truncate">
                              <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: tile.colorHex ?? '#1e3a5f' }} />
                              {tile.name}
                            </span>
                            <span className="font-mono tabular-nums">{formatRupiah(tile.price ?? 0)}</span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl text-sm font-semibold border border-[#1f2421]/15 hover:bg-black/5 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (counterMode && onCounterIncoming) {
                      onCounterIncoming({
                        giveCash,
                        givePropertyIds: giveProps,
                        requestCash,
                        requestPropertyIds: reqProps,
                      });
                    } else {
                      onPropose({
                        toPlayerId: partnerId,
                        giveCash,
                        givePropertyIds: giveProps,
                        requestCash,
                        requestPropertyIds: reqProps,
                      });
                    }
                  }}
                  className="px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-[#0f766e] hover:bg-[#0b5d57] cursor-pointer"
                >
                  {counterMode ? 'Kirim Tawaran Balasan' : 'Ajukan Tawaran'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
