export type PlanetId = 'earth' | 'venus' | 'mercury' | 'mars' | 'jupiter' | 'moon';

export type ObjectCategory = 'all' | 'ball' | 'nature' | 'material' | 'daily';

export type ObjectShape = 'circle' | 'rect' | 'capsule' | 'bottle' | 'cup' | 'duck' | 'car' | 'banana' | 'coin';

export type MaterialType = 'rubber' | 'leather' | 'felt' | 'ceramic' | 'stone' | 'fruit' | 'wood' | 'metal' | 'plastic' | 'glass' | 'paper';

export interface PlanetDef {
  id: PlanetId;
  name: string;
  englishName: string;
  gravity: number; // m/s^2
  atmosphereDensity: number; // relative to Earth (1.0)
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  groundTop: string;
  groundMid: string;
  groundBottom: string;
  groundAccent: string;
  ridgeFar: string;
  ridgeNear: string;
  dustColor: string;
  dustHighlight: string;
  rulerColor: string;
  textColor: string;
  accentColor: string;
  hasStars: boolean;
  starOpacity: number;
  hasClouds: boolean;
  cloudColor: string;
  fact: string;
  surfaceLabel: string;
  earthRatio: string;
  swatchColor: string;
}

export interface ObjectDef {
  id: string;
  name: string;
  category: Exclude<ObjectCategory, 'all'>;
  mass: number; // kg
  restitution: number; // 0..1 bounciness
  friction: number; // surface friction coefficient
  dragCoeff: number; // aerodynamic drag factor
  shape: ObjectShape;
  material: MaterialType;
  width: number; // physical meters (scaled to pixels in renderer)
  height: number; // physical meters
  color: string;
  secondaryColor: string;
  accentColor: string;
  description: string;
}

export interface ChallengeDef {
  id: string;
  title: string;
  planetId: PlanetId;
  suggestedObjectIds: string[];
  goalText: string;
  hintText: string;
  targetHeightMeters?: number;
  requireAirDragOff?: boolean;
  minBounces?: number;
  minObjectsLanded?: number;
  requireSimultaneous?: boolean;
  targetZoneXNorm?: number; // 0..1
  targetZoneWidthNorm?: number;
  minImpactSpeed?: number;
}

export interface MultiPreset {
  id: string;
  label: string;
  objectIds: string[];
  dropHeightNorm: number; // 0..1 from bottom
}

export const WORLD_HEIGHT_METERS = 10.5;

