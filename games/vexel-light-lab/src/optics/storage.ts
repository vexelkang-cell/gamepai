import type { OpticalItem, SavedExperiment } from './types';

const STORAGE_SAVED_KEY = 'vexel_light_lab_saved_v1';
const STORAGE_AUTOSAVE_KEY = 'vexel_light_lab_autosave_v1';

export function loadSavedExperiments(): SavedExperiment[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export function saveExperimentList(list: SavedExperiment[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function saveNewExperiment(
  name: string,
  items: OpticalItem[]
): SavedExperiment {
  const current = loadSavedExperiments();
  const entry: SavedExperiment = {
    id: `exp_${Date.now().toString(36)}`,
    name: name.trim() || 'Eksperimen Tanpa Nama',
    updatedAt: Date.now(),
    items: structuredClone(items),
  };
  saveExperimentList([entry, ...current]);
  return entry;
}

export function deleteSavedExperiment(id: string): SavedExperiment[] {
  const next = loadSavedExperiments().filter((e) => e.id !== id);
  saveExperimentList(next);
  return next;
}

export function autosaveWorkspace(items: OpticalItem[]): void {
  try {
    window.localStorage.setItem(STORAGE_AUTOSAVE_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors
  }
}

export function loadAutosavedWorkspace(): OpticalItem[] | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function cloneItems(items: OpticalItem[]): OpticalItem[] {
  return items.map((item) => ({ ...item }));
}
