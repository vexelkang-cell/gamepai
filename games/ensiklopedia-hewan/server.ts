import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import type {
  FilterId,
  SpeciesDetail,
  SpeciesQueryResponse,
  SpeciesRecord,
  TaxonRankEntry,
  TaxonomicGroupId,
} from './src/types/species';
import {
  ALL_FILTERS,
  TAXONOMY_FILTERS,
  buildWikiCandidates,
  dedupeSpecies,
  filterSpecies,
  formatConservationStatus,
  inferHabitatsFromName,
  isHabitatFilter,
  isTaxonomyFilter,
  normalizeText,
  resolveTrilingualNames,
  sanitizeImageUrl,
} from './src/utils/catalog';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const USER_AGENT = 'EnsiklopediaHewanDunia/1.0 (https://ensiklopedia-hewan.local)';
const SEED_PATH = path.resolve('src/data/seedCatalog.json');
const CACHE_DIR = path.resolve('data');
const CACHE_PATH = path.resolve(CACHE_DIR, 'species_cache.json');
const DETAILS_CACHE_PATH = path.resolve(CACHE_DIR, 'species_details_cache.json');

const RANK_LABELS: Record<string, string> = {
  phylum: 'Filum',
  class: 'Kelas',
  order: 'Ordo',
  family: 'Famili',
};

const geminiClient = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

interface SeedFile {
  updatedAt: string;
  totalGlobalSpecies: number;
  count: number;
  groupTotals?: Partial<Record<FilterId, number>>;
  species: SpeciesRecord[];
}

interface InatTaxon {
  id: number;
  name: string;
  preferred_common_name?: string;
  english_common_name?: string;
  observations_count?: number;
  ancestor_ids?: number[];
  default_photo?: {
    medium_url?: string;
    square_url?: string;
  };
}

interface InatResponse {
  total_results?: number;
  results?: InatTaxon[];
}

// Map iNaturalist ancestor taxon IDs back to our exact taxonomic categories
const ANCESTOR_TO_GROUP: Array<{ id: number; group: TaxonomicGroupId }> = [
  { id: 40151, group: 'mamalia' },
  { id: 3, group: 'burung' },
  { id: 26036, group: 'reptil' },
  { id: 20978, group: 'amfibi' },
  { id: 47178, group: 'ikan' },
  { id: 196614, group: 'ikan' },
  { id: 47158, group: 'serangga' },
  { id: 47119, group: 'arachnida' },
  { id: 47115, group: 'moluska' },
  { id: 85493, group: 'krustasea' },
];

const TAXON_ID_BY_FILTER = new Map<string, string>();
for (const f of TAXONOMY_FILTERS) {
  if (f.inatTaxonId) TAXON_ID_BY_FILTER.set(f.id, f.inatTaxonId);
}

const VALID_FILTERS = new Set<string>(ALL_FILTERS.map((f) => f.id));

// In-memory persistent catalog store
let speciesStore: SpeciesRecord[] = [];
let speciesByLatin = new Map<string, SpeciesRecord>();
let totalGlobalSpecies = 778194;
let groupTotals: Partial<Record<FilterId, number>> = {};
let updatedAt = new Date().toISOString();
let saveTimer: NodeJS.Timeout | null = null;
let lastLiveFailureAt = 0;

// Track already-queried live keys to avoid hammering upstream APIs on repeat requests
const queriedLiveKeys = new Set<string>();
const inflightLive = new Map<string, Promise<SpeciesRecord[]>>();
const detailsStore = new Map<string, SpeciesDetail>();
const inflightDetails = new Map<string, Promise<SpeciesDetail>>();
let saveDetailsTimer: NodeJS.Timeout | null = null;

function loadDetailsCache(): void {
  if (!fs.existsSync(DETAILS_CACHE_PATH)) return;
  try {
    const raw = JSON.parse(fs.readFileSync(DETAILS_CACHE_PATH, 'utf8')) as Record<string, SpeciesDetail>;
    for (const [k, v] of Object.entries(raw || {})) {
      if (v && v.id && typeof v.description === 'string') {
        detailsStore.set(k, v);
      }
    }
  } catch (err) {
    console.error('Failed to read species_details_cache.json:', err);
  }
}

