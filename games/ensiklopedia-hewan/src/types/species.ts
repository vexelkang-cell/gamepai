export type TaxonomicGroupId =
  | 'mamalia'
  | 'burung'
  | 'reptil'
  | 'amfibi'
  | 'ikan'
  | 'serangga'
  | 'arachnida'
  | 'moluska'
  | 'krustasea';

export type HabitatGroupId =
  | 'laut'
  | 'air_tawar'
  | 'darat'
  | 'kutub'
  | 'gurun'
  | 'hutan';

export type FilterId = 'semua' | TaxonomicGroupId | HabitatGroupId;

export interface SpeciesRecord {
  id: string;
  inatId?: number;
  nameId: string;
  nameIdVerified?: boolean;
  nameLatin: string;
  nameEn: string;
  group: TaxonomicGroupId;
  habitats: HabitatGroupId[];
  imageUrl: string;
  observationsCount?: number;
  source?: string;
}

export interface CatalogMeta {
  totalGlobalSpecies: number;
  cachedCount: number;
  groupTotals: Partial<Record<FilterId, number>>;
  updatedAt: string;
}

export interface SpeciesQueryResponse {
  items: SpeciesRecord[];
  page: number;
  limit: number;
  totalMatched: number;
  totalAvailable: number;
  cachedCount: number;
  totalGlobalSpecies: number;
  hasMore: boolean;
  source: 'cache' | 'live' | 'hybrid';
  groupTotals?: Partial<Record<FilterId, number>>;
}

export interface FilterDefinition {
  id: FilterId;
  label: string;
  kind: 'all' | 'taxonomy' | 'habitat';
  inatTaxonId?: string;
}

export interface TaxonRankEntry {
  rank: string;
  label: string;
  name: string;
  commonName?: string;
}

export interface SpeciesDetail {
  id: string;
  nameId: string;
  nameLatin: string;
  nameEn: string;
  description: string;
  descriptionLang: 'id' | 'en';
  sourceLabel: string;
  wikipediaUrl?: string;
  conservationStatus?: {
    code?: string;
    label: string;
  };
  taxonomy: TaxonRankEntry[];
  updatedAt: string;
}
