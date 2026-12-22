import seedData from "../../../games/ensiklopedia-hewan/src/data/seedCatalog.json";

type Group = "mamalia" | "burung" | "reptil" | "amfibi" | "ikan" | "serangga" | "arachnida" | "moluska" | "krustasea";
type Filter = "semua" | Group | "laut" | "air_tawar" | "darat" | "kutub" | "gurun" | "hutan";
const TAXON_IDS: Record<string, string> = {
  semua: "1", mamalia: "40151", burung: "3", reptil: "26036",
  amfibi: "20978", ikan: "47178,196614", serangga: "47158",
  arachnida: "47119", moluska: "47115", krustasea: "85493",
};
const GROUP_IDS: Array<[number, Group]> = [
  [40151, "mamalia"], [3, "burung"], [26036, "reptil"], [20978, "amfibi"],
  [47178, "ikan"], [196614, "ikan"], [47158, "serangga"], [47119, "arachnida"],
  [47115, "moluska"], [85493, "krustasea"],
];
const HABITATS = ["laut", "air_tawar", "darat", "kutub", "gurun", "hutan"] as const;
const seed = seedData as { totalGlobalSpecies?: number; groupTotals?: Record<string, number>; species: Array<{id:string;nameId:string;nameLatin:string;nameEn:string;group:Group;habitats:string[];imageUrl:string;nameIdVerified?:boolean}> };

export async function onRequest({ request }: { request: Request }) {
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim().slice(0, 120);
  const rawGroup = url.searchParams.get("group") || "semua";
  const group = (rawGroup in TAXON_IDS || HABITATS.includes(rawGroup as typeof HABITATS[number]) ? rawGroup : "semua") as Filter;
  const page = Math.max(1, Math.min(200, Number.parseInt(url.searchParams.get("page") || "1", 10) || 1));
  const limit = Math.max(1, Math.min(50, Number.parseInt(url.searchParams.get("limit") || "30", 10) || 30));

  if (HABITATS.includes(group as typeof HABITATS[number])) {
    const filtered = seed.species.filter((s) => s.habitats?.includes(group));
    const start = (page - 1) * limit;
    return Response.json({
      items: filtered.slice(start, start + limit), page, limit,
      totalMatched: filtered.length, totalAvailable: filtered.length,
      cachedCount: seed.species.length, totalGlobalSpecies: seed.totalGlobalSpecies || 778194,
      hasMore: start + limit < filtered.length, source: "cache",
      groupTotals: seed.groupTotals || {},
    }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });
  }

  const params = new URLSearchParams({
    taxon_id: TAXON_IDS[group] || "1", rank: "species", is_active: "true",
    locale: "id", per_page: String(limit), page: String(page),
  });
  if (q) params.set("q", q);
  else { params.set("order", "desc"); params.set("order_by", "observations_count"); }

  try {
    const response = await fetch("https://api.inaturalist.org/v1/taxa?" + params.toString(), {
      headers: { "User-Agent": "VEXEL-Ensiklopedia/1.0 (educational species reference)" },
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) throw new Error("iNaturalist HTTP " + response.status);
    const data = await response.json() as {
      total_results?: number;
      results?: Array<{
        id: number; name: string; preferred_common_name?: string; english_common_name?: string;
        observations_count?: number; ancestor_ids?: number[];
        default_photo?: { medium_url?: string; square_url?: string };
      }>;
    };
    const items = (data.results || []).flatMap((taxon) => {
      const imageUrl = (taxon.default_photo?.medium_url || taxon.default_photo?.square_url || "").replace(/^http:\/\//, "https://");
      if (!imageUrl || !taxon.name) return [];
      const matched = GROUP_IDS.find(([id]) => taxon.ancestor_ids?.includes(id));
      const resolvedGroup = (group !== "semua" ? group : matched?.[1] || "moluska") as Group;
      const commonId = taxon.preferred_common_name?.trim() || "";
      const commonEn = taxon.english_common_name?.trim() || taxon.name;
      const verified = Boolean(commonId && commonId.toLowerCase() !== taxon.name.toLowerCase());
      return [{
        id: "inat-" + taxon.id, inatId: taxon.id,
        nameId: verified ? commonId : commonEn, nameIdVerified: verified,
        nameLatin: taxon.name, nameEn: commonEn, group: resolvedGroup,
        habitats: resolvedGroup === "amfibi" ? ["air_tawar"] : ["darat"],
        imageUrl, observationsCount: taxon.observations_count || 0, source: "iNaturalist",
      }];
    });
    const total = data.total_results || 0;
    const totalGlobalSpecies = group === "semua" ? total : (seed.totalGlobalSpecies || 778194);
    return Response.json({
      items, page, limit, totalMatched: total, totalAvailable: total,
      cachedCount: seed.species.length, totalGlobalSpecies,
      hasMore: page * limit < total, source: "live",
      groupTotals: group === "semua" ? { ...(seed.groupTotals || {}), semua: total } : seed.groupTotals || {},
    }, { headers: { "Cache-Control": "public, max-age=30, s-maxage=60" } });
  } catch {
    return Response.json({
      items: [], page, limit, totalMatched: 0, totalAvailable: 0,
      cachedCount: seed.species.length, totalGlobalSpecies: seed.totalGlobalSpecies || 778194,
      hasMore: false, source: "cache", groupTotals: seed.groupTotals || {},
    }, { headers: { "Cache-Control": "no-store" } });
  }
}
