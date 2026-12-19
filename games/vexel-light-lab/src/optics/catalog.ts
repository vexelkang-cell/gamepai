import type {
  ComponentCategory,
  ExtraOpticalItem,
  LensItem,
  LightSourceItem,
  MirrorItem,
  OpticalItem,
  OpticalKind,
} from './types';

export interface CatalogEntry {
  kind: OpticalKind;
  category: ComponentCategory;
  name: string;
  shortDesc: string;
  accent: string;
}

export const CATEGORY_LABELS: Record<ComponentCategory, string> = {
  sources: 'Sumber Cahaya',
  mirrors: 'Cermin',
  lenses: 'Lensa',
  objects: 'Objek Optik',
};

export const CATALOG: CatalogEntry[] = [
  // 10 Light Sources
  { kind: 'laser-red', category: 'sources', name: 'Laser Merah', shortDesc: 'Sinar lurus presisi 650 nm', accent: '#ef4444' },
  { kind: 'laser-green', category: 'sources', name: 'Laser Hijau', shortDesc: 'Sinar lurus presisi 532 nm', accent: '#22c55e' },
  { kind: 'laser-blue', category: 'sources', name: 'Laser Biru', shortDesc: 'Sinar lurus presisi 450 nm', accent: '#3b82f6' },
  { kind: 'adjustable-beam', category: 'sources', name: 'Berkas Cahaya', shortDesc: 'Sinar putih/warna teratur', accent: '#f8fafc' },
  { kind: 'multi-ray', category: 'sources', name: 'Banyak Sinar', shortDesc: 'Beberapa sinar sejajar', accent: '#38bdf8' },
  { kind: 'flashlight', category: 'sources', name: 'Lampu Senter', shortDesc: 'Kerucut cahaya terarah', accent: '#fde047' },
  { kind: 'bulb', category: 'sources', name: 'Lampu Biasa', shortDesc: 'Pancaran pijar segala arah', accent: '#fbbf24' },
  { kind: 'led', category: 'sources', name: 'Lampu LED', shortDesc: 'Berkas LED dingin terfokus', accent: '#7dd3fc' },
  { kind: 'spotlight', category: 'sources', name: 'Lampu Sorot', shortDesc: 'Sorotan terang berdaya tinggi', accent: '#fef08a' },
  { kind: 'point', category: 'sources', name: 'Sumber Titik', shortDesc: 'Titik cahaya isotropik 360°', accent: '#e2e8f0' },

  // 5 Mirrors
  { kind: 'flat-mirror', category: 'mirrors', name: 'Cermin Datar', shortDesc: 'Sudut datang = sudut pantul', accent: '#94a3b8' },
  { kind: 'concave-mirror', category: 'mirrors', name: 'Cermin Cekung', shortDesc: 'Memusatkan sinar ke fokus F', accent: '#60a5fa' },
  { kind: 'convex-mirror', category: 'mirrors', name: 'Cermin Cembung', shortDesc: 'Menyebarkan sinar (fokus maya)', accent: '#38bdf8' },
  { kind: 'semicircle-mirror', category: 'mirrors', name: 'Cermin Setengah Lingkaran', shortDesc: 'Reflektor mangkuk melengkung', accent: '#a5b4fc' },
  { kind: 'curved-mirror', category: 'mirrors', name: 'Cermin Lengkung Bebas', shortDesc: 'Kelengkungan bisa diatur bebas', accent: '#c084fc' },

  // 6 Lenses
  { kind: 'biconvex-lens', category: 'lenses', name: 'Lensa Cembung Ganda', shortDesc: 'Mengumpulkan sinar (konvergen)', accent: '#38bdf8' },
  { kind: 'biconcave-lens', category: 'lenses', name: 'Lensa Cekung Ganda', shortDesc: 'Menyebarkan sinar (divergen)', accent: '#818cf8' },
  { kind: 'plano-convex-lens', category: 'lenses', name: 'Lensa Datar Cembung', shortDesc: 'Satu sisi datar, satu cembung', accent: '#67e8f9' },
  { kind: 'plano-concave-lens', category: 'lenses', name: 'Lensa Datar Cekung', shortDesc: 'Satu sisi datar, satu cekung', accent: '#a78bfa' },
  { kind: 'meniscus-lens', category: 'lenses', name: 'Lensa Meniskus', shortDesc: 'Lensa bulan sabit positif', accent: '#7dd3fc' },
  { kind: 'cylindrical-lens', category: 'lenses', name: 'Lensa Silinder', shortDesc: 'Profil fokus silindris tajam', accent: '#34d399' },

  // 13 Extra Optical Objects
  { kind: 'prism-triangle', category: 'objects', name: 'Prisma Segitiga', shortDesc: 'Menguraikan cahaya putih', accent: '#e879f9' },
  { kind: 'prism-rect', category: 'objects', name: 'Prisma Segiempat', shortDesc: 'Pembiasan ganda sejajar', accent: '#c084fc' },
  { kind: 'glass-clear', category: 'objects', name: 'Kaca Bening', shortDesc: 'Indeks bias n = 1.50', accent: '#bae6fd' },
  { kind: 'glass-colored', category: 'objects', name: 'Kaca Berwarna', shortDesc: 'Filter warna & pembias', accent: '#f472b6' },
  { kind: 'block-transparent', category: 'objects', name: 'Balok Transparan', shortDesc: 'Balok akrilik bening', accent: '#93c5fd' },
  { kind: 'water-tank', category: 'objects', name: 'Wadah Air', shortDesc: 'Air jernih n = 1.333', accent: '#0ea5e9' },
  { kind: 'optical-fiber', category: 'objects', name: 'Serat Optik', shortDesc: 'Pantulan internal total', accent: '#22d3ee' },
  { kind: 'slit-barrier', category: 'objects', name: 'Celah Sempit', shortDesc: 'Bukaan celah bisa diatur', accent: '#94a3b8' },
  { kind: 'opaque-barrier', category: 'objects', name: 'Penghalang Cahaya', shortDesc: 'Blok buram penyerap sinar', accent: '#64748b' },
  { kind: 'white-screen', category: 'objects', name: 'Layar Putih', shortDesc: 'Menangkap berkas & spektrum', accent: '#f1f5f9' },
  { kind: 'object-arrow', category: 'objects', name: 'Objek Panah', shortDesc: 'Pengamatan bayangan lensa', accent: '#fb923c' },
  { kind: 'object-circle', category: 'objects', name: 'Objek Lingkaran', shortDesc: 'Uji perbesaran bayangan', accent: '#4ade80' },
  { kind: 'object-letter', category: 'objects', name: 'Objek Huruf', shortDesc: 'Huruf tegak/terbalik pada lensa', accent: '#facc15' },
];

