import type {
  ExtraOpticalItem,
  LensItem,
  MirrorItem,
  Vec2,
} from './types';
import { clamp, dot, localToWorld, normalize, radToDeg } from './vec2';

/**
 * Spectral bands for Cauchy chromatic dispersion of white light.
 * Reference wavelength = 589 nm (Sodium D-line).
 */
export interface SpectralBand {
  name: string;
  wavelengthNm: number;
  color: string;
  nOffsetFactor: number; // multiplier on dispersion strength
}

export const SPECTRAL_BANDS: SpectralBand[] = [
  { name: 'Merah', wavelengthNm: 680, color: '#ff3b30', nOffsetFactor: -0.68 },
  { name: 'Jingga', wavelengthNm: 610, color: '#ff8a1f', nOffsetFactor: -0.35 },
  { name: 'Kuning', wavelengthNm: 580, color: '#ffe135', nOffsetFactor: -0.1 },
  { name: 'Hijau', wavelengthNm: 530, color: '#2ee56e', nOffsetFactor: 0.25 },
  { name: 'Sian', wavelengthNm: 490, color: '#22d3ee', nOffsetFactor: 0.58 },
  { name: 'Biru', wavelengthNm: 455, color: '#3b82f6', nOffsetFactor: 0.92 },
  { name: 'Ungu', wavelengthNm: 410, color: '#a855f7', nOffsetFactor: 1.32 },
];

/**
 * Determine whether a hex color is close enough to white/broadband
 * to disperse into a visible spectrum inside a dispersive prism.
 */
export function isWhiteLightColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const lum = (r + g + b) / 3;
  return lum >= 205 && maxC - minC <= 45;
}

/**
 * Cauchy-inspired refractive index for a given wavelength (nm).
 */
export function spectralRefractiveIndex(
  baseN: number,
  dispersion: number,
  wavelengthNm?: number
): number {
  if (!wavelengthNm || dispersion <= 0) return baseN;
  const band = SPECTRAL_BANDS.reduce((best, b) =>
    Math.abs(b.wavelengthNm - wavelengthNm) <
    Math.abs(best.wavelengthNm - wavelengthNm)
      ? b
      : best
  );
  return Math.max(1.01, baseN + band.nOffsetFactor * dispersion);
}

/**
 * Multiply RGB channels of light color by a colored glass tint filter.
 */
