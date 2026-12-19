import type { Vec2 } from './types';

export const EPS = 1e-6;

export function add(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function sub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function scale(v: Vec2, s: number): Vec2 {
  return { x: v.x * s, y: v.y * s };
}

export function dot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y;
}

export function cross(a: Vec2, b: Vec2): number {
  return a.x * b.y - a.y * b.x;
}

export function len(v: Vec2): number {
  return Math.hypot(v.x, v.y);
}

export function lenSq(v: Vec2): number {
  return v.x * v.x + v.y * v.y;
}

export function normalize(v: Vec2): Vec2 {
  const l = Math.hypot(v.x, v.y);
  if (l < EPS) return { x: 1, y: 0 };
  return { x: v.x / l, y: v.y / l };
}

export function perp(v: Vec2): Vec2 {
  return { x: -v.y, y: v.x };
}

export function rotate(v: Vec2, angle: number): Vec2 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

export function localToWorld(origin: Vec2, angle: number, local: Vec2): Vec2 {
  const r = rotate(local, angle);
  return { x: origin.x + r.x, y: origin.y + r.y };
}

export function worldToLocal(origin: Vec2, angle: number, world: Vec2): Vec2 {
  const d = sub(world, origin);
  return rotate(d, -angle);
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function normalizeAngleDeg(deg: number): number {
  let d = deg % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

export interface RayHit {
  t: number;
  point: Vec2;
  normal: Vec2; // unit normal (not necessarily oriented against ray yet)
}

/**
 * Intersect ray P(t) = o + t*d (t > minT) with segment A-B.
 */
export function intersectRaySegment(
  o: Vec2,
  d: Vec2,
  a: Vec2,
  b: Vec2,
  minT = 0.25,
  maxT = Infinity
): RayHit | null {
  const ab = sub(b, a);
  const denom = cross(d, ab);
  if (Math.abs(denom) < 1e-8) return null;

  const ao = sub(a, o);
  const t = cross(ao, ab) / denom;
  const u = cross(ao, d) / denom;

  if (t <= minT || t >= maxT || u < -1e-6 || u > 1 + 1e-6) return null;

  const point = { x: o.x + d.x * t, y: o.y + d.y * t };
  const normal = normalize(perp(ab));
  return { t, point, normal };
}

/**
 * Point-to-segment distance for hit-testing UI selection.
 */
export function distanceToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const ab = sub(b, a);
  const l2 = lenSq(ab);
  if (l2 < EPS) return dist(p, a);
  const t = clamp(dot(sub(p, a), ab) / l2, 0, 1);
  return dist(p, { x: a.x + ab.x * t, y: a.y + ab.y * t });
}

/**
 * Ray intersection with a circle; returns all valid positive hits sorted by t.
 */
export function intersectRayCircle(
  o: Vec2,
  d: Vec2,
  center: Vec2,
  radius: number,
  minT = 0.25,
  maxT = Infinity
): RayHit[] {
  const oc = sub(o, center);
  const b = dot(oc, d);
  const c = dot(oc, oc) - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return [];
  const sqrtDisc = Math.sqrt(disc);
  const hits: RayHit[] = [];
  for (const t of [-b - sqrtDisc, -b + sqrtDisc]) {
    if (t > minT && t < maxT) {
      const point = { x: o.x + d.x * t, y: o.y + d.y * t };
      const normal = normalize(sub(point, center));
      hits.push({ t, point, normal });
    }
  }
  return hits;
}

/**
 * Point-in-polygon using ray-casting (even-odd) rule.
 */
export function pointInPolygon(p: Vec2, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > p.y !== yj > p.y &&
      p.x < ((xj - xi) * (p.y - yi)) / (yj - yi + EPS) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
