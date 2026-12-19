import type {
  LessonDefinition,
  LessonEvaluation,
  LessonId,
  LessonProgressRecord,
} from './types';

export const LESSONS: LessonDefinition[] = [
  {
    id: 'free',
    code: 'BEBAS',
    title: 'Jelajah Bebas',
    shortTitle: 'Jelajah Bebas',
    description: 'Eksplorasi jalan raya, bundaran, tanjakan, turunan, dan area parkir sesuka hati.',
    spawn: { x: 3.0, z: 46.0, heading: 0, engineOn: false, gear: 'P', handbrake: true },
    speedLimitKmh: 40,
  },
  {
    id: 'mode1_intro',
    code: 'MODE 1',
    title: 'Pengenalan Mobil',
    shortTitle: 'Pengenalan Mobil',
    description: 'Kenali mesin, setir, pedal gas/rem, transmisi, lampu sein, dan klakson.',
    spawn: { x: 3.0, z: 46.0, heading: 0, engineOn: false, gear: 'P', handbrake: true },
    speedLimitKmh: 40,
  },
  {
    id: 'mode2_start',
    code: 'MODE 2',
    title: 'Mulai Berjalan',
    shortTitle: 'Mulai Berjalan',
    description: 'Nyalakan mesin, pindah ke D, lepas rem tangan, melaju halus lalu berhenti aman.',
    spawn: { x: 3.0, z: 48.0, heading: 0, engineOn: false, gear: 'P', handbrake: true },
    speedLimitKmh: 40,
    checkpoints: [
      { x: 3.0, z: 24.0, radius: 4.5, label: 'Melaju lurus hingga tanda berhenti' },
    ],
  },
  {
    id: 'mode3_turn',
    code: 'MODE 3',
    title: 'Teknik Belok & Sein',
    shortTitle: 'Belok & Sein',
    description: 'Gunakan lampu sein, kurangi kecepatan sebelum persimpangan, dan jaga jalur.',
    spawn: { x: 3.0, z: 44.0, heading: 0, engineOn: true, gear: 'D', handbrake: false },
    speedLimitKmh: 40,
    checkpoints: [
      { x: 14.0, z: 3.0, radius: 5.5, label: 'Belok kanan melewati bundaran', requireSignal: 'right' },
      { x: 46.0, z: 3.0, radius: 5.5, label: 'Lurus di jalur kanan menuju persimpangan' },
      { x: 57.0, z: -18.0, radius: 6.0, label: 'Belok kiri menaiki tanjakan', requireSignal: 'left' },
    ],
  },
  {
    id: 'mode4_reverse',
    code: 'MODE 4',
    title: 'Latihan Mundur',
    shortTitle: 'Mundur & Spion',
    description: 'Hentikan mobil, pindah ke R, pantau kaca spion, dan mundur perlahan tanpa tabrakan.',
    spawn: { x: 24.0, z: 28.0, heading: 0, engineOn: true, gear: 'D', handbrake: false },
    speedLimitKmh: 20,
    checkpoints: [
      { x: 24.0, z: 42.0, radius: 4.2, label: 'Mundur perlahan menuju garis belakang' },
    ],
  },
  {
    id: 'mode5_straight',
    code: 'MODE 5A',
    title: 'Parkir Lurus',
    shortTitle: 'Parkir Lurus',
    description: 'Masukkan mobil lurus ke dalam kotak putih, lalu aktifkan P dan rem tangan.',
    spawn: { x: 24.0, z: 48.0, heading: 0, engineOn: true, gear: 'D', handbrake: false },
    speedLimitKmh: 20,
    parkingBayId: 'bay_straight',
  },
  {
    id: 'mode5_reverse',
    code: 'MODE 5B',
    title: 'Parkir Mundur',
    shortTitle: 'Parkir Mundur',
    description: 'Posisikan mobil lalu mundur dengan gigi R ke kotak parkir menggunakan spion.',
    spawn: { x: 31.0, z: 20.0, heading: Math.PI, engineOn: true, gear: 'D', handbrake: false },
    speedLimitKmh: 20,
    parkingBayId: 'bay_reverse',
  },
  {
    id: 'mode5_parallel',
    code: 'MODE 5C',
    title: 'Parkir Paralel',
    shortTitle: 'Parkir Paralel',
    description: 'Lakukan manuver parkir paralel di antara dua mobil menggunakan spion dan gigi R.',
    spawn: { x: 32.0, z: 25.0, heading: Math.PI / 2, engineOn: true, gear: 'D', handbrake: false },
    speedLimitKmh: 20,
    parkingBayId: 'bay_parallel',
  },
  {
    id: 'mode5_between',
    code: 'MODE 5D',
    title: 'Parkir Antara 2 Mobil',
    shortTitle: 'Antara 2 Mobil',
    description: 'Arahkan kendaraan dengan hati-hati ke celah sempit di antara dua mobil.',
    spawn: { x: 40.0, z: 48.0, heading: 0, engineOn: true, gear: 'D', handbrake: false },
    speedLimitKmh: 20,
    parkingBayId: 'bay_between',
  },
  {
    id: 'mode5_box',
    code: 'MODE 5E',
    title: 'Parkir Area Toko',
    shortTitle: 'Parkir Toko',
    description: 'Parkir rapi di area pertokoan sebelah barat bundaran tanpa menyentuh mobil lain.',
    spawn: { x: -28.0, z: 48.0, heading: 0, engineOn: true, gear: 'D', handbrake: false },
    speedLimitKmh: 20,
    parkingBayId: 'bay_box',
  },
  {
    id: 'mode6_highway',
    code: 'MODE 6',
    title: 'Berkendara di Jalan Raya',
    shortTitle: 'Jalan Raya',
    description: 'Ikuti marka jalan, berhenti saat lampu merah, jaga batas kecepatan, dan hindari tabrakan.',
    spawn: { x: -38.0, z: 63.0, heading: -Math.PI / 2, engineOn: true, gear: 'D', handbrake: false },
    speedLimitKmh: 60,
    checkpoints: [
      { x: 18.0, z: 63.0, radius: 6.5, label: 'Lewati lampu lalu lintas selatan saat hijau' },
      { x: 63.0, z: 32.0, radius: 6.5, label: 'Belok kiri ke jalan raya timur', requireSignal: 'left' },
      { x: 63.0, z: -30.0, radius: 6.5, label: 'Kontrol kecepatan di tanjakan dan turunan' },
      { x: 20.0, z: -63.0, radius: 6.5, label: 'Masuk jalur utara menuju garis finis', requireSignal: 'left' },
    ],
  },
];

