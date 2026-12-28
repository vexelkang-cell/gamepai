import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { AVATAR_OPTIONS, PLAYER_COLORS, formatRupiah } from '../game/boardData';
import type { AIDifficulty, AvatarId, GameSettings, PlayerConfig } from '../game/types';
import { AvatarBadge } from './LogoSvg';

interface Props {
  initialSettings: GameSettings;
  onClose: () => void;
  onStart: (settings: GameSettings) => void;
}

const PRESETS: { label: string; config: { isAI: boolean; diff: AIDifficulty; name: string }[] }[] = [
  {
    label: '1 Manusia + 1 AI',
    config: [
      { isAI: false, diff: 'normal', name: 'Pemain 1' },
      { isAI: true, diff: 'normal', name: 'AI Garuda' },
    ],
  },
  {
    label: '1 Manusia + 3 AI',
    config: [
      { isAI: false, diff: 'normal', name: 'Pemain 1' },
      { isAI: true, diff: 'pemula', name: 'AI Bali' },
      { isAI: true, diff: 'normal', name: 'AI Jawa' },
      { isAI: true, diff: 'agresif', name: 'AI Borneo' },
    ],
  },
  {
    label: '2 Manusia + 2 AI',
    config: [
      { isAI: false, diff: 'normal', name: 'Pemain 1' },
      { isAI: false, diff: 'normal', name: 'Pemain 2' },
      { isAI: true, diff: 'normal', name: 'AI Sulawesi' },
      { isAI: true, diff: 'sulit', name: 'AI Papua' },
    ],
  },
  {
    label: '4 Manusia Lokal',
    config: [
      { isAI: false, diff: 'normal', name: 'Pemain 1' },
      { isAI: false, diff: 'normal', name: 'Pemain 2' },
      { isAI: false, diff: 'normal', name: 'Pemain 3' },
      { isAI: false, diff: 'normal', name: 'Pemain 4' },
    ],
  },
  {
    label: '2 Manusia + 4 AI',
    config: [
      { isAI: false, diff: 'normal', name: 'Pemain 1' },
      { isAI: false, diff: 'normal', name: 'Pemain 2' },
      { isAI: true, diff: 'pemula', name: 'AI Aceh' },
      { isAI: true, diff: 'normal', name: 'AI Minang' },
      { isAI: true, diff: 'sulit', name: 'AI Mataram' },
      { isAI: true, diff: 'agresif', name: 'AI Ternate' },
    ],
  },
];

