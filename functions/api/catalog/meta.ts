import seedData from "../../../../games/ensiklopedia-hewan/src/data/seedCatalog.json";

type Seed = { totalGlobalSpecies?: number; species?: unknown[]; groupTotals?: Record<string, number>; updatedAt?: string };
export async function onRequest() {
  const seed = seedData as Seed;
  return Response.json({
    totalGlobalSpecies: seed.totalGlobalSpecies || 778194,
    cachedCount: seed.species?.length || 0,
    groupTotals: seed.groupTotals || {},
    updatedAt: seed.updatedAt || "",
  }, { headers: { "Cache-Control": "public, max-age=300, s-maxage=600" } });
}
