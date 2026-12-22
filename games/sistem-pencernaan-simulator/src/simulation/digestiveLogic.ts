/**
 * Pure domain logic for the 3D Human Digestive System simulation.
 * Verifies stage mapping, bolus physical transformations, and absorption curves.
 */

export interface DigestiveStage {
  id: string;
  index: number;
  name: string;
  organName: string;
  range: [number, number]; // normalized [0, 1]
  jumpProgress: number;
  duration: string;
  digestionType: string;
  enzymes: string;
  summary: string;
  accentColor: string;
}

export const DIGESTIVE_STAGES: DigestiveStage[] = [
  {
    id: 'mouth',
    index: 1,
    name: 'Tahap 1: Ingesti & Pencernaan Awal',
    organName: 'Mulut, Gigi & Lidah',
    range: [0.0, 0.1],
    jumpProgress: 0.04,
    duration: '10 – 30 detik',
    digestionType: 'Mekanik & Kimiawi',
    enzymes: 'Enzim Amilase (Ptialin) dalam air liur',
    summary:
      'Gigi mengunyah makanan menjadi potongan kecil sementara lidah mencampurnya dengan air liur membentuk bolus lunak. Enzim amilase mulai memecah karbohidrat kompleks menjadi maltosa.',
    accentColor: '#fb7185',
  },
  {
    id: 'esophagus',
    index: 2,
    name: 'Tahap 2: Menelan & Gerak Peristaltik',
    organName: 'Kerongkongan (Esofagus)',
    range: [0.1, 0.23],
    jumpProgress: 0.16,
    duration: '5 – 10 detik',
    digestionType: 'Mekanik (Peristaltik)',
    enzymes: 'Lendir pelumas (mukus), tanpa enzim pencerna',
    summary:
      'Otot polos dinding kerongkongan berkontraksi bergelombang (gerak peristaltik) untuk mendorong gumpalan bolus turun menuju lambung melewati sfingter esofagus bawah.',
    accentColor: '#f87171',
  },
  {
    id: 'stomach',
    index: 3,
    name: 'Tahap 3: Pengadukan & Pencernaan Asam',
    organName: 'Lambung',
    range: [0.23, 0.4],
    jumpProgress: 0.31,
    duration: '2 – 4 jam',
    digestionType: 'Mekanik & Kimiawi',
    enzymes: 'Asam Klorida (HCl), Enzim Pepsin & Renin',
    summary:
      'Kontraksi otot lambung mengaduk makanan bersama asam HCl pembunuh kuman dan enzim pepsin pemecah protein. Makanan berubah menjadi bubur asam lunak bernama kimus (chyme).',
    accentColor: '#ef4444',
  },
  {
    id: 'small_intestine',
    index: 4,
    name: 'Tahap 4: Pencernaan Lanjut & Penyerapan Nutrisi',
    organName: 'Usus Halus (Duodenum, Jejunum, Ileum)',
    range: [0.4, 0.7],
    jumpProgress: 0.55,
    duration: '3 – 5 jam',
    digestionType: 'Kimiawi & Absorpsi Nutrisi',
    enzymes: 'Tripsin, Lipase, Amilase Pankreas, Empedu & Sukrase',
    summary:
      'Kimus dicerna sempurna oleh enzim pankreas dan empedu. Jutaan vili (jonjot usus) di dinding usus halus menyerap glukosa, asam amino, asam lemak, dan vitamin ke peredaran darah.',
    accentColor: '#fb923c',
  },
  {
    id: 'large_intestine',
    index: 5,
    name: 'Tahap 5: Penyerapan Air & Pembentukan Feses',
    organName: 'Usus Besar (Kolon)',
    range: [0.7, 0.9],
    jumpProgress: 0.8,
    duration: '12 – 24 jam',
    digestionType: 'Penyerapan Air & Fermentasi Bakteri',
    enzymes: 'Mikrobiota kolon (bakteri baik) & mukus pelindung',
    summary:
      'Sisa makanan yang tidak tercerna mengalami penyerapan air dan elektrolit secara intensif. Bakteri kolon mensintesis vitamin K sambil memadatkan ampas menjadi feses.',
    accentColor: '#c084fc',
  },
  {
    id: 'rectum',
    index: 6,
    name: 'Tahap 6: Penyimpanan & Pengeluaran Sisa',
    organName: 'Rektum & Anus',
    range: [0.9, 1.0],
    jumpProgress: 0.95,
    duration: 'Bervariasi hingga defekasi',
    digestionType: 'Ekskresi / Defekasi',
    enzymes: 'Tidak ada pencernaan kimiawi',
    summary:
      'Feses padat ditampung sementara di rektum hingga reseptor regangan memicu refleks pengeluaran (defekasi) melalui otot sfingter anus keluar dari tubuh.',
    accentColor: '#a78bfa',
  },
];

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function getStageForProgress(progress: number): DigestiveStage {
  const t = clamp01(progress);
  for (let i = 0; i < DIGESTIVE_STAGES.length; i++) {
    const stage = DIGESTIVE_STAGES[i];
    const isLast = i === DIGESTIVE_STAGES.length - 1;
    if (t >= stage.range[0] && (t < stage.range[1] || (isLast && t <= stage.range[1]))) {
      return stage;
    }
  }
  return DIGESTIVE_STAGES[0];
}