export const SetupModal: React.FC<Props> = ({ initialSettings, onClose, onStart }) => {
  const [players, setPlayers] = useState<PlayerConfig[]>(initialSettings.players);
  const [startingBalance, setStartingBalance] = useState<number>(initialSettings.startingBalance);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number>(initialSettings.timeLimitMinutes);
  const [passDevicePrivacy, setPassDevicePrivacy] = useState<boolean>(
    initialSettings.passDevicePrivacy,
  );

  const applyPreset = (preset: (typeof PRESETS)[number]) => {
    setPlayers(
      preset.config.map((c, idx) => ({
        id: `p_${idx + 1}`,
        name: c.name,
        isAI: c.isAI,
        aiDifficulty: c.diff,
        color: PLAYER_COLORS[idx % PLAYER_COLORS.length].hex,
        avatar: AVATAR_OPTIONS[idx % AVATAR_OPTIONS.length].id,
      })),
    );
  };

  const addPlayer = () => {
    if (players.length >= 6) return;
    const idx = players.length;
    setPlayers([
      ...players,
      {
        id: `p_${Date.now()}`,
        name: `Pemain ${idx + 1}`,
        isAI: true,
        aiDifficulty: 'normal',
        color: PLAYER_COLORS[idx % PLAYER_COLORS.length].hex,
        avatar: AVATAR_OPTIONS[idx % AVATAR_OPTIONS.length].id,
      },
    ]);
  };

  const removePlayer = (idx: number) => {
    if (players.length <= 2) return;
    setPlayers(players.filter((_, i) => i !== idx));
  };

  const updatePlayer = (idx: number, patch: Partial<PlayerConfig>) => {
    setPlayers(players.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onStart({
      mode: 'local',
      startingBalance,
      timeLimitMinutes,
      passDevicePrivacy,
      players,
    });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6 bg-black/45">
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl border border-[#c9922c]/40 bg-[#f8f5ef] text-[#1f2421] shadow-2xl overflow-hidden animate-pop-in">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1f2421]/10 bg-[#efe7d3]">
          <div>
            <h2 className="font-display font-bold text-xl">Pengaturan Permainan Lokal</h2>
            <p className="text-xs text-[#5f665f]">Pilih 2 hingga 6 pemain, karakter AI, modal awal, dan batas waktu.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan permainan"
            className="p-2 rounded-lg hover:bg-black/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto nusa-scroll p-5 space-y-5">
          {/* Presets */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#5f665f] mb-2">
              Konfigurasi Cepat
            </label>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((pr) => (
                <button
                  key={pr.label}
                  type="button"
                  onClick={() => applyPreset(pr)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-[#1f2421]/15 hover:border-[#0f766e] hover:text-[#0f766e] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {pr.label}
                </button>
              ))}
            </div>
          </div>

          {/* Rules options */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-white border border-[#1f2421]/10">
            <div>
              <label htmlFor="setup-balance" className="block text-xs font-bold text-[#5f665f] mb-1">
                Saldo Awal
              </label>
              <select
                id="setup-balance"
                value={startingBalance}
                onChange={(e) => setStartingBalance(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg text-sm font-semibold border border-[#1f2421]/20 bg-[#f8f5ef]"
              >
                {[10_000_000, 15_000_000, 20_000_000, 25_000_000].map((v) => (
                  <option key={v} value={v}>
                    {formatRupiah(v)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="setup-time" className="block text-xs font-bold text-[#5f665f] mb-1">
                Durasi Permainan
              </label>
              <select
                id="setup-time"
                value={timeLimitMinutes}
                onChange={(e) => setTimeLimitMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg text-sm font-semibold border border-[#1f2421]/20 bg-[#f8f5ef]"
              >
                <option value={0}>Tanpa Batas Waktu</option>
                <option value={15}>15 Menit (Cepat)</option>
                <option value={30}>30 Menit (Standar)</option>
                <option value={45}>45 Menit</option>
                <option value={60}>60 Menit</option>
              </select>
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#1f2421] cursor-pointer py-2">
                <input
                  type="checkbox"
                  checked={passDevicePrivacy}
                  onChange={(e) => setPassDevicePrivacy(e.target.checked)}
                  className="w-4 h-4 accent-[#0f766e]"
                />
                Sembunyikan info saat ganti pemain lokal
              </label>
            </div>
          </div>

          {/* Players list */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5f665f]">
                Daftar Pemain ({players.length}/6)
              </span>
              {players.length < 6 && (
                <button
                  type="button"
                  onClick={addPlayer}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold text-[#0f766e] bg-[#0f766e]/10 hover:bg-[#0f766e]/20 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Pemain
                </button>
              )}
            </div>
            <div className="space-y-2.5">
              {players.map((p, idx) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center gap-2.5 p-3 rounded-xl bg-white border border-[#1f2421]/12"
                >
                  <AvatarBadge avatar={p.avatar} color={p.color} size={36} />
                  <input
                    type="text"
                    value={p.name}
                    maxLength={18}
                    aria-label={`Nama pemain ${idx + 1}`}
                    onChange={(e) => updatePlayer(idx, { name: e.target.value })}
                    className="flex-1 min-w-[120px] px-2.5 py-1.5 rounded-lg text-sm font-semibold border border-[#1f2421]/15 bg-[#f8f5ef]"
                  />

                  <select
                    aria-label={`Tipe pemain ${idx + 1}`}
                    value={p.isAI ? 'ai' : 'human'}
                    onChange={(e) => updatePlayer(idx, { isAI: e.target.value === 'ai' })}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#1f2421]/15 bg-[#f8f5ef]"
                  >
                    <option value="human">Manusia</option>
                    <option value="ai">Komputer (AI)</option>
                  </select>

                  {p.isAI && (
                    <select
                      aria-label={`Tingkat AI pemain ${idx + 1}`}
                      value={p.aiDifficulty}
                      onChange={(e) =>
                        updatePlayer(idx, { aiDifficulty: e.target.value as AIDifficulty })
                      }
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#1f2421]/15 bg-[#f8f5ef]"
                    >
                      <option value="pemula">AI Pemula</option>
                      <option value="normal">AI Normal</option>
                      <option value="sulit">AI Sulit</option>
                      <option value="agresif">AI Agresif</option>
                    </select>
                  )}

                  <select
                    aria-label={`Avatar pemain ${idx + 1}`}
                    value={p.avatar}
                    onChange={(e) => updatePlayer(idx, { avatar: e.target.value as AvatarId })}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#1f2421]/15 bg-[#f8f5ef]"
                  >
                    {AVATAR_OPTIONS.map((av) => (
                      <option key={av.id} value={av.id}>
                        {av.label}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1">
                    {PLAYER_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        aria-label={`Pilih warna ${c.name} untuk pemain ${idx + 1}`}
                        onClick={() => updatePlayer(idx, { color: c.hex })}
                        className={`w-5 h-5 rounded-full cursor-pointer border-2 ${
                          p.color === c.hex ? 'border-[#1f2421] scale-110' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                  </div>

                  {players.length > 2 && (
                    <button
                      type="button"
                      aria-label={`Hapus pemain ${idx + 1}`}
                      onClick={() => removePlayer(idx)}
                      className="p-1.5 rounded-lg text-[#b84a32] hover:bg-[#b84a32]/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#1f2421]/10">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold border border-[#1f2421]/15 hover:bg-black/5 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              data-start="true"
              className="px-6 py-2.5 rounded-xl text-sm font-bold text-[#fff9eb] bg-[#0f766e] hover:bg-[#0b5d57] cursor-pointer shadow-sm"
            >
              Mulai Bermain
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
