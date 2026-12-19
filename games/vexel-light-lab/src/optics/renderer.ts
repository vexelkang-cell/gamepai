import { getItemHandles } from './interaction';
import {
  getFlatObjectSegment,
  getLensPolygon,
  getMirrorPolyline,
  getOpticalFiberPolygon,
  getOpticalPolygon,
  getSlitSegments,
} from './physics';
import type {
  AnalysisFlags,
  CameraState,
  ExtraOpticalItem,
  LensItem,
  LightSourceItem,
  MirrorItem,
  OpticalItem,
  ProtractorState,
  TraceResult,
  Vec2,
} from './types';
import { clamp } from './vec2';

export interface RenderOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  camera: CameraState;
  items: OpticalItem[];
  trace: TraceResult;
  selectedIds: Set<string>;
  analysis: AnalysisFlags;
  protractor: ProtractorState;
  timeSec: number;
  marquee?: { x1: number; y1: number; x2: number; y2: number } | null;
  hideHandles?: boolean;
}

let cachedBgGrad: { w: number; h: number; grad: CanvasGradient } | null = null;

function drawBackgroundAndGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  camera: CameraState,
  showGrid: boolean
) {
  // Rich deep optical-bench slate with gentle overhead radial light
  if (!cachedBgGrad || cachedBgGrad.w !== width || cachedBgGrad.h !== height) {
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      Math.min(width, height) * 0.08,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.78
    );
    grad.addColorStop(0, '#131d2f');
    grad.addColorStop(0.55, '#0c1422');
    grad.addColorStop(1, '#080d17');
    cachedBgGrad = { w: width, h: height, grad };
  }
  ctx.fillStyle = cachedBgGrad.grad;
  ctx.fillRect(0, 0, width, height);

  if (!showGrid) return;

  const minorStep = 25;
  const majorStep = 100;
  const leftWorld = camera.x - width / (2 * camera.zoom);
  const rightWorld = camera.x + width / (2 * camera.zoom);
  const topWorld = camera.y - height / (2 * camera.zoom);
  const bottomWorld = camera.y + height / (2 * camera.zoom);

  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  // Minor grid (skip if zoomed way out)
  if (camera.zoom > 0.45) {
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(148, 179, 219, 0.055)';
    ctx.lineWidth = 1 / camera.zoom;
    const startX = Math.floor(leftWorld / minorStep) * minorStep;
    const startY = Math.floor(topWorld / minorStep) * minorStep;
    for (let x = startX; x <= rightWorld; x += minorStep) {
      ctx.moveTo(x, topWorld);
      ctx.lineTo(x, bottomWorld);
    }
    for (let y = startY; y <= bottomWorld; y += minorStep) {
      ctx.moveTo(leftWorld, y);
      ctx.lineTo(rightWorld, y);
    }
    ctx.stroke();
  }

  // Major grid
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(148, 179, 219, 0.12)';
  ctx.lineWidth = 1 / camera.zoom;
  const mStartX = Math.floor(leftWorld / majorStep) * majorStep;
  const mStartY = Math.floor(topWorld / majorStep) * majorStep;
  for (let x = mStartX; x <= rightWorld; x += majorStep) {
    ctx.moveTo(x, topWorld);
    ctx.lineTo(x, bottomWorld);
  }
  for (let y = mStartY; y <= bottomWorld; y += majorStep) {
    ctx.moveTo(leftWorld, y);
    ctx.lineTo(rightWorld, y);
  }
  ctx.stroke();

  // Origin crosshair
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
  ctx.lineWidth = 1.2 / camera.zoom;
  ctx.moveTo(-24, 0);
  ctx.lineTo(24, 0);
  ctx.moveTo(0, -24);
  ctx.lineTo(0, 24);
  ctx.stroke();

  ctx.restore();
}

function drawPolygonPath(ctx: CanvasRenderingContext2D, pts: Vec2[]) {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();
}