export const PLANETS: PlanetDef[] = [
  {
    id: 'earth',
    name: 'Bumi',
    englishName: 'Earth',
    gravity: 9.81,
    atmosphereDensity: 1.0,
    skyTop: '#164e87',
    skyMid: '#3b82b6',
    skyBottom: '#b8dff5',
    groundTop: '#4e8a41',
    groundMid: '#6e5239',
    groundBottom: '#3e2d1f',
    groundAccent: '#75b55f',
    ridgeFar: '#5c85a6',
    ridgeNear: '#476e66',
    dustColor: '#c9b393',
    dustHighlight: '#efe2cb',
    rulerColor: 'rgba(15, 23, 42, 0.45)',
    textColor: '#0f172a',
    accentColor: '#38bdf8',
    hasStars: false,
    starOpacity: 0,
    hasClouds: true,
    cloudColor: 'rgba(255, 255, 255, 0.72)',
    fact: 'Gravitasi standar Bumi digunakan sebagai acuan (1,00 g).',
    surfaceLabel: 'Padang Rumput',
    earthRatio: '1,00× Bumi',
    swatchColor: '#3b82b6',
  },
  {
    id: 'venus',
    name: 'Venus',
    englishName: 'Venus',
    gravity: 8.87,
    atmosphereDensity: 5.5,
    skyTop: '#6b3e12',
    skyMid: '#b57428',
    skyBottom: '#e5b869',
    groundTop: '#8f5524',
    groundMid: '#5e3315',
    groundBottom: '#331b0b',
    groundAccent: '#ba7738',
    ridgeFar: '#9c6327',
    ridgeNear: '#6f4219',
    dustColor: '#e3b366',
    dustHighlight: '#fae0a7',
    rulerColor: 'rgba(51, 27, 11, 0.48)',
    textColor: '#fef3c7',
    accentColor: '#fbbf24',
    hasStars: false,
    starOpacity: 0,
    hasClouds: true,
    cloudColor: 'rgba(254, 224, 152, 0.32)',
    fact: 'Gravitasinya mirip Bumi, tetapi atmosfer sulfur Venus jauh lebih tebal.',
    surfaceLabel: 'Dataran Vulkanik',
    earthRatio: '0,90× Bumi',
    swatchColor: '#d99536',
  },
  {
    id: 'mercury',
    name: 'Merkurius',
    englishName: 'Mercury',
    gravity: 3.70,
    atmosphereDensity: 0.0,
    skyTop: '#070a12',
    skyMid: '#151b2b',
    skyBottom: '#2d3448',
    groundTop: '#6c707a',
    groundMid: '#484b54',
    groundBottom: '#272930',
    groundAccent: '#9aa0ad',
    ridgeFar: '#393e4d',
    ridgeNear: '#4d5260',
    dustColor: '#a3a8b5',
    dustHighlight: '#e2e5ed',
    rulerColor: 'rgba(226, 232, 240, 0.42)',
    textColor: '#f8fafc',
    accentColor: '#94a3b8',
    hasStars: true,
    starOpacity: 0.88,
    hasClouds: false,
    cloudColor: 'rgba(255,255,255,0)',
    fact: 'Planet terkecil di tata surya dengan gravitasi sekitar 38% dari Bumi.',
    surfaceLabel: 'Kawah Regolit',
    earthRatio: '0,38× Bumi',
    swatchColor: '#7a8191',
  },
  {
    id: 'mars',
    name: 'Mars',
    englishName: 'Mars',
    gravity: 3.71,
    atmosphereDensity: 0.08,
    skyTop: '#4a251a',
    skyMid: '#995236',
    skyBottom: '#df9c73',
    groundTop: '#a84d2c',
    groundMid: '#73311b',
    groundBottom: '#421a0d',
    groundAccent: '#cf744c',
    ridgeFar: '#8a432a',
    ridgeNear: '#692d19',
    dustColor: '#e0895c',
    dustHighlight: '#f7c19e',
    rulerColor: 'rgba(66, 26, 13, 0.45)',
    textColor: '#ffedd5',
    accentColor: '#fb7185',
    hasStars: false,
    starOpacity: 0,
    hasClouds: true,
    cloudColor: 'rgba(252, 200, 162, 0.2)',
    fact: 'Planet Merah memiliki gravitasi hampir identik dengan Merkurius.',
    surfaceLabel: 'Gurun Besi Oksida',
    earthRatio: '0,38× Bumi',
    swatchColor: '#c25934',
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    englishName: 'Jupiter',
    gravity: 24.79,
    atmosphereDensity: 2.2,
    skyTop: '#2b1b15',
    skyMid: '#8a5233',
    skyBottom: '#d8ab7e',
    groundTop: '#334155',
    groundMid: '#1e293b',
    groundBottom: '#0f172a',
    groundAccent: '#f59e0b',
    ridgeFar: '#a3653e',
    ridgeNear: '#6e3f27',
    dustColor: '#e2e8f0',
    dustHighlight: '#ffffff',
    rulerColor: 'rgba(255, 255, 255, 0.42)',
    textColor: '#fef3c7',
    accentColor: '#f59e0b',
    hasStars: false,
    starOpacity: 0,
    hasClouds: true,
    cloudColor: 'rgba(245, 214, 179, 0.28)',
    fact: 'Planet raksasa gas terberat: benda jatuh 2,5× lebih cepat dari Bumi!',
    surfaceLabel: 'Platform Riset Awan',
    earthRatio: '2,53× Bumi',
    swatchColor: '#c98a5b',
  },
  {
    id: 'moon',
    name: 'Bulan',
    englishName: 'Moon',
    gravity: 1.62,
    atmosphereDensity: 0.0,
    skyTop: '#03060c',
    skyMid: '#0b1220',
    skyBottom: '#192236',
    groundTop: '#8e95a3',
    groundMid: '#5c6270',
    groundBottom: '#343842',
    groundAccent: '#c4cad6',
    ridgeFar: '#3d4352',
    ridgeNear: '#585f70',
    dustColor: '#cbd5e1',
    dustHighlight: '#f8fafc',
    rulerColor: 'rgba(226, 232, 240, 0.42)',
    textColor: '#f8fafc',
    accentColor: '#e2e8f0',
    hasStars: true,
    starOpacity: 0.96,
    hasClouds: false,
    cloudColor: 'rgba(255,255,255,0)',
    fact: 'Gravitasi lemah (1/6 Bumi) membuat benda melayang turun dengan anggun.',
    surfaceLabel: 'Permukaan Lunar',
    earthRatio: '0,17× Bumi',
    swatchColor: '#94a3b8',
  },
];

