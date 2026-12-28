import { CircuitComponent, Point, TerminalDef, Wire } from './types';
import { getCatalogEntry } from './catalog';

export const GRID_SIZE = 20;

export function snapToGrid(value: number, gridSize = GRID_SIZE): number {
  return Math.round(value / gridSize) * gridSize;
}

export function rotatePoint(x: number, y: number, rotationDeg: number): Point {
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.round(Math.cos(rad));
  const sin = Math.round(Math.sin(rad));
  return {
    x: x * cos - y * sin,
    y: x * sin + y * cos,
  };
}

export function getTerminalWorldPos(
  comp: CircuitComponent,
  term: TerminalDef
): Point {
  const r = rotatePoint(term.x, term.y, comp.rotation);
  return { x: comp.x + r.x, y: comp.y + r.y };
}

export function getComponentTerminalsWorld(
  comp: CircuitComponent
): Array<TerminalDef & { wx: number; wy: number }> {
  const entry = getCatalogEntry(comp.type);
  return entry.terminals.map((t) => {
    const p = getTerminalWorldPos(comp, t);
    return { ...t, wx: p.x, wy: p.y };
  });
}

export function getWirePoints(
  wire: Wire,
  compMap: Map<string, CircuitComponent>
): Point[] {
  const fromComp = compMap.get(wire.fromCompId);
  const toComp = compMap.get(wire.toCompId);
  if (!fromComp || !toComp) return [];
  const fromEntry = getCatalogEntry(fromComp.type);
  const toEntry = getCatalogEntry(toComp.type);
  const fromTerm = fromEntry.terminals.find((t) => t.id === wire.fromTermId);
  const toTerm = toEntry.terminals.find((t) => t.id === wire.toTermId);
  if (!fromTerm || !toTerm) return [];

  const a = getTerminalWorldPos(fromComp, fromTerm);
  const b = getTerminalWorldPos(toComp, toTerm);

  if (wire.waypoints && wire.waypoints.length > 0) {
    return [a, ...wire.waypoints, b];
  }

  if (wire.style === 'straight' || Math.abs(a.x - b.x) < 2 || Math.abs(a.y - b.y) < 2) {
    return [a, b];
  }

  // Orthogonal routing: L-shape or Z-shape depending on terminal exit direction
  const aExitX = Math.abs(fromTerm.x) >= Math.abs(fromTerm.y);
  const aDir = rotatePoint(aExitX ? 1 : 0, aExitX ? 0 : 1, fromComp.rotation);
  const bExitX = Math.abs(toTerm.x) >= Math.abs(toTerm.y);
  const bDir = rotatePoint(bExitX ? 1 : 0, bExitX ? 0 : 1, toComp.rotation);

  if (Math.abs(aDir.x) > 0.5 && Math.abs(bDir.x) > 0.5) {
    const midX = snapToGrid((a.x + b.x) / 2);
    return [a, { x: midX, y: a.y }, { x: midX, y: b.y }, b];
  }
  if (Math.abs(aDir.y) > 0.5 && Math.abs(bDir.y) > 0.5) {
    const midY = snapToGrid((a.y + b.y) / 2);
    return [a, { x: a.x, y: midY }, { x: b.x, y: midY }, b];
  }
  if (Math.abs(aDir.x) > 0.5) {
    return [a, { x: b.x, y: a.y }, b];
  }
  return [a, { x: a.x, y: b.y }, b];
}

export function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function hitTestWire(
  p: Point,
  wire: Wire,
  compMap: Map<string, CircuitComponent>,
  threshold = 10
): boolean {
  const pts = getWirePoints(wire, compMap);
  for (let i = 0; i < pts.length - 1; i++) {
    if (distToSegment(p, pts[i], pts[i + 1]) <= threshold) return true;
  }
  return false;
}

export function getPolylineLength(pts: Point[]): number {
  let len = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    len += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
  }
  return len;
}

export function samplePolyline(pts: Point[], dist: number): { point: Point; angle: number } {
  if (pts.length === 0) return { point: { x: 0, y: 0 }, angle: 0 };
  if (pts.length === 1) return { point: pts[0], angle: 0 };
  let rem = Math.max(0, dist);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (seg < 1e-6) continue;
    if (rem <= seg || i === pts.length - 2) {
      const t = Math.min(1, rem / seg);
      return {
        point: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t },
        angle: Math.atan2(b.y - a.y, b.x - a.x),
      };
    }
    rem -= seg;
  }
  return { point: pts[pts.length - 1], angle: 0 };
}

export function getCircuitBounds(components: CircuitComponent[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  if (components.length === 0) {
    return { minX: -200, minY: -150, maxX: 200, maxY: 150 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of components) {
    const e = getCatalogEntry(c.type);
    const pad = Math.max(e.width, e.height) / 2 + 24;
    minX = Math.min(minX, c.x - pad);
    minY = Math.min(minY, c.y - pad);
    maxX = Math.max(maxX, c.x + pad);
    maxY = Math.max(maxY, c.y + pad);
  }
  return { minX, minY, maxX, maxY };
}
