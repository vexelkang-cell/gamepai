import fs from 'node:fs';
import path from 'node:path';

/**
 * Smart low-request builder for src/data/seedCatalog.json.
 * Uses class-level batch queries (only ~12 API calls total) against iNaturalist
 * (taxonomy synced with GBIF/Catalogue of Life) + Wikipedia EN->ID langlinks batches.
 * Preserves previously cached species in src/data/seedCatalog.json.
 */

const USER_AGENT = 'EnsiklopediaHewanDunia/1.0 (https://ensiklopedia-hewan.local)';

const CLASS_QUERIES = [
  { group: 'mamalia', taxonId: '40151', perPage: 50, habitats: ['darat'] },
  { group: 'burung', taxonId: '3', perPage: 50, habitats: ['darat'] },
  { group: 'reptil', taxonId: '26036', perPage: 60, habitats: ['darat'] },
  { group: 'amfibi', taxonId: '20978', perPage: 50, habitats: ['air_tawar'] },
  { group: 'ikan', taxonId: '47178,196614', perPage: 60, habitats: ['laut'] },
  { group: 'serangga', taxonId: '47158', perPage: 60, habitats: ['darat'] },
  { group: 'arachnida', taxonId: '47119', perPage: 50, habitats: ['darat'] },
  { group: 'moluska', taxonId: '47115', perPage: 50, habitats: ['laut'] },
  { group: 'krustasea', taxonId: '85493', perPage: 50, habitats: ['laut'] },
];

// Also pull iconic habitat-accurate species from Wikipedia/iNaturalist hints so all 6 habitat filters are rich
const HABITAT_KEYWORDS = [
  { match: /whale|dolphin|orca|shark|ray|tuna|salmon|clownfish|octopus|squid|cuttlefish|clam|mussel|abalone|lobster|shrimp|krill|coral|sea turtle|seal|sea lion|walrus|narwhal|beluga|manatee|dugong|otter|pelican|albatross|puffin|gull|tern|crab|barnacle|scallop|snail.*sea|nudibranch|slug.*sea|seahorse|mola|lionfish|barracuda|moray|eel|sponge|jelly|starfish|urchin|anemone|nautilus|manta|conch|oyster|oystercatcher|penguin|petrel|cormorant|booby|gannet|frigatebird|auk/i, habitat: 'laut' },
  { match: /carp|trout|salmon|bass|sunfish|catfish|perch|pike|goldfish|guppy|betta|arowana|arapaima|piranha|cichlid|tilapia|tetra|loach|barbel|minnow|darter|sturgeon|gar|paddlefish|newt|salamander|axolotl|frog|toad|bullfrog|tadpole|alligator|crocodile|caiman|gharial|turtle|slider|cooter|snapper|terrapin|beaver|platypus|capybara|hippo|river|pond|lake|marsh|swamp|heron|egret|kingfisher|duck|mallard|goose|swan|flamingo|crane|ibis|stork|spoonbill|dragonfly|damselfly|water strider|crayfish|prawn|freshwater|mudpuppy|hellbender|siren/i, habitat: 'air_tawar' },
  { match: /polar|arctic|antarctic|snow |emperor penguin|adélie|adelie|chinstrap|gentoo|narwhal|beluga|walrus|weddell|leopard seal|ringed seal|harp seal|reindeer|caribou|muskox|ptarmigan|snowy owl|puffin|skua|greenland|toothfish|krill|king crab|sea butterfly|wood frog/i, habitat: 'kutub' },
  { match: /desert|camel|dromedary|bactrian|fennec|meerkat|addax|oryx|sidewinder|horned viper|thorny devil|gila monster|bearded dragon|uromastyx|roadrunner|ostrich|jerboa|kangaroo rat|scorpion|deathstalker|tarantula|locust|scarab|dung beetle|sand cat|red kangaroo|spadefoot|triops|tadpole shrimp|coyote|rattlesnake|jackrabbit|chuckwalla|tortoise/i, habitat: 'gurun' },
  { match: /orangutan|gorilla|chimpanzee|bonobo|gibbon|macaque|monkey|lemur|sloth|jaguar|leopard|tiger|ocelot|panther|tapir|okapi|panda|koala|tarsier|cuscus|tree frog|poison dart|boa|python|cobra|green mamba|viper|chameleon|iguana|gecko|gliding|toucan|macaw|parrot|cockatoo|bird of paradise|hornbill|cassowary|quetzal|harpy|hummingbird|woodpecker|owl|atlas moth|morpho|birdwing|ulysses|mantis|leafcutter|weaver ant|cicada|stag beetle|hercules beetle|rhinoceros beetle|firefly|orb.?weaver|goliath|forest|jungle|woodland|rainforest|emerald/i, habitat: 'hutan' },
];