export const PLANET_MAP: Record<PlanetId, PlanetDef> = PLANETS.reduce(
  (acc, planet) => {
    acc[planet.id] = planet;
    return acc;
  },
  {} as Record<PlanetId, PlanetDef>
);

export const OBJECT_DEFS: ObjectDef[] = [
  {
    id: 'basketball',
    name: 'Bola Basket',
    category: 'ball',
    mass: 0.62,
    restitution: 0.83,
    friction: 0.55,
    dragCoeff: 0.47,
    shape: 'circle',
    material: 'rubber',
    width: 0.72,
    height: 0.72,
    color: '#ea6c1a',
    secondaryColor: '#b3470a',
    accentColor: '#1e1b18',
    description: 'Elastis tinggi, memantul sangat baik.',
  },
  {
    id: 'soccer',
    name: 'Bola Sepak',
    category: 'ball',
    mass: 0.43,
    restitution: 0.78,
    friction: 0.52,
    dragCoeff: 0.45,
    shape: 'circle',
    material: 'leather',
    width: 0.68,
    height: 0.68,
    color: '#f8fafc',
    secondaryColor: '#cbd5e1',
    accentColor: '#1e293b',
    description: 'Ringan dan responsif dengan pantulan kuat.',
  },
  {
    id: 'tennis',
    name: 'Bola Tenis',
    category: 'ball',
    mass: 0.058,
    restitution: 0.86,
    friction: 0.68,
    dragCoeff: 0.58,
    shape: 'circle',
    material: 'felt',
    width: 0.44,
    height: 0.44,
    color: '#c8ec2f',
    secondaryColor: '#8fb512',
    accentColor: '#fefce8',
    description: 'Bola paling membal di laboratorium.',
  },
  {
    id: 'bowling',
    name: 'Bola Bowling',
    category: 'ball',
    mass: 6.5,
    restitution: 0.18,
    friction: 0.25,
    dragCoeff: 0.35,
    shape: 'circle',
    material: 'ceramic',
    width: 0.72,
    height: 0.72,
    color: '#1e293b',
    secondaryColor: '#0f172a',
    accentColor: '#38bdf8',
    description: 'Berat, padat, dan hampir tidak memantul.',
  },
  {
    id: 'iron_ball',
    name: 'Bola Besi',
    category: 'material',
    mass: 8.4,
    restitution: 0.24,
    friction: 0.28,
    dragCoeff: 0.32,
    shape: 'circle',
    material: 'metal',
    width: 0.62,
    height: 0.62,
    color: '#64748b',
    secondaryColor: '#334155',
    accentColor: '#e2e8f0',
    description: 'Bola logam pejal bermassa besar.',
  },
  {
    id: 'pebble',
    name: 'Batu Kecil',
    category: 'nature',
    mass: 0.35,
    restitution: 0.25,
    friction: 0.72,
    dragCoeff: 0.62,
    shape: 'circle',
    material: 'stone',
    width: 0.42,
    height: 0.36,
    color: '#8b8e94',
    secondaryColor: '#565960',
    accentColor: '#b5b8bf',
    description: 'Kerikil keras dengan pantulan rendah.',
  },
  {
    id: 'boulder',
    name: 'Batu Besar',
    category: 'nature',
    mass: 18.0,
    restitution: 0.12,
    friction: 0.85,
    dragCoeff: 0.72,
    shape: 'circle',
    material: 'stone',
    width: 0.96,
    height: 0.86,
    color: '#78716c',
    secondaryColor: '#44403c',
    accentColor: '#a8a29e',
    description: 'Benda terberat — menghasilkan benturan besar.',
  },
  {
    id: 'apple',
    name: 'Apel',
    category: 'nature',
    mass: 0.18,
    restitution: 0.36,
    friction: 0.48,
    dragCoeff: 0.52,
    shape: 'circle',
    material: 'fruit',
    width: 0.46,
    height: 0.46,
    color: '#dc2626',
    secondaryColor: '#991b1b',
    accentColor: '#22c55e',
    description: 'Buah segar yang menginspirasi hukum gravitasi Newton.',
  },
  {
    id: 'banana',
    name: 'Pisang',
    category: 'nature',
    mass: 0.12,
    restitution: 0.28,
    friction: 0.55,
    dragCoeff: 0.82,
    shape: 'banana',
    material: 'fruit',
    width: 0.72,
    height: 0.34,
    color: '#facc15',
    secondaryColor: '#ca8a04',
    accentColor: '#713f12',
    description: 'Ringan dan melengkung, mudah berputar di udara.',
  },
  {
    id: 'watermelon',
    name: 'Semangka',
    category: 'nature',
    mass: 5.2,
    restitution: 0.22,
    friction: 0.54,
    dragCoeff: 0.48,
    shape: 'circle',
    material: 'fruit',
    width: 0.84,
    height: 0.76,
    color: '#166534',
    secondaryColor: '#052e16',
    accentColor: '#86efac',
    description: 'Buah besar berat dengan kulit bergaris.',
  },
  {
    id: 'wood_box',
    name: 'Kotak Kayu',
    category: 'material',
    mass: 2.8,
    restitution: 0.32,
    friction: 0.62,
    dragCoeff: 1.05,
    shape: 'rect',
    material: 'wood',
    width: 0.72,
    height: 0.72,
    color: '#b77940',
    secondaryColor: '#78481d',
    accentColor: '#deb07e',
    description: 'Peti kayu kokoh dengan gesekan sedang.',
  },
  {
    id: 'iron_box',
    name: 'Kotak Besi',
    category: 'material',
    mass: 14.5,
    restitution: 0.15,
    friction: 0.44,
    dragCoeff: 1.05,
    shape: 'rect',
    material: 'metal',
    width: 0.74,
    height: 0.74,
    color: '#475569',
    secondaryColor: '#1e293b',
    accentColor: '#94a3b8',
    description: 'Kubus baja berat dengan sudut berpaku.',
  },
  {
    id: 'plastic_bottle',
    name: 'Botol Plastik',
    category: 'daily',
    mass: 0.08,
    restitution: 0.52,
    friction: 0.38,
    dragCoeff: 0.96,
    shape: 'bottle',
    material: 'plastic',
    width: 0.36,
    height: 0.76,
    color: '#38bdf8',
    secondaryColor: '#0284c7',
    accentColor: '#e0f2fe',
    description: 'Sangat ringan, mudah terpengaruh hambatan udara.',
  },
  {
    id: 'glass_bottle',
    name: 'Botol Kaca',
    category: 'daily',
    mass: 0.55,
    restitution: 0.20,
    friction: 0.24,
    dragCoeff: 0.85,
    shape: 'bottle',
    material: 'glass',
    width: 0.36,
    height: 0.78,
    color: '#2dd4bf',
    secondaryColor: '#0f766e',
    accentColor: '#ccfbf1',
    description: 'Berbunyi nyaring saat mendarat keras.',
  },
  {
    id: 'cup',
    name: 'Gelas',
    category: 'daily',
    mass: 0.28,
    restitution: 0.18,
    friction: 0.35,
    dragCoeff: 0.92,
    shape: 'cup',
    material: 'glass',
    width: 0.42,
    height: 0.50,
    color: '#bae6fd',
    secondaryColor: '#38bdf8',
    accentColor: '#ffffff',
    description: 'Gelas bening ringan dengan pantulan kecil.',
  },
  {
    id: 'book',
    name: 'Buku',
    category: 'daily',
    mass: 0.65,
    restitution: 0.16,
    friction: 0.66,
    dragCoeff: 1.15,
    shape: 'rect',
    material: 'paper',
    width: 0.72,
    height: 0.52,
    color: '#2563eb',
    secondaryColor: '#1d4ed8',
    accentColor: '#fef3c7',
    description: 'Buku fisika bersampul tebal dan pipih.',
  },
  {
    id: 'pencil',
    name: 'Pensil',
    category: 'daily',
    mass: 0.015,
    restitution: 0.34,
    friction: 0.50,
    dragCoeff: 1.18,
    shape: 'capsule',
    material: 'wood',
    width: 0.78,
    height: 0.18,
    color: '#f59e0b',
    secondaryColor: '#f472b6',
    accentColor: '#fde68a',
    description: 'Pensil kayu sangat ringan, mudah berputar.',
  },
  {
    id: 'coin',
    name: 'Koin',
    category: 'daily',
    mass: 0.008,
    restitution: 0.42,
    friction: 0.32,
    dragCoeff: 0.88,
    shape: 'coin',
    material: 'metal',
    width: 0.34,
    height: 0.34,
    color: '#eab308',
    secondaryColor: '#a16207',
    accentColor: '#fef08a',
    description: 'Koin emas kecil dengan dentingan logam.',
  },
  {
    id: 'toy_car',
    name: 'Mobil Mainan',
    category: 'daily',
    mass: 0.22,
    restitution: 0.38,
    friction: 0.18,
    dragCoeff: 0.76,
    shape: 'car',
    material: 'plastic',
    width: 0.82,
    height: 0.42,
    color: '#ef4444',
    secondaryColor: '#b91c1c',
    accentColor: '#bae6fd',
    description: 'Beroda licin — mudah meluncur jauh setelah jatuh!',
  },
  {
    id: 'rubber_duck',
    name: 'Bebek Karet',
    category: 'daily',
    mass: 0.09,
    restitution: 0.68,
    friction: 0.48,
    dragCoeff: 0.74,
    shape: 'duck',
    material: 'rubber',
    width: 0.56,
    height: 0.54,
    color: '#fde047',
    secondaryColor: '#eab308',
    accentColor: '#f97316',
    description: 'Bebek karet lucu yang membal ceria!',
  },
];

