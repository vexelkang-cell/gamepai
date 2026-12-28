import React, { useState } from 'react';
import { Check, Copy, Globe, Play, Users, X } from 'lucide-react';
import { AVATAR_OPTIONS, formatRupiah } from '../game/boardData';
import type { AvatarId, OnlineRoomSnapshot } from '../game/types';
import { AvatarBadge } from './LogoSvg';

interface Props {
  room: OnlineRoomSnapshot | null;
  clientId: string;
  connected: boolean;
  errorMessage: string | null;
  onCreateRoom: (payload: {
    name: string;
    avatar: AvatarId;
    startingBalance: number;
    timeLimitMinutes: number;
  }) => void;
  onJoinRoom: (payload: { code: string; name: string; avatar: AvatarId }) => void;
  onStartRoom: () => void;
  onClose: () => void;
}

export const OnlineLobbyModal: React.FC<Props> = ({
  room,
  clientId,
  connected,
  errorMessage,
  onCreateRoom,
  onJoinRoom,
  onStartRoom,
  onClose,
}) => {
  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [name, setName] = useState('Pengusaha Nusantara');
  const [avatar, setAvatar] = useState<AvatarId>('garuda');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [startingBalance, setStartingBalance] = useState(15_000_000);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(30);
  const [copied, setCopied] = useState(false);

  const isHost = room?.hostClientId === clientId;

  const copyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors inside restricted iframes
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6 bg-black/45">
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl border border-[#1e3a5f]/35 bg-[#f8f5ef] text-[#1f2421] shadow-2xl overflow-hidden animate-pop-in">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1f2421]/10 bg-[#e7eef4]">
          <div className="flex items-center gap-2.5">
            <Globe className="w-5 h-5 text-[#1e3a5f]" />
            <div>
              <h2 className="font-display font-bold text-lg">Multiplayer Online</h2>
              <p className="text-xs text-[#4b5c6e]">
                {connected ? 'Terhubung ke server room realtime' : 'Menghubungkan ke server...'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup multiplayer online"
            className="p-2 rounded-lg hover:bg-black/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto nusa-scroll p-5 space-y-4">
          {errorMessage && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#b84a32]/10 border border-[#b84a32]/30 text-xs font-semibold text-[#8c321f]">
              {errorMessage}
            </div>
          )}

          {!room ? (
            <>
              <div className="flex gap-1 p-1 bg-[#e9e3d5] rounded-xl">
                <button
                  type="button"
                  onClick={() => setTab('create')}
                  className={`flex-1 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    tab === 'create' ? 'bg-white text-[#1f2421] shadow-sm' : 'text-[#5f665f]'
                  }`}
                >
                  Buat Room Baru
                </button>
                <button
                  type="button"
                  onClick={() => setTab('join')}
                  className={`flex-1 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    tab === 'join' ? 'bg-white text-[#1f2421] shadow-sm' : 'text-[#5f665f]'
                  }`}
                >
                  Gabung Kode Room
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="online-name" className="block text-xs font-bold text-[#5f665f] mb-1">
                    Nama Pemain
                  </label>
                  <input
                    id="online-name"
                    type="text"
                    maxLength={18}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-sm font-semibold border border-[#1f2421]/18 bg-white"
                  />
                </div>

                <div>
                  <label htmlFor="online-avatar" className="block text-xs font-bold text-[#5f665f] mb-1">
                    Pilih Pion Avatar
                  </label>
                  <select
                    id="online-avatar"
                    value={avatar}
                    onChange={(e) => setAvatar(e.target.value as AvatarId)}
                    className="w-full px-3 py-2 rounded-lg text-sm font-semibold border border-[#1f2421]/18 bg-white"
                  >
                    {AVATAR_OPTIONS.map((av) => (
                      <option key={av.id} value={av.id}>
                        {av.label} — {av.desc}
                      </option>
                    ))}
                  </select>
                </div>

                {tab === 'create' ? (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="online-bal" className="block text-xs font-bold text-[#5f665f] mb-1">
                          Saldo Awal
                        </label>
                        <select
                          id="online-bal"
                          value={startingBalance}
                          onChange={(e) => setStartingBalance(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-lg text-sm font-semibold border border-[#1f2421]/18 bg-white"
                        >
                          {[10_000_000, 15_000_000, 20_000_000, 25_000_000].map((v) => (
                            <option key={v} value={v}>
                              {formatRupiah(v)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="online-time" className="block text-xs font-bold text-[#5f665f] mb-1">
                          Durasi
                        </label>
                        <select
                          id="online-time"
                          value={timeLimitMinutes}
                          onChange={(e) => setTimeLimitMinutes(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-lg text-sm font-semibold border border-[#1f2421]/18 bg-white"
                        >
                          <option value={0}>Tanpa Batas</option>
                          <option value={15}>15 Menit</option>
                          <option value={30}>30 Menit</option>
                          <option value={45}>45 Menit</option>
                          <option value={60}>60 Menit</option>
                        </select>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!name.trim() || !connected}
                      onClick={() =>
                        onCreateRoom({
                          name: name.trim(),
                          avatar,
                          startingBalance,
                          timeLimitMinutes,
                        })
                      }
                      className="w-full py-3 rounded-xl font-bold text-sm text-white bg-[#1e3a5f] hover:bg-[#162d4b] disabled:opacity-45 cursor-pointer"
                    >
                      Buat Room Online
                    </button>
                  </>
                ) : (
                  <>
                    <div>
                      <label htmlFor="online-code" className="block text-xs font-bold text-[#5f665f] mb-1">
                        Kode Room (6 Karakter)
                      </label>
                      <input
                        id="online-code"
                        type="text"
                        maxLength={8}
                        placeholder="Contoh: NUSA42"
                        value={roomCodeInput}
                        onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                        className="w-full px-3 py-2.5 rounded-lg font-mono text-base font-bold tracking-widest uppercase border border-[#1f2421]/18 bg-white"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={!roomCodeInput.trim() || !name.trim() || !connected}
                      onClick={() =>
                        onJoinRoom({
                          code: roomCodeInput.trim(),
                          name: name.trim(),
                          avatar,
                        })
                      }
                      className="w-full py-3 rounded-xl font-bold text-sm text-white bg-[#0f766e] hover:bg-[#0b5d57] disabled:opacity-45 cursor-pointer"
                    >
                      Masuk ke Room
                    </button>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-white border border-[#1f2421]/12 text-center space-y-2">
                <p className="text-xs font-semibold text-[#5f665f]">Bagikan kode room ini kepada temanmu</p>
                <div className="flex items-center justify-center gap-2">
                  <span className="font-mono text-3xl font-bold tracking-[0.22em] text-[#1e3a5f]">
                    {room.code}
                  </span>
                  <button
                    type="button"
                    onClick={copyCode}
                    aria-label="Salin kode room"
                    className="p-2 rounded-lg bg-[#e7eef4] hover:bg-[#d7e4ef] text-[#1e3a5f] cursor-pointer"
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-xs text-[#5f665f]">
                  Modal awal {formatRupiah(room.startingBalance)} ·{' '}
                  {room.timeLimitMinutes > 0 ? `${room.timeLimitMinutes} menit` : 'Tanpa batas waktu'}
                </p>
              </div>

              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#5f665f] mb-2">
                  <Users className="w-4 h-4" />
                  Pemain di Room ({room.players.length}/6)
                </div>
                <div className="space-y-2">
                  {room.players.map((p) => (
                    <div
                      key={p.clientId}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#1f2421]/10"
                    >
                      <div className="flex items-center gap-2.5">
                        <AvatarBadge avatar={p.avatar} color={p.color} size={32} />
                        <div>
                          <div className="text-sm font-bold text-[#1f2421]">
                            {p.name} {p.clientId === clientId ? '(Kamu)' : ''}
                          </div>
                          <div className="text-[11px] text-[#5f665f]">
                            {p.isHost ? 'Host Room' : 'Pemain'} ·{' '}
                            {p.connected ? 'Terhubung' : 'Terputus'}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {isHost ? (
                <button
                  type="button"
                  disabled={room.players.length < 2}
                  onClick={onStartRoom}
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm text-white bg-[#0f766e] hover:bg-[#0b5d57] disabled:opacity-45 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {room.players.length < 2 ? 'Menunggu minimal 2 pemain...' : 'Mulai Permainan Online'}
                </button>
              ) : (
                <div className="text-center text-xs font-semibold text-[#5f665f] py-2">
                  Menunggu host memulai permainan...
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
