import React from 'react';
import { Building2, Home, X } from 'lucide-react';
import { COLOR_GROUP_LABEL, formatRupiah, getTile } from '../game/boardData';
import type { GameState } from '../game/types';

interface Props {
  state: GameState;
  tileId: number;
  onClose: () => void;
}

export const TileInspectorPopover: React.FC<Props> = ({ state, tileId, onClose }) => {
  const tile = getTile(tileId);
  const prop = state.properties[tileId];
  const owner = prop?.ownerId ? state.players.find((p) => p.id === prop.ownerId) : null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/30 pointer-events-auto" onClick={onClose}>
      <div
        className="w-full max-w-xs rounded-2xl border border-[#1f2421]/20 bg-[#fbf8f1] shadow-2xl overflow-hidden animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-4 py-3 flex items-center justify-between text-white"
          style={{ backgroundColor: tile.colorHex ?? '#1e3a5f' }}
        >
          <div className="min-w-0">
            <div className="text-[11px] opacity-90 font-semibold">
              {tile.group ? COLOR_GROUP_LABEL[tile.group] : tile.region ?? 'Petak Khusus'}
            </div>
            <h3 className="font-display font-bold text-lg leading-tight truncate">{tile.name}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup info petak"
            className="p-1 rounded-lg hover:bg-black/20 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2.5 text-xs">
          {tile.price && (
            <div className="flex justify-between font-bold text-sm border-b border-[#1f2421]/10 pb-2">
              <span>Harga Beli</span>
              <span className="font-mono tabular-nums text-[#0f766e]">{formatRupiah(tile.price)}</span>
            </div>
          )}

          {owner && (
            <div className="flex items-center justify-between py-1">
              <span className="text-[#5f665f]">Pemilik</span>
              <span className="font-bold flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: owner.color }} />
                {owner.name} {prop?.mortgaged ? '(Digadaikan)' : ''}
              </span>
            </div>
          )}

          {tile.rents && (
            <div className="space-y-1 pt-1">
              <div className="flex justify-between">
                <span className="text-[#5f665f]">Sewa Dasar</span>
                <span className="font-mono tabular-nums">{formatRupiah(tile.rents[0])}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5f665f] inline-flex items-center gap-1"><Home className="w-3 h-3" /> 1 Rumah</span>
                <span className="font-mono tabular-nums">{formatRupiah(tile.rents[1])}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5f665f] inline-flex items-center gap-1"><Home className="w-3 h-3" /> 2 Rumah</span>
                <span className="font-mono tabular-nums">{formatRupiah(tile.rents[2])}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5f665f] inline-flex items-center gap-1"><Home className="w-3 h-3" /> 3 Rumah</span>
                <span className="font-mono tabular-nums">{formatRupiah(tile.rents[3])}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5f665f] inline-flex items-center gap-1"><Home className="w-3 h-3" /> 4 Rumah</span>
                <span className="font-mono tabular-nums">{formatRupiah(tile.rents[4])}</span>
              </div>
              <div className="flex justify-between font-bold text-[#b84a32]">
                <span className="inline-flex items-center gap-1"><Building2 className="w-3 h-3" /> Hotel</span>
                <span className="font-mono tabular-nums">{formatRupiah(tile.rents[5])}</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-[#1f2421]/10">
                <span className="text-[#5f665f]">Biaya Bangun</span>
                <span className="font-mono tabular-nums font-semibold">{formatRupiah(tile.houseCost ?? 0)}</span>
              </div>
            </div>
          )}

          {tile.description && (
            <p className="text-[#4f554f] leading-relaxed">{tile.description}</p>
          )}
        </div>
      </div>
    </div>
  );
};