export const OBJECT_MAP: Record<string, ObjectDef> = OBJECT_DEFS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, ObjectDef>
);

export const CATEGORY_LABELS: { id: ObjectCategory; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'ball', label: 'Bola' },
  { id: 'nature', label: 'Alam' },
  { id: 'material', label: 'Material' },
  { id: 'daily', label: 'Harian' },
];

export const MULTI_PRESETS: MultiPreset[] = [
  {
    id: 'heavy_vs_light',
    label: 'Berat vs Ringan',
    objectIds: ['boulder', 'basketball', 'apple', 'coin', 'tennis'],
    dropHeightNorm: 0.82,
  },
  {
    id: 'balls',
    label: 'Semua Bola',
    objectIds: ['basketball', 'soccer', 'tennis', 'bowling', 'iron_ball'],
    dropHeightNorm: 0.84,
  },
  {
    id: 'fruits',
    label: 'Buah & Harian',
    objectIds: ['watermelon', 'apple', 'banana', 'rubber_duck', 'toy_car', 'plastic_bottle'],
    dropHeightNorm: 0.80,
  },
  {
    id: 'crates',
    label: 'Tumbukan Keras',
    objectIds: ['iron_box', 'wood_box', 'glass_bottle', 'book', 'cup', 'pebble'],
    dropHeightNorm: 0.78,
  },
  {
    id: 'all_20',
    label: 'Semua 20 Benda',
    objectIds: OBJECT_DEFS.map((o) => o.id),
    dropHeightNorm: 0.82,
  },
];