export interface BolusVisualState {
  stageId: string;
  chunkScale: number; // Relative scale of food particles
  chunkSpread: number; // Separation between chewed chunks
  roughness: number; // Surface wetness (0.2 = wet chyme, 0.85 = dry solid stool)
  elongationZ: number; // Peristaltic/coil elongation along tangent
  chewIntensity: number; // 0..1 active chewing oscillation
  churnIntensity: number; // 0..1 active stomach churning
  nutrientRate: number; // 0..1 nutrient absorption emission
  waterRate: number; // 0..1 water absorption emission
  colorHex: [number, number, number]; // RGB 0..1
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

function lerpRgb(
  c1: [number, number, number],
  c2: [number, number, number],
  t: number
): [number, number, number] {
  const k = clamp01(t);
  return [lerp(c1[0], c2[0], k), lerp(c1[1], c2[1], k), lerp(c1[2], c2[2], k)];
}

export function computeBolusState(progress: number): BolusVisualState {
  const t = clamp01(progress);
  const stage = getStageForProgress(t);

  // Colors across digestive phases (RGB 0..1)
  const colMouth: [number, number, number] = [0.96, 0.65, 0.14]; // Warm golden food
  const colBolus: [number, number, number] = [0.89, 0.66, 0.32]; // Moist chewed bolus
  const colChyme: [number, number, number] = [0.82, 0.72, 0.33]; // Acidic pale chyme
  const colSmall: [number, number, number] = [0.72, 0.56, 0.27]; // Absorbing chyme
  const colColon: [number, number, number] = [0.48, 0.31, 0.16]; // Compacting stool
  const colFeces: [number, number, number] = [0.34, 0.21, 0.11]; // Formed feces

  if (t < 0.1) {
    const local = t / 0.1;
    return {
      stageId: stage.id,
      chunkScale: lerp(1.18, 0.72, local),
      chunkSpread: lerp(1.0, 0.38, local),
      roughness: lerp(0.55, 0.28, local),
      elongationZ: 1.0,
      chewIntensity: 1.0 - local * 0.3,
      churnIntensity: 0,
      nutrientRate: 0,
      waterRate: 0,
      colorHex: lerpRgb(colMouth, colBolus, local),
    };
  }
  if (t < 0.23) {
    const local = (t - 0.1) / 0.13;
    return {
      stageId: stage.id,
      chunkScale: 0.72,
      chunkSpread: 0.34,
      roughness: 0.26,
      elongationZ: 1.35,
      chewIntensity: 0,
      churnIntensity: 0,
      nutrientRate: 0,
      waterRate: 0,
      colorHex: lerpRgb(colBolus, colBolus, local),
    };
  }
  if (t < 0.4) {
    const local = (t - 0.23) / 0.17;
    return {
      stageId: stage.id,
      chunkScale: lerp(0.72, 0.88, local),
      chunkSpread: lerp(0.34, 0.62, local),
      roughness: lerp(0.26, 0.18, local),
      elongationZ: lerp(1.3, 0.95, local),
      chewIntensity: 0,
      churnIntensity: Math.sin(local * Math.PI),
      nutrientRate: 0,
      waterRate: 0,
      colorHex: lerpRgb(colBolus, colChyme, local),
    };
  }
  if (t < 0.7) {
    const local = (t - 0.4) / 0.3;
    return {
      stageId: stage.id,
      chunkScale: lerp(0.75, 0.56, local),
      chunkSpread: lerp(0.5, 0.32, local),
      roughness: lerp(0.22, 0.36, local),
      elongationZ: 1.45,
      chewIntensity: 0,
      churnIntensity: 0,
      nutrientRate: Math.sin(local * Math.PI),
      waterRate: 0,
      colorHex: lerpRgb(colChyme, colSmall, local),
    };
  }
  if (t < 0.9) {
    const local = (t - 0.7) / 0.2;
    return {
      stageId: stage.id,
      chunkScale: lerp(0.56, 0.68, local),
      chunkSpread: lerp(0.32, 0.16, local),
      roughness: lerp(0.38, 0.84, local),
      elongationZ: 1.25,
      chewIntensity: 0,
      churnIntensity: 0,
      nutrientRate: 0,
      waterRate: Math.sin(local * Math.PI),
      colorHex: lerpRgb(colSmall, colColon, local),
    };
  }
  const local = (t - 0.9) / 0.1;
  return {
    stageId: stage.id,
    chunkScale: 0.68,
    chunkSpread: 0.14,
    roughness: 0.88,
    elongationZ: 1.3,
    chewIntensity: 0,
    churnIntensity: 0,
    nutrientRate: 0,
    waterRate: 0,
    colorHex: lerpRgb(colColon, colFeces, local),
  };
}
