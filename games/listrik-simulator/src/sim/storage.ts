import { CircuitData } from './types';

const STORAGE_KEY = 'vexel_electric_lab_circuits_v1';
const AUTOSAVE_KEY = 'vexel_electric_lab_autosave_v1';

export interface SavedCircuitRecord {
  id: string;
  name: string;
  updatedAt: number;
  data: CircuitData;
}

export function listSavedCircuits(): SavedCircuitRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCircuitRecord(data: CircuitData): SavedCircuitRecord[] {
  const list = listSavedCircuits();
  const now = Date.now();
  const clean: CircuitData = {
    ...data,
    updatedAt: now,
  };
  const idx = list.findIndex((r) => r.id === data.id);
  const record: SavedCircuitRecord = { id: data.id, name: data.name, updatedAt: now, data: clean };
  if (idx >= 0) list[idx] = record;
  else list.unshift(record);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore quota error
  }
  return list;
}

export function deleteCircuitRecord(id: string): SavedCircuitRecord[] {
  const list = listSavedCircuits().filter((r) => r.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
  return list;
}

export function renameCircuitRecord(id: string, name: string): SavedCircuitRecord[] {
  const list = listSavedCircuits().map((r) =>
    r.id === id ? { ...r, name, updatedAt: Date.now(), data: { ...r.data, name } } : r
  );
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
  return list;
}

export function duplicateCircuitRecord(id: string): SavedCircuitRecord[] {
  const list = listSavedCircuits();
  const src = list.find((r) => r.id === id);
  if (!src) return list;
  const newId = `ckt_${Date.now()}`;
  const copy: SavedCircuitRecord = {
    id: newId,
    name: `${src.name} (Salinan)`,
    updatedAt: Date.now(),
    data: { ...src.data, id: newId, name: `${src.name} (Salinan)`, updatedAt: Date.now() },
  };
  const updated = [copy, ...list];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function saveAutosave(data: CircuitData) {
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

export function loadAutosave(): CircuitData | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.components) && Array.isArray(parsed.wires)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function exportCircuitJSON(data: CircuitData) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${data.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'vexel_circuit'}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseImportedJSON(text: string): CircuitData | null {
  try {
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.components) || !Array.isArray(parsed.wires)) return null;
    return {
      id: typeof parsed.id === 'string' ? parsed.id : `ckt_${Date.now()}`,
      name: typeof parsed.name === 'string' ? parsed.name : 'Rangkaian Impor',
      components: parsed.components,
      wires: parsed.wires,
      settings: parsed.settings,
      updatedAt: Date.now(),
    };
  } catch {
    return null;
  }
}
