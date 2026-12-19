import {
  computeThinLensImage,
  filterLightColor,
  getFlatObjectSegment,
  getLensPolygon,
  getLensSignedFocalLength,
  getMirrorFocalLength,
  getMirrorPolyline,
  getOpticalFiberPolygon,
  getOpticalPolygon,
  getSlitSegments,
  isWhiteLightColor,
  reflectRay,
  refractRay,
  SPECTRAL_BANDS,
  spectralRefractiveIndex,
} from './physics';
import type {
  ExtraOpticalItem,
  FocalMarker,
  HitAnnotation,
  ImageObservation,
  LensItem,
  LightSourceItem,
  MirrorItem,
  OpticalItem,
  RaySegment,
  ScreenHit,
  TraceResult,
  Vec2,
} from './types';
import {
  add,
  clamp,
  degToRad,
  dot,
  intersectRaySegment,
  localToWorld,
  normalize,
  pointInPolygon,
  scale,
  sub,
  worldToLocal,
} from './vec2';

const MAX_BOUNCES = 18;
const MAX_TOTAL_SEGMENTS = 1200;
const MIN_INTENSITY = 0.04;
const EPS_STEP = 0.6;

interface CompiledSegment {
  a: Vec2;
  b: Vec2;
  nA: Vec2; // smooth normal at vertex A
  nB: Vec2; // smooth normal at vertex B
  itemId: string;
  surfaceType: 'mirror' | 'glass' | 'barrier' | 'screen' | 'shadow-obj';
  reflectivity?: number;
  refractiveIndex?: number;
  dispersion?: number;
  tintColor?: string;
  isColoredGlass?: boolean;
  isFiber?: boolean;
  polyIndex?: number;
}

interface CompiledPolygon {
  itemId: string;
  pts: Vec2[];
  n: number;
  dispersion: number;
  tintColor?: string;
  isColoredGlass: boolean;
  isFiber: boolean;
}

interface ActiveRay {
  origin: Vec2;
  dir: Vec2;
  color: string;
  intensity: number;
  remainingRange: number;
  distStart: number;
  depth: number;
  wavelengthNm?: number;
  dispersedOnce: boolean;
  insidePolyIndices: number[];
  sourceId: string;
  lastItemId?: string;
  fromDivergingOptic?: boolean;
}

function buildSmoothNormals(pts: Vec2[], closed: boolean): Vec2[] {
  const count = pts.length;
  const segNormals: Vec2[] = [];
  const segCount = closed ? count : count - 1;
  for (let i = 0; i < segCount; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % count];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    segNormals.push(normalize({ x: -dy, y: dx }));
  }

  const vertNormals: Vec2[] = [];
  for (let i = 0; i < count; i++) {
    if (!closed) {
      if (i === 0) vertNormals.push(segNormals[0]);
      else if (i === count - 1) vertNormals.push(segNormals[segCount - 1]);
      else vertNormals.push(normalize(add(segNormals[i - 1], segNormals[i])));
    } else {
      const prev = segNormals[(i - 1 + segCount) % segCount];
      const next = segNormals[i];
      // Preserve sharp corners (prisms, rectangles) by only smoothing gentle curves
      if (dot(prev, next) > 0.72) {
        vertNormals.push(normalize(add(prev, next)));
      } else {
        vertNormals.push(next);
      }
    }
  }
  return vertNormals;
}

