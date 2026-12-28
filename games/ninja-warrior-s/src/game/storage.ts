import type { GameSettings, LevelDef, MedalType, SaveData } from './types';

export const STORAGE_KEY = 'ninja_warrior_water_challenge_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  sfxEnabled: true,
  musicEnabled: true,
  sfxVolume: 0.85,
  musicVolume: 0.55,
  cameraMode: 'normal',
  sensitivity: 1.0,
};

export function createDefaultSaveData(): SaveData {
  return {
    levels: {
      1: { unlocked: true, bestTime: null, medal: 'none', completedCount: 0 },
      2: { unlocked: false, bestTime: null, medal: 'none', completedCount: 0 },
      3: { unlocked: false, bestTime: null, medal: 'none', completedCount: 0 },
    },
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function medalRank(medal: MedalType): number {
  switch (medal) {
    case 'gold':
      return 3;
    case 'silver':
      return 2;
    case 'bronze':
      return 1;
    default:
      return 0;
  }
}

export function computeMedal(time: number, level: Pick<LevelDef, 'goldTime' | 'silverTime' | 'bronzeTime'>): MedalType {
  if (!Number.isFinite(time) || time <= 0) return 'none';
  if (time <= level.goldTime) return 'gold';
  if (time <= level.silverTime) return 'silver';
  if (time <= level.bronzeTime) return 'bronze';
  return 'bronze';
}

export function getMedalLabel(medal: MedalType): string {
  switch (medal) {
    case 'gold':
      return 'Emas';
    case 'silver':
      return 'Perak';
    case 'bronze':
      return 'Perunggu';
    default:
      return 'Belum Ada';
  }
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalTenths = Math.floor(safe * 10 + 1e-6);
  const tenths = totalTenths % 10;
  const totalSecs = Math.floor(totalTenths / 10);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return `${mm}:${ss}.${tenths}`;
}

export function loadSaveData(): SaveData {
  const defaults = createDefaultSaveData();
  try {
    if (typeof window === 'undefined' || !window.localStorage) return defaults;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const merged: SaveData = {
      levels: { ...defaults.levels },
      settings: {
        ...defaults.settings,
        ...(parsed.settings ?? {}),
      },
    };
    for (const id of [1, 2, 3]) {
      const saved = parsed.levels?.[id];
      if (saved) {
        merged.levels[id] = {
          unlocked: id === 1 ? true : Boolean(saved.unlocked),
          bestTime: typeof saved.bestTime === 'number' && Number.isFinite(saved.bestTime) ? saved.bestTime : null,
          medal:
            saved.medal === 'gold' || saved.medal === 'silver' || saved.medal === 'bronze'
              ? saved.medal
              : 'none',
          completedCount: typeof saved.completedCount === 'number' ? Math.max(0, Math.floor(saved.completedCount)) : 0,
        };
      }
    }
    merged.settings.sfxVolume = Math.max(0, Math.min(1, Number(merged.settings.sfxVolume) || 0.85));
    merged.settings.musicVolume = Math.max(0, Math.min(1, Number(merged.settings.musicVolume) || 0.55));
    merged.settings.sensitivity = Math.max(0.6, Math.min(1.6, Number(merged.settings.sensitivity) || 1.0));
    if (
      merged.settings.cameraMode !== 'normal' &&
      merged.settings.cameraMode !== 'close' &&
      merged.settings.cameraMode !== 'high'
    ) {
      merged.settings.cameraMode = 'normal';
    }
    return merged;
  } catch {
    return defaults;
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function recordLevelCompletion(
  current: SaveData,
  levelId: number,
  clearTime: number,
  earnedMedal: MedalType,
  totalLevels: number
): { next: SaveData; isNewRecord: boolean; unlockedNext: boolean } {
  const prev = current.levels[levelId] ?? {
    unlocked: true,
    bestTime: null,
    medal: 'none' as MedalType,
    completedCount: 0,
  };
  const isNewRecord = prev.bestTime === null || clearTime < prev.bestTime;
  const bestMedal = medalRank(earnedMedal) > medalRank(prev.medal) ? earnedMedal : prev.medal;

  const nextLevels = { ...current.levels };
  nextLevels[levelId] = {
    unlocked: true,
    bestTime: isNewRecord ? clearTime : prev.bestTime,
    medal: bestMedal,
    completedCount: prev.completedCount + 1,
  };

  let unlockedNext = false;
  const nextId = levelId + 1;
  if (nextId <= totalLevels) {
    const existingNext = nextLevels[nextId] ?? {
      unlocked: false,
      bestTime: null,
      medal: 'none' as MedalType,
      completedCount: 0,
    };
    if (!existingNext.unlocked) {
      unlockedNext = true;
    }
    nextLevels[nextId] = {
      ...existingNext,
      unlocked: true,
    };
  }

  return {
    next: {
      ...current,
      levels: nextLevels,
    },
    isNewRecord,
    unlockedNext,
  };
}