function scheduleDetailsSave(): void {
  if (saveDetailsTimer) return;
  saveDetailsTimer = setTimeout(() => {
    saveDetailsTimer = null;
    try {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      const obj = Object.fromEntries(detailsStore.entries());
      fs.writeFile(DETAILS_CACHE_PATH, JSON.stringify(obj), (err) => {
        if (err) console.error('Failed saving species_details_cache.json:', err);
      });
    } catch (err) {
      console.error('Failed preparing species_details_cache.json:', err);
    }
  }, 500);
}

interface WikiSummaryResponse {
  type?: string;
  title?: string;
  extract?: string;
  content_urls?: {
    desktop?: { page?: string };
  };
}

async function fetchWikiSummary(lang: 'id' | 'en', title: string): Promise<WikiSummaryResponse | null> {
  try {
    const encoded = encodeURIComponent(title.trim().replace(/\s+/g, '_'));
    const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encoded}`;
    const data = await fetchJsonWithTimeout<WikiSummaryResponse>(url, 4500);
    if (!data || data.type === 'disambiguation') return null;
    const extract = (data.extract || '').trim();
    if (!extract || extract.length < 30) return null;
    return data;
  } catch {
    return null;
  }
}

async function translateWikiExtractToId(englishText: string, nameLatin: string): Promise<string | null> {
  if (!geminiClient || !englishText.trim()) return null;
  try {
    const interaction = await geminiClient.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Terjemahkan ringkasan ensiklopedia hewan berikut ke dalam bahasa Indonesia yang alami, akurat, dan ilmiah. Jangan menambah fakta baru di luar teks sumber. Kembalikan hanya hasil terjemahan tanpa pengantar atau tanda kutip.',
      input: `Spesies: ${nameLatin}\n\nTeks sumber:\n${englishText}`,
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });
    const out = interaction.output_text?.trim();
    return out && out.length > 20 ? out : null;
  } catch {
    return null;
  }
}

async function fetchInatDetailMeta(inatId: number | undefined): Promise<{
  taxonomy: TaxonRankEntry[];
  conservationStatus?: { code?: string; label: string };
  wikiUrl?: string;
}> {
  if (!inatId) return { taxonomy: [] };
  try {
    const data = await fetchJsonWithTimeout<{
      results?: Array<{
        wikipedia_url?: string;
        conservation_status?: { status?: string; status_name?: string };
        ancestors?: Array<{
          rank?: string;
          name?: string;
          preferred_common_name?: string;
        }>;
      }>;
    }>(`https://api.inaturalist.org/v1/taxa/${inatId}?locale=id`, 4500);

    const taxon = data.results?.[0];
    if (!taxon) return { taxonomy: [] };

    const taxonomy: TaxonRankEntry[] = [];
    for (const anc of taxon.ancestors || []) {
      const rank = (anc.rank || '').toLowerCase();
      if (!RANK_LABELS[rank] || !anc.name) continue;
      taxonomy.push({
        rank,
        label: RANK_LABELS[rank],
        name: anc.name,
        commonName:
          anc.preferred_common_name &&
          normalizeText(anc.preferred_common_name) !== normalizeText(anc.name)
            ? anc.preferred_common_name
            : undefined,
      });
    }

    const conservationStatus = formatConservationStatus(
      taxon.conservation_status?.status,
      taxon.conservation_status?.status_name
    );

    return {
      taxonomy,
      conservationStatus,
      wikiUrl: taxon.wikipedia_url || undefined,
    };
  } catch {
    return { taxonomy: [] };
  }
}

