#!/usr/bin/env python3
"""
Generate 7 Indonesian female voice WAV files for Kerang Ajaib.

Requirements:
  pip install edge-tts
  Install FFmpeg and make sure the "ffmpeg" command is available in PATH.

Run from any directory:
  python generate_audio.py
"""
import asyncio
import shutil
import subprocess
import tempfile
from pathlib import Path

import edge_tts

AUDIO_DIR = Path(__file__).resolve().parent / "assets" / "audio"
VOICE = "id-ID-GadisNeural"  # Suara perempuan Bahasa Indonesia

PHRASES = [
    ("01_mungkin_suatu_hari.wav", "Mungkin suatu hari."),
    ("02_tidak_juga.wav", "Tidak juga."),
    ("03_tidak_keduanya.wav", "Tidak keduanya."),
    ("04_kurasa_tidak.wav", "Kurasa tidak."),
    ("05_iya.wav", "Iya."),
    ("06_coba_tanya_lagi.wav", "Coba tanya lagi."),
    ("07_tidak_ada.wav", "Tidak ada."),
]


async def generate_one(filename: str, text: str) -> None:
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="kerang_audio_") as temp_dir:
        mp3_path = Path(temp_dir) / "voice.mp3"
        wav_path = AUDIO_DIR / filename

        communicate = edge_tts.Communicate(
            text=text,
            voice=VOICE,
            rate="+0%",
            volume="+0%",
            pitch="+3Hz",
        )
        await communicate.save(str(mp3_path))

        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error",
                "-i", str(mp3_path),
                "-ac", "1",
                "-ar", "44100",
                "-c:a", "pcm_s16le",
                str(wav_path),
            ],
            check=True,
        )
        print(f"OK: {wav_path.name}")


async def main() -> None:
    if shutil.which("ffmpeg") is None:
        raise SystemExit(
            "FFmpeg belum ditemukan. Instal FFmpeg, tambahkan ke PATH, "
            "lalu jalankan ulang skrip ini."
        )

    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    for filename, phrase in PHRASES:
        await generate_one(filename, phrase)

    print("\nSelesai. Ketujuh file WAV tersimpan di:")
    print(AUDIO_DIR)


if __name__ == "__main__":
    asyncio.run(main())
