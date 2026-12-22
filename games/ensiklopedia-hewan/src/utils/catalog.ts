import type {
  FilterDefinition,
  FilterId,
  HabitatGroupId,
  SpeciesRecord,
  TaxonomicGroupId,
} from '../types/species';

export const TAXONOMY_FILTERS: FilterDefinition[] = [
  { id: 'semua', label: 'Semua', kind: 'all', inatTaxonId: '1' },
  { id: 'mamalia', label: 'Mamalia', kind: 'taxonomy', inatTaxonId: '40151' },
  { id: 'burung', label: 'Burung', kind: 'taxonomy', inatTaxonId: '3' },
  { id: 'reptil', label: 'Reptil', kind: 'taxonomy', inatTaxonId: '26036' },
  { id: 'amfibi', label: 'Amfibi', kind: 'taxonomy', inatTaxonId: '20978' },
  { id: 'ikan', label: 'Ikan', kind: 'taxonomy', inatTaxonId: '47178,196614' },
  { id: 'serangga', label: 'Serangga', kind: 'taxonomy', inatTaxonId: '47158' },
  { id: 'arachnida', label: 'Arachnida', kind: 'taxonomy', inatTaxonId: '47119' },
  { id: 'moluska', label: 'Moluska', kind: 'taxonomy', inatTaxonId: '47115' },
  { id: 'krustasea', label: 'Krustasea', kind: 'taxonomy', inatTaxonId: '85493' },
];

export const HABITAT_FILTERS: FilterDefinition[] = [
  { id: 'laut', label: 'Hewan Laut', kind: 'habitat' },
  { id: 'air_tawar', label: 'Hewan Air Tawar', kind: 'habitat' },
  { id: 'darat', label: 'Hewan Darat', kind: 'habitat' },
  { id: 'kutub', label: 'Hewan Kutub', kind: 'habitat' },
  { id: 'gurun', label: 'Hewan Gurun', kind: 'habitat' },
  { id: 'hutan', label: 'Hewan Hutan', kind: 'habitat' },
];

export const ALL_FILTERS: FilterDefinition[] = [...TAXONOMY_FILTERS, ...HABITAT_FILTERS];

export const TAXONOMY_SET = new Set<string>([
  'mamalia',
  'burung',
  'reptil',
  'amfibi',
  'ikan',
  'serangga',
  'arachnida',
  'moluska',
  'krustasea',
]);

export const HABITAT_SET = new Set<string>([
  'laut',
  'air_tawar',
  'darat',
  'kutub',
  'gurun',
  'hutan',
]);

export function isTaxonomyFilter(id: FilterId): id is TaxonomicGroupId {
  return TAXONOMY_SET.has(id);
}

export function isHabitatFilter(id: FilterId): id is HabitatGroupId {
  return HABITAT_SET.has(id);
}

/**
 * Lowercase, trim, and strip diacritics for fast accent-insensitive Indonesian/Latin/English search.
 */
export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Format integers in Indonesian locale dot-separated style (e.g. 778194 -> "778.194").
 */
export function formatCountId(value: number): string {
  const safe = Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
  return safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Upgrade http:// to https:// and reject malformed or non-web image URLs.
 */
export function sanitizeImageUrl(url: string | undefined | null): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://')) {
    return 'https://' + trimmed.slice('http://'.length);
  }
  if (trimmed.startsWith('https://')) {
    return trimmed;
  }
  return '';
}

/**
 * Deduplicate species entries by normalized Latin binomial, preferring records
 * with verified Indonesian names and valid HTTPS image URLs.
 */