async function buildSpeciesDetail(species: SpeciesRecord): Promise<SpeciesDetail> {
  const candidates = buildWikiCandidates(species);

  // Fetch iNaturalist taxonomy/status & Indonesian Wikipedia summary in parallel
  const [inatMeta, idWiki] = await Promise.all([
    fetchInatDetailMeta(species.inatId),
    (async () => {
      for (const title of candidates.idTitles) {
        const res = await fetchWikiSummary('id', title);
        if (res?.extract) return res;
      }
      return null;
    })(),
  ]);

  let description = '';
  let descriptionLang: 'id' | 'en' = 'id';
  let sourceLabel = 'Wikipedia Indonesia';
  let wikipediaUrl = inatMeta.wikiUrl;

  if (idWiki?.extract) {
    description = idWiki.extract;
    descriptionLang = 'id';
    sourceLabel = 'Wikipedia Indonesia';
    wikipediaUrl = idWiki.content_urls?.desktop?.page || wikipediaUrl;
  } else {
    // Try English Wikipedia fallback
    let enWiki: WikiSummaryResponse | null = null;
    for (const title of candidates.enTitles) {
      const res = await fetchWikiSummary('en', title);
      if (res?.extract) {
        enWiki = res;
        break;
      }
    }

    if (enWiki?.extract) {
      wikipediaUrl = enWiki.content_urls?.desktop?.page || wikipediaUrl;
      const translated = await translateWikiExtractToId(enWiki.extract, species.nameLatin);
      if (translated) {
        description = translated;
        descriptionLang = 'id';
        sourceLabel = 'Wikipedia (terjemahan)';
      } else {
        description = enWiki.extract;
        descriptionLang = 'en';
        sourceLabel = 'Wikipedia Inggris';
      }
    }
  }

  const detail: SpeciesDetail = {
    id: species.id,
    nameId: species.nameId,
    nameLatin: species.nameLatin,
    nameEn: species.nameEn,
    description,
    descriptionLang,
    sourceLabel,
    wikipediaUrl,
    conservationStatus: inatMeta.conservationStatus,
    taxonomy: inatMeta.taxonomy,
    updatedAt: new Date().toISOString(),
  };

  if (detail.description || detail.taxonomy.length > 0) {
    detailsStore.set(species.id, detail);
    scheduleDetailsSave();
  }

  return detail;
}

function loadCatalog(): void {
  const combined: SpeciesRecord[] = [];

  if (fs.existsSync(SEED_PATH)) {
    try {
      const seed = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8')) as SeedFile;
      if (typeof seed.totalGlobalSpecies === 'number' && seed.totalGlobalSpecies > 0) {
        totalGlobalSpecies = seed.totalGlobalSpecies;
      }
      if (seed.groupTotals) {
        groupTotals = { ...seed.groupTotals };
      }
      if (seed.updatedAt) updatedAt = seed.updatedAt;
      if (Array.isArray(seed.species)) combined.push(...seed.species);
    } catch (err) {
      console.error('Failed to read seedCatalog.json:', err);
    }
  }

  if (fs.existsSync(CACHE_PATH)) {
    try {
      const cached = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8')) as SeedFile;
      if (Array.isArray(cached.species)) combined.push(...cached.species);
      if (cached.groupTotals) groupTotals = { ...groupTotals, ...cached.groupTotals };
    } catch (err) {
      console.error('Failed to read species_cache.json:', err);
    }
  }

  speciesStore = dedupeSpecies(combined).filter((s) => Boolean(sanitizeImageUrl(s.imageUrl)));
  speciesByLatin = new Map(speciesStore.map((s) => [normalizeText(s.nameLatin), s]));
}

function scheduleCacheSave(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      const payload: SeedFile = {
        updatedAt: new Date().toISOString(),
        totalGlobalSpecies,
        count: speciesStore.length,
        groupTotals,
        species: speciesStore,
      };
      fs.writeFile(CACHE_PATH, JSON.stringify(payload), (err) => {
        if (err) console.error('Failed saving species_cache.json:', err);
      });
    } catch (err) {
      console.error('Failed preparing species_cache.json:', err);
    }
  }, 600);
}

