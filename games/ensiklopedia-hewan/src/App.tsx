import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import seedData from './data/seedCatalog.json';
import { FilterBar } from './components/FilterBar';
import { SpeciesCard } from './components/SpeciesCard';
import { SpeciesDetailModal } from './components/SpeciesDetailModal';
import { SpeciesSkeleton } from './components/SpeciesSkeleton';
import type {
  CatalogMeta,
  FilterId,
  SpeciesDetail,
  SpeciesQueryResponse,
  SpeciesRecord,
} from './types/species';
import {
  ALL_FILTERS,
  dedupeSpecies,
  filterSpecies,
  formatCountId,
  isHabitatFilter,
  isTaxonomyFilter,
} from './utils/catalog';

const PAGE_SIZE = 30;
const STORAGE_KEY_EXTRA = 'ehd_cached_species_v1';
const STORAGE_KEY_MAX = 300;

interface SeedPayload {
  updatedAt: string;
  totalGlobalSpecies: number;
  count: number;
  groupTotals?: Partial<Record<FilterId, number>>;
  species: SpeciesRecord[];
}

const typedSeed = seedData as SeedPayload;

function readCachedExtras(): SpeciesRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_EXTRA);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SpeciesRecord =>
        Boolean(item && typeof item.id === 'string' && typeof item.nameLatin === 'string' && typeof item.imageUrl === 'string')
    );
  } catch {
    return [];
  }
}

function saveCachedExtras(seedIds: Set<string>, allItems: SpeciesRecord[]): void {
  try {
    const extras = allItems.filter((s) => !seedIds.has(s.id)).slice(-STORAGE_KEY_MAX);
    window.localStorage.setItem(STORAGE_KEY_EXTRA, JSON.stringify(extras));
  } catch {
    // Ignore storage quota errors on low-storage devices
  }
}