export function dedupeSpecies(list: SpeciesRecord[]): SpeciesRecord[] {
  const map = new Map<string, SpeciesRecord>();
  for (const item of list) {
    const key = normalizeText(item.nameLatin || item.id);
    if (!key) continue;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, item);
      continue;
    }
    const existingScore =
      (existing.nameIdVerified ? 4 : 0) +
      (sanitizeImageUrl(existing.imageUrl) ? 2 : 0) +
      (existing.nameEn && existing.nameEn !== existing.nameLatin ? 1 : 0);
    const nextScore =
      (item.nameIdVerified ? 4 : 0) +
      (sanitizeImageUrl(item.imageUrl) ? 2 : 0) +
      (item.nameEn && item.nameEn !== item.nameLatin ? 1 : 0);
    if (nextScore > existingScore) {
      map.set(key, {
        ...existing,
        ...item,
        habitats: [...new Set([...(existing.habitats || []), ...(item.habitats || [])])],
      });
    } else if (item.habitats?.length) {
      existing.habitats = [...new Set([...(existing.habitats || []), ...item.habitats])];
    }
  }
  return [...map.values()];
}

/**
 * Match a species record against a search query across Indonesian, Latin, and English names.
 */
export function matchesQuery(species: SpeciesRecord, query: string): boolean {
  const q = normalizeText(query);
  if (!q) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  const haystack = normalizeText(
    `${species.nameId} ${species.nameLatin} ${species.nameEn}`
  );
  return tokens.every((tok) => haystack.includes(tok));
}

/**
 * Filter species by taxonomic or habitat group and search text.
 * Exact prefix/whole-word matches across any of the three names rank higher.
 */
export function filterSpecies(
  items: SpeciesRecord[],
  query: string,
  filterId: FilterId
): SpeciesRecord[] {
  const q = normalizeText(query);
  const filtered = items.filter((item) => {
    if (filterId !== 'semua') {
      if (isTaxonomyFilter(filterId) && item.group !== filterId) return false;
      if (isHabitatFilter(filterId) && !item.habitats.includes(filterId)) return false;
    }
    return matchesQuery(item, q);
  });

  if (!q) return filtered;

  return filtered
    .map((item, index) => {
      const nId = normalizeText(item.nameId);
      const nLat = normalizeText(item.nameLatin);
      const nEn = normalizeText(item.nameEn);
      let rank = 3;
      if (nId === q || nLat === q || nEn === q) rank = 0;
      else if (nId.startsWith(q) || nLat.startsWith(q) || nEn.startsWith(q)) rank = 1;
      else if (nId.includes(q) || nLat.includes(q) || nEn.includes(q)) rank = 2;
      return { item, rank, index };
    })
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.item);
}

/**
 * Infer clean habitat tags from verified English/Latin species names and taxonomic group.
 */