function addSpeciesToStore(incoming: SpeciesRecord[]): number {
  let addedCount = 0;
  for (const item of incoming) {
    const cleanUrl = sanitizeImageUrl(item.imageUrl);
    if (!cleanUrl) continue;
    const key = normalizeText(item.nameLatin);
    if (!key) continue;

    const existing = speciesByLatin.get(key);
    if (existing) {
      let changed = false;
      if (!existing.nameIdVerified && item.nameIdVerified) {
        existing.nameId = item.nameId;
        existing.nameIdVerified = true;
        changed = true;
      }
      if (item.habitats?.length) {
        const merged = [...new Set([...existing.habitats, ...item.habitats])];
        if (merged.length !== existing.habitats.length) {
          existing.habitats = merged;
          changed = true;
        }
      }
      if (changed) addedCount++;
      continue;
    }

    const record: SpeciesRecord = { ...item, imageUrl: cleanUrl };
    speciesByLatin.set(key, record);
    speciesStore.push(record);
    addedCount++;
  }

  if (addedCount > 0) {
    updatedAt = new Date().toISOString();
    scheduleCacheSave();
  }
  return addedCount;
}

function detectTaxonomicGroup(
  ancestorIds: number[] | undefined,
  fallbackFilter: FilterId
): TaxonomicGroupId {
  if (isTaxonomyFilter(fallbackFilter)) return fallbackFilter;
  if (Array.isArray(ancestorIds)) {
    const set = new Set(ancestorIds);
    for (const rule of ANCESTOR_TO_GROUP) {
      if (set.has(rule.id)) return rule.group;
    }
  }
  // Safe default for Animalia items outside the 9 primary classes (e.g. cnidarians, echinoderms)
  return 'moluska';
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 6000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveWikiIndonesianNames(
  candidates: Array<{ nameLatin: string; nameEn: string; nameIdVerified?: boolean }>
): Promise<Map<string, string>> {
  const need = candidates.filter((c) => !c.nameIdVerified && c.nameEn && c.nameEn !== c.nameLatin);
  const result = new Map<string, string>();
  if (need.length === 0) return result;

  const titleToLatins = new Map<string, string[]>();
  for (const c of need) {
    const key = normalizeText(c.nameEn);
    const arr = titleToLatins.get(key) || [];
    arr.push(c.nameLatin);
    titleToLatins.set(key, arr);
  }

  const titles = [...new Set(need.map((c) => c.nameEn))].slice(0, 45);
  try {
    const url =
      'https://en.wikipedia.org/w/api.php?action=query&prop=langlinks&lllang=id&redirects=1&format=json&titles=' +
      encodeURIComponent(titles.join('|'));
    const data = await fetchJsonWithTimeout<{
      query?: {
        redirects?: Array<{ from: string; to: string }>;
        pages?: Record<string, { title: string; langlinks?: Array<{ '*': string }> }>;
      };
    }>(url, 5000);

    const redirects = new Map<string, string>();
    for (const r of data.query?.redirects || []) {
      redirects.set(r.to, r.from);
    }

    for (const page of Object.values(data.query?.pages || {})) {
      const idRaw = page.langlinks?.[0]?.['*'];
      if (!idRaw) continue;
      const cleanId = idRaw.replace(/\s*\([^)]*\)\s*$/, '').trim();
      const origEn = redirects.get(page.title) || page.title;
      const latins =
        titleToLatins.get(normalizeText(origEn)) ||
        titleToLatins.get(normalizeText(page.title)) ||
        [];
      for (const latin of latins) {
        if (cleanId && normalizeText(cleanId) !== normalizeText(latin)) {
          result.set(latin, cleanId);
        }
      }
    }
  } catch {
    // Non-fatal: keep verified English/iNaturalist names
  }
  return result;
}

