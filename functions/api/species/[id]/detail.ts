import seedData from "../../../../games/ensiklopedia-hewan/src/data/seedCatalog.json";

type Species = {
  id: string;
  inatId?: number;
  nameId: string;
  nameLatin: string;
  nameEn: string;
  group: string;
};

type Seed = { species: Species[] };
type Env = Record<string, never>;

const RANK_LABELS: Record<string, string> = {
  kingdom: "Kerajaan", phylum: "Filum", class: "Kelas", order: "Ordo",
  family: "Famili", genus: "Genus",
};

async function wikiSummary(lang: "id" | "en", title: string) {
  try {
    const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`;
    const response = await fetch(url, {
      headers: { "User-Agent": "VEXEL-Ensiklopedia/1.0 (educational species reference)" },
    });
    if (!response.ok) return null;
    const data = await response.json() as {
      extract?: string;
      content_urls?: { desktop?: { page?: string } };
    };
    return data.extract && data.extract.length > 25
      ? { extract: data.extract, url: data.content_urls?.desktop?.page }
      : null;
  } catch {
    return null;
  }
}

export async function onRequest(context: {
  request: Request;
  params: { id: string };
  env: Env;
}) {
  const id = String(context.params.id || "").trim();
  if (!/^inat-\\d+$/.test(id)) {
    return Response.json({ error: "ID spesies tidak valid." }, { status: 400 });
  }

  const seed = seedData as Seed;
  let species = seed.species.find((item) => item.id === id);

  // Also support species discovered through live search, not just the seed catalog.
  if (!species) {
    const inatId = Number(id.slice(5));
    try {
      const response = await fetch(`https://api.inaturalist.org/v1/taxa/${inatId}?locale=id`);
      if (response.ok) {
        const data = await response.json() as { results?: Array<{
          name?: string; preferred_common_name?: string; english_common_name?: string;
        }> };
        const taxon = data.results?.[0];
        if (taxon?.name) {
          species = {
            id, inatId, nameId: taxon.preferred_common_name || taxon.name,
            nameLatin: taxon.name, nameEn: taxon.english_common_name || taxon.name,
            group: "Hewan",
          };
        }
      }
    } catch { /* use the clear unavailable response below */ }
  }

  if (!species) {
    return Response.json({ error: "Spesies tidak ditemukan." }, { status: 404 });
  }

  const idTitles = [species.nameId, species.nameLatin, species.nameEn]
    .filter((value, index, list) => Boolean(value) && list.indexOf(value) === index);
  const enTitles = [species.nameEn, species.nameLatin]
    .filter((value, index, list) => Boolean(value) && list.indexOf(value) === index);

  let description = "";
  let descriptionLang: "id" | "en" = "id";
  let sourceLabel = "Wikipedia Indonesia";
  let wikipediaUrl: string | undefined;

  for (const title of idTitles) {
    const result = await wikiSummary("id", title);
    if (result) {
      description = result.extract;
      wikipediaUrl = result.url;
      break;
    }
  }

  if (!description) {
    for (const title of enTitles) {
      const result = await wikiSummary("en", title);
      if (result) {
        description = result.extract;
        descriptionLang = "en";
        sourceLabel = "Wikipedia Inggris";
        wikipediaUrl = result.url;
        break;
      }
    }
  }

  let taxonomy: Array<{ rank: string; label: string; name: string; commonName?: string }> = [];
  let conservationStatus: { code?: string; label: string } | undefined;
  try {
    const taxonId = species.inatId || Number(id.slice(5));
    const response = await fetch(`https://api.inaturalist.org/v1/taxa/${taxonId}?locale=id`);
    if (response.ok) {
      const data = await response.json() as { results?: Array<{
        ancestors?: Array<{ rank?: string; name?: string; preferred_common_name?: string }>;
        conservation_status?: { status?: string; status_name?: string };
        wikipedia_url?: string;
      }> };
      const taxon = data.results?.[0];
      taxonomy = (taxon?.ancestors || [])
        .filter((entry) => entry.rank && RANK_LABELS[entry.rank] && entry.name)
        .map((entry) => ({
          rank: entry.rank!, label: RANK_LABELS[entry.rank!], name: entry.name!,
          ...(entry.preferred_common_name ? { commonName: entry.preferred_common_name } : {}),
        }));
      if (taxon?.conservation_status?.status_name || taxon?.conservation_status?.status) {
        conservationStatus = {
          code: taxon.conservation_status.status,
          label: taxon.conservation_status.status_name || taxon.conservation_status.status || "",
        };
      }
      wikipediaUrl ||= taxon?.wikipedia_url;
    }
  } catch { /* taxonomy is optional; the description remains useful */ }

  const detail = {
    id: species.id,
    nameId: species.nameId,
    nameLatin: species.nameLatin,
    nameEn: species.nameEn,
    description,
    descriptionLang,
    sourceLabel,
    wikipediaUrl,
    conservationStatus,
    taxonomy,
    updatedAt: new Date().toISOString(),
  };

  return Response.json(detail, {
    headers: { "Cache-Control": "public, max-age=1800, s-maxage=3600" },
  });
}