export function filterLightColor(lightHex: string, filterHex: string): string {
  const parse = (h: string): [number, number, number] => {
    const c = h.replace('#', '');
    if (c.length !== 6) return [255, 255, 255];
    return [
      parseInt(c.slice(0, 2), 16),
      parseInt(c.slice(2, 4), 16),
      parseInt(c.slice(4, 6), 16),
    ];
  };
  const [lr, lg, lb] = parse(lightHex);
  const [fr, fg, fb] = parse(filterHex);
  const r = Math.round((lr * (fr * 0.85 + 38)) / 255);
  const g = Math.round((lg * (fg * 0.85 + 38)) / 255);
  const b = Math.round((lb * (fb * 0.85 + 38)) / 255);
  const toHex = (n: number) => clamp(n, 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Law of Reflection: angle of incidence === angle of reflection.
 * `dir` is unit incoming ray direction. `normal` can point either side;
 * it will be oriented to oppose `dir`.
 */
export function reflectRay(
  dir: Vec2,
  normal: Vec2
): { direction: Vec2; orientedNormal: Vec2; angleInDeg: number; angleOutDeg: number } {
  const uDir = normalize(dir);
  let n = normalize(normal);
  if (dot(uDir, n) > 0) {
    n = { x: -n.x, y: -n.y };
  }
  const cosI = clamp(-dot(uDir, n), 0, 1);
  const rx = uDir.x - 2 * dot(uDir, n) * n.x;
  const ry = uDir.y - 2 * dot(uDir, n) * n.y;
  const angleDeg = radToDeg(Math.acos(cosI));
  return {
    direction: normalize({ x: rx, y: ry }),
    orientedNormal: n,
    angleInDeg: angleDeg,
    angleOutDeg: angleDeg,
  };
}

/**
 * Snell's Law: n1 * sin(theta1) = n2 * sin(theta2).
 * Handles Total Internal Reflection (TIR) accurately when sin(theta2) > 1.
 */
export function refractRay(
  dir: Vec2,
  normal: Vec2,
  n1: number,
  n2: number
): {
  direction: Vec2;
  orientedNormal: Vec2;
  angleInDeg: number;
  angleOutDeg: number;
  isTIR: boolean;
} {
  const uDir = normalize(dir);
  let n = normalize(normal);
  if (dot(uDir, n) > 0) {
    n = { x: -n.x, y: -n.y };
  }
  const cosI = clamp(-dot(uDir, n), 0, 1);
  const angleInDeg = radToDeg(Math.acos(cosI));
  const eta = n1 / n2;
  const sinT2 = eta * eta * (1 - cosI * cosI);

  if (sinT2 >= 1 - 1e-9) {
    // Total Internal Reflection
    const rx = uDir.x - 2 * dot(uDir, n) * n.x;
    const ry = uDir.y - 2 * dot(uDir, n) * n.y;
    return {
      direction: normalize({ x: rx, y: ry }),
      orientedNormal: n,
      angleInDeg,
      angleOutDeg: angleInDeg,
      isTIR: true,
    };
  }

  const cosT = Math.sqrt(Math.max(0, 1 - sinT2));
  const tx = eta * uDir.x + (eta * cosI - cosT) * n.x;
  const ty = eta * uDir.y + (eta * cosI - cosT) * n.y;
  const angleOutDeg = radToDeg(Math.acos(clamp(cosT, 0, 1)));
  return {
    direction: normalize({ x: tx, y: ty }),
    orientedNormal: n,
    angleInDeg,
    angleOutDeg,
    isTIR: false,
  };
}

/**
 * Critical angle for Total Internal Reflection (degrees).
 * Returns null if n1 <= n2.
 */
export function criticalAngleDeg(n1: number, n2: number): number | null {
  if (n1 <= n2) return null;
  return radToDeg(Math.asin(n2 / n1));
}

/**
 * Thin lens equation: 1/f = 1/s + 1/s'
 * Returns s' (image distance; positive = real opposite side, negative = virtual same side)
 * and magnification M = -s'/s.
 */
export function computeThinLensImage(
  f: number,
  s: number
): { sPrime: number; magnification: number; isReal: boolean; isInverted: boolean } | null {
  if (Math.abs(f) < 1e-3 || Math.abs(s) < 1e-3) return null;
  const denom = 1 / f - 1 / s;
  if (Math.abs(denom) < 1e-6) return null; // object at focal point -> image at infinity
  const sPrime = 1 / denom;
  const magnification = -sPrime / s;
  return {
    sPrime,
    magnification,
    isReal: sPrime > 0,
    isInverted: magnification < 0,
  };
}

/**
 * Compute world-space polyline vertices representing a mirror's reflective surface.
 * In local coordinates, the mirror runs roughly vertically along y in [-length/2, +length/2],
 * with its shiny front facing +x (right).
 */
export function getMirrorPolyline(item: MirrorItem, segments = 32): Vec2[] {
  const halfLen = (item.length * item.scale) / 2;
  const origin = { x: item.x, y: item.y };
  const pts: Vec2[] = [];

  if (item.kind === 'flat-mirror') {
    pts.push(localToWorld(origin, item.angle, { x: 0, y: -halfLen }));
    pts.push(localToWorld(origin, item.angle, { x: 0, y: halfLen }));
    return pts;
  }

  if (item.kind === 'semicircle-mirror') {
    const r = halfLen;
    for (let i = 0; i <= segments; i++) {
      const a = -Math.PI / 2 + (Math.PI * i) / segments;
      // Opens toward +x (like a concave bowl facing right)
      pts.push(
        localToWorld(origin, item.angle, {
          x: -Math.cos(a) * r + r * 0.45,
          y: Math.sin(a) * r,
        })
      );
    }
    return pts;
  }

  if (item.kind === 'curved-mirror') {
    const bend = item.curveOffset * item.scale;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const u = 1 - t;
      // Quadratic Bezier with control point shifted along x by bend
      const lx = 2 * u * t * bend;
      const ly = u * u * -halfLen + t * t * halfLen;
      pts.push(localToWorld(origin, item.angle, { x: lx, y: ly }));
    }
    return pts;
  }

  // Concave or convex spherical mirror arc
  // Front reflective side faces +x in local coordinates:
  // concave (+1) edges curve forward toward +x forming a bowl opening toward +x;
  // convex (-1) edges curve backward away from +x forming a dome facing +x.
  const curvSign = item.kind === 'concave-mirror' ? 1 : -1;
  const sagMag = Math.max(4, Math.abs(item.curvature) * halfLen * 0.55);
  const R = (halfLen * halfLen + sagMag * sagMag) / (2 * sagMag);
  const thetaMax = Math.asin(clamp(halfLen / R, -0.98, 0.98));

  for (let i = 0; i <= segments; i++) {
    const th = -thetaMax + (2 * thetaMax * i) / segments;
    const ly = R * Math.sin(th);
    const lx = curvSign * (R - R * Math.cos(th));
    pts.push(localToWorld(origin, item.angle, { x: lx, y: ly }));
  }
  return pts;
}

/**
 * Signed focal length for a mirror (positive = concave converging, negative = convex diverging).
 */
export function getMirrorFocalLength(item: MirrorItem): number | null {
  const halfLen = (item.length * item.scale) / 2;
  if (item.kind === 'flat-mirror') return null;
  if (item.kind === 'semicircle-mirror') return halfLen * 0.5;
  if (item.kind === 'curved-mirror') {
    const bend = item.curveOffset * item.scale;
    if (Math.abs(bend) < 3) return null;
    // Approximate vertex radius of curvature for quadratic parabola x = -k y^2 => R = 1/(2k), f = R/2
    const sag = -bend * 0.5; // +x face concave if bend < 0
    return -(halfLen * halfLen) / (4 * sag);
  }
  const sagMag = Math.max(4, Math.abs(item.curvature) * halfLen * 0.55);
  const R = (halfLen * halfLen + sagMag * sagMag) / (2 * sagMag);
  return item.kind === 'concave-mirror' ? R * 0.5 : -R * 0.5;
}

/**
 * Effective signed focal length of a lens (positive = converging, negative = diverging).
 */
export function getLensSignedFocalLength(item: LensItem): number {
  const mag = Math.max(45, item.focalLength * item.scale);
  if (
    item.kind === 'biconcave-lens' ||
    item.kind === 'plano-concave-lens'
  ) {
    return -mag;
  }
  return mag;
}

/**
 * Build world-space closed polygon vertices for a lens so Snell's law
 * refracts rays accurately through BOTH curved glass faces and matches focal length!
 * Uses paraxial Lensmaker formula: 1/f = (n - 1) * (1/R1 - 1/R2).
 */
export function getLensPolygon(item: LensItem, faceSteps = 22): Vec2[] {
  const halfH = (item.height * item.scale) / 2;
  const fSigned = getLensSignedFocalLength(item);
  const n = clamp(item.refractiveIndex, 1.05, 2.4);
  const baseThick = clamp(item.thickness * item.scale, 10, 90);
  const origin = { x: item.x, y: item.y };

  // Determine sagitta (bulge) for left and right surfaces based on lens type
  // xLeft(y) < 0, xRight(y) > 0
  const invF = 1 / fSigned;
  const twoNMinus1 = Math.max(0.08, n - 1);

  const sampleParabolic = (y: number, radius: number): number => {
    if (!Number.isFinite(radius) || Math.abs(radius) > 1e5) return 0;
    const rAbs = Math.max(Math.abs(radius), halfH * 1.06);
    const sag = rAbs - Math.sqrt(Math.max(0, rAbs * rAbs - y * y));
    return Math.sign(radius) * sag;
  };

  let R1 = Infinity; // left surface curvature (+ means center bulges left, i.e. convex)
  let R2 = Infinity; // right surface curvature (+ means center bulges right, i.e. convex)

  switch (item.kind) {
    case 'biconvex-lens': {
      const r = 2 * twoNMinus1 / Math.abs(invF);
      R1 = r;
      R2 = r;
      break;
    }
    case 'biconcave-lens': {
      const r = 2 * twoNMinus1 / Math.abs(invF);
      R1 = -r;
      R2 = -r;
      break;
    }
    case 'plano-convex-lens': {
      R1 = Infinity;
      R2 = twoNMinus1 / Math.abs(invF);
      break;
    }
    case 'plano-concave-lens': {
      R1 = Infinity;
      R2 = -twoNMinus1 / Math.abs(invF);
      break;
    }
    case 'meniscus-lens': {
      // Positive converging meniscus: front strongly convex, back gently concave
      const rFront = twoNMinus1 / (Math.abs(invF) * 1.75);
      const rBack = -twoNMinus1 / (Math.abs(invF) * 0.75);
      R1 = rFront;
      R2 = rBack;
      break;
    }
    case 'cylindrical-lens': {
      // Cylindrical plano-convex profile focusing strongly along Y axis
      const r = twoNMinus1 / Math.abs(invF);
      R1 = r * 1.45;
      R2 = r * 3.1;
      break;
    }
  }

  // Clamp minimum edge/center thickness so polygons never self-intersect
  let leftXs: number[] = [];
  let rightXs: number[] = [];
  let ys: number[] = [];
  let minGap = Infinity;

  for (let i = 0; i <= faceSteps; i++) {
    const y = -halfH + (2 * halfH * i) / faceSteps;
    ys.push(y);
    const l = -baseThick * 0.5 + sampleParabolic(y, R1);
    const r = baseThick * 0.5 - sampleParabolic(y, R2);
    leftXs.push(l);
    rightXs.push(r);
    minGap = Math.min(minGap, r - l);
  }

  // Ensure positive minimum glass thickness everywhere
  const desiredMinGap = Math.max(8, baseThick * 0.35);
  if (minGap < desiredMinGap) {
    const extra = (desiredMinGap - minGap) * 0.5;
    leftXs = leftXs.map((x) => x - extra);
    rightXs = rightXs.map((x) => x + extra);
  }

  const pts: Vec2[] = [];
  // Left face top -> bottom
  for (let i = 0; i <= faceSteps; i++) {
    pts.push(localToWorld(origin, item.angle, { x: leftXs[i], y: ys[i] }));
  }
  // Right face bottom -> top
  for (let i = faceSteps; i >= 0; i--) {
    pts.push(localToWorld(origin, item.angle, { x: rightXs[i], y: ys[i] }));
  }
  return pts;
}

/**
 * Closed polygon vertices for prisms, glass blocks, and water tank.
 */
export function getOpticalPolygon(item: ExtraOpticalItem): Vec2[] {
  const w = item.width * item.scale;
  const h = item.height * item.scale;
  const origin = { x: item.x, y: item.y };

  if (item.kind === 'prism-triangle') {
    // Equilateral-ish upright prism
    const halfW = w * 0.5;
    const topY = -h * 0.56;
    const botY = h * 0.44;
    return [
      localToWorld(origin, item.angle, { x: 0, y: topY }),
      localToWorld(origin, item.angle, { x: halfW, y: botY }),
      localToWorld(origin, item.angle, { x: -halfW, y: botY }),
    ];
  }

  // Rect prism, glass-clear, glass-colored, block-transparent, water-tank
  const hw = w * 0.5;
  const hh = h * 0.5;
  return [
    localToWorld(origin, item.angle, { x: -hw, y: -hh }),
    localToWorld(origin, item.angle, { x: hw, y: -hh }),
    localToWorld(origin, item.angle, { x: hw, y: hh }),
    localToWorld(origin, item.angle, { x: -hw, y: hh }),
  ];
}

/**
 * Build closed polygon representing a curved optical fiber core waveguide.
 * Rays entering either end travel along the core and experience Total Internal Reflection!
 */
export function getOpticalFiberPolygon(item: ExtraOpticalItem, steps = 28): {
  polygon: Vec2[];
  centerline: Vec2[];
} {
  const len = item.width * item.scale;
  const halfCore = Math.max(14, (item.height * item.scale) * 0.5);
  const bend = item.bendAmount * item.scale;
  const origin = { x: item.x, y: item.y };

  const centerlineLocal: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = -len * 0.5 + t * len;
    // Gentle S-curve or arch depending on bend amount
    const y = Math.sin(t * Math.PI) * bend;
    centerlineLocal.push({ x, y });
  }

  const upper: Vec2[] = [];
  const lower: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const prev = centerlineLocal[Math.max(0, i - 1)];
    const next = centerlineLocal[Math.min(steps, i + 1)];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tLen = Math.hypot(tx, ty) || 1;
    const nx = -ty / tLen;
    const ny = tx / tLen;
    const c = centerlineLocal[i];
    upper.push(
      localToWorld(origin, item.angle, {
        x: c.x + nx * halfCore,
        y: c.y + ny * halfCore,
      })
    );
    lower.push(
      localToWorld(origin, item.angle, {
        x: c.x - nx * halfCore,
        y: c.y - ny * halfCore,
      })
    );
  }

  return {
    polygon: [...upper, ...lower.reverse()],
    centerline: centerlineLocal.map((p) => localToWorld(origin, item.angle, p)),
  };
}

/**
 * Two opaque segments forming a slit barrier with adjustable gap.
 */
export function getSlitSegments(item: ExtraOpticalItem): [[Vec2, Vec2], [Vec2, Vec2]] {
  const halfH = (item.height * item.scale) / 2;
  const gapHalf = clamp((item.slitWidth * item.scale) / 2, 4, halfH - 8);
  const origin = { x: item.x, y: item.y };
  return [
    [
      localToWorld(origin, item.angle, { x: 0, y: -halfH }),
      localToWorld(origin, item.angle, { x: 0, y: -gapHalf }),
    ],
    [
      localToWorld(origin, item.angle, { x: 0, y: gapHalf }),
      localToWorld(origin, item.angle, { x: 0, y: halfH }),
    ],
  ];
}

/**
 * Single segment for opaque barrier or white screen.
 */
export function getFlatObjectSegment(item: ExtraOpticalItem): [Vec2, Vec2] {
  const halfH = (item.height * item.scale) / 2;
  const origin = { x: item.x, y: item.y };
  return [
    localToWorld(origin, item.angle, { x: 0, y: -halfH }),
    localToWorld(origin, item.angle, { x: 0, y: halfH }),
  ];
}