async function fetchLiveFromINaturalist(
  query: string,
  filterId: FilterId,
  page: number,
  perPage: number
): Promise<{ records: SpeciesRecord[]; totalResults: number | null }> {
  // Brief cooldown after upstream errors/429s so UI remains snappy on low-spec devices
  if (Date.now() - lastLiveFailureAt < 15000) {
    return { records: [], totalResults: null };
  }

  const taxonId = TAXON_ID_BY_FILTER.get(filterId) || '1';
  const params = new URLSearchParams({
    taxon_id: taxonId,
    rank: 'species',
    is_active: 'true',
    locale: 'id',
    per_page: String(Math.min(Math.max(perPage, 10), 50)),
    page: String(Math.min(Math.max(page, 1), 100)),
  });

  if (query.trim()) {
    params.set('q', query.trim());
  } else {
    params.set('order', 'desc');
    params.set('order_by', 'observations_count');
  }

  const url = `https://api.inaturalist.org/v1/taxa?${params.toString()}`;
  try {
    const data = await fetchJsonWithTimeout<InatResponse>(url, 7000);
    const totalResults = typeof data.total_results === 'number' ? data.total_results : null;

    if (totalResults !== null && !query.trim() && (filterId === 'semua' || isTaxonomyFilter(filterId))) {
      groupTotals[filterId] = totalResults;
      if (filterId === 'semua') totalGlobalSpecies = totalResults;
    }

    const mapped: SpeciesRecord[] = [];
    for (const taxon of data.results || []) {
      const img = sanitizeImageUrl(taxon.default_photo?.medium_url || taxon.default_photo?.square_url);
      if (!img) continue;
      // Only include primary 9 classes when browsing 'semua' to keep taxonomic filter exact
      const group = detectTaxonomicGroup(taxon.ancestor_ids, filterId);
      const names = resolveTrilingualNames({
        nameLatin: taxon.name,
        nameIdCandidate: taxon.preferred_common_name,
        nameEnCandidate: taxon.english_common_name,
      });
      mapped.push({
        id: `inat-${taxon.id}`,
        inatId: taxon.id,
        ...names,
        group,
        habitats: inferHabitatsFromName(group, names.nameEn, names.nameLatin),
        imageUrl: img,
        observationsCount: taxon.observations_count || 0,
        source: 'iNaturalist / GBIF',
      });
    }

    // Batch-enrich missing Indonesian names via Wikipedia EN->ID
    const wikiMap = await resolveWikiIndonesianNames(mapped);
    for (const rec of mapped) {
      if (!rec.nameIdVerified) {
        const wikiId = wikiMap.get(rec.nameLatin);
        if (wikiId) {
          rec.nameId = wikiId;
          rec.nameIdVerified = true;
        }
      }
    }

    addSpeciesToStore(mapped);
    return { records: mapped, totalResults };
  } catch {
    lastLiveFailureAt = Date.now();
    return { records: [], totalResults: null };
  }
}

async function fetchLiveDeduped(
  cacheKey: string,
  query: string,
  filterId: FilterId,
  page: number,
  perPage: number
): Promise<SpeciesRecord[]> {
  if (inflightLive.has(cacheKey)) {
    return inflightLive.get(cacheKey)!;
  }
  const promise = (async () => {
    try {
      const { records } = await fetchLiveFromINaturalist(query, filterId, page, perPage);
      if (records.length > 0) queriedLiveKeys.add(cacheKey);
      return records;
    } finally {
      inflightLive.delete(cacheKey);
    }
  })();
  inflightLive.set(cacheKey, promise);
  return promise;
}