let uidCounter = 1;
export function nextItemId(prefix = 'opt'): string {
  return `${prefix}_${Date.now().toString(36)}_${uidCounter++}`;
}

export function createDefaultItem(
  kind: OpticalKind,
  x: number,
  y: number,
  overrides: Partial<OpticalItem> = {}
): OpticalItem {
  const entry = CATALOG.find((c) => c.kind === kind)!;
  const base = {
    id: nextItemId(kind),
    kind,
    category: entry.category,
    name: entry.name,
    x,
    y,
    angle: 0,
    scale: 1,
  };

  if (entry.category === 'sources') {
    const sourceDefaults: Partial<LightSourceItem> = {
      color: '#ffffff',
      intensity: 1,
      spread: 0,
      range: 1400,
      enabled: true,
      rayCount: 1,
      beamWidth: 50,
    };

    switch (kind) {
      case 'laser-red':
        Object.assign(sourceDefaults, { color: '#ff3b4e', intensity: 1.25, spread: 0, rayCount: 1 });
        break;
      case 'laser-green':
        Object.assign(sourceDefaults, { color: '#2eff78', intensity: 1.2, spread: 0, rayCount: 1 });
        break;
      case 'laser-blue':
        Object.assign(sourceDefaults, { color: '#3b9eff', intensity: 1.25, spread: 0, rayCount: 1 });
        break;
      case 'bulb':
        Object.assign(sourceDefaults, { color: '#ffd984', intensity: 0.9, spread: 360, rayCount: 24, range: 700 });
        break;
      case 'point':
        Object.assign(sourceDefaults, { color: '#e6f2ff', intensity: 0.85, spread: 360, rayCount: 20, range: 700 });
        break;
      case 'flashlight':
        Object.assign(sourceDefaults, { color: '#fff4c2', intensity: 1.0, spread: 24, rayCount: 11, beamWidth: 16, range: 950 });
        break;
      case 'led':
        Object.assign(sourceDefaults, { color: '#bce8ff', intensity: 1.0, spread: 42, rayCount: 9, beamWidth: 12, range: 850 });
        break;
      case 'spotlight':
        Object.assign(sourceDefaults, { color: '#fffbe0', intensity: 1.25, spread: 34, rayCount: 13, beamWidth: 20, range: 1100 });
        break;
      case 'multi-ray':
        Object.assign(sourceDefaults, { color: '#38d9ff', intensity: 1.0, spread: 0, rayCount: 7, beamWidth: 96, range: 1300 });
        break;
      case 'adjustable-beam':
        Object.assign(sourceDefaults, { color: '#ffffff', intensity: 1.2, spread: 0, rayCount: 5, beamWidth: 24, range: 1400 });
        break;
    }

    return {
      ...base,
      category: 'sources',
      kind: kind as LightSourceItem['kind'],
      ...sourceDefaults,
      ...overrides,
    } as LightSourceItem;
  }

  if (entry.category === 'mirrors') {
    const mirrorDefaults: Partial<MirrorItem> = {
      length: 160,
      curvature: 0.45,
      curveOffset: -36,
      reflectivity: 0.96,
    };
    if (kind === 'flat-mirror') mirrorDefaults.curvature = 0;
    if (kind === 'convex-mirror') mirrorDefaults.curvature = -0.45;
    if (kind === 'semicircle-mirror') {
      mirrorDefaults.length = 170;
      mirrorDefaults.curvature = 0.9;
    }
    return {
      ...base,
      category: 'mirrors',
      kind: kind as MirrorItem['kind'],
      ...mirrorDefaults,
      ...overrides,
    } as MirrorItem;
  }

  if (entry.category === 'lenses') {
    const lensDefaults: Partial<LensItem> = {
      height: 170,
      thickness: 28,
      focalLength: 185,
      refractiveIndex: 1.52,
    };
    if (kind === 'biconcave-lens' || kind === 'plano-concave-lens') {
      lensDefaults.thickness = 22;
      lensDefaults.focalLength = 190;
    }
    if (kind === 'meniscus-lens') lensDefaults.thickness = 20;
    if (kind === 'cylindrical-lens') {
      lensDefaults.thickness = 34;
      lensDefaults.focalLength = 165;
    }
    return {
      ...base,
      category: 'lenses',
      kind: kind as LensItem['kind'],
      ...lensDefaults,
      ...overrides,
    } as LensItem;
  }

  // Extra optical objects
  const objDefaults: Partial<ExtraOpticalItem> = {
    width: 140,
    height: 140,
    refractiveIndex: 1.52,
    dispersion: 0,
    tintColor: '#93c5fd',
    slitWidth: 28,
    bendAmount: -55,
    letter: 'F',
    opacity: 0.92,
  };

  switch (kind) {
    case 'prism-triangle':
      Object.assign(objDefaults, {
        width: 168,
        height: 152,
        refractiveIndex: 1.62,
        dispersion: 0.085,
        tintColor: '#cbd5e1',
      });
      break;
    case 'prism-rect':
      Object.assign(objDefaults, {
        width: 120,
        height: 160,
        refractiveIndex: 1.56,
        dispersion: 0.06,
        tintColor: '#cbd5e1',
      });
      break;
    case 'glass-clear':
      Object.assign(objDefaults, {
        width: 150,
        height: 110,
        refractiveIndex: 1.5,
        dispersion: 0.015,
        tintColor: '#bae6fd',
      });
      break;
    case 'glass-colored':
      Object.assign(objDefaults, {
        width: 48,
        height: 150,
        refractiveIndex: 1.5,
        dispersion: 0,
        tintColor: '#f43f5e',
      });
      break;
    case 'block-transparent':
      Object.assign(objDefaults, {
        width: 180,
        height: 100,
        refractiveIndex: 1.49,
        dispersion: 0.01,
        tintColor: '#93c5fd',
      });
      break;
    case 'water-tank':
      Object.assign(objDefaults, {
        width: 240,
        height: 150,
        refractiveIndex: 1.333,
        dispersion: 0.012,
        tintColor: '#38bdf8',
      });
      break;
    case 'optical-fiber':
      Object.assign(objDefaults, {
        width: 340,
        height: 44,
        refractiveIndex: 1.68,
        dispersion: 0,
        bendAmount: -64,
        tintColor: '#22d3ee',
      });
      break;
    case 'slit-barrier':
      Object.assign(objDefaults, {
        width: 18,
        height: 200,
        slitWidth: 28,
        tintColor: '#475569',
      });
      break;
    case 'opaque-barrier':
      Object.assign(objDefaults, {
        width: 16,
        height: 150,
        tintColor: '#475569',
      });
      break;
    case 'white-screen':
      Object.assign(objDefaults, {
        width: 18,
        height: 260,
        tintColor: '#f8fafc',
      });
      break;
    case 'object-arrow':
      Object.assign(objDefaults, {
        width: 24,
        height: 76,
        tintColor: '#fb923c',
      });
      break;
    case 'object-circle':
      Object.assign(objDefaults, {
        width: 48,
        height: 48,
        tintColor: '#4ade80',
      });
      break;
    case 'object-letter':
      Object.assign(objDefaults, {
        width: 42,
        height: 66,
        tintColor: '#facc15',
        letter: 'F',
      });
      break;
  }

  return {
    ...base,
    category: 'objects',
    kind: kind as ExtraOpticalItem['kind'],
    ...objDefaults,
    ...overrides,
  } as ExtraOpticalItem;
}

export const PRESET_COLORS = [
  '#ffffff',
  '#ff3b4e',
  '#ff8a1f',
  '#ffe135',
  '#2eff78',
  '#22d3ee',
  '#3b9eff',
  '#a855f7',
  '#f472b6',
];