// Curated verified Indonesian name overrides (exact scientific binomials only)
const VERIFIED_ID_NAMES = {
  'Panthera tigris': 'Harimau',
  'Panthera leo': 'Singa',
  'Panthera pardus': 'Macan Tutul',
  'Panthera uncia': 'Macan Tutul Salju',
  'Panthera onca': 'Jaguar',
  'Varanus komodoensis': 'Komodo',
  'Crocodylus porosus': 'Buaya Muara',
  'Chelonia mydas': 'Penyu Hijau',
  'Eretmochelys imbricata': 'Penyu Sisik',
  'Dermochelys coriacea': 'Penyu Belimbing',
  'Ophiophagus hannah': 'Ular King Kobra',
  'Malayopython reticulatus': 'Sanca Kembang',
  'Morelia viridis': 'Sanca Hijau',
  'Gekko gecko': 'Tokek',
  'Draco volans': 'Cicak Terbang',
  'Iguana iguana': 'Iguana Hijau',
  'Alligator mississippiensis': 'Aligator Amerika',
  'Carcharodon carcharias': 'Hiu Putih Besar',
  'Rhincodon typus': 'Hiu Paus',
  'Mobula birostris': 'Pari Manta Oseanik',
  'Amphiprion ocellaris': 'Ikan Badut',
  'Paracanthurus hepatus': 'Ikan Dory',
  'Cyprinus carpio': 'Ikan Mas',
  'Carassius auratus': 'Ikan Mas Koki',
  'Betta splendens': 'Ikan Cupang',
  'Poecilia reticulata': 'Ikan Gupi',
  'Lepomis macrochirus': 'Ikan Bluegill',
  'Micropterus salmoides': 'Ikan Bass Bermulut Besar',
  'Micropterus nigricans': 'Ikan Bass Bermulut Besar',
  'Salmo salar': 'Salmon Atlantik',
  'Oncorhynchus mykiss': 'Ikan Trout Pelangi',
  'Pterois volitans': 'Ikan Lepu Ayam',
  'Mola mola': 'Ikan Mola-mola',
  'Xiphias gladius': 'Ikan Todak',
  'Ambystoma mexicanum': 'Axolotl',
  'Agalychnis callidryas': 'Katak Pohon Mata Merah',
  'Salamandra salamandra': 'Salamander Api',
  'Bufo bufo': 'Kodok Biasa',
  'Rana temporaria': 'Katak Biasa',
  'Lithobates catesbeianus': 'Katak Lembu Amerika',
  'Hyla arborea': 'Katak Pohon Eropa',
  'Apis mellifera': 'Lebah Madu',
  'Danaus plexippus': 'Kupu-kupu Raja',
  'Coccinella septempunctata': 'Kumbang Koksi Tujuh Titik',
  'Mantis religiosa': 'Belalang Sembah',
  'Lucanus cervus': 'Kumbang Rusa',
  'Anax imperator': 'Capung Kaisar',
  'Attacus atlas': 'Ngengat Atlas',
  'Bombus terrestris': 'Lebah Dengung Ekor Putih',
  'Latrodectus mactans': 'Laba-laba Janda Hitam',
  'Araneus diadematus': 'Laba-laba Taman Salib',
  'Pholcus phalangioides': 'Laba-laba Gudang',
  'Argiope aurantia': 'Laba-laba Taman Kuning Hitam',
  'Nephila pilipes': 'Laba-laba Sutera Emas',
  'Octopus vulgaris': 'Gurita Biasa',
  'Sepia officinalis': 'Sotong Biasa',
  'Lissachatina fulica': 'Bekicot',
  'Helix pomatia': 'Siput Romawi',
  'Pomacea canaliculata': 'Keong Mas',
  'Mytilus edulis': 'Kerang Biru',
  'Tridacna gigas': 'Kima Raksasa',
  'Nautilus pompilius': 'Nautilus Berongga',
  'Homarus americanus': 'Lobster Amerika',
  'Callinectes sapidus': 'Kepiting Biru',
  'Scylla serrata': 'Kepiting Bakau',
  'Birgus latro': 'Ketam Kenari',
  'Procambarus clarkii': 'Lobster Air Tawar Merah',
  'Armadillidium vulgare': 'Kutu Kayu Biasa',
  'Portunus pelagicus': 'Rajungan',
  'Penaeus monodon': 'Udang Windu',
  'Macrobrachium rosenbergii': 'Udang Galah',
  'Odontodactylus scyllarus': 'Udang Mantis Merak',
  'Paradisaea apoda': 'Cenderawasih Besar',
  'Nisaetus bartelsi': 'Elang Jawa',
  'Leucopsar rothschildi': 'Jalak Bali',
  'Casuarius casuarius': 'Kasuari Gelambir Ganda',
  'Buceros rhinoceros': 'Rangkong Badak',
  'Pavo muticus': 'Merak Hijau',
  'Anas platyrhynchos': 'Itik Melewar',
  'Corvus corax': 'Gagak Besar',
  'Tyto alba': 'Serak Jawa',
  'Falco peregrinus': 'Alap-alap Kawah',
  'Haliaeetus leucocephalus': 'Elang Botak',
  'Struthio camelus': 'Burung Unta',
  'Cygnus olor': 'Angsa Putih',
  'Alcedo atthis': 'Raja Udang Erasia',
  'Pongo pygmaeus': 'Orangutan Kalimantan',
  'Pongo abelii': 'Orangutan Sumatra',
  'Elephas maximus': 'Gajah Asia',
  'Loxodonta africana': 'Gajah Afrika',
  'Rhinoceros sondaicus': 'Badak Jawa',
  'Dicerorhinus sumatrensis': 'Badak Sumatra',
  'Helarctos malayanus': 'Beruang Madu',
  'Ursus maritimus': 'Beruang Kutub',
  'Ailuropoda melanoleuca': 'Panda Raksasa',
  'Nasalis larvatus': 'Bekantan',
  'Babyrousa celebensis': 'Babirusa Sulawesi',
  'Manis javanica': 'Trenggiling Sunda',
  'Dugong dugon': 'Duyung',
  'Orcinus orca': 'Paus Pembunuh',
  'Balaenoptera musculus': 'Paus Biru',
  'Tursiops truncatus': 'Lumba-lumba Hidung Botol',
  'Camelus dromedarius': 'Unta Arab',
  'Vulpes zerda': 'Rubah Fennec',
  'Vulpes lagopus': 'Rubah Arktik',
  'Suricata suricatta': 'Meerkat',
  'Giraffa camelopardalis': 'Jerapah',
  'Hippopotamus amphibius': 'Kuda Nil',
  'Equus quagga': 'Zebra Dataran',
  'Canis lupus': 'Serigala Abu-abu',
  'Acinonyx jubatus': 'Citah',
  'Gorilla gorilla': 'Gorila Barat',
  'Pan troglodytes': 'Simpanse',
};