export const CHALLENGES: ChallengeDef[] = [
  {
    id: 'bounce_master',
    title: 'Pantulan Juara',
    planetId: 'earth',
    suggestedObjectIds: ['tennis', 'basketball', 'rubber_duck'],
    goalText: 'Jatuhkan bola dari ketinggian minimal 6,0 m dan capai 4 pantulan!',
    hintText: 'Bola Tenis dan Bola Basket punya elastisitas tertinggi.',
    targetHeightMeters: 6.0,
    minBounces: 4,
  },
  {
    id: 'galileo_drop',
    title: 'Uji Galileo',
    planetId: 'moon',
    suggestedObjectIds: ['boulder', 'coin', 'apple'],
    goalText: 'Di Bulan, jatuhkan minimal 2 benda berbeda secara bersamaan!',
    hintText: 'Gunakan tombol "Jatuhkan Bersama" agar benda mulai pada saat sama.',
    requireSimultaneous: true,
    minObjectsLanded: 2,
  },
  {
    id: 'target_throw',
    title: 'Lempar ke Target',
    planetId: 'mars',
    suggestedObjectIds: ['soccer', 'basketball', 'toy_car'],
    goalText: 'Lempar atau geser benda hingga mendarat di zona target!',
    hintText: 'Tahan lalu ayunkan jari ke samping untuk melempar.',
    targetZoneXNorm: 0.74,
    targetZoneWidthNorm: 0.18,
  },
  {
    id: 'jupiter_speed',
    title: 'Kecepatan Jupiter',
    planetId: 'jupiter',
    suggestedObjectIds: ['iron_ball', 'bowling', 'boulder'],
    goalText: 'Jatuhkan benda hingga menyentuh platform dengan kecepatan ≥ 18 m/s!',
    hintText: 'Angkat benda tinggi-tinggi (≥ 7 m) lalu lepaskan di Jupiter.',
    minImpactSpeed: 18,
  },
  {
    id: 'multi_lab',
    title: 'Hujan Benda',
    planetId: 'venus',
    suggestedObjectIds: ['basketball', 'wood_box', 'rubber_duck', 'watermelon', 'pencil'],
    goalText: 'Kumpulkan dan daratkan minimal 5 benda sekaligus di Venus!',
    hintText: 'Ambil 5 benda dari rak bawah lalu jatuhkan ke permukaan.',
    minObjectsLanded: 5,
  },
];