function compileScene(items: OpticalItem[]): {
  segments: CompiledSegment[];
  polygons: CompiledPolygon[];
} {
  const segments: CompiledSegment[] = [];
  const polygons: CompiledPolygon[] = [];

  for (const item of items) {
    if (item.category === 'mirrors') {
      const poly = getMirrorPolyline(item, 36);
      const vNorms = buildSmoothNormals(poly, false);
      for (let i = 0; i < poly.length - 1; i++) {
        segments.push({
          a: poly[i],
          b: poly[i + 1],
          nA: vNorms[i],
          nB: vNorms[i + 1],
          itemId: item.id,
          surfaceType: 'mirror',
          reflectivity: item.reflectivity,
        });
      }
    } else if (item.category === 'lenses') {
      const pts = getLensPolygon(item, 24);
      const faceSteps = 24;
      // Smooth normals independently for left face (0..faceSteps) and right face (faceSteps+1..2*faceSteps+1)
      const leftPts = pts.slice(0, faceSteps + 1);
      const rightPts = pts.slice(faceSteps + 1);
      const leftNorms = buildSmoothNormals(leftPts, false);
      const rightNorms = buildSmoothNormals(rightPts, false);
      const polyIndex = polygons.length;
      polygons.push({
        itemId: item.id,
        pts,
        n: item.refractiveIndex,
        dispersion: 0.015,
        isColoredGlass: false,
        isFiber: false,
      });

      for (let i = 0; i < leftPts.length - 1; i++) {
        segments.push({
          a: leftPts[i],
          b: leftPts[i + 1],
          nA: leftNorms[i],
          nB: leftNorms[i + 1],
          itemId: item.id,
          surfaceType: 'glass',
          refractiveIndex: item.refractiveIndex,
          dispersion: 0.015,
          polyIndex,
        });
      }
      for (let i = 0; i < rightPts.length - 1; i++) {
        segments.push({
          a: rightPts[i],
          b: rightPts[i + 1],
          nA: rightNorms[i],
          nB: rightNorms[i + 1],
          itemId: item.id,
          surfaceType: 'glass',
          refractiveIndex: item.refractiveIndex,
          dispersion: 0.015,
          polyIndex,
        });
      }
      // Top and bottom flat edges of lens
      const capTopA = rightPts[rightPts.length - 1];
      const capTopB = leftPts[0];
      const capBotA = leftPts[leftPts.length - 1];
      const capBotB = rightPts[0];
      const topN = normalize({ x: -(capTopB.y - capTopA.y), y: capTopB.x - capTopA.x });
      const botN = normalize({ x: -(capBotB.y - capBotA.y), y: capBotB.x - capBotA.x });
      segments.push({
        a: capTopA,
        b: capTopB,
        nA: topN,
        nB: topN,
        itemId: item.id,
        surfaceType: 'glass',
        refractiveIndex: item.refractiveIndex,
        dispersion: 0,
        polyIndex,
      });
      segments.push({
        a: capBotA,
        b: capBotB,
        nA: botN,
        nB: botN,
        itemId: item.id,
        surfaceType: 'glass',
        refractiveIndex: item.refractiveIndex,
        dispersion: 0,
        polyIndex,
      });
    } else if (item.category === 'objects') {
      if (
        item.kind === 'prism-triangle' ||
        item.kind === 'prism-rect' ||
        item.kind === 'glass-clear' ||
        item.kind === 'glass-colored' ||
        item.kind === 'block-transparent' ||
        item.kind === 'water-tank'
      ) {
        const pts = getOpticalPolygon(item);
        const polyIndex = polygons.length;
        const isColoredGlass = item.kind === 'glass-colored';
        polygons.push({
          itemId: item.id,
          pts,
          n: item.refractiveIndex,
          dispersion: item.dispersion,
          tintColor: item.tintColor,
          isColoredGlass,
          isFiber: false,
        });
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          // Exact flat face normal for prisms & glass blocks
          const n = normalize({ x: -(b.y - a.y), y: b.x - a.x });
          segments.push({
            a,
            b,
            nA: n,
            nB: n,
            itemId: item.id,
            surfaceType: 'glass',
            refractiveIndex: item.refractiveIndex,
            dispersion: item.dispersion,
            tintColor: item.tintColor,
            isColoredGlass,
            polyIndex,
          });
        }
      } else if (item.kind === 'optical-fiber') {
        const { polygon } = getOpticalFiberPolygon(item, 24);
        const polyIndex = polygons.length;
        polygons.push({
          itemId: item.id,
          pts: polygon,
          n: item.refractiveIndex,
          dispersion: 0,
          tintColor: item.tintColor,
          isColoredGlass: false,
          isFiber: true,
        });
        const vNorms = buildSmoothNormals(polygon, true);
        for (let i = 0; i < polygon.length; i++) {
          const a = polygon[i];
          const b = polygon[(i + 1) % polygon.length];
          const segN = normalize({ x: -(b.y - a.y), y: b.x - a.x });
          const useSmooth =
            dot(vNorms[i], segN) > 0.72 &&
            dot(vNorms[(i + 1) % polygon.length], segN) > 0.72;
          segments.push({
            a,
            b,
            nA: useSmooth ? vNorms[i] : segN,
            nB: useSmooth ? vNorms[(i + 1) % polygon.length] : segN,
            itemId: item.id,
            surfaceType: 'glass',
            refractiveIndex: item.refractiveIndex,
            dispersion: 0,
            isFiber: true,
            polyIndex,
          });
        }
      } else if (item.kind === 'slit-barrier') {
        const [seg1, seg2] = getSlitSegments(item);
        for (const [a, b] of [seg1, seg2]) {
          const n = normalize({ x: -(b.y - a.y), y: b.x - a.x });
          segments.push({
            a,
            b,
            nA: n,
            nB: n,
            itemId: item.id,
            surfaceType: 'barrier',
          });
        }
      } else if (item.kind === 'opaque-barrier') {
        const [a, b] = getFlatObjectSegment(item);
        const n = normalize({ x: -(b.y - a.y), y: b.x - a.x });
        segments.push({
          a,
          b,
          nA: n,
          nB: n,
          itemId: item.id,
          surfaceType: 'barrier',
        });
      } else if (item.kind === 'white-screen') {
        const [a, b] = getFlatObjectSegment(item);
        const n = normalize({ x: -(b.y - a.y), y: b.x - a.x });
        segments.push({
          a,
          b,
          nA: n,
          nB: n,
          itemId: item.id,
          surfaceType: 'screen',
        });
      }
      // Note: object-arrow, object-circle, object-letter act as optical image objects
      // (and optionally cast shadows when not used strictly as image targets)
    }
  }

  return { segments, polygons };
}

