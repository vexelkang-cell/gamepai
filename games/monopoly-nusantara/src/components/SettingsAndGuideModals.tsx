import React from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import type { AudioSettings } from '../game/types';

export const SettingsModal: React.FC<{
  audio: AudioSettings;
  onChangeAudio: (next: AudioSettings) => void;
  onClose: () => void;
}> = ({ audio, onChangeAudio, onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45">
      <div className="w-full max-w-md rounded-2xl border border-[#c9922c]/45 bg-[#f8f5ef] text-[#1f2421] shadow-2xl overflow-hidden animate-pop-in">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1f2421]/10 bg-[#efe7d3]">
          <h2 className="font-display font-bold text-lg">Pengaturan Audio & Tampilan</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan"
            className="p-1.5 rounded-lg hover:bg-black/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-sm">
              {audio.muted ? <VolumeX className="w-5 h-5 text-[#b84a32]" /> : <Volume2 className="w-5 h-5 text-[#0f766e]" />}
              <span>Suara Permainan</span>
            </div>
            <button
              type="button"
              onClick={() => onChangeAudio({ ...audio, muted: !audio.muted })}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                audio.muted
                  ? 'bg-[#b84a32] text-white'
                  : 'bg-[#0f766e] text-white'
              }`}
            >
              {audio.muted ? 'Senyap' : 'Aktif'}
            </button>
          </div>

          <div>
            <div className="flex justify-between text-xs font-bold text-[#5f665f] mb-1.5">
              <span>Volume Musik Latar Nusantara</span>
              <span className="font-mono tabular-nums">{Math.round(audio.musicVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={audio.musicVolume}
              aria-label="Volume musik latar"
              onChange={(e) => onChangeAudio({ ...audio, musicVolume: Number(e.target.value) })}
              className="w-full accent-[#0f766e]"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-bold text-[#5f665f] mb-1.5">
              <span>Volume Efek Suara</span>
              <span className="font-mono tabular-nums">{Math.round(audio.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={audio.sfxVolume}
              aria-label="Volume efek suara"
              onChange={(e) => onChangeAudio({ ...audio, sfxVolume: Number(e.target.value) })}
              className="w-full accent-[#c9922c]"
            />
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl font-bold text-sm text-white bg-[#1f2421] hover:bg-black cursor-pointer"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};

export const GuideModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45">
      <div className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-2xl border border-[#c9922c]/45 bg-[#f8f5ef] text-[#1f2421] shadow-2xl overflow-hidden animate-pop-in">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1f2421]/10 bg-[#efe7d3]">
          <h2 className="font-display font-bold text-lg">Panduan Bermain Monopoli Nusantara 3D</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan"
            className="p-1.5 rounded-lg hover:bg-black/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto nusa-scroll p-5 space-y-4 text-sm text-[#323732] leading-relaxed">
          <section>
            <h3 className="font-bold text-[#0f766e] mb-1">1. Tujuan Permainan</h3>
            <p>
              Bangun kerajaan properti di seluruh Indonesia menggunakan Rupiah. Kumpulkan kelompok warna lengkap, dirikan Rumah Joglo dan Hotel, dan jadilah pengusaha terakhir atau pemilik kekayaan bersih tertinggi saat waktu habis.
            </p>
          </section>
          <section>
            <h3 className="font-bold text-[#0f766e] mb-1">2. Dadu & Pergerakan</h3>
            <p>
              Tekan <strong>KOCOK DADU</strong> pada giliranmu. Setiap kali melewati <strong>MULAI</strong>, kamu menerima Rp2.000.000. Angka kembar memberi giliran tambahan, namun 3 kali kembar berturut-turut akan membawamu ke <strong>PENJARA</strong>.
            </p>
          </section>
          <section>
            <h3 className="font-bold text-[#0f766e] mb-1">3. Properti, Rumah Joglo & Gadai</h3>
            <p>
              Beli kota, stasiun, pelabuhan, bandara, PLN, dan PDAM yang belum dimiliki. Jika satu kelompok warna lengkap, tarif sewa berlipat ganda dan kamu dapat membangun hingga 4 Rumah Joglo lalu 1 Hotel secara merata. Properti kosong dapat digadaikan (+50% harga) dan ditebus kembali (+10% bunga).
            </p>
          </section>
          <section>
            <h3 className="font-bold text-[#0f766e] mb-1">4. Perdagangan & Kartu</h3>
            <p>
              Gunakan fitur <strong>Tukar (Trade)</strong> kapan saja untuk menawarkan kombinasi uang dan properti kepada pemain lain atau AI. Mendarat di <strong>Kesempatan</strong> atau <strong>Dana Umum</strong> untuk membuka salah satu dari 40 kartu bertema Indonesia.
            </p>
          </section>
          <section>
            <h3 className="font-bold text-[#0f766e] mb-1">5. Kontrol Kamera 3D</h3>
            <p>
              Seret layar untuk memutar sudut pandang papan, gulir atau cubit layar untuk zoom, dan ketuk petak mana pun di papan untuk melihat rincian harga serta tarif sewanya.
            </p>
          </section>
        </div>

        <div className="p-4 border-t border-[#1f2421]/10 bg-white">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl font-bold text-sm text-white bg-[#0f766e] hover:bg-[#0b5d57] cursor-pointer"
          >
            Mengerti, Ayo Main!
          </button>
        </div>
      </div>
    </div>
  );
};
