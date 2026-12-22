import { MaterialId, MaterialSpec } from './types';

export const UNIT_PX = 60;
export const DECK_Y = 0;

export const MATERIAL_ORDER: MaterialId[] = [
  'road',
  'steel_short',
  'steel_med',
  'steel_long',
  'cable',
  'pillar',
];

export const MATERIALS: Record<MaterialId, MaterialSpec> = {
  road: {
    id: 'road',
    name: 'Jalan Jembatan',
    shortName: 'Jalan',
    description: 'Permukaan lintasan kendaraan',
    cost: 120,
    baseLengthUnits: 1,
    minLengthPx: 36,
    maxLengthPx: 142,
    massPerUnit: 2.2,
    stiffness: 0.94,
    tensionLimit: 1250,
    compressionLimit: 1180,
    tensionOnly: false,
    isRoad: true,
    thickness: 12,
    color: '#3B424C',
    accentColor: '#EAB308',
  },
  steel_short: {
    id: 'steel_short',
    name: 'Baja Pendek',
    shortName: 'Pendek',
    description: 'Rangka kecil 1 unit, sangat kaku',
    cost: 65,
    baseLengthUnits: 1,
    minLengthPx: 28,
    maxLengthPx: 96,
    massPerUnit: 0.95,
    stiffness: 0.96,
    tensionLimit: 1550,
    compressionLimit: 1480,
    tensionOnly: false,
    isRoad: false,
    thickness: 7,
    color: '#C87B28',
    accentColor: '#F3B45A',
  },
  steel_med: {
    id: 'steel_med',
    name: 'Baja Sedang',
    shortName: 'Sedang',
    description: 'Struktur utama 2 unit',
    cost: 110,
    baseLengthUnits: 2,
    minLengthPx: 32,
    maxLengthPx: 156,
    massPerUnit: 1.2,
    stiffness: 0.92,
    tensionLimit: 1380,
    compressionLimit: 1180,
    tensionOnly: false,
    isRoad: false,
    thickness: 8.5,
    color: '#4F6272',
    accentColor: '#9FB3C8',
  },
  steel_long: {
    id: 'steel_long',
    name: 'Baja Panjang',
    shortName: 'Panjang',
    description: 'Bentang jauh 3 unit, rawan tekuk',
    cost: 155,
    baseLengthUnits: 3,
    minLengthPx: 42,
    maxLengthPx: 218,
    massPerUnit: 1.45,
    stiffness: 0.87,
    tensionLimit: 1280,
    compressionLimit: 920,
    tensionOnly: false,
    isRoad: false,
    thickness: 9.5,
    color: '#34495E',
    accentColor: '#7FA3C1',
  },
  cable: {
    id: 'cable',
    name: 'Kabel Baja',
    shortName: 'Kabel',
    description: 'Khusus gaya tarik jembatan gantung',
    cost: 90,
    baseLengthUnits: 2.5,
    minLengthPx: 36,
    maxLengthPx: 292,
    massPerUnit: 0.55,
    stiffness: 0.9,
    tensionLimit: 1950,
    compressionLimit: 0,
    tensionOnly: true,
    isRoad: false,
    thickness: 3.5,
    color: '#1F2933',
    accentColor: '#CBD2D9',
  },
  pillar: {
    id: 'pillar',
    name: 'Tiang Penyangga',
    shortName: 'Tiang',
    description: 'Penopang tekan berat vertikal/miring',
    cost: 190,
    baseLengthUnits: 2.5,
    minLengthPx: 40,
    maxLengthPx: 280,
    massPerUnit: 2.4,
    stiffness: 0.97,
    tensionLimit: 1400,
    compressionLimit: 2450,
    tensionOnly: false,
    isRoad: false,
    thickness: 12.5,
    color: '#7B8794',
    accentColor: '#D9E2EC',
  },
};

export function pickSteelOrKeep(
  selected: MaterialId,
  lengthPx: number,
): MaterialId {
  return selected;
}

export function getStressColor(stress: number, broken: boolean): string {
  if (broken) return '#64748B';
  if (stress < 0.42) return '#22C55E';
  if (stress < 0.68) return '#EAB308';
  if (stress < 0.86) return '#F97316';
  return '#EF4444';
}
