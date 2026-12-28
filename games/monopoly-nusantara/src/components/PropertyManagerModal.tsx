import React from 'react';
import { ArrowDownCircle, ArrowUpCircle, Building2, Home, ShieldAlert, X } from 'lucide-react';
import { COLOR_GROUP_LABEL, formatRupiah, getTile } from '../game/boardData';
import {
  canBuildHouse,
  canMortgage,
  canRedeem,
  canSellHouse,
  getMortgageValue,
  getPlayerOwnedTileIds,
  getRedeemCost,
  getSellHouseValue,
  hasFullColorGroup,
} from '../game/rules';
import type { GameState } from '../game/types';

interface Props {
  state: GameState;
  playerId: string;
  onBuild: (tileId: number) => void;
  onSellHouse: (tileId: number) => void;
  onMortgage: (tileId: number) => void;
  onRedeem: (tileId: number) => void;
  onClose: () => void;
}

export const PropertyManagerModal: React.FC<Props> = ({
  state,
  playerId,
  onBuild,
  onSellHouse,
  onMortgage,
  onRedeem,
  onClose,
}) => {
  const player = state.players.find((p) => p.id === playerId);
  const ownedIds = getPlayerOwnedTileIds(state, playerId);

  if (!player) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6 bg-black/45">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-[#c9922c]/45 bg-[#f8f5ef] text-[#1f2421] shadow-2xl overflow-hidden animate-pop-in">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1f2421]/10 bg-[#efe7d3]">
          <div>
            <h2 className="font-display font-bold text-xl">Kelola Properti — {player.name}</h2>
            <p className="text-xs text-[#5f665f]">
              Saldo tersedia: <span className="font-mono font-bold text-[#0f766e] tabular-nums">{formatRupiah(player.cash)}</span> · {ownedIds.length} aset dimiliki
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup kelola properti"
            className="p-2 rounded-lg hover:bg-black/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto nusa-scroll p-4 sm:p-5 space-y-2.5">
          {ownedIds.length === 0 ? (
            <div className="text-center py-10 text-sm text-[#5f665f]">
              Belum ada properti yang dimiliki. Beli kota atau fasilitas saat mendarat di atasnya.
            </div>
          ) : (
            ownedIds.map((tid) => {
              const tile = getTile(tid);
              const prop = state.properties[tid];
              const isMono = tile.group ? hasFullColorGroup(state, playerId, tile.group) : false;
              const buildCheck = canBuildHouse(state, playerId, tid);
              const sellable = canSellHouse(state, playerId, tid);
              const mortgageable = canMortgage(state, playerId, tid);
              const redeemable = canRedeem(state, playerId, tid);

              return (
                <div
                  key={tid}
                  className={`p-3.5 rounded-xl bg-white border ${
                    prop.mortgaged ? 'border-[#8b8d8a]/50 opacity-85' : 'border-[#1f2421]/12'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-3.5 h-10 rounded-md shrink-0 border border-black/15"
                        style={{ backgroundColor: tile.colorHex ?? '#1e3a5f' }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-sm truncate flex items-center gap-2">
                          {tile.name}
                          {prop.mortgaged && (
                            <span className="text-[11px] font-semibold text-[#b84a32]">Digadaikan</span>
                          )}
                          {isMono && !prop.mortgaged && (
                            <span className="text-[11px] font-semibold text-[#0f766e]">Grup Lengkap</span>
                          )}
                        </div>
                        <div className="text-xs text-[#5f665f] flex flex-wrap items-center gap-x-2">
                          <span>{tile.group ? COLOR_GROUP_LABEL[tile.group] : tile.type === 'transit' ? 'Transportasi' : 'Utilitas'}</span>
                          <span>·</span>
                          <span className="tabular-nums">Harga {formatRupiah(tile.price ?? 0)}</span>
                          {tile.type === 'city' && (
                            <>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1">
                                {prop.houses >= 5 ? (
                                  <>
                                    <Building2 className="w-3.5 h-3.5 text-[#b84a32]" />
                                    Hotel
                                  </>
                                ) : (
                                  <>
                                    <Home className="w-3.5 h-3.5 text-[#0f766e]" />
                                    {prop.houses}/4 Rumah
                                  </>
                                )}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {tile.type === 'city' && !prop.mortgaged && (
                        <>
                          <button
                            type="button"
                            disabled={!buildCheck.ok}
                            title={buildCheck.reason}
                            onClick={() => onBuild(tid)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-white bg-[#0f766e] hover:bg-[#0b5d57] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                          >
                            <ArrowUpCircle className="w-3.5 h-3.5" />
                            {prop.houses === 4 ? 'Hotel' : 'Bangun'} ({formatRupiah(tile.houseCost ?? 0)})
                          </button>

                          {prop.houses > 0 && (
                            <button
                              type="button"
                              disabled={!sellable}
                              onClick={() => onSellHouse(tid)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#1f2421]/18 bg-[#f8f5ef] hover:bg-[#ede6d6] disabled:opacity-35 cursor-pointer whitespace-nowrap"
                            >
                              <ArrowDownCircle className="w-3.5 h-3.5" />
                              Jual (+{formatRupiah(getSellHouseValue(tid))})
                            </button>
                          )}
                        </>
                      )}

                      {!prop.mortgaged ? (
                        <button
                          type="button"
                          disabled={!mortgageable}
                          onClick={() => onMortgage(tid)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#b84a32] border border-[#b84a32]/35 hover:bg-[#b84a32]/10 disabled:opacity-35 cursor-pointer whitespace-nowrap"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Gadai (+{formatRupiah(getMortgageValue(tid))})
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!redeemable}
                          onClick={() => onRedeem(tid)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-white bg-[#1e3a5f] hover:bg-[#152b48] disabled:opacity-35 cursor-pointer whitespace-nowrap"
                        >
                          Tebus (-{formatRupiah(getRedeemCost(tid))})
                        </button>
                      )}
                    </div>
                  </div>
                  {tile.type === 'city' && !buildCheck.ok && buildCheck.reason && !prop.mortgaged && prop.houses < 5 && (
                    <p className="mt-1.5 text-[11px] text-[#7a7c74]">{buildCheck.reason}</p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