const MARINE_CLASSES = new Set(['ikan', 'moluska', 'krustasea']);

function inferHabitats(entry) {
  const set = new Set(entry.habitats || []);
  const text = `${entry.nameEn} ${entry.nameLatin} ${entry.nameId || ''}`;
  for (const rule of HABITAT_KEYWORDS) {
    if (rule.match.test(text)) {
      set.add(rule.habitat);
    }
  }
  if (entry.group === 'amfibi') set.add('air_tawar');
  if (!set.has('laut') && !set.has('air_tawar')) set.add('darat');
  // Avoid tagging strictly freshwater species as marine unless matched
  if (set.has('air_tawar') && MARINE_CLASSES.has(entry.group) && /carp|trout|bass|sunfish|catfish|goldfish|guppy|betta|crayfish|freshwater|pond|river|lake|snail.*apple|pomacea|procambarus|cherax|neocaridina|macrobrachium|bluegill|piranha|arowana|arapaima/i.test(text)) {
    set.delete('laut');
  }
  return [...set];
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function resolveWikipediaIdNames(entries) {
  const needLookup = entries.filter((e) => !e.nameIdRaw && e.nameEn && e.nameEn !== e.nameLatin);
  const titleToLatins = new Map();
  for (const e of needLookup) {
    const key = e.nameEn.toLowerCase();
    if (!titleToLatins.has(key)) titleToLatins.set(key, []);
    titleToLatins.get(key).push(e.nameLatin);
  }
  const titles = [...new Set(needLookup.map((e) => e.nameEn))];
  const idMap = new Map();

  for (let i = 0; i < titles.length; i += 40) {
    const batch = titles.slice(i, i + 40);
    const url =
      'https://en.wikipedia.org/w/api.php?action=query&prop=langlinks&lllang=id&redirects=1&format=json&titles=' +
      encodeURIComponent(batch.join('|'));
    try {
      const data = await fetchJson(url);
      const redirects = new Map();
      for (const r of data.query?.redirects || []) {
        redirects.set(r.to, r.from);
      }
      const pages = Object.values(data.query?.pages || {});
      for (const p of pages) {
        const idTitle = p.langlinks?.[0]?.['*'];
        if (!idTitle) continue;
        const cleanTitle = idTitle.replace(/\s*\([^)]*\)\s*$/, '').trim();
        const originalEn = redirects.get(p.title) || p.title;
        const latins =
          titleToLatins.get(originalEn.toLowerCase()) ||
          titleToLatins.get(p.title.toLowerCase()) ||
          [];
        for (const latin of latins) {
          if (cleanTitle.toLowerCase() !== latin.toLowerCase()) {
            idMap.set(latin, cleanTitle);
          }
        }
      }
    } catch (err) {
      console.error('Wikipedia batch failed:', err.message);
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  return idMap;
}

async function main() {
  const outPath = path.resolve('src/data/seedCatalog.json');
  const byLatin = new Map();
  let totalGlobalSpecies = 778194;

  // Load existing verified entries first
  if (fs.existsSync(outPath)) {
    const prev = JSON.parse(fs.readFileSync(outPath, 'utf8'));
    if (prev.totalGlobalSpecies) totalGlobalSpecies = prev.totalGlobalSpecies;
    for (const s of prev.species || []) {
      byLatin.set(s.nameLatin.toLowerCase(), {
        ...s,
        nameIdRaw: s.nameIdVerified ? s.nameId : null,
      });
    }
    console.log(`Loaded ${byLatin.size} existing verified species.`);
  }

  const groupTotals = { semua: totalGlobalSpecies };

  // Wait briefly if needed and query each of the 9 classes in ONE batch call per class!
  for (const cq of CLASS_QUERIES) {
    const url = `https://api.inaturalist.org/v1/taxa?taxon_id=${cq.taxonId}&rank=species&per_page=${cq.perPage}&is_active=true&locale=id&order=desc&order_by=observations_count`;
    try {
      const data = await fetchJson(url);
      if (typeof data.total_results === 'number' && data.total_results > 0) {
        groupTotals[cq.group] = data.total_results;
      }
      let added = 0;
      for (const t of data.results || []) {
        const key = t.name.toLowerCase();
        if (byLatin.has(key)) continue;
        const photoUrl = t.default_photo?.medium_url || t.default_photo?.square_url || '';
        if (!photoUrl) continue;
        const entry = {
          id: `inat-${t.id}`,
          inatId: t.id,
          nameLatin: t.name,
          nameIdRaw: t.preferred_common_name || null,
          nameEn: t.english_common_name || t.name,
          group: cq.group,
          habitats: cq.habitats,
          imageUrl: photoUrl.replace(/^http:\/\//, 'https://'),
          observationsCount: t.observations_count || 0,
          source: 'iNaturalist / GBIF',
        };
        byLatin.set(key, entry);
        added++;
      }
      console.log(`Fetched ${cq.group}: total_results=${data.total_results}, added=${added}`);
    } catch (err) {
      console.error(`Class query failed (${cq.group}):`, err.message);
    }
    await new Promise((r) => setTimeout(r, 1200));
  }

  const allEntries = [...byLatin.values()];
  const wikiIdMap = await resolveWikipediaIdNames(allEntries);
  console.log(`Wikipedia EN->ID resolved ${wikiIdMap.size} Indonesian names.`);

  const finalSpecies = allEntries.map((e) => {
    const overrideId = VERIFIED_ID_NAMES[e.nameLatin];
    const resolvedId = overrideId || e.nameIdRaw || wikiIdMap.get(e.nameLatin) || '';
    const hasVerifiedId = Boolean(resolvedId && resolvedId.trim().length > 0 && resolvedId.toLowerCase() !== e.nameLatin.toLowerCase());
    const clean = {
      id: e.id,
      inatId: e.inatId,
      nameId: hasVerifiedId ? resolvedId.trim() : e.nameEn,
      nameIdVerified: hasVerifiedId,
      nameLatin: e.nameLatin,
      nameEn: e.nameEn,
      group: e.group,
      habitats: inferHabitats({ ...e, nameId: resolvedId }),
      imageUrl: e.imageUrl,
      observationsCount: e.observationsCount || 0,
      source: e.source || 'iNaturalist / GBIF',
    };
    return clean;
  });

  // Sort: verified Indonesian names first inside each group, then interleave groups cleanly
  const byGroup = new Map();
  for (const s of finalSpecies) {
    if (!byGroup.has(s.group)) byGroup.set(s.group, []);
    byGroup.get(s.group).push(s);
  }
  const priorityOrder = [
    'Panthera tigris', 'Varanus komodoensis', 'Pongo pygmaeus', 'Paradisaea apoda',
    'Elephas maximus', 'Leucopsar rothschildi', 'Rhinoceros sondaicus', 'Ursus maritimus',
    'Ambystoma mexicanum', 'Amphiprion ocellaris', 'Danaus plexippus', 'Octopus vulgaris',
    'Nisaetus bartelsi', 'Helarctos malayanus', 'Nasalis larvatus', 'Pavo muticus',
    'Panthera leo', 'Panthera uncia', 'Orcinus orca', 'Balaenoptera musculus',
    'Vulpes zerda', 'Camelus dromedarius', 'Ailuropoda melanoleuca', 'Giraffa camelopardalis',
    'Carcharodon carcharias', 'Rhincodon typus', 'Birgus latro', 'Latrodectus mactans',
  ];
  const prioSet = new Set(priorityOrder);
  const prioEntries = priorityOrder
    .map((l) => finalSpecies.find((s) => s.nameLatin === l))
    .filter(Boolean);

  for (const [, list] of byGroup) {
    list.sort((a, b) => {
      if (a.nameIdVerified !== b.nameIdVerified) return a.nameIdVerified ? -1 : 1;
      return (b.observationsCount || 0) - (a.observationsCount || 0);
    });
  }

  const interleaved = [...prioEntries];
  const seen = new Set(prioEntries.map((s) => s.nameLatin));
  const order = ['mamalia', 'burung', 'reptil', 'ikan', 'amfibi', 'serangga', 'moluska', 'krustasea', 'arachnida'];
  let round = 0;
  let added = true;
  while (added) {
    added = false;
    for (const g of order) {
      const list = byGroup.get(g) || [];
      while (round < list.length && seen.has(list[round].nameLatin)) {
        // advance using separate pointer instead
        break;
      }
      const next = list.find((item) => !seen.has(item.nameLatin));
      if (next) {
        interleaved.push(next);
        seen.add(next.nameLatin);
        added = true;
      }
    }
    round++;
    if (round > 500) break;
  }

  const payload = {
    updatedAt: new Date().toISOString(),
    totalGlobalSpecies,
    count: interleaved.length,
    groupTotals,
    species: interleaved,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2));

  const groupCounts = {};
  const habitatCounts = {};
  for (const s of interleaved) {
    groupCounts[s.group] = (groupCounts[s.group] || 0) + 1;
    for (const h of s.habitats) habitatCounts[h] = (habitatCounts[h] || 0) + 1;
  }
  console.log('SAVED src/data/seedCatalog.json:', {
    total: interleaved.length,
    withVerifiedIdName: interleaved.filter((s) => s.nameIdVerified).length,
    groupCounts,
    habitatCounts,
  });
}

main();