function getContainingPolys(point: Vec2, polygons: CompiledPolygon[]): number[] {
  const inside: number[] = [];
  for (let i = 0; i < polygons.length; i++) {
    if (pointInPolygon(point, polygons[i].pts)) {
      inside.push(i);
    }
  }
  return inside;
}

function getEffectiveN(
  polyIndices: number[],
  polygons: CompiledPolygon[],
  wavelengthNm?: number
): number {
  if (polyIndices.length === 0) return 1.0;
  // Use top-most (last entered / highest index) dielectric medium
  const poly = polygons[polyIndices[polyIndices.length - 1]];
  return spectralRefractiveIndex(poly.n, poly.dispersion, wavelengthNm);
}

/**
 * Emit initial rays for a single light source.
 */
function emitSourceRays(
  source: LightSourceItem,
  polygons: CompiledPolygon[]
): ActiveRay[] {
  if (!source.enabled || source.intensity <= 0.01) return [];

  const originCenter = { x: source.x, y: source.y };
  const range = Math.max(120, source.range);
  const spreadRad = degToRad(clamp(source.spread, 0, 360));
  const rays: ActiveRay[] = [];
  const count = Math.max(1, Math.round(source.rayCount));

  const pushRay = (localOrigin: Vec2, localAngle: number, weight = 1) => {
    const worldO = localToWorld(originCenter, source.angle, localOrigin);
    const dir = {
      x: Math.cos(source.angle + localAngle),
      y: Math.sin(source.angle + localAngle),
    };
    const inside = getContainingPolys(worldO, polygons);
    rays.push({
      origin: worldO,
      dir: normalize(dir),
      color: source.color,
      intensity: clamp(source.intensity * weight, 0.05, 1.5),
      remainingRange: range,
      distStart: 0,
      depth: 0,
      dispersedOnce: false,
      insidePolyIndices: inside,
      sourceId: source.id,
    });
  };

  switch (source.kind) {
    case 'laser-red':
    case 'laser-green':
    case 'laser-blue': {
      // Collimated laser emits from nozzle tip (+28px)
      const tipX = 28 * source.scale;
      if (count === 1 || source.spread <= 0.5) {
        pushRay({ x: tipX, y: 0 }, 0, 1);
      } else {
        for (let i = 0; i < count; i++) {
          const t = count === 1 ? 0 : i / (count - 1) - 0.5;
          pushRay({ x: tipX, y: t * source.beamWidth * 0.4 * source.scale }, t * spreadRad, 0.9);
        }
      }
      break;
    }

    case 'bulb':
    case 'point': {
      const fullCircle = source.spread >= 355;
      const startAngle = fullCircle ? 0 : -spreadRad / 2;
      for (let i = 0; i < count; i++) {
        const a = fullCircle
          ? startAngle + (Math.PI * 2 * i) / count
          : count === 1
          ? 0
          : startAngle + (spreadRad * i) / (count - 1);
        const startR = source.kind === 'bulb' ? 16 * source.scale : 4 * source.scale;
        pushRay({ x: Math.cos(a) * startR, y: Math.sin(a) * startR }, a, 0.85);
      }
      break;
    }

    case 'flashlight':
    case 'led':
    case 'spotlight': {
      const tipX = (source.kind === 'spotlight' ? 28 : 26) * source.scale;
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0 : i / (count - 1) - 0.5;
        const offY = t * Math.min(source.beamWidth, 24) * source.scale;
        pushRay({ x: tipX, y: offY }, t * spreadRad, 0.85);
      }
      break;
    }

    case 'multi-ray':
    case 'adjustable-beam': {
      const tipX = 24 * source.scale;
      const bw = source.beamWidth * source.scale;
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0 : i / (count - 1) - 0.5;
        pushRay({ x: tipX, y: t * bw }, t * spreadRad, 0.9);
      }
      break;
    }
  }

  return rays;
}