export function getLessonById(id: LessonId): LessonDefinition {
  return LESSONS.find((l) => l.id === id) ?? LESSONS[0];
}

export function getNextLessonId(id: LessonId): LessonId | null {
  const idx = LESSONS.findIndex((l) => l.id === id);
  if (idx < 0 || idx >= LESSONS.length - 1) return null;
  return LESSONS[idx + 1].id;
}

export function calculateEvaluation(params: {
  lessonId: LessonId;
  durationSec: number;
  collisions: number;
  signalCompliance: number; // 0..100
  redLightViolations: number;
  overspeedSeconds: number;
  hardBrakeCount: number;
  parkingScore: number | null;
}): LessonEvaluation {
  const lesson = getLessonById(params.lessonId);
  const signals = Math.max(0, Math.min(100, Math.round(params.signalCompliance)));
  const signs = Math.max(0, Math.min(100, Math.round(100 - params.redLightViolations * 35)));
  const speed = Math.max(0, Math.min(100, Math.round(100 - params.overspeedSeconds * 6)));
  const braking = Math.max(0, Math.min(100, Math.round(100 - params.hardBrakeCount * 10)));
  const safety = Math.max(0, Math.min(100, Math.round(100 - params.collisions * 25)));
  const parking = params.parkingScore !== null ? Math.max(0, Math.min(100, Math.round(params.parkingScore))) : null;

  let totalScore: number;
  if (parking !== null) {
    totalScore = Math.round(
      parking * 0.48 + safety * 0.24 + braking * 0.12 + speed * 0.08 + signals * 0.08
    );
  } else {
    totalScore = Math.round(
      safety * 0.30 + signals * 0.22 + signs * 0.18 + speed * 0.15 + braking * 0.15
    );
  }
  totalScore = Math.max(0, Math.min(100, totalScore));

  const grade: 'A' | 'B' | 'C' | 'D' =
    totalScore >= 88 ? 'A' : totalScore >= 75 ? 'B' : totalScore >= 60 ? 'C' : 'D';
  const passed = totalScore >= 60 && params.collisions < 4;

  const tips: string[] = [];
  if (signals < 80) tips.push('Aktifkan lampu sein sebelum berbelok atau berpindah jalur.');
  if (signs < 85) tips.push('Perhatikan lampu merah di persimpangan dan berhenti di belakang garis.');
  if (speed < 80) tips.push(`Jaga kecepatan sesuai batas ${lesson.speedLimitKmh} km/jam.`);
  if (braking < 80) tips.push('Lakukan pengereman lebih awal dan bertahap.');
  if (params.collisions > 0) tips.push('Gunakan kaca spion dan kurangi kecepatan di area sempit.');
  if (parking !== null && parking < 80) tips.push('Luruskan sudut mobil di tengah garis putih sebelum pindah ke P.');
  if (tips.length === 0) tips.push('Pertahankan kontrol halus, fokus pada spion, dan patuhi rambu.');

  let instructorNote = 'Latihan selesai. Terus berlatih agar semakin percaya diri.';
  if (grade === 'A') {
    instructorNote = 'Luar biasa! Kontrol kendaraan sangat halus dan disiplin.';
  } else if (grade === 'B') {
    instructorNote = 'Bagus sekali! Sedikit perbaikan lagi untuk nilai sempurna.';
  } else if (grade === 'C') {
    instructorNote = 'Cukup baik, perhatikan catatan instruktur untuk latihan berikutnya.';
  } else {
    instructorNote = 'Jangan menyerah, ulangi perlahan dan prioritaskan keselamatan.';
  }

  return {
    lessonId: params.lessonId,
    title: lesson.title,
    passed,
    totalScore,
    grade,
    durationSec: Math.round(params.durationSec),
    collisions: params.collisions,
    breakdown: {
      signals,
      signs,
      speed,
      braking,
      safety,
      parking,
    },
    instructorNote,
    tips: tips.slice(0, 3),
  };
}

const PROGRESS_KEY = 'vexel_drive_school_progress_v1';

export function loadProgress(): Partial<Record<LessonId, LessonProgressRecord>> {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<Record<LessonId, LessonProgressRecord>>;
  } catch {
    return {};
  }
}

export function saveLessonResult(
  lessonId: LessonId,
  score: number,
  passed: boolean
): Partial<Record<LessonId, LessonProgressRecord>> {
  const all = loadProgress();
  const prev = all[lessonId];
  all[lessonId] = {
    bestScore: Math.max(prev?.bestScore ?? 0, score),
    completed: Boolean(prev?.completed || passed),
    attempts: (prev?.attempts ?? 0) + 1,
  };
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors
  }
  return all;
}