export function inferHabitatsFromName(
  group: TaxonomicGroupId,
  nameEn: string,
  nameLatin: string
): HabitatGroupId[] {
  const text = `${nameEn} ${nameLatin}`;
  const set = new Set<HabitatGroupId>();

  if (/\b(whale|dolphin|orca|shark|stingray|manta|tuna|salmon|clownfish|tang|octopus|squid|cuttlefish|clam|mussel|abalone|lobster|shrimp|krill|coral|sea turtle|seal|sea lion|walrus|narwhal|beluga|manatee|dugong|sea otter|pelican|albatross|puffin|gull|tern|crab|barnacle|scallop|nudibranch|sea slug|seahorse|mola|lionfish|barracuda|moray|nautilus|conch|oyster|penguin|petrel|cormorant|booby|gannet|frigatebird|auk|porpoise|starfish|urchin|anemone|jellyfish|ray|swordfish|marlin|sailfish|stonefish|pufferfish|coelacanth|limpet|periwinkle|whelk|chiton|hermit crab|fiddler crab|spider crab|king crab)\b/i.test(text)) {
    set.add('laut');
  }
  if (/\b(carp|trout|salmon|bass|bluegill|sunfish|catfish|perch|pike|goldfish|guppy|betta|arowana|arapaima|piranha|cichlid|tilapia|tetra|loach|barbel|minnow|darter|sturgeon|alligator gar|paddlefish|newt|salamander|axolotl|frog|toad|bullfrog|alligator|crocodile|caiman|gharial|slider|cooter|snapping turtle|terrapin|beaver|platypus|capybara|hippo|hippopotamus|river|pond|lake|marsh|swamp|heron|egret|kingfisher|duck|mallard|goose|swan|flamingo|crane|ibis|stork|dragonfly|damselfly|crayfish|prawn|freshwater|mudpuppy|hellbender|snakehead|painted turtle)\b/i.test(text)) {
    set.add('air_tawar');
  }
  if (/\b(polar bear|arctic|antarctic|snow leopard|snowy owl|emperor penguin|adelie penguin|narwhal|beluga|walrus|weddell|leopard seal|ringed seal|harp seal|reindeer|caribou|muskox|ptarmigan|puffin|skua|greenland shark|toothfish|antarctic krill|red king crab|wood frog)\b/i.test(text)) {
    set.add('kutub');
  }
  if (/\b(desert|camel|dromedary|bactrian|fennec|meerkat|addax|oryx|sidewinder|horned viper|thorny devil|gila monster|bearded dragon|uromastyx|roadrunner|ostrich|jerboa|kangaroo rat|scorpion|deathstalker|locust|scarab|dung beetle|sand cat|red kangaroo|spadefoot|triops|coyote|rattlesnake|jackrabbit|chuckwalla|tortoise)\b/i.test(text)) {
    set.add('gurun');
  }
  if (/\b(orangutan|gorilla|chimpanzee|bonobo|gibbon|macaque|monkey|lemur|sloth|jaguar|leopard|tiger|ocelot|tapir|okapi|giant panda|red panda|koala|tarsier|tree frog|poison dart|boa|python|king cobra|green mamba|chameleon|iguana|gecko|toucan|macaw|parrot|cockatoo|bird-of-paradise|hornbill|cassowary|quetzal|harpy|hummingbird|woodpecker|owl|atlas moth|morpho|birdwing|ulysses|mantis|leafcutter|weaver ant|cicada|stag beetle|hercules beetle|firefly|orbweaver|forest|jungle|woodland|rainforest|sun bear|pangolin)\b/i.test(text)) {
    set.add('hutan');
  }

  if (group === 'amfibi') set.add('air_tawar');
  if (group === 'mamalia' || group === 'burung' || group === 'reptil' || group === 'serangga' || group === 'arachnida') {
    if (!/\b(whale|dolphin|orca|narwhal|beluga|dugong|manatee|sea turtle|porpoise)\b/i.test(text)) {
      set.add('darat');
    }
  }
  if ((group === 'ikan' || group === 'moluska' || group === 'krustasea') && set.size === 0) {
    set.add('laut');
  }
  if (set.size === 0) set.add('darat');
  return [...set];
}

const LOWERCASE_WORDS = new Set(['dan', 'di', 'ke', 'dari', 'yang', 'of', 'the', 'and', 'in']);

/**
 * Normalize common names (e.g. Wikipedia sentence-case "Cangak biru besar")
 * into consistent Title Case while preserving hyphenated forms like "Kupu-kupu Raja".
 */