/**
 * Compute focal point markers & principal axis lines for mirrors and lenses.
 */
function computeFocalMarkers(items: OpticalItem[]): FocalMarker[] {
  const markers: FocalMarker[] = [];

  for (const item of items) {
    if (item.category === 'lenses') {
      const fSigned = getLensSignedFocalLength(item);
      const axisLen = Math.max(420, Math.abs(fSigned) * 2.6);
      const axisX1 = item.x - Math.cos(item.angle) * axisLen;
      const axisY1 = item.y - Math.sin(item.angle) * axisLen;
      const axisX2 = item.x + Math.cos(item.angle) * axisLen;
      const axisY2 = item.y + Math.sin(item.angle) * axisLen;
      const isVirtual = fSigned < 0;
      const fAbs = Math.abs(fSigned);

      for (const side of [-1, 1]) {
        markers.push({
          itemId: item.id,
          x: item.x + Math.cos(item.angle) * fAbs * side,
          y: item.y + Math.sin(item.angle) * fAbs * side,
          label: side === -1 ? "F" : "F'",
          isVirtual,
          axisX1,
          axisY1,
          axisX2,
          axisY2,
          focalLength: fSigned,
        });
      }
    } else if (item.category === 'mirrors') {
      const f = getMirrorFocalLength(item);
      if (f === null) continue;
      const axisLen = Math.max(360, Math.abs(f) * 2.5);
      // Mirror front faces +x in local coordinates
      const fx = item.x + Math.cos(item.angle) * f;
      const fy = item.y + Math.sin(item.angle) * f;
      markers.push({
        itemId: item.id,
        x: fx,
        y: fy,
        label: f < 0 ? 'F (maya)' : 'F',
        isVirtual: f < 0,
        axisX1: item.x - Math.cos(item.angle) * axisLen,
        axisY1: item.y - Math.sin(item.angle) * axisLen,
        axisX2: item.x + Math.cos(item.angle) * axisLen,
        axisY2: item.y + Math.sin(item.angle) * axisLen,
        focalLength: f,
      });
    }
  }

  return markers;
}

