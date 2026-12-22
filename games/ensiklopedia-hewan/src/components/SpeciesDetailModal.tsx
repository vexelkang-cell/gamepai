import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Leaf, Loader2, X } from 'lucide-react';
import type { SpeciesDetail, SpeciesRecord } from '../types/species';
import {
  formatCommonNameTitle,
  formatGroupLabel,
  formatHabitatLabel,
  sanitizeImageUrl,
} from '../utils/catalog';

interface SpeciesDetailModalProps {
  species: SpeciesRecord | null;
  detail: SpeciesDetail | null;
  isLoading: boolean;
  error: string | null;
  onClose: () => void;
  onRetry: () => void;
}

export function SpeciesDetailModal({
  species,
  detail,
  isLoading,
  error,
  onClose,
  onRetry,
}: SpeciesDetailModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [species?.id]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (species) {
      if (!dialog.open) {
        dialog.showModal();
      }
      document.body.style.overflow = 'hidden';
    } else {
      if (dialog.open) {
        dialog.close();
      }
      document.body.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
    };
  }, [species]);

  if (!species) return null;

  const displayNameId = species.nameIdVerified
    ? formatCommonNameTitle(species.nameId)
    : species.nameId;
  const safeImg = sanitizeImageUrl(species.imageUrl);
  const habitatText = species.habitats.map(formatHabitatLabel).join(', ');

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="detail-species-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // Close when clicking the backdrop outside the inner sheet
        if (e.target === dialogRef.current) {
          onClose();
        }
      }}
      className="m-auto w-[calc(100%-1.5rem)] max-w-2xl overflow-hidden rounded-2xl border border-[#e4e1d8] bg-[#f8f7f2] p-0 text-[#1a1d19] shadow-2xl backdrop:bg-[#1a1d19]/50 backdrop:backdrop-blur-[2px] md:max-w-4xl"
    >
      <div className="relative flex max-h-[88vh] flex-col overflow-y-auto md:grid md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.15fr)] md:overflow-hidden">
        {/* Tombol tutup */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup penjelasan"
          className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#1a1d19] shadow-sm transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b5e3a] md:bg-[#f0eee7] md:shadow-none md:hover:bg-[#e5e2d8]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* Foto spesies 4:3 di HP maupun desktop agar kepala/tubuh hewan tidak terpotong */}
        <div className="shrink-0 bg-[#f2f0e8] md:flex md:items-center md:justify-center md:p-6">
          <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#eae8e0] md:rounded-xl">
            {imgFailed || !safeImg ? (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#eff3ef] via-[#f4f3ee] to-[#e7ece7]">
                <Leaf className="h-10 w-10 text-[#7a9483]" strokeWidth={1.5} aria-hidden="true" />
                <span className="text-[13px] font-medium text-[#5c6e62]">
                  Gambar belum tersedia
                </span>
              </div>
            ) : (
              <img
                src={safeImg}
                alt={`${displayNameId} (${species.nameLatin})`}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover object-[50%_30%]"
              />
            )}
          </div>
        </div>

        {/* Konten penjelasan */}
        <div className="flex flex-col gap-4 px-5 pb-6 pt-5 sm:px-7 sm:pb-7 sm:pt-6 md:max-h-[88vh] md:overflow-y-auto md:pr-14">
          {/* Judul tiga nama */}
          <div className="border-b border-[#e4e1d8] pb-4">
            <h2
              id="detail-species-title"
              className="text-[1.5rem] font-semibold leading-tight text-[#14482c] sm:text-[1.75rem]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {displayNameId}
            </h2>
            <p className="mt-1 text-[15px] italic text-[#1b5e3a]">
              {species.nameLatin}
            </p>
            <p className="mt-0.5 text-[14px] text-[#595b54]">
              {species.nameEn}
            </p>
          </div>

          {/* Penjelasan ilmiah */}
          <section aria-label="Penjelasan spesies">
            <h3 className="text-[13.5px] font-semibold text-[#1b5e3a]">
              Penjelasan
            </h3>

            {isLoading ? (
              <div className="mt-3 flex items-center gap-2.5 text-[14px] text-[#595b54]">
                <Loader2 className="h-4 w-4 animate-spin text-[#1b5e3a]" aria-hidden="true" />
                Memuat penjelasan dari sumber ilmiah...
              </div>
            ) : error ? (
              <div className="mt-3 flex flex-col items-start gap-2.5">
                <p className="text-[14px] leading-relaxed text-[#5a5343]">
                  {error}
                </p>
                <button
                  type="button"
                  onClick={onRetry}
                  className="min-h-[38px] rounded-lg border border-[#1b5e3a] bg-white px-4 py-1.5 text-[13px] font-medium text-[#1b5e3a] transition-colors hover:bg-[#ebf2ed] focus-visible:outline-2 focus-visible:outline-[#1b5e3a]"
                >
                  Coba Lagi
                </button>
              </div>
            ) : detail?.description ? (
              <div className="mt-2.5 space-y-2.5">
                <p className="text-[15px] leading-[1.7] text-[#262a25]">
                  {detail.description}
                </p>
                {detail.descriptionLang === 'en' && (
                  <p className="text-[12px] text-[#6a6e66]">
                    Penjelasan berbahasa Inggris dari sumber referensi karena artikel bahasa Indonesia belum tersedia.
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-2.5 text-[14.5px] leading-relaxed text-[#595b54]">
                Penjelasan lengkap untuk spesies ini belum tersedia pada sumber referensi saat ini.
              </p>
            )}
          </section>

          {/* Ringkasan Klasifikasi Ilmiah */}
          <section aria-label="Klasifikasi ilmiah" className="border-t border-[#e4e1d8] pt-4">
            <h3 className="text-[13.5px] font-semibold text-[#1b5e3a]">
              Klasifikasi
            </h3>
            <dl className="mt-2.5 grid grid-cols-2 gap-x-6 gap-y-2.5 text-[13.5px] sm:grid-cols-3">
              <div>
                <dt className="text-[12px] text-[#6c7068]">Kelompok</dt>
                <dd className="font-medium text-[#1a1d19]">
                  {formatGroupLabel(species.group)}
                </dd>
              </div>
              {habitatText && (
                <div>
                  <dt className="text-[12px] text-[#6c7068]">Habitat</dt>
                  <dd className="font-medium text-[#1a1d19]">
                    {habitatText}
                  </dd>
                </div>
              )}
              {detail?.conservationStatus && (
                <div>
                  <dt className="text-[12px] text-[#6c7068]">Status Konservasi</dt>
                  <dd className="font-medium text-[#1a1d19]">
                    {detail.conservationStatus.label}
                  </dd>
                </div>
              )}
              {detail?.taxonomy?.map((entry) => (
                <div key={entry.rank}>
                  <dt className="text-[12px] text-[#6c7068]">{entry.label}</dt>
                  <dd className="font-medium text-[#1a1d19]">
                    {entry.commonName ? (
                      <>
                        {formatCommonNameTitle(entry.commonName)}{' '}
                        <span className="text-[12.5px] font-normal italic text-[#5c6359]">
                          ({entry.name})
                        </span>
                      </>
                    ) : (
                      <span className="italic">{entry.name}</span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Footer aksi */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e4e1d8] pt-4">
            <div className="text-[12.5px] text-[#646860]">
              {detail?.wikipediaUrl ? (
                <a
                  href={detail.wikipediaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-[#1b5e3a] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[#1b5e3a]"
                >
                  Baca di {detail.sourceLabel}
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              ) : (
                <span>Sumber: {species.source || 'iNaturalist / GBIF'}</span>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-lg bg-[#1b5e3a] px-5 py-2 text-[13.5px] font-medium text-white transition-colors hover:bg-[#14482c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b5e3a]"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
