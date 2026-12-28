import { createPresetDesigns } from './catalog';
import { GameSettings, RocketDesign } from './types';

const KEYS = {
  designs: 'rb_jts_designs_v1',
  settings: 'rb_jts_settings_v1',
  missions: 'rb_jts_missions_v1',
  activeDesignId: 'rb_jts_active_design_v1',
};

export const DEFAULT_SETTINGS: GameSettings = {
  graphics: 'sedang',
  soundEnabled: true,
  volume: 0.65,
  controlSensitivity: 1.0,
  defaultCamera: 'chase',
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function loadDesigns(): RocketDesign[] {
  const saved = safeRead<RocketDesign[] | null>(KEYS.designs, null);
  if (saved && Array.isArray(saved) && saved.length > 0) {
    return saved;
  }
  const defaults = createPresetDesigns();
  safeWrite(KEYS.designs, defaults);
  return defaults;
}

export function saveDesigns(designs: RocketDesign[]): void {
  safeWrite(KEYS.designs, designs);
}

export function loadActiveDesignId(designs: RocketDesign[]): string {
  const savedId = safeRead<string>(KEYS.activeDesignId, '');
  if (designs.some((d) => d.id === savedId)) return savedId;
  return designs[0]?.id ?? '';
}

export function saveActiveDesignId(id: string): void {
  safeWrite(KEYS.activeDesignId, id);
}

export function loadSettings(): GameSettings {
  const raw = safeRead<Partial<GameSettings>>(KEYS.settings, {});
  return { ...DEFAULT_SETTINGS, ...raw };
}

export function saveSettings(settings: GameSettings): void {
  safeWrite(KEYS.settings, settings);
}

export function loadCompletedMissions(): string[] {
  const raw = safeRead<unknown>(KEYS.missions, []);
  return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [];
}

export function saveCompletedMissions(missionIds: string[]): void {
  safeWrite(KEYS.missions, missionIds);
}
