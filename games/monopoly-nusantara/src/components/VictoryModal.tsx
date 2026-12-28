import React from 'react';
import { Award, Home, RotateCcw, Trophy } from 'lucide-react';
import { formatRupiah } from '../game/boardData';
import { getRankings } from '../game/rules';
import type { GameState } from '../game/types';
import { AvatarBadge } from './LogoSvg';

interface Props {
  state: GameState;
  onPlayAgain: () => void;
  onMainMenu: () => void;
}

export const VictoryModal: React.FC<Props> = ({ state, onPlayAgain, onMainMenu }) => {
  const rankings = getRankings(state);
  const top3 = rankings.slice(0, 3);
  const winner = rankings[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/55">
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl border-2 border-[#c9922c] bg-[#f8f5ef] text-[#1f2421] shadow-2xl overflow-hidden animate-pop-in">
        <div className="px-6 py-5 text-center bg-[#efe4c5] batik-frame border-b border-[#c9922c]/40">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-[#c9922c] text-white shadow-md mb-2">
            <Trophy className="w-8 h-8" />
          </div>
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#1f2421]">
            Selamat, {winner?.name}!
          </h2>
          <p className="text-xs sm:text-sm text-[#5f5032] font-semibold mt-1">
            {state.winReason === 'time_up'
              ? 'Waktu habis — Juara ditentukan dari total kekayaan bersih tertinggi.'
              : 'Juara terakhir yang bertahan di Monopoli Nusantara 3D!'}
          </p>
        </div>

        <div className="flex-1 overflow-y-auto nusa-scroll p-5 space-y-5">
          {/* Podium */}
          <div className="flex items-end justify-center gap-3 pt-4 pb-1">
            {[top3[1], top3[0], top3[2]].map((entry, slot) => {
              if (!entry) return null;
              const isFirst = slot === 1;
              const isSecond = slot === 0;
              const barH = isFirst ? 'h-24 bg-[#c9922c]' : isSecond ? 'h-16 bg-[#7f8c8d]' : 'h-12 bg-[#a86a3d]';
              return (
                <div key={entry.playerId} className="flex flex-col items-center w-28 sm:w-32">
                  <AvatarBadge avatar={entry.avatar} color={entry.color} size={isFirst ? 44 : 36} />
                  <span className="mt-1.5 text-xs font-bold truncate max-w-full">{entry.name}</span>
                  <span className="text-[11px] font-mono text-[#0f766e] font-semibold tabular-nums">
                    {formatRupiah(entry.netWorth)}
                  </span>
                  <div
                    className={`mt-1.5 w-full rounded-t-xl flex items-center justify-center text-white font-display font-bold text-lg shadow-inner ${barH}`}
                  >
                    #{entry.rank}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Complete stats table */}
          <div className="overflow-x-auto rounded-xl border border-[#1f2421]/12 bg-white">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#efe7d3] text-[#1f2421]">
                <tr>
                  <th className="py-2.5 px-3 font-bold">Peringkat</th>
                  <th className="py-2.5 px-3 font-bold">Pemain</th>
                  <th className="py-2.5 px-3 font-bold text-right">Saldo</th>
                  <th className="py-2.5 px-3 font-bold text-center">Properti</th>
                  <th className="py-2.5 px-3 font-bold text-center">Bangunan</th>
                  <th className="py-2.5 px-3 font-bold text-right">Kekayaan Bersih</th>
                </tr>
              </thead>
              <tbody>
                {rankings.map((r) => (
                  <tr key={r.playerId} className="border-t border-[#1f2421]/8">
                    <td className="py-2.5 px-3 font-mono font-bold">
                      {r.rank === 1 ? (
                        <span className="inline-flex items-center gap-1 text-[#b8821c]">
                          <Award className="w-3.5 h-3.5" /> 1
                        </span>
                      ) : (
                        r.rank
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-semibold flex items-center gap-2">
                      <AvatarBadge avatar={r.avatar} color={r.color} size={22} />
                      <span className={r.bankrupt ? 'line-through text-[#8c8f88]' : ''}>
                        {r.name}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatRupiah(r.cash)}</td>
                    <td className="py-2.5 px-3 text-center tabular-nums">{r.propertyCount}</td>
                    <td className="py-2.5 px-3 text-center tabular-nums">
                      {r.houseCount}R / {r.hotelCount}H
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-[#0f766e] tabular-nums">
                      {r.bankrupt ? 'Bangkrut' : formatRupiah(r.netWorth)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onMainMenu}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-[#1f2421]/15 hover:bg-black/5 cursor-pointer"
            >
              <Home className="w-4 h-4" />
              Menu Utama
            </button>
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-[#0f766e] hover:bg-[#0b5d57] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Main Lagi
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