/**
 * Compute real & virtual image observations using thin lens / spherical mirror equation:
 *   1/f = 1/s + 1/s'
 */
function computeImageObservations(items: OpticalItem[]): ImageObservation[] {
  const obs: ImageObservation[] = [];
  const shadowObjs = items.filter(
    (it): it is ExtraOpticalItem =>
      it.category === 'objects' &&
      (it.kind === 'object-arrow' ||
        it.kind === 'object-circle' ||
        it.kind === 'object-letter')
  );
  if (shadowObjs.length === 0) return obs;

  const optics = items.filter(
    (it): it is LensItem | MirrorItem =>
      it.category === 'lenses' ||
      (it.category === 'mirrors' && it.kind !== 'flat-mirror')
  );

  for (const optic of optics) {
    const f =
      optic.category === 'lenses'
        ? getLensSignedFocalLength(optic)
        : getMirrorFocalLength(optic);
    if (f === null || Math.abs(f) < 10) continue;

    for (const obj of shadowObjs) {
      const localObj = worldToLocal({ x: optic.x, y: optic.y }, optic.angle, {
        x: obj.x,
        y: obj.y,
      });
      const distAlongAxis = Math.abs(localObj.x);
      if (distAlongAxis < 20 || distAlongAxis > 900) continue;
      if (Math.abs(localObj.y) > 260) continue;

      const sideSign = localObj.x < 0 ? -1 : 1; // which side the object sits on
      const res = computeThinLensImage(f, distAlongAxis);
      if (!res) continue;

      // For a lens, real image forms on opposite side; virtual on same side.
      // For a mirror, real image forms on same side; virtual on opposite side.
      let imageLocalX: number;
      if (optic.category === 'lenses') {
        imageLocalX = -sideSign * res.sPrime;
      } else {
        imageLocalX = sideSign * res.sPrime;
      }

      const objH = obj.height * obj.scale;
      // Signed object height relative to principal axis
      const clampedMag = clamp(res.magnification, -4.5, 4.5);
      const imageH = objH * clampedMag;
      const imageWorld = localToWorld({ x: optic.x, y: optic.y }, optic.angle, {
        x: imageLocalX,
        y: localObj.y * clampedMag,
      });

      obs.push({
        lensOrMirrorId: optic.id,
        objectId: obj.id,
        objectLabel: obj.kind === 'object-letter' ? obj.letter || 'F' : obj.name,
        objectX: obj.x,
        objectY: obj.y,
        objectHeight: objH,
        imageX: imageWorld.x,
        imageY: imageWorld.y,
        imageHeight: imageH,
        s: distAlongAxis,
        sPrime: res.sPrime,
        f,
        magnification: res.magnification,
        isReal: res.isReal,
        isInverted: res.isInverted,
        letter: obj.letter,
        objectKind: obj.kind as 'object-arrow' | 'object-circle' | 'object-letter',
        color: obj.tintColor || '#38bdf8',
      });
    }
  }

  return obs;
}

/**
 * Trace the entire 2D optical scene using real geometric ray tracing.
 */
