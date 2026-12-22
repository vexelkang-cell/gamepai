import { memo, useState } from 'react';
import { Leaf } from 'lucide-react';
import type { SpeciesRecord } from '../types/species';
import { formatCommonNameTitle, sanitizeImageUrl } from '../utils/catalog';

interface SpeciesCardProps {
  species: SpeciesRecord;
  onSelect: (species: SpeciesRecord) => void;
}

/**
 * Displays strictly 4 elements per requirement:
 * 1. Animal image (4:3, lazy-loaded, graceful placeholder fallback)
 * 2. Indonesian name
 * 3. Latin scientific name (italic)
 * 4. English name
 * Entire card (image or names) is clickable to open the verified explanation.
 */
export const SpeciesCard = memo(function SpeciesCard({
  species,
  onSelect,
}: SpeciesCardProps) {
  const safeSrc = sanitizeImageUrl(species.imageUrl);
  const displayNameId = species.nameIdVerified
    ? formatCommonNameTitle(species.nameId)
    : species.nameId;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);

  const showFallback = !safeSrc || failedSrc === safeSrc;
  const isLoaded = !showFallback && loadedSrc === safeSrc;

  return (
    <article className="h-full">
      <button
        type="button"
        onClick={() => onSelect(species)}
        aria-label={`Lihat penjelasan ${displayNameId} (${species.nameLatin})`}
        className="group flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-xl border border-[#e4e1d8] bg-white text-left transition-all duration-200 hover:border-[#9eb9a6] hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b5e3a]"
      >
        {/* 1. Gambar hewan (rasio 4:3) */}
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#efefea]">
          {showFallback ? (
            <div
              className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#eff3ef] via-[#f4f3ee] to-[#e7ece7] px-4 text-center"
              aria-hidden="true"
            >
              <Leaf className="h-7 w-7 text-[#7a9483]" strokeWidth={1.5} />
              <span className="line-clamp-1 text-[11px] font-medium text-[#5c6e62]">
                Gambar belum tersedia
              </span>
            </div>
          ) : (
            <>
              {!isLoaded && (
                <div
                  className="absolute inset-0 bg-[#efefea]"
                  aria-hidden="true"
                />
              )}
              <img
                src={safeSrc}
                alt={`${displayNameId} (${species.nameLatin})`}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onLoad={() => setLoadedSrc(safeSrc)}
                onError={() => setFailedSrc(safeSrc)}
                className={`h-full w-full object-cover object-[50%_30%] transition-transform duration-300 group-hover:scale-[1.03] ${
                  isLoaded ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </>
          )}
        </div>

        {/* 2, 3, 4. Nama Indonesia, Nama Latin, Nama Inggris */}
        <div className="flex w-full flex-col gap-0.5 px-3 py-3 sm:px-3.5 sm:py-3.5">
          <h2
            className="truncate text-[14px] font-semibold leading-snug text-[#1a1d19] transition-colors group-hover:text-[#14482c] sm:text-[15px]"
            title={displayNameId}
          >
            {displayNameId}
          </h2>
          <p
            className="truncate text-[12.5px] italic leading-snug text-[#1b5e3a] sm:text-[13px]"
            title={species.nameLatin}
          >
            {species.nameLatin}
          </p>
          <p
            className="truncate text-[12px] leading-snug text-[#5e5f58] sm:text-[12.5px]"
            title={species.nameEn}
          >
            {species.nameEn}
          </p>
        </div>
      </button>
    </article>
  );
});