async function startServer(): Promise<void> {
  loadCatalog();
  loadDetailsCache();
  console.log(`Loaded ${speciesStore.length} verified species (global index: ${totalGlobalSpecies}, details cached: ${detailsStore.size}).`);

  const app = express();
  app.use(express.json());

  app.get('/api/species/:id/detail', async (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      if (!id) {
        res.status(400).json({ error: 'ID spesies tidak valid.' });
        return;
      }

      const cachedDetail = detailsStore.get(id);
      if (cachedDetail) {
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.json(cachedDetail);
        return;
      }

      const species = speciesStore.find((s) => s.id === id);
      if (!species) {
        res.status(404).json({ error: 'Spesies tidak ditemukan dalam katalog.' });
        return;
      }

      let pending = inflightDetails.get(id);
      if (!pending) {
        pending = buildSpeciesDetail(species).finally(() => {
          inflightDetails.delete(id);
        });
        inflightDetails.set(id, pending);
      }

      const detail = await pending;
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.json(detail);
    } catch (err) {
      console.error('Error in /api/species/:id/detail:', err);
      res.status(500).json({ error: 'Gagal memuat penjelasan spesies.' });
    }
  });

  app.get('/api/catalog/meta', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({
      totalGlobalSpecies,
      cachedCount: speciesStore.length,
      groupTotals,
      updatedAt,
    });
  });

  app.get('/api/species', async (req, res) => {
    try {
      const rawQ = typeof req.query.q === 'string' ? req.query.q.slice(0, 120).trim() : '';
      const rawGroup = typeof req.query.group === 'string' ? req.query.group.trim() : 'semua';
      const filterId: FilterId = VALID_FILTERS.has(rawGroup) ? (rawGroup as FilterId) : 'semua';
      const page = Math.max(1, Math.min(200, Number.parseInt(String(req.query.page || '1'), 10) || 1));
      const limit = Math.max(1, Math.min(60, Number.parseInt(String(req.query.limit || '30'), 10) || 30));
      const allowLive = req.query.live !== '0';

      let localMatches = filterSpecies(speciesStore, rawQ, filterId);
      const start = (page - 1) * limit;
      let source: 'cache' | 'live' | 'hybrid' = 'cache';

      const canFetchLive = allowLive && !isHabitatFilter(filterId);

      if (canFetchLive) {
        const needsSearchLive = rawQ.length >= 2 && page === 1 && localMatches.length < limit;
        const needsBrowseLive = !rawQ && start + limit > localMatches.length;

        if (needsSearchLive) {
          const liveKey = `search:${filterId}:${normalizeText(rawQ)}`;
          if (!queriedLiveKeys.has(liveKey)) {
            const liveRecords = await fetchLiveDeduped(liveKey, rawQ, filterId, 1, 30);
            if (liveRecords.length > 0) {
              localMatches = filterSpecies(speciesStore, rawQ, filterId);
              source = 'hybrid';
            }
          }
        } else if (needsBrowseLive) {
          // Calculate an upstream page offset cleanly beyond our cached count
          const approxPerPage = 40;
          const upstreamPage = Math.max(1, Math.floor(localMatches.length / approxPerPage) + 1);
          const liveKey = `browse:${filterId}:${upstreamPage}`;
          if (!queriedLiveKeys.has(liveKey)) {
            const liveRecords = await fetchLiveDeduped(liveKey, '', filterId, upstreamPage, approxPerPage);
            if (liveRecords.length > 0) {
              localMatches = filterSpecies(speciesStore, rawQ, filterId);
              source = 'live';
            }
          }
        }
      }

      const items = localMatches.slice(start, start + limit);
      const totalAvailable =
        !rawQ && (filterId === 'semua' || isTaxonomyFilter(filterId))
          ? groupTotals[filterId] || localMatches.length
          : localMatches.length;

      const hasMore =
        start + limit < localMatches.length ||
        (!rawQ && canFetchLive && localMatches.length < totalAvailable && Date.now() - lastLiveFailureAt >= 15000);

      const response: SpeciesQueryResponse = {
        items,
        page,
        limit,
        totalMatched: localMatches.length,
        totalAvailable,
        cachedCount: speciesStore.length,
        totalGlobalSpecies,
        hasMore,
        source,
        groupTotals,
      };

      res.setHeader('Cache-Control', 'public, max-age=30');
      res.json(response);
    } catch (err) {
      console.error('Error in /api/species:', err);
      res.status(500).json({ error: 'Gagal memuat data katalog spesies.' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve('dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ENSIKLOPEDIA HEWAN DUNIA server running on http://localhost:${PORT}`);
  });
}

startServer();
