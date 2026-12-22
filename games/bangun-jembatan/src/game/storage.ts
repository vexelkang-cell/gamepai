import { LEVELS } from './levels';
import { Blueprint, LevelProgress } from './types';

const PROGRESS_KEY = 'vexel_bridge_progress_v1';
const BLUEPRINTS_KEY = 'vexel_bridge_blueprints_v1';
const SOUND_KEY = 'vexel_bridge_sound_v1';

export type ProgressMap = Record<number, LevelProgress>;

export function createDefaultProgress(): ProgressMap {
  const map: ProgressMap = {};
  for (const level of LEVELS) {
    map[level.id] = {
      unlocked: level.id === 1,
      stars: 0,
      bestCost: null,
      bestMaxLoadKg: 0,
      bestDamagePercent: 100,
      completed: false,
    };
  }
  return map;
}

export function loadProgress(): ProgressMap {
  const base = createDefaultProgress();
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<ProgressMap>;
    for (const level of LEVELS) {
      const saved = parsed[level.id];
      if (saved) {
        base[level.id] = {
          unlocked: Boolean(saved.unlocked || level.id === 1),
          stars: Math.max(0, Math.min(3, Number(saved.stars) || 0)),
          bestCost: saved.bestCost ?? null,
          bestMaxLoadKg: Number(saved.bestMaxLoadKg) || 0,
          bestDamagePercent:
            typeof saved.bestDamagePercent === 'number'
              ? saved.bestDamagePercent
              : 100,
          completed: Boolean(saved.completed),
        };
      }
    }
    return base;
  } catch {
    return base;
  }
}

export function saveProgress(progress: ProgressMap): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedBlueprint(levelId: number): Blueprint | null {
  try {
    const raw = localStorage.getItem(BLUEPRINTS_KEY);
    if (!raw) return null;
    const all = JSON.parse(raw) as Record<string, Blueprint>;
    const bp = all[String(levelId)];
    if (!bp || !Array.isArray(bp.nodes) || !Array.isArray(bp.beams)) return null;
    return bp;
  } catch {
    return null;
  }
}

export function saveBlueprint(levelId: number, bp: Blueprint): void {
  try {
    const raw = localStorage.getItem(BLUEPRINTS_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, Blueprint>) : {};
    all[String(levelId)] = bp;
    localStorage.setItem(BLUEPRINTS_KEY, JSON.stringify(all));
  } catch {
    // Ignore quota issues
  }
}

export function loadSoundEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SOUND_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

export function saveSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore
  }
}
