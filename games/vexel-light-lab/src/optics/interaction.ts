import {
  getFlatObjectSegment,
  getLensPolygon,
  getMirrorPolyline,
  getOpticalFiberPolygon,
  getOpticalPolygon,
} from './physics';
import type {
  CameraState,
  OpticalItem,
  ProtractorState,
  Vec2,
} from './types';
import {
  dist,
  distanceToSegment,
  localToWorld,
  pointInPolygon,
  worldToLocal,
} from './vec2';

export function screenToWorld(
  sx: number,
  sy: number,
  width: number,
  height: number,
  camera: CameraState
): Vec2 {
  return {
    x: (sx - width / 2) / camera.zoom + camera.x,
    y: (sy - height / 2) / camera.zoom + camera.y,
  };
}

export function worldToScreen(
  wx: number,
  wy: number,
  width: number,
  height: number,
  camera: CameraState
): Vec2 {
  return {
    x: (wx - camera.x) * camera.zoom + width / 2,
    y: (wy - camera.y) * camera.zoom + height / 2,
  };
}

export interface HandlePositions {
  rotate: Vec2;
  resize: Vec2;
  curve?: Vec2;
}

export function getItemRadius(item: OpticalItem): number {
  if (item.category === 'sources') return 38 * item.scale;
  if (item.category === 'mirrors') return Math.max(46, (item.length * item.scale) * 0.52);
  if (item.category === 'lenses') return Math.max(46, (item.height * item.scale) * 0.52);
  return Math.max(
    42,
    Math.hypot(item.width * item.scale, item.height * item.scale) * 0.5
  );
}

export function getItemHandles(item: OpticalItem): HandlePositions {
  const origin = { x: item.x, y: item.y };
  if (item.category === 'sources') {
    return {
      rotate: localToWorld(origin, item.angle, { x: 56 * item.scale + 16, y: 0 }),
      resize: localToWorld(origin, item.angle, { x: -34 * item.scale, y: 30 * item.scale }),
    };
  }
  if (item.category === 'mirrors') {
    const halfL = (item.length * item.scale) / 2;
    const handles: HandlePositions = {
      rotate: localToWorld(origin, item.angle, { x: 56, y: 0 }),
      resize: localToWorld(origin, item.angle, { x: 0, y: halfL }),
    };
    if (item.kind === 'curved-mirror') {
      handles.curve = localToWorld(origin, item.angle, {
        x: item.curveOffset * item.scale,
        y: 0,
      });
    }
    return handles;
  }
  if (item.category === 'lenses') {
    const halfH = (item.height * item.scale) / 2;
    return {
      rotate: localToWorld(origin, item.angle, { x: Math.max(54, item.thickness * item.scale + 34), y: 0 }),
      resize: localToWorld(origin, item.angle, { x: 0, y: halfH }),
    };
  }
  // Extra optical objects
  const hw = (item.width * item.scale) * 0.5;
  const hh = (item.height * item.scale) * 0.5;
  const handles: HandlePositions = {
    rotate: localToWorld(origin, item.angle, { x: Math.max(52, hw + 38), y: 0 }),
    resize: localToWorld(origin, item.angle, { x: hw, y: hh }),
  };
  if (item.kind === 'optical-fiber') {
    handles.curve = localToWorld(origin, item.angle, {
      x: 0,
      y: item.bendAmount * item.scale,
    });
  }
  return handles;
}

export type HandleKind = 'rotate' | 'resize' | 'curve';

export function hitTestHandle(
  worldPt: Vec2,
  item: OpticalItem,
  zoom: number
): HandleKind | null {
  const hitR = Math.max(18, 22 / zoom);
  const handles = getItemHandles(item);
  if (handles.curve && dist(worldPt, handles.curve) <= hitR) return 'curve';
  if (dist(worldPt, handles.rotate) <= hitR) return 'rotate';
  if (dist(worldPt, handles.resize) <= hitR) return 'resize';
  return null;
}

export function hitTestItem(
  worldPt: Vec2,
  item: OpticalItem,
  zoom: number
): boolean {
  const pad = Math.max(14, 18 / zoom);

  if (item.category === 'sources') {
    return dist(worldPt, { x: item.x, y: item.y }) <= 30 * item.scale + pad;
  }

  if (item.category === 'mirrors') {
    const poly = getMirrorPolyline(item, 24);
    for (let i = 0; i < poly.length - 1; i++) {
      if (distanceToSegment(worldPt, poly[i], poly[i + 1]) <= pad) {
        return true;
      }
    }
    return false;
  }

  if (item.category === 'lenses') {
    const poly = getLensPolygon(item, 14);
    if (pointInPolygon(worldPt, poly)) return true;
    const local = worldToLocal({ x: item.x, y: item.y }, item.angle, worldPt);
    return (
      Math.abs(local.x) <= Math.max(20, (item.thickness * item.scale) * 0.65) + pad * 0.5 &&
      Math.abs(local.y) <= (item.height * item.scale) * 0.5 + pad * 0.4
    );
  }

  if (item.category === 'objects') {
    if (
      item.kind === 'prism-triangle' ||
      item.kind === 'prism-rect' ||
      item.kind === 'glass-clear' ||
      item.kind === 'glass-colored' ||
      item.kind === 'block-transparent' ||
      item.kind === 'water-tank'
    ) {
      const poly = getOpticalPolygon(item);
      if (pointInPolygon(worldPt, poly)) return true;
      for (let i = 0; i < poly.length; i++) {
        if (distanceToSegment(worldPt, poly[i], poly[(i + 1) % poly.length]) <= pad * 0.6) {
          return true;
        }
      }
      return false;
    }

    if (item.kind === 'optical-fiber') {
      const { polygon } = getOpticalFiberPolygon(item, 16);
      if (pointInPolygon(worldPt, polygon)) return true;
      const { centerline } = getOpticalFiberPolygon(item, 16);
      for (let i = 0; i < centerline.length - 1; i++) {
        if (
          distanceToSegment(worldPt, centerline[i], centerline[i + 1]) <=
          (item.height * item.scale) * 0.5 + pad * 0.6
        ) {
          return true;
        }
      }
      return false;
    }

    if (
      item.kind === 'opaque-barrier' ||
      item.kind === 'slit-barrier' ||
      item.kind === 'white-screen'
    ) {
      const [a, b] = getFlatObjectSegment(item);
      return distanceToSegment(worldPt, a, b) <= pad;
    }

    // Arrow / circle / letter objects
    const local = worldToLocal({ x: item.x, y: item.y }, item.angle, worldPt);
    return (
      Math.abs(local.x) <= Math.max(22, (item.width * item.scale) * 0.6) + pad * 0.4 &&
      Math.abs(local.y) <= Math.max(24, (item.height * item.scale) * 0.55) + pad * 0.4
    );
  }

  return false;
}

export function hitTestProtractor(
  worldPt: Vec2,
  p: ProtractorState,
  zoom: number
): 'move' | 'rotate' | null {
  const d = dist(worldPt, { x: p.x, y: p.y });
  const rotPt = localToWorld({ x: p.x, y: p.y }, p.angle, { x: p.radius + 18, y: 0 });
  if (dist(worldPt, rotPt) <= Math.max(18, 22 / zoom)) return 'rotate';
  if (d <= p.radius + 10) return 'move';
  return null;
}