function drawRays(
  ctx: CanvasRenderingContext2D,
  trace: TraceResult,
  timeSec: number,
  showPulses: boolean,
  zoom: number
) {
  // 1. Virtual dashed extensions (normal blending for crisp legibility)
  if (trace.virtualSegments.length > 0) {
    ctx.save();
    ctx.setLineDash([7 / zoom, 6 / zoom]);
    ctx.lineCap = 'round';
    for (const seg of trace.virtualSegments) {
      ctx.globalAlpha = clamp(seg.intensity * 0.65, 0.15, 0.55);
      ctx.strokeStyle = seg.color;
      ctx.lineWidth = 1.5 / zoom;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Real light beams with additive blending (true luminous optical feel!)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';

  // Soft outer halo pass
  for (const seg of trace.segments) {
    const a = clamp(seg.intensity * 0.22, 0.04, 0.3);
    ctx.globalAlpha = a;
    ctx.strokeStyle = seg.color;
    ctx.lineWidth = 9.5 / Math.sqrt(Math.max(0.4, zoom));
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(seg.x2, seg.y2);
    ctx.stroke();
  }

  // Mid glow pass
  for (const seg of trace.segments) {
    const a = clamp(seg.intensity * 0.55, 0.1, 0.72);
    ctx.globalAlpha = a;
    ctx.strokeStyle = seg.color;
    ctx.lineWidth = 3.2 / Math.sqrt(Math.max(0.5, zoom));
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(seg.x2, seg.y2);
    ctx.stroke();
  }

  // Crisp bright core
  for (const seg of trace.segments) {
    const a = clamp(seg.intensity * 0.9, 0.25, 0.95);
    ctx.globalAlpha = a;
    ctx.strokeStyle = seg.wavelengthNm ? seg.color : '#ffffff';
    ctx.lineWidth = 1.25 / Math.sqrt(Math.max(0.6, zoom));
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(seg.x2, seg.y2);
    ctx.stroke();
  }

  // Animated photon pulse dots moving along exact ray distance
  if (showPulses) {
    const spacing = 115;
    const speed = 135;
    const phase = (timeSec * speed) % spacing;

    for (const seg of trace.segments) {
      const dx = seg.x2 - seg.x1;
      const dy = seg.y2 - seg.y1;
      const segLen = Math.hypot(dx, dy);
      if (segLen < 14) continue;

      const offset = (spacing - ((seg.distStart - phase) % spacing + spacing) % spacing) % spacing;
      ctx.fillStyle = '#ffffff';
      for (let d = offset; d < segLen; d += spacing) {
        const t = d / segLen;
        const px = seg.x1 + dx * t;
        const py = seg.y1 + dy * t;
        ctx.globalAlpha = clamp(seg.intensity * 0.85, 0.25, 0.95);
        ctx.beginPath();
        ctx.arc(px, py, 2.3 / Math.sqrt(Math.max(0.5, zoom)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

function drawLightSource(
  ctx: CanvasRenderingContext2D,
  item: LightSourceItem,
  isSelected: boolean
) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(item.angle);
  ctx.scale(item.scale, item.scale);

  const glowColor = item.enabled ? item.color : '#475569';

  // Subtle emitter aura when ON
  if (item.enabled) {
    const aura = ctx.createRadialGradient(14, 0, 2, 10, 0, 38);
    aura.addColorStop(0, `${glowColor}44`);
    aura.addColorStop(1, `${glowColor}00`);
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(10, 0, 38, 0, Math.PI * 2);
    ctx.fill();
  }

  if (item.kind === 'bulb') {
    // Glass bulb + brass screw base
    ctx.fillStyle = item.enabled ? `${glowColor}33` : 'rgba(71, 85, 105, 0.25)';
    ctx.strokeStyle = item.enabled ? glowColor : '#64748b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Filament
    ctx.strokeStyle = item.enabled ? '#fff7d6' : '#64748b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-6, 5);
    ctx.lineTo(-3, -4);
    ctx.lineTo(0, 2);
    ctx.lineTo(3, -4);
    ctx.lineTo(6, 5);
    ctx.stroke();

    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    ctx.fillRect(-10, 15, 20, 9);
    ctx.strokeRect(-10, 15, 20, 9);
  } else if (item.kind === 'point') {
    ctx.fillStyle = item.enabled ? glowColor : '#64748b';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = item.enabled ? '#ffffff' : '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.stroke();
  } else if (item.kind === 'multi-ray' || item.kind === 'adjustable-beam') {
    const bw = Math.max(24, item.beamWidth);
    const bodyH = clamp(bw + 16, 36, 170);
    // Anodized optical emitter housing
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = isSelected ? '#38bdf8' : '#64748b';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-24, -bodyH / 2, 46, bodyH, 6);
    ctx.fill();
    ctx.stroke();

    // Front aperture glass slit
    ctx.fillStyle = item.enabled ? glowColor : '#334155';
    ctx.fillRect(19, -bw / 2, 5, bw);

    // Subtle mounting fins
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-14, -bodyH / 2 + 6);
    ctx.lineTo(-14, bodyH / 2 - 6);
    ctx.moveTo(-6, -bodyH / 2 + 6);
    ctx.lineTo(-6, bodyH / 2 - 6);
    ctx.stroke();
  } else if (item.kind === 'flashlight') {
    // Tapered flashlight body
    ctx.fillStyle = '#1f2937';
    ctx.strokeStyle = isSelected ? '#38bdf8' : '#64748b';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-30, -10, 38, 20, 4);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(8, -10);
    ctx.lineTo(25, -16);
    ctx.lineTo(25, 16);
    ctx.lineTo(8, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lens cap
    ctx.fillStyle = item.enabled ? glowColor : '#334155';
    ctx.fillRect(23, -14, 4, 28);
  } else if (item.kind === 'led') {
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = isSelected ? '#38bdf8' : '#64748b';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-18, -14);
    ctx.lineTo(8, -14);
    ctx.arc(8, 0, 14, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(-18, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = item.enabled ? glowColor : '#334155';
    ctx.beginPath();
    ctx.arc(10, 0, 8, -Math.PI / 2, Math.PI / 2);
    ctx.fill();
  } else if (item.kind === 'spotlight') {
    // Stage spotlight barn-door housing
    ctx.fillStyle = '#1a2333';
    ctx.strokeStyle = isSelected ? '#38bdf8' : '#64748b';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-28, -16, 40, 32, 5);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(12, -16);
    ctx.lineTo(28, -24);
    ctx.lineTo(28, 24);
    ctx.lineTo(12, 16);
    ctx.closePath();
    ctx.fillStyle = '#243248';
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = item.enabled ? glowColor : '#334155';
    ctx.fillRect(25, -18, 4, 36);
  } else {
    // Precision Laser Housing (Red / Green / Blue)
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = isSelected ? '#38bdf8' : '#64748b';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-30, -11, 50, 22, 4);
    ctx.fill();
    ctx.stroke();

    // Color collar band
    ctx.fillStyle = item.color;
    ctx.fillRect(-6, -11, 8, 22);

    // Nozzle tip
    ctx.fillStyle = '#334155';
    ctx.fillRect(20, -6, 8, 12);
    ctx.strokeRect(20, -6, 8, 12);

    // Emitter dot
    ctx.fillStyle = item.enabled ? '#ffffff' : '#1f2937';
    ctx.beginPath();
    ctx.arc(28, 0, 3, 0, Math.PI * 2);
    ctx.fill();

    // Power LED
    ctx.fillStyle = item.enabled ? item.color : '#334155';
    ctx.beginPath();
    ctx.arc(-18, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawMirror(ctx: CanvasRenderingContext2D, item: MirrorItem, isSelected: boolean) {
  const poly = getMirrorPolyline(item, 36);
  if (poly.length < 2) return;

  ctx.save();
  // Backing diagonal hatch ticks behind reflective side (-x in local frame)
  const cosA = Math.cos(item.angle);
  const sinA = Math.sin(item.angle);
  const backX = -cosA * 9;
  const backY = -sinA * 9;

  // Solid dark backing bar
  ctx.beginPath();
  ctx.moveTo(poly[0].x, poly[0].y);
  for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.lineWidth = 10;
  ctx.lineCap = 'butt';
  ctx.stroke();

  // Backing hatching
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < poly.length; i += 2) {
    const p = poly[i];
    ctx.moveTo(p.x - cosA * 2, p.y - sinA * 2);
    ctx.lineTo(p.x + backX, p.y + backY);
  }
  ctx.stroke();

  // Reflective silver front coating
  ctx.beginPath();
  ctx.moveTo(poly[0].x, poly[0].y);
  for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
  ctx.strokeStyle = isSelected ? '#38bdf8' : '#dbeafe';
  ctx.lineWidth = 3.8;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Crisp inner white specular
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.restore();
}

function drawLens(ctx: CanvasRenderingContext2D, item: LensItem, isSelected: boolean) {
  const poly = getLensPolygon(item, 24);
  if (poly.length < 3) return;

  ctx.save();
  drawPolygonPath(ctx, poly);
  const grad = ctx.createLinearGradient(
    item.x - Math.sin(item.angle) * (item.height * item.scale) * 0.5,
    item.y + Math.cos(item.angle) * (item.height * item.scale) * 0.5,
    item.x + Math.sin(item.angle) * (item.height * item.scale) * 0.5,
    item.y - Math.cos(item.angle) * (item.height * item.scale) * 0.5
  );
  grad.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
  grad.addColorStop(0.5, 'rgba(186, 230, 253, 0.14)');
  grad.addColorStop(1, 'rgba(56, 189, 248, 0.28)');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = isSelected ? '#38bdf8' : 'rgba(186, 230, 253, 0.85)';
  ctx.lineWidth = isSelected ? 2.4 : 1.7;
  ctx.stroke();

  // Subtle refractive index label near lens center when selected
  if (isSelected) {
    ctx.fillStyle = '#bae6fd';
    ctx.font = '500 11px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`n=${item.refractiveIndex.toFixed(2)}`, item.x, item.y + (item.height * item.scale) / 2 + 16);
  }
  ctx.restore();
}

function drawExtraObject(
  ctx: CanvasRenderingContext2D,
  item: ExtraOpticalItem,
  trace: TraceResult,
  isSelected: boolean
) {
  ctx.save();

  if (
    item.kind === 'prism-triangle' ||
    item.kind === 'prism-rect' ||
    item.kind === 'glass-clear' ||
    item.kind === 'glass-colored' ||
    item.kind === 'block-transparent' ||
    item.kind === 'water-tank'
  ) {
    const pts = getOpticalPolygon(item);
    drawPolygonPath(ctx, pts);

    if (item.kind === 'water-tank') {
      ctx.fillStyle = 'rgba(14, 165, 233, 0.22)';
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#38bdf8' : 'rgba(125, 211, 252, 0.85)';
      ctx.lineWidth = isSelected ? 2.4 : 2;
      ctx.stroke();

      // Subtle top meniscus highlight
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y + 4);
      ctx.lineTo(pts[1].x, pts[1].y + 4);
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
      ctx.font = '500 11px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`Air · n=${item.refractiveIndex.toFixed(3)}`, item.x, item.y + item.height * item.scale * 0.5 - 10);
    } else if (item.kind === 'glass-colored') {
      ctx.fillStyle = `${item.tintColor}44`;
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#38bdf8' : item.tintColor;
      ctx.lineWidth = isSelected ? 2.4 : 2;
      ctx.stroke();
    } else {
      const tint =
        item.kind === 'prism-triangle' || item.kind === 'prism-rect'
          ? 'rgba(226, 232, 240, 0.14)'
          : 'rgba(147, 197, 253, 0.16)';
      ctx.fillStyle = tint;
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#38bdf8' : 'rgba(226, 232, 240, 0.82)';
      ctx.lineWidth = isSelected ? 2.4 : 1.7;
      ctx.stroke();

      // Crisp inner bevel line for prisms
      if (item.kind === 'prism-triangle') {
        const cx = item.x;
        const cy = item.y;
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const ix = cx + (pts[i].x - cx) * 0.86;
          const iy = cy + (pts[i].y - cy) * 0.86;
          if (i === 0) ctx.moveTo(ix, iy);
          else ctx.lineTo(ix, iy);
        }
        ctx.closePath();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  if (item.kind === 'optical-fiber') {
    const { polygon } = getOpticalFiberPolygon(item, 28);
    // Cladding outer glow/border
    drawPolygonPath(ctx, polygon);
    ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.45)';
    ctx.lineWidth = 7;
    ctx.stroke();

    // Inner core crisp rim
    ctx.strokeStyle = isSelected ? '#38bdf8' : 'rgba(165, 243, 252, 0.9)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.restore();
    return;
  }

  if (item.kind === 'slit-barrier') {
    const [seg1, seg2] = getSlitSegments(item);
    ctx.strokeStyle = isSelected ? '#38bdf8' : '#64748b';
    ctx.lineWidth = 10 * item.scale;
    ctx.lineCap = 'butt';
    for (const [a, b] of [seg1, seg2]) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 6 * item.scale;
    for (const [a, b] of [seg1, seg2]) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (item.kind === 'opaque-barrier') {
    const [a, b] = getFlatObjectSegment(item);
    ctx.strokeStyle = isSelected ? '#38bdf8' : '#475569';
    ctx.lineWidth = 12 * item.scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 7 * item.scale;
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (item.kind === 'white-screen') {
    const [a, b] = getFlatObjectSegment(item);
    ctx.strokeStyle = isSelected ? '#38bdf8' : '#94a3b8';
    ctx.lineWidth = 13 * item.scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 7 * item.scale;
    ctx.stroke();

    // Render live colored light spots striking this white screen!
    const hits = trace.screenHits.filter((h) => h.screenId === item.id);
    if (hits.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const hit of hits) {
        ctx.fillStyle = hit.color;
        ctx.globalAlpha = clamp(hit.intensity * 0.22, 0.08, 0.32);
        ctx.beginPath();
        ctx.arc(hit.x, hit.y, 14, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = clamp(hit.intensity * 0.55, 0.2, 0.72);
        ctx.beginPath();
        ctx.arc(hit.x, hit.y, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // Image/Shadow observation objects: arrow, circle, letter
  ctx.translate(item.x, item.y);
  ctx.rotate(item.angle);
  const h = item.height * item.scale;
  const halfH = h / 2;
  const color = item.tintColor || '#fb923c';

  if (item.kind === 'object-arrow') {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, halfH);
    ctx.lineTo(0, -halfH + 8);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -halfH);
    ctx.lineTo(-10, -halfH + 16);
    ctx.lineTo(10, -halfH + 16);
    ctx.closePath();
    ctx.fill();

    // Tiny base dot
    ctx.beginPath();
    ctx.arc(0, halfH, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.kind === 'object-circle') {
    const r = (item.height * item.scale) * 0.45;
    ctx.fillStyle = `${color}44`;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (item.kind === 'object-letter') {
    ctx.fillStyle = color;
    ctx.font = `700 ${Math.round(h)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.letter || 'F', 0, 0);
  }

  ctx.restore();
}

function drawImageObservations(
  ctx: CanvasRenderingContext2D,
  trace: TraceResult,
  showDistances: boolean,
  zoom: number
) {
  for (const obs of trace.imageObservations) {
    ctx.save();
    const imgH = obs.imageHeight;
    const isVirtual = !obs.isReal;
    const absH = Math.abs(imgH);
    if (absH < 6 || absH > 700) {
      ctx.restore();
      continue;
    }

    ctx.globalAlpha = isVirtual ? 0.55 : 0.85;
    if (isVirtual) ctx.setLineDash([5 / zoom, 4 / zoom]);

    ctx.strokeStyle = isVirtual ? '#a78bfa' : obs.color;
    ctx.fillStyle = isVirtual ? '#a78bfa' : obs.color;

    if (obs.objectKind === 'object-arrow') {
      const tipY = obs.imageY + (imgH >= 0 ? -absH / 2 : absH / 2);
      const baseY = obs.imageY + (imgH >= 0 ? absH / 2 : -absH / 2);
      const dir = imgH >= 0 ? 1 : -1;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(obs.imageX, baseY);
      ctx.lineTo(obs.imageX, tipY + dir * 10);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(obs.imageX, tipY);
      ctx.lineTo(obs.imageX - 8, tipY + dir * 14);
      ctx.lineTo(obs.imageX + 8, tipY + dir * 14);
      ctx.closePath();
      ctx.fill();
    } else if (obs.objectKind === 'object-circle') {
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(obs.imageX, obs.imageY, absH * 0.45, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.save();
      ctx.translate(obs.imageX, obs.imageY);
      if (obs.isInverted) ctx.scale(1, -1);
      ctx.font = `700 ${Math.round(absH)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(obs.letter || 'F', 0, 0);
      ctx.restore();
    }

    // Label below/above image
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.92;
    ctx.font = '500 11px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    const tag = `${isVirtual ? 'Maya' : 'Nyata'} · ${obs.isInverted ? 'Terbalik' : 'Tegak'} · M=${Math.abs(obs.magnification).toFixed(2)}x`;
    const labelY = obs.imageY + absH / 2 + 18;
    const tw = ctx.measureText(tag).width + 10;
    ctx.fillStyle = 'rgba(11, 17, 28, 0.85)';
    ctx.fillRect(obs.imageX - tw / 2, labelY - 10, tw, 16);
    ctx.fillStyle = isVirtual ? '#c4b5fd' : '#e2e8f0';
    ctx.fillText(tag, obs.imageX, labelY + 2);

    if (showDistances) {
      ctx.font = '500 10.5px "IBM Plex Mono", monospace';
      const sText = `s=${Math.round(obs.s)} px`;
      const spText = `s′=${Math.round(obs.sPrime)} px`;
      ctx.fillStyle = '#fde68a';
      ctx.fillText(sText, obs.objectX, obs.objectY + Math.abs(obs.objectHeight) / 2 + 16);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText(spText, obs.imageX, labelY + 18);
    }

    ctx.restore();
  }
}

function drawAnalysisOverlays(
  ctx: CanvasRenderingContext2D,
  trace: TraceResult,
  analysis: AnalysisFlags,
  zoom: number
) {
  // Principal axes
  if (analysis.showPrincipalAxis) {
    const drawnAxes = new Set<string>();
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
    ctx.lineWidth = 1.2 / zoom;
    ctx.setLineDash([12 / zoom, 6 / zoom, 3 / zoom, 6 / zoom]);
    for (const fm of trace.focalMarkers) {
      if (drawnAxes.has(fm.itemId)) continue;
      drawnAxes.add(fm.itemId);
      ctx.beginPath();
      ctx.moveTo(fm.axisX1, fm.axisY1);
      ctx.lineTo(fm.axisX2, fm.axisY2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Focal markers (F, F')
  if (analysis.showFocalPoints) {
    ctx.save();
    for (const fm of trace.focalMarkers) {
      ctx.strokeStyle = fm.isVirtual ? '#c084fc' : '#facc15';
      ctx.fillStyle = fm.isVirtual ? '#c084fc' : '#facc15';
      ctx.lineWidth = 1.8 / zoom;

      // Crisp diamond marker
      const s = 6 / Math.sqrt(Math.max(0.6, zoom));
      ctx.beginPath();
      ctx.moveTo(fm.x, fm.y - s);
      ctx.lineTo(fm.x + s, fm.y);
      ctx.lineTo(fm.x, fm.y + s);
      ctx.lineTo(fm.x - s, fm.y);
      ctx.closePath();
      if (!fm.isVirtual) ctx.fill();
      else ctx.stroke();

      ctx.font = `600 ${Math.round(11 / Math.sqrt(Math.max(0.6, zoom)))}px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(fm.label, fm.x, fm.y - s - 6);
    }
    ctx.restore();
  }

  // Normal lines & angle arcs at hit points
  if (analysis.showNormals || analysis.showAngles) {
    ctx.save();
    const normalLen = 58 / Math.sqrt(Math.max(0.5, zoom));
    const arcR = 26 / Math.sqrt(Math.max(0.5, zoom));

    for (const ann of trace.annotations) {
      if (analysis.showNormals) {
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
        ctx.lineWidth = 1.1 / zoom;
        ctx.setLineDash([4 / zoom, 4 / zoom]);
        ctx.beginPath();
        ctx.moveTo(ann.x - ann.nx * normalLen, ann.y - ann.ny * normalLen);
        ctx.lineTo(ann.x + ann.nx * normalLen, ann.y + ann.ny * normalLen);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (analysis.showAngles && ann.angleInDeg > 1.5) {
        const nAngle = Math.atan2(ann.ny, ann.nx);
        const inAngle = Math.atan2(ann.inDirY, ann.inDirX);
        const diffIn = ((inAngle - nAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

        ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
        ctx.lineWidth = 1.4 / zoom;
        ctx.beginPath();
        ctx.arc(ann.x, ann.y, arcR, nAngle, inAngle, diffIn < 0);
        ctx.stroke();

        const drawAngleChip = (txt: string, cx: number, cy: number, color: string) => {
          const w = ctx.measureText(txt).width + 8;
          const h = 15;
          ctx.fillStyle = 'rgba(8, 13, 23, 0.86)';
          ctx.beginPath();
          ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 4);
          ctx.fill();
          ctx.fillStyle = color;
          ctx.fillText(txt, cx, cy + 0.5);
        };

        // Readout positioned along bisector of normal & incoming
        const midIn = nAngle + diffIn * 0.5;
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawAngleChip(
          `${ann.angleInDeg.toFixed(1)}°`,
          ann.x + Math.cos(midIn) * (arcR + 23),
          ann.y + Math.sin(midIn) * (arcR + 23),
          '#fde68a'
        );

        // Outgoing angle arc
        const baseOutN =
          ann.kind === 'refract' ? Math.atan2(-ann.ny, -ann.nx) : nAngle;
        const outAngle = Math.atan2(ann.outDirY, ann.outDirX);
        const diffOut = ((outAngle - baseOutN + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        ctx.strokeStyle =
          ann.kind === 'tir' ? 'rgba(244, 114, 182, 0.9)' : 'rgba(56, 189, 248, 0.85)';
        ctx.beginPath();
        ctx.arc(ann.x, ann.y, arcR - 4, baseOutN, outAngle, diffOut < 0);
        ctx.stroke();

        const midOut = baseOutN + diffOut * 0.5;
        drawAngleChip(
          `${ann.angleOutDeg.toFixed(1)}°`,
          ann.x + Math.cos(midOut) * (arcR + 21),
          ann.y + Math.sin(midOut) * (arcR + 21),
          ann.kind === 'tir' ? '#f9a8d4' : '#7dd3fc'
        );
      }
    }
    ctx.restore();
  }
}

function drawProtractor(ctx: CanvasRenderingContext2D, p: ProtractorState) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);

  // Translucent glass ring
  ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner circle
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, p.radius - 26, 0, Math.PI * 2);
  ctx.stroke();

  // Crosshair
  ctx.beginPath();
  ctx.moveTo(-p.radius, 0);
  ctx.lineTo(p.radius, 0);
  ctx.moveTo(0, -p.radius);
  ctx.lineTo(0, p.radius);
  ctx.stroke();

  // Degree ticks
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const isMid = deg % 10 === 0;
    const inner = p.radius - (isMajor ? 14 : isMid ? 9 : 5);
    ctx.strokeStyle = isMajor
      ? 'rgba(226, 232, 240, 0.9)'
      : 'rgba(148, 163, 184, 0.55)';
    ctx.lineWidth = isMajor ? 1.4 : 0.9;
    ctx.beginPath();
    ctx.moveTo(Math.cos(rad) * inner, Math.sin(rad) * inner);
    ctx.lineTo(Math.cos(rad) * p.radius, Math.sin(rad) * p.radius);
    ctx.stroke();

    if (isMajor) {
      const tx = Math.cos(rad) * (p.radius - 24);
      const ty = Math.sin(rad) * (p.radius - 24);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '500 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${deg}°`, tx, ty);
    }
  }

  // Rotation knob outside 0°
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(p.radius + 18, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0b111c';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}

function drawSelectionHandles(
  ctx: CanvasRenderingContext2D,
  item: OpticalItem,
  zoom: number
) {
  const handles = getItemHandles(item);
  const r = 7 / Math.sqrt(Math.max(0.5, zoom));

  ctx.save();
  // Connector arm from item center to rotate handle
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
  ctx.lineWidth = 1.4 / zoom;
  ctx.setLineDash([4 / zoom, 3 / zoom]);
  ctx.beginPath();
  ctx.moveTo(item.x, item.y);
  ctx.lineTo(handles.rotate.x, handles.rotate.y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Rotate handle (sky circle)
  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = '#0b111c';
  ctx.lineWidth = 2 / zoom;
  ctx.beginPath();
  ctx.arc(handles.rotate.x, handles.rotate.y, r + 1.5 / zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Resize handle (crisp white square)
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#0b111c';
  ctx.lineWidth = 1.8 / zoom;
  ctx.fillRect(handles.resize.x - r, handles.resize.y - r, r * 2, r * 2);
  ctx.strokeRect(handles.resize.x - r, handles.resize.y - r, r * 2, r * 2);

  // Free curve handle (amber diamond)
  if (handles.curve) {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(handles.curve.x, handles.curve.y - r - 1);
    ctx.lineTo(handles.curve.x + r + 1, handles.curve.y);
    ctx.lineTo(handles.curve.x, handles.curve.y + r + 1);
    ctx.lineTo(handles.curve.x - r - 1, handles.curve.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

export function renderLabCanvas(opts: RenderOptions): void {
  const {
    ctx,
    width,
    height,
    camera,
    items,
    trace,
    selectedIds,
    analysis,
    protractor,
    timeSec,
    marquee,
    hideHandles,
  } = opts;

  drawBackgroundAndGrid(ctx, width, height, camera, analysis.showGrid);

  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  // Draw principal axis & focal points behind rays so rays gleam on top
  drawAnalysisOverlays(ctx, trace, { ...analysis, showNormals: false, showAngles: false }, camera.zoom);

  // Draw additive glowing rays + virtual dashed lines
  drawRays(ctx, trace, timeSec, analysis.showPulses, camera.zoom);

  // Draw image projections formed by thin lens / curved mirrors
  drawImageObservations(ctx, trace, analysis.showDistances, camera.zoom);

  // Draw optical bodies
  for (const item of items) {
    const sel = !hideHandles && selectedIds.has(item.id);
    if (item.category === 'objects') drawExtraObject(ctx, item, trace, sel);
    else if (item.category === 'lenses') drawLens(ctx, item, sel);
    else if (item.category === 'mirrors') drawMirror(ctx, item, sel);
    else if (item.category === 'sources') drawLightSource(ctx, item, sel);
  }

  // Draw normals & angle annotations on top of surfaces for readability
  drawAnalysisOverlays(
    ctx,
    trace,
    {
      ...analysis,
      showFocalPoints: false,
      showPrincipalAxis: false,
    },
    camera.zoom
  );

  // Virtual Protractor (busur virtual)
  if (analysis.showProtractor) {
    drawProtractor(ctx, protractor);
  }

  // Selection handles
  if (!hideHandles && selectedIds.size === 1) {
    const onlyId = Array.from(selectedIds)[0];
    const selectedItem = items.find((i) => i.id === onlyId);
    if (selectedItem) {
      drawSelectionHandles(ctx, selectedItem, camera.zoom);
    }
  } else if (!hideHandles && selectedIds.size > 1) {
    // Highlight multi-selected items with subtle corner rings
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
    ctx.lineWidth = 1.6 / camera.zoom;
    ctx.setLineDash([5 / camera.zoom, 4 / camera.zoom]);
    for (const id of selectedIds) {
      const it = items.find((i) => i.id === id);
      if (!it) continue;
      ctx.beginPath();
      ctx.arc(it.x, it.y, 44 * it.scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();

  // Multi-select marquee rectangle in screen coordinates
  if (marquee) {
    ctx.save();
    const x = Math.min(marquee.x1, marquee.x2);
    const y = Math.min(marquee.y1, marquee.y2);
    const w = Math.abs(marquee.x2 - marquee.x1);
    const h = Math.abs(marquee.y2 - marquee.y1);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
    ctx.lineWidth = 1.2;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }
}