export default function App() {
  const seedIds = useMemo(() => new Set(typedSeed.species.map((s) => s.id)), []);

  const [catalog, setCatalog] = useState<SpeciesRecord[]>(() =>
    dedupeSpecies([...typedSeed.species, ...readCachedExtras()])
  );
  const [totalGlobalSpecies, setTotalGlobalSpecies] = useState<number>(
    typedSeed.totalGlobalSpecies || 778194
  );
  const [groupTotals, setGroupTotals] = useState<Partial<Record<FilterId, number>>>(
    typedSeed.groupTotals || {}
  );
  const [searchInput, setSearchInput] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<FilterId>('semua');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [isSearchingLive, setIsSearchingLive] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [loadMorePaused, setLoadMorePaused] = useState<boolean>(false);
  const [remoteExhausted, setRemoteExhausted] = useState<Record<string, boolean>>({});
  const [selectedSpecies, setSelectedSpecies] = useState<SpeciesRecord | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<SpeciesDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const moreAbortRef = useRef<AbortController | null>(null);
  const loadMoreLockRef = useRef(false);
  const detailAbortRef = useRef<AbortController | null>(null);
  const remotePageRef = useRef<Record<string, number>>({});
  const detailCacheRef = useRef<Map<string, SpeciesDetail>>(new Map());

  const loadSpeciesDetail = useCallback(async (species: SpeciesRecord) => {
    const cached = detailCacheRef.current.get(species.id);
    if (cached) {
      setSelectedDetail(cached);
      setIsLoadingDetail(false);
      setDetailError(null);
      return;
    }

    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;
    setSelectedDetail(null);
    setIsLoadingDetail(true);
    setDetailError(null);

    try {
      const res = await fetch(`/api/species/${encodeURIComponent(species.id)}/detail`, {
        signal: controller.signal,
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = (await res.json()) as SpeciesDetail;
      detailCacheRef.current.set(species.id, data);
      setSelectedDetail(data);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setDetailError('Tidak dapat memuat penjelasan spesies saat ini. Periksa koneksi Anda.');
      }
    } finally {
      if (detailAbortRef.current === controller) {
        setIsLoadingDetail(false);
      }
    }
  }, []);

  const handleSelectSpecies = useCallback(
    (species: SpeciesRecord) => {
      setSelectedSpecies(species);
      void loadSpeciesDetail(species);
    },
    [loadSpeciesDetail]
  );

  const handleCloseDetail = useCallback(() => {
    detailAbortRef.current?.abort();
    setSelectedSpecies(null);
    setSelectedDetail(null);
    setDetailError(null);
    setIsLoadingDetail(false);
  }, []);

  const handleRetryDetail = useCallback(() => {
    if (selectedSpecies) {
      void loadSpeciesDetail(selectedSpecies);
    }
  }, [loadSpeciesDetail, selectedSpecies]);

  const mergeIntoCatalog = useCallback(
    (incoming: SpeciesRecord[]) => {
      if (incoming.length === 0) return;
      setCatalog((prev) => {
        const merged = dedupeSpecies([...prev, ...incoming]);
        if (merged.length !== prev.length) {
          saveCachedExtras(seedIds, merged);
        }
        return merged;
      });
    },
    [seedIds]
  );

  // Sync live catalog metadata counts quietly on mount
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/catalog/meta', { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<CatalogMeta>) : null))
      .then((meta) => {
        if (!meta) return;
        if (meta.totalGlobalSpecies > 0) setTotalGlobalSpecies(meta.totalGlobalSpecies);
        if (meta.groupTotals) setGroupTotals((prev) => ({ ...prev, ...meta.groupTotals }));
      })
      .catch(() => {
        // Offline or unreachable — keep instant seed counts
      });
    return () => controller.abort();
  }, []);

  // Instant local filtering across Indonesian, Latin, and English names
  const trimmedQuery = searchInput.trim();
  const matchedSpecies = useMemo(
    () => filterSpecies(catalog, trimmedQuery, activeFilter),
    [catalog, trimmedQuery, activeFilter]
  );

  const visibleSpecies = useMemo(
    () => matchedSpecies.slice(0, visibleCount),
    [matchedSpecies, visibleCount]
  );

  const activeFilterLabel = useMemo(
    () => ALL_FILTERS.find((f) => f.id === activeFilter)?.label || 'Semua',
    [activeFilter]
  );

  // Reset pagination whenever search or filter changes
  useEffect(() => {
    moreAbortRef.current?.abort();
    moreAbortRef.current = null;
    loadMoreLockRef.current = false;
    setIsLoadingMore(false);
    setVisibleCount(PAGE_SIZE);
    setLiveError(null);
    setLoadMorePaused(false);
  }, [trimmedQuery, activeFilter]);

  // Debounced live global search when local matches are few
  useEffect(() => {
    if (trimmedQuery.length < 2 || isHabitatFilter(activeFilter)) {
      setIsSearchingLive(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;
      setIsSearchingLive(true);
      setLiveError(null);

      try {
        const params = new URLSearchParams({
          q: trimmedQuery,
          group: activeFilter,
          page: '1',
          limit: '30',
          live: '1',
        });
        const res = await fetch(`/api/species?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = (await res.json()) as SpeciesQueryResponse;
        if (data.items?.length) {
          mergeIntoCatalog(data.items);
        }
        if (data.totalGlobalSpecies > 0) setTotalGlobalSpecies(data.totalGlobalSpecies);
        if (data.groupTotals) setGroupTotals((prev) => ({ ...prev, ...data.groupTotals }));
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setLiveError('Pencarian lanjutan sedang tidak tersedia. Menampilkan katalog tersimpan.');
        }
      } finally {
        if (searchAbortRef.current === controller) {
          setIsSearchingLive(false);
        }
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      searchAbortRef.current?.abort();
    };
  }, [trimmedQuery, activeFilter, mergeIntoCatalog]);

  const canExpandFromServer =
    !trimmedQuery &&
    (activeFilter === 'semua' || isTaxonomyFilter(activeFilter)) &&
    !remoteExhausted[activeFilter] &&
    matchedSpecies.length < (groupTotals[activeFilter] || totalGlobalSpecies);

  const hasMore = visibleCount < matchedSpecies.length || canExpandFromServer;

  const handleLoadMore = useCallback(async () => {
    if (loadMoreLockRef.current || isLoadingMore) return;
    loadMoreLockRef.current = true;
    setLoadMorePaused(false);

    // First expand from local instant cache if available
    if (visibleCount < matchedSpecies.length) {
      setVisibleCount((prev) => prev + PAGE_SIZE);
      // Pre-fetch next batch quietly when getting close to the end of local items
      if (visibleCount + PAGE_SIZE * 2 < matchedSpecies.length || !canExpandFromServer) {
        loadMoreLockRef.current = false;
        return;
      }
    }

    if (!canExpandFromServer) {
      loadMoreLockRef.current = false;
      return;
    }

    moreAbortRef.current?.abort();
    const controller = new AbortController();
    moreAbortRef.current = controller;
    setIsLoadingMore(true);
    setLiveError(null);

    try {
      const nextPage = remotePageRef.current[activeFilter] ?? (Math.floor(matchedSpecies.length / PAGE_SIZE) + 1);
      const params = new URLSearchParams({
        group: activeFilter,
        page: String(nextPage),
        limit: String(PAGE_SIZE),
        live: '1',
      });
      const res = await fetch(`/api/species?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = (await res.json()) as SpeciesQueryResponse;
      remotePageRef.current[activeFilter] = nextPage + 1;
      if (data.items?.length) {
        mergeIntoCatalog(data.items);
        setVisibleCount((prev) => prev + PAGE_SIZE);
      } else {
        setRemoteExhausted((prev) => ({ ...prev, [activeFilter]: true }));
      }
      if (data.totalGlobalSpecies > 0) setTotalGlobalSpecies(data.totalGlobalSpecies);
      if (data.groupTotals) setGroupTotals((prev) => ({ ...prev, ...data.groupTotals }));
      if (!data.hasMore) {
        setRemoteExhausted((prev) => ({ ...prev, [activeFilter]: true }));
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setLiveError('Tidak dapat memuat spesies tambahan saat ini. Tekan “Muat Lebih Banyak” untuk mencoba lagi.');
        setLoadMorePaused(true);
      }
    } finally {
      if (moreAbortRef.current === controller) {
        setIsLoadingMore(false);
        loadMoreLockRef.current = false;
      }
    }
  }, [
    activeFilter,
    canExpandFromServer,
    isLoadingMore,
    matchedSpecies.length,
    mergeIntoCatalog,
    visibleCount,
  ]);

  // Lightweight IntersectionObserver infinite scroll
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || isLoadingMore || loadMorePaused) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void handleLoadMore();
        }
      },
      { rootMargin: '400px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [handleLoadMore, hasMore, isLoadingMore, loadMorePaused]);

  const handleSelectFilter = useCallback((next: FilterId) => {
    setActiveFilter(next);
  }, []);

  const handleReset = useCallback(() => {
    setSearchInput('');
    setActiveFilter('semua');
    setVisibleCount(PAGE_SIZE);
    setLiveError(null);
    setLoadMorePaused(false);
  }, []);

  // Honest count line for header
  const totalForActiveGroup =
    activeFilter === 'semua'
      ? totalGlobalSpecies
      : isTaxonomyFilter(activeFilter)
      ? groupTotals[activeFilter] || matchedSpecies.length
      : matchedSpecies.length;

  return (
    <div className="min-h-screen bg-[#f8f7f2] text-[#1a1d19]">
      <header className="mx-auto w-full max-w-[1440px] px-4 pb-5 pt-8 sm:px-6 sm:pt-12 lg:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <h1
            className="text-[clamp(1.65rem,4vw,2.75rem)] font-semibold tracking-[-0.02em] text-[#14482c]"
            style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
          >
            ENSIKLOPEDIA HEWAN DUNIA
          </h1>
          <p className="mt-2 text-[14.5px] leading-relaxed text-[#4f544d] sm:text-[16px]">
            Mengenal keanekaragaman spesies hewan di seluruh dunia.
          </p>
          <p
            className="mt-3 text-[13px] text-[#5c6359] tabular-nums"
            data-testid="species-total-count"
          >
            {formatCountId(totalGlobalSpecies)} spesies teridentifikasi
            <span className="mx-2 text-[#c5c1b6]" aria-hidden="true">
              ·
            </span>
            {formatCountId(catalog.length)} spesies tersimpan di katalog
          </p>
        </div>

        {/* Kolom Pencarian */}
        <div className="mx-auto mt-6 max-w-xl">
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-3.5 h-[18px] w-[18px] text-[#667066]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <label htmlFor="species-search" className="sr-only">
              Cari nama Indonesia, nama Latin, atau nama Inggris
            </label>
            <input
              id="species-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari nama Indonesia, nama Latin, atau nama Inggris..."
              autoComplete="off"
              className="h-12 w-full rounded-xl border border-[#dad6ca] bg-white pl-11 pr-11 text-[14.5px] text-[#1a1d19] placeholder:text-[#7a7e75] transition-colors duration-150 focus:border-[#1b5e3a] focus:outline-none focus:ring-2 focus:ring-[#1b5e3a]/15"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Hapus pencarian"
                className="absolute right-2 flex h-9 w-9 items-center justify-center rounded-lg text-[#5c6359] transition-colors hover:bg-[#f0eee7] hover:text-[#1a1d19] focus-visible:outline-2 focus-visible:outline-[#1b5e3a]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Filter Kelompok Hewan */}
        <div className="mt-5">
          <FilterBar activeFilter={activeFilter} onSelect={handleSelectFilter} />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] px-4 pb-16 sm:px-6 lg:px-10">
        {/* Garis pemisah tipis + ringkasan hasil */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#e5e2d9] pt-4 text-[13px] text-[#5c6359] tabular-nums">
          <p data-testid="result-summary">
            {trimmedQuery ? (
              <>
                Menampilkan {formatCountId(matchedSpecies.length)} hasil untuk &ldquo;{trimmedQuery}&rdquo;
                {activeFilter !== 'semua' && <> dalam {activeFilterLabel}</>}
              </>
            ) : activeFilter === 'semua' ? (
              <>
                Menampilkan {formatCountId(visibleSpecies.length)} dari {formatCountId(totalGlobalSpecies)} spesies
              </>
            ) : isTaxonomyFilter(activeFilter) ? (
              <>
                {activeFilterLabel}
                <span className="mx-2 text-[#c5c1b6]" aria-hidden="true">
                  ·
                </span>
                {formatCountId(totalForActiveGroup)} spesies teridentifikasi
              </>
            ) : (
              <>
                {activeFilterLabel}
                <span className="mx-2 text-[#c5c1b6]" aria-hidden="true">
                  ·
                </span>
                {formatCountId(matchedSpecies.length)} spesies
              </>
            )}
          </p>
          {isSearchingLive && (
            <span className="inline-flex items-center gap-1.5 text-[#1b5e3a]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Mencari basis data...
            </span>
          )}
        </div>

        {liveError && (
          <div
            role="status"
            className="mb-4 rounded-lg border border-[#dfd9c7] bg-[#f4f1e8] px-4 py-2.5 text-[13px] text-[#4e4a3d]"
          >
            {liveError}
          </div>
        )}

        {/* Grid Kartu Hewan: HP 2 kolom, Tablet 3 kolom, Desktop 4-5 kolom */}
        {visibleSpecies.length > 0 ? (
          <section
            aria-label="Daftar spesies hewan"
            data-testid="species-grid"
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5 xl:grid-cols-5"
          >
            {visibleSpecies.map((species) => (
              <SpeciesCard
                key={species.id}
                species={species}
                onSelect={handleSelectSpecies}
              />
            ))}
            {(isLoadingMore || (isSearchingLive && visibleSpecies.length < 4)) && (
              <SpeciesSkeleton count={5} />
            )}
          </section>
        ) : isSearchingLive ? (
          <section
            aria-label="Memuat hasil pencarian"
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5 xl:grid-cols-5"
          >
            <SpeciesSkeleton count={10} />
          </section>
        ) : (
          <div className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
            <h2
              className="text-[20px] font-semibold text-[#1a1d19]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Spesies tidak ditemukan
            </h2>
            <p className="mt-2 text-[14px] text-[#5c6359]">
              Tidak ada spesies yang cocok dengan pencarian Anda. Coba gunakan nama Indonesia, nama Latin, atau nama Inggris lain.
            </p>
            <button
              type="button"
              onClick={handleReset}
              className="mt-5 min-h-[42px] rounded-lg bg-[#1b5e3a] px-5 py-2.5 text-[13.5px] font-medium text-white transition-colors hover:bg-[#14482c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b5e3a]"
            >
              Atur Ulang Pencarian
            </button>
          </div>
        )}

        {/* Pagination / Infinite Scroll Sentinel */}
        {visibleSpecies.length > 0 && hasMore && (
          <div ref={sentinelRef} className="mt-10 flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => void handleLoadMore()}
              disabled={isLoadingMore}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#1b5e3a] bg-white px-6 py-2.5 text-[14px] font-medium text-[#1b5e3a] transition-colors hover:bg-[#ebf2ed] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b5e3a]"
            >
              {isLoadingMore ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Memuat spesies...
                </>
              ) : (
                'Muat Lebih Banyak'
              )}
            </button>
          </div>
        )}
      </main>

      <footer className="border-t border-[#e5e2d9] bg-[#f4f2ec] py-6">
        <div className="mx-auto max-w-[1440px] px-4 text-center text-[12.5px] text-[#5e615a] sm:px-6 lg:px-10">
          <p>
            ENSIKLOPEDIA HEWAN DUNIA
            <span className="mx-2 text-[#c5c1b6]" aria-hidden="true">
              ·
            </span>
            Referensi taksonomi: GBIF, Catalogue of Life, iNaturalist, dan Wikipedia
          </p>
        </div>
      </footer>

      <SpeciesDetailModal
        species={selectedSpecies}
        detail={selectedDetail}
        isLoading={isLoadingDetail}
        error={detailError}
        onClose={handleCloseDetail}
        onRetry={handleRetryDetail}
      />
    </div>
  );
}