export function formatCommonNameTitle(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((word, idx) => {
      if (!word) return '';
      const lower = word.toLowerCase();
      if (idx > 0 && LOWERCASE_WORDS.has(lower)) return lower;
      if (word.includes('-')) {
        return word
          .split('-')
          .map((part, pIdx) => {
            const pLower = part.toLowerCase();
            // Keep reduplicated Indonesian animal nouns like "Kupu-kupu", "Kura-kura", "Laba-laba" lowercase after hyphen
            if (pIdx > 0 && part.toLowerCase() === word.split('-')[0].toLowerCase()) {
              return pLower;
            }
            // Keep short prepositions or original capitalization for standard compounds
            return pIdx > 0 && pLower.length <= 2
              ? pLower
              : pLower.charAt(0).toUpperCase() + pLower.slice(1);
          })
          .join('-');
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

/**
 * Resolve verified Indonesian, Latin, and English names without inventing translations.
 */
export function resolveTrilingualNames(input: {
  nameLatin: string;
  nameIdCandidate?: string | null;
  nameEnCandidate?: string | null;
}): { nameId: string; nameIdVerified: boolean; nameLatin: string; nameEn: string } {
  const nameLatin = input.nameLatin.trim();
  const cleanEn = (input.nameEnCandidate || '').trim();
  const nameEn = cleanEn || nameLatin;

  const cleanId = (input.nameIdCandidate || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
  const isRealId = Boolean(cleanId && normalizeText(cleanId) !== normalizeText(nameLatin));

  return {
    nameId: isRealId ? formatCommonNameTitle(cleanId) : nameEn,
    nameIdVerified: isRealId,
    nameLatin,
    nameEn,
  };
}

const GROUP_LABEL_MAP: Record<TaxonomicGroupId, string> = {
  mamalia: 'Mamalia',
  burung: 'Burung',
  reptil: 'Reptil',
  amfibi: 'Amfibi',
  ikan: 'Ikan',
  serangga: 'Serangga',
  arachnida: 'Arachnida',
  moluska: 'Moluska',
  krustasea: 'Krustasea',
};

const HABITAT_LABEL_MAP: Record<HabitatGroupId, string> = {
  laut: 'Laut',
  air_tawar: 'Air Tawar',
  darat: 'Darat',
  kutub: 'Kutub',
  gurun: 'Gurun',
  hutan: 'Hutan',
};

const IUCN_STATUS_MAP: Record<string, string> = {
  EX: 'Punah (EX)',
  EW: 'Punah di Alam Liar (EW)',
  CR: 'Kritis (CR)',
  EN: 'Terancam (EN)',
  VU: 'Rentan (VU)',
  NT: 'Hampir Terancam (NT)',
  LC: 'Risiko Rendah (LC)',
  DD: 'Kurang Data (DD)',
  NE: 'Belum Dievaluasi (NE)',
};

export function formatGroupLabel(group: TaxonomicGroupId): string {
  return GROUP_LABEL_MAP[group] || group;
}

export function formatHabitatLabel(habitat: HabitatGroupId): string {
  return HABITAT_LABEL_MAP[habitat] || habitat;
}

export function formatConservationStatus(rawCode?: string | null, rawName?: string | null): { code?: string; label: string } | undefined {
  const code = (rawCode || '').trim().toUpperCase();
  if (code && IUCN_STATUS_MAP[code]) {
    return { code, label: IUCN_STATUS_MAP[code] };
  }
  const name = (rawName || '').trim().toLowerCase();
  if (!name) return undefined;
  if (name.includes('critically endangered')) return { code: 'CR', label: IUCN_STATUS_MAP.CR };
  if (name.includes('endangered')) return { code: 'EN', label: IUCN_STATUS_MAP.EN };
  if (name.includes('vulnerable')) return { code: 'VU', label: IUCN_STATUS_MAP.VU };
  if (name.includes('near threatened')) return { code: 'NT', label: IUCN_STATUS_MAP.NT };
  if (name.includes('least concern')) return { code: 'LC', label: IUCN_STATUS_MAP.LC };
  if (name.includes('extinct in the wild')) return { code: 'EW', label: IUCN_STATUS_MAP.EW };
  if (name.includes('extinct')) return { code: 'EX', label: IUCN_STATUS_MAP.EX };
  return { label: formatCommonNameTitle(rawName || '') };
}

/**
 * Build ordered, deduplicated Wikipedia page title candidates for ID and EN lookup.
 */
export function buildWikiCandidates(species: {
  nameId?: string;
  nameIdVerified?: boolean;
  nameLatin: string;
  nameEn?: string;
}): { idTitles: string[]; enTitles: string[] } {
  const idSet = new Set<string>();
  const enSet = new Set<string>();

  if (species.nameIdVerified && species.nameId) {
    idSet.add(species.nameId.trim());
  }
  if (species.nameLatin) {
    idSet.add(species.nameLatin.trim());
    enSet.add(species.nameLatin.trim());
  }
  if (species.nameEn && species.nameEn.trim() !== species.nameLatin.trim()) {
    enSet.add(species.nameEn.trim());
  }

  return {
    idTitles: [...idSet].filter(Boolean),
    enTitles: [...enSet].filter(Boolean),
  };
}