export function traceScene(items: OpticalItem[]): TraceResult {
  const { segments: sceneSegs, polygons } = compileScene(items);
  const raySegments: RaySegment[] = [];
  const virtualSegments: RaySegment[] = [];
  const annotations: HitAnnotation[] = [];
  const screenHits: ScreenHit[] = [];

  const queue: ActiveRay[] = [];
  for (const item of items) {
    if (item.category === 'sources') {
      queue.push(...emitSourceRays(item, polygons));
    }
  }

  // Keep annotations crisp, non-overlapping & bounded
  const MAX_ANNOTATIONS = 10;
  const addAnnotation = (ann: HitAnnotation) => {
    if (annotations.length >= MAX_ANNOTATIONS) return;
    for (let i = 0; i < annotations.length; i++) {
      const a = annotations[i];
      if (Math.hypot(a.x - ann.x, a.y - ann.y) < 34) return;
    }
    annotations.push(ann);
  };
  let head = 0;

  while (head < queue.length && raySegments.length < MAX_TOTAL_SEGMENTS) {
    const ray = queue[head++];
    if (
      ray.depth > MAX_BOUNCES ||
      ray.intensity < MIN_INTENSITY ||
      ray.remainingRange <= 1
    ) {
      continue;
    }

    let closestT = ray.remainingRange;
    let closestSeg: CompiledSegment | null = null;
    let closestPt: Vec2 | null = null;
    let closestNormal: Vec2 | null = null;

    for (let i = 0; i < sceneSegs.length; i++) {
      const seg = sceneSegs[i];
      const hit = intersectRaySegment(
        ray.origin,
        ray.dir,
        seg.a,
        seg.b,
        0.35,
        closestT
      );
      if (hit && hit.t < closestT) {
        closestT = hit.t;
        closestSeg = seg;
        closestPt = hit.point;
        // Interpolate smooth vertex normal along segment
        const abLen = Math.hypot(seg.b.x - seg.a.x, seg.b.y - seg.a.y) || 1;
        const u = clamp(
          Math.hypot(hit.point.x - seg.a.x, hit.point.y - seg.a.y) / abLen,
          0,
          1
        );
        closestNormal = normalize({
          x: seg.nA.x * (1 - u) + seg.nB.x * u,
          y: seg.nA.y * (1 - u) + seg.nB.y * u,
        });
      }
    }

    const endPt = closestPt ?? add(ray.origin, scale(ray.dir, ray.remainingRange));

    raySegments.push({
      x1: ray.origin.x,
      y1: ray.origin.y,
      x2: endPt.x,
      y2: endPt.y,
      color: ray.color,
      intensity: ray.intensity,
      wavelengthNm: ray.wavelengthNm,
      distStart: ray.distStart,
    });

    if (!closestSeg || !closestPt || !closestNormal) {
      continue;
    }

    const newDistStart = ray.distStart + closestT;
    const newRemaining = ray.remainingRange - closestT;

    if (closestSeg.surfaceType === 'screen') {
      screenHits.push({
        screenId: closestSeg.itemId,
        x: closestPt.x,
        y: closestPt.y,
        color: ray.color,
        intensity: ray.intensity,
        wavelengthNm: ray.wavelengthNm,
      });
      continue;
    }

    if (closestSeg.surfaceType === 'barrier') {
      continue;
    }

    if (closestSeg.surfaceType === 'mirror') {
      const refl = reflectRay(ray.dir, closestNormal);
      if (ray.depth < 3) {
        addAnnotation({
          x: closestPt.x,
          y: closestPt.y,
          nx: refl.orientedNormal.x,
          ny: refl.orientedNormal.y,
          inDirX: -ray.dir.x,
          inDirY: -ray.dir.y,
          outDirX: refl.direction.x,
          outDirY: refl.direction.y,
          angleInDeg: refl.angleInDeg,
          angleOutDeg: refl.angleOutDeg,
          kind: 'reflect',
          color: ray.color,
        });
      }

      // Draw dashed virtual extension behind convex mirror so virtual focus is visible
      const hitItem = items.find((i) => i.id === closestSeg!.itemId);
      if (hitItem && hitItem.category === 'mirrors' && hitItem.kind === 'convex-mirror' && ray.depth === 0) {
        const vEnd = add(closestPt, scale(refl.direction, -260));
        virtualSegments.push({
          x1: closestPt.x,
          y1: closestPt.y,
          x2: vEnd.x,
          y2: vEnd.y,
          color: ray.color,
          intensity: ray.intensity * 0.55,
          isVirtual: true,
          distStart: 0,
        });
      }

      queue.push({
        origin: add(closestPt, scale(refl.orientedNormal, EPS_STEP)),
        dir: refl.direction,
        color: ray.color,
        intensity: ray.intensity * (closestSeg.reflectivity ?? 0.96),
        remainingRange: newRemaining,
        distStart: newDistStart,
        depth: ray.depth + 1,
        wavelengthNm: ray.wavelengthNm,
        dispersedOnce: ray.dispersedOnce,
        insidePolyIndices: [...ray.insidePolyIndices],
        sourceId: ray.sourceId,
        lastItemId: closestSeg.itemId,
      });
      continue;
    }

    if (closestSeg.surfaceType === 'glass' && closestSeg.polyIndex !== undefined) {
      const polyIdx = closestSeg.polyIndex;
      const poly = polygons[polyIdx];
      const currentlyInside = ray.insidePolyIndices.includes(polyIdx);

      // Compute medium refractive indices before and after surface
      const n1 = getEffectiveN(ray.insidePolyIndices, polygons, ray.wavelengthNm);
      const nextStack = currentlyInside
        ? ray.insidePolyIndices.filter((idx) => idx !== polyIdx)
        : [...ray.insidePolyIndices, polyIdx];

      // Chromatic dispersion: white ray entering a dispersive prism splits into 7 colors!
      if (
        !currentlyInside &&
        !ray.dispersedOnce &&
        ray.wavelengthNm === undefined &&
        poly.dispersion > 0.025 &&
        isWhiteLightColor(ray.color)
      ) {
        for (const band of SPECTRAL_BANDS) {
          const n2Band = spectralRefractiveIndex(
            poly.n,
            poly.dispersion,
            band.wavelengthNm
          );
          const ref = refractRay(ray.dir, closestNormal, n1, n2Band);
          if (ref.isTIR) {
            queue.push({
              origin: add(closestPt, scale(ref.orientedNormal, EPS_STEP)),
              dir: ref.direction,
              color: band.color,
              intensity: ray.intensity * 0.72,
              remainingRange: newRemaining,
              distStart: newDistStart,
              depth: ray.depth + 1,
              wavelengthNm: band.wavelengthNm,
              dispersedOnce: true,
              insidePolyIndices: [...ray.insidePolyIndices],
              sourceId: ray.sourceId,
              lastItemId: closestSeg.itemId,
            });
          } else {
            queue.push({
              origin: add(closestPt, scale(ref.orientedNormal, -EPS_STEP)),
              dir: ref.direction,
              color: band.color,
              intensity: ray.intensity * 0.85,
              remainingRange: newRemaining,
              distStart: newDistStart,
              depth: ray.depth + 1,
              wavelengthNm: band.wavelengthNm,
              dispersedOnce: true,
              insidePolyIndices: nextStack,
              sourceId: ray.sourceId,
              lastItemId: closestSeg.itemId,
            });
          }
        }
        if (ray.depth < 3) {
          const centerRef = refractRay(ray.dir, closestNormal, n1, poly.n);
          addAnnotation({
            x: closestPt.x,
            y: closestPt.y,
            nx: centerRef.orientedNormal.x,
            ny: centerRef.orientedNormal.y,
            inDirX: -ray.dir.x,
            inDirY: -ray.dir.y,
            outDirX: centerRef.direction.x,
            outDirY: centerRef.direction.y,
            angleInDeg: centerRef.angleInDeg,
            angleOutDeg: centerRef.angleOutDeg,
            kind: centerRef.isTIR ? 'tir' : 'refract',
            color: ray.color,
          });
        }
        continue;
      }

      const n2 = getEffectiveN(nextStack, polygons, ray.wavelengthNm);
      const ref = refractRay(ray.dir, closestNormal, n1, n2);

      if (ray.depth < 5) {
        addAnnotation({
          x: closestPt.x,
          y: closestPt.y,
          nx: ref.orientedNormal.x,
          ny: ref.orientedNormal.y,
          inDirX: -ray.dir.x,
          inDirY: -ray.dir.y,
          outDirX: ref.direction.x,
          outDirY: ref.direction.y,
          angleInDeg: ref.angleInDeg,
          angleOutDeg: ref.angleOutDeg,
          kind: ref.isTIR ? 'tir' : 'refract',
          color: ray.color,
        });
      }

      if (ref.isTIR) {
        // Total Internal Reflection stays inside the same medium stack!
        queue.push({
          origin: add(closestPt, scale(ref.orientedNormal, EPS_STEP)),
          dir: ref.direction,
          color: ray.color,
          intensity: ray.intensity * (poly.isFiber ? 0.965 : 0.92),
          remainingRange: newRemaining,
          distStart: newDistStart,
          depth: ray.depth + 1,
          wavelengthNm: ray.wavelengthNm,
          dispersedOnce: ray.dispersedOnce,
          insidePolyIndices: [...ray.insidePolyIndices],
          sourceId: ray.sourceId,
          lastItemId: closestSeg.itemId,
        });
      } else {
        // Filtered tint when entering colored glass
        const nextColor =
          !currentlyInside && poly.isColoredGlass && poly.tintColor
            ? filterLightColor(ray.color, poly.tintColor)
            : ray.color;

        // Draw dashed backward virtual extension when exiting diverging lens
        if (currentlyInside) {
          const hitItem = items.find((i) => i.id === closestSeg!.itemId);
          if (
            hitItem &&
            hitItem.category === 'lenses' &&
            (hitItem.kind === 'biconcave-lens' || hitItem.kind === 'plano-concave-lens') &&
            ray.depth <= 2
          ) {
            const vEnd = add(closestPt, scale(ref.direction, -260));
            virtualSegments.push({
              x1: closestPt.x,
              y1: closestPt.y,
              x2: vEnd.x,
              y2: vEnd.y,
              color: nextColor,
              intensity: ray.intensity * 0.5,
              isVirtual: true,
              distStart: 0,
            });
          }
        }

        // Subtle partial Fresnel reflection on glass entry (only for primary non-fiber rays to keep visual clean)
        if (!currentlyInside && !poly.isFiber && ray.depth === 0 && !ray.dispersedOnce) {
          const fresnel = Math.pow((n1 - n2) / (n1 + n2), 2);
          if (fresnel > 0.03) {
            const rDir = reflectRay(ray.dir, closestNormal);
            queue.push({
              origin: add(closestPt, scale(rDir.orientedNormal, EPS_STEP)),
              dir: rDir.direction,
              color: ray.color,
              intensity: clamp(ray.intensity * 0.22, 0.06, 0.35),
              remainingRange: Math.min(newRemaining, 420),
              distStart: newDistStart,
              depth: ray.depth + 2,
              wavelengthNm: ray.wavelengthNm,
              dispersedOnce: true,
              insidePolyIndices: [...ray.insidePolyIndices],
              sourceId: ray.sourceId,
              lastItemId: closestSeg.itemId,
            });
          }
        }

        queue.push({
          origin: add(closestPt, scale(ref.orientedNormal, -EPS_STEP)),
          dir: ref.direction,
          color: nextColor,
          intensity: ray.intensity * (poly.isColoredGlass ? 0.92 : 0.97),
          remainingRange: newRemaining,
          distStart: newDistStart,
          depth: ray.depth + 1,
          wavelengthNm: ray.wavelengthNm,
          dispersedOnce: ray.dispersedOnce,
          insidePolyIndices: nextStack,
          sourceId: ray.sourceId,
          lastItemId: closestSeg.itemId,
        });
      }
    }
  }

  return {
    segments: raySegments,
    virtualSegments,
    annotations,
    focalMarkers: computeFocalMarkers(items),
    imageObservations: computeImageObservations(items),
    screenHits,
  };
}
