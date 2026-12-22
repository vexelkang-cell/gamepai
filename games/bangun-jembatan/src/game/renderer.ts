import { getSpanGeometry } from './levels';
import { DECK_Y, getStressColor, MATERIALS, UNIT_PX } from './materials';
import {
  BeamData,
  Blueprint,
  BuildTool,
  LevelDef,
  MaterialId,
  NodeData,
  Particle,
  SimBeam,
  SimNode,
  SimState,
  SimVehicle,
  VisualMode,
} from './types';
import { VEHICLES } from './vehicles';

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

export interface HoverPreview {
  startNode: NodeData | null;
  endX: number;
  endY: number;
  snapNode: NodeData | null;
  valid: boolean;
  reason?: string;
  lengthUnits: number;
  material: MaterialId;
}

export interface RenderOptions {
  level: LevelDef;
  blueprint: Blueprint;
  sim: SimState | null;
  camera: CameraState;
  visualMode: VisualMode;
  tool: BuildTool;
  showGuide: boolean;
  isTitleShowcase: boolean;
  hoveredNodeId: number | null;
  hoveredBeamId: number | null;
  dragPreview: HoverPreview | null;
  particles: Particle[];
  time: number;
  width: number;
  height: number;
}

const MAX_PARTICLES = 180;

export function createParticlePool(): Particle[] {
  const pool: Particle[] = [];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    pool.push({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 2,
      life: 0,
      maxLife: 1,
      color: '#FFFFFF',
      kind: 'spark',
    });
  }
  return pool;
}

export function spawnParticles(
  pool: Particle[],
  x: number,
  y: number,
  count: number,
  kind: Particle['kind'],
  color: string,
) {
  let spawned = 0;
  for (let i = 0; i < pool.length && spawned < count; i++) {
    const p = pool[i];
    if (p.active) continue;
    p.active = true;
    p.x = x + (Math.random() - 0.5) * 10;
    p.y = y + (Math.random() - 0.5) * 8;
    const angle =
      kind === 'splash'
        ? -Math.PI * (0.2 + Math.random() * 0.6)
        : Math.random() * Math.PI * 2;
    const speed =
      kind === 'splash'
        ? 90 + Math.random() * 190
        : kind === 'debris'
          ? 65 + Math.random() * 140
          : 45 + Math.random() * 150;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed - (kind === 'splash' ? 40 : 20);
    p.size =
      kind === 'splash'
        ? 3.5 + Math.random() * 4.5
        : kind === 'debris'
          ? 3 + Math.random() * 4
          : 2 + Math.random() * 2.5;
    p.maxLife = kind === 'splash' ? 0.85 : kind === 'debris' ? 1.1 : 0.45 + Math.random() * 0.25;
    p.life = p.maxLife;
    p.color = color;
    p.kind = kind;
    spawned++;
  }
}

export function updateParticles(pool: Particle[], dt: number, floorY: number) {
  for (let i = 0; i < pool.length; i++) {
    const p = pool[i];
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.active = false;
      continue;
    }
    p.vy += (p.kind === 'dust' ? 80 : 480) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.y > floorY + 8 && p.kind === 'debris') {
      p.y = floorY + 8;
      p.vy *= -0.25;
      p.vx *= 0.6;
    }
  }
}

export function computeAutoFitCamera(
  level: LevelDef,
  width: number,
  height: number,
  topReservePx: number,
  bottomReservePx: number,
): CameraState {
  const spanPx = level.spanUnits * UNIT_PX;
  // Include comfortable side cliff approach space + vertical truss/tower room
  const desiredWorldW = spanPx + 220;
  const desiredWorldH = level.floorY + 235;
  const availW = Math.max(240, width - 20);
  const availH = Math.max(200, height - topReservePx - bottomReservePx);
  const zoom = Math.max(0.45, Math.min(1.65, Math.min(availW / desiredWorldW, availH / desiredWorldH)));
  const centerWorldY = (level.floorY - 125) * 0.5;
  const centerOffsetScreen = (topReservePx - bottomReservePx) * 0.5;
  return {
    x: 0,
    y: centerWorldY - centerOffsetScreen / zoom,
    zoom,
  };
}

export function screenToWorld(
  sx: number,
  sy: number,
  width: number,
  height: number,
  cam: CameraState,
) {
  return {
    x: (sx - width * 0.5) / cam.zoom + cam.x,
    y: (sy - height * 0.5) / cam.zoom + cam.y,
  };
}

function drawSkyAndMountains(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  level: LevelDef,
  time: number,
) {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  if (level.theme === 'canyon') {
    skyGrad.addColorStop(0, '#5E9AC6');
    skyGrad.addColorStop(0.55, '#C4DDE8');
    skyGrad.addColorStop(1, '#F2DFCA');
  } else if (level.theme === 'valley') {
    skyGrad.addColorStop(0, '#4E82AE');
    skyGrad.addColorStop(0.58, '#A9CCE3');
    skyGrad.addColorStop(1, '#E3EEF5');
  } else {
    skyGrad.addColorStop(0, '#4D92C9');
    skyGrad.addColorStop(0.55, '#A9D3F0');
    skyGrad.addColorStop(1, '#E9F5FC');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft sun disc
  const sunX = w * 0.78;
  const sunY = h * 0.16;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 130);
  sunGlow.addColorStop(0, 'rgba(255, 250, 224, 0.92)');
  sunGlow.addColorStop(0.28, 'rgba(255, 244, 200, 0.35)');
  sunGlow.addColorStop(1, 'rgba(255, 244, 200, 0)');
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 130, 0, Math.PI * 2);
  ctx.fill();

  // Drifting stylized flat clouds
  ctx.fillStyle = 'rgba(255, 255, 255, 0.66)';
  for (let i = 0; i < 4; i++) {
    const cx = ((w * (0.18 + i * 0.27) + time * (6 + i * 1.6)) % (w + 220)) - 110;
    const cy = h * (0.12 + (i % 2) * 0.085);
    const scale = 0.75 + (i % 3) * 0.24;
    ctx.beginPath();
    ctx.arc(cx, cy, 24 * scale, 0, Math.PI * 2);
    ctx.arc(cx + 22 * scale, cy - 8 * scale, 20 * scale, 0, Math.PI * 2);
    ctx.arc(cx + 44 * scale, cy, 18 * scale, 0, Math.PI * 2);
    ctx.arc(cx - 20 * scale, cy + 4 * scale, 16 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // Far mountain silhouette
  const farColor =
    level.theme === 'canyon'
      ? 'rgba(148, 128, 118, 0.34)'
      : level.theme === 'valley'
        ? 'rgba(98, 128, 152, 0.34)'
        : 'rgba(116, 150, 176, 0.34)';
  ctx.fillStyle = farColor;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.56);
  ctx.lineTo(w * 0.18, h * 0.43);
  ctx.lineTo(w * 0.34, h * 0.54);
  ctx.lineTo(w * 0.52, h * 0.38);
  ctx.lineTo(w * 0.72, h * 0.52);
  ctx.lineTo(w * 0.88, h * 0.41);
  ctx.lineTo(w, h * 0.5);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Closer ridge silhouette
  const nearColor =
    level.theme === 'canyon'
      ? 'rgba(130, 102, 82, 0.28)'
      : 'rgba(84, 120, 134, 0.26)';
  ctx.fillStyle = nearColor;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.65);
  ctx.lineTo(w * 0.24, h * 0.56);
  ctx.lineTo(w * 0.46, h * 0.67);
  ctx.lineTo(w * 0.68, h * 0.54);
  ctx.lineTo(w * 0.92, h * 0.64);
  ctx.lineTo(w, h * 0.6);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

function drawDraftingGrid(
  ctx: CanvasRenderingContext2D,
  level: LevelDef,
  alpha: number,
) {
  if (alpha <= 0) return;
  const { leftX, rightX } = getSpanGeometry(level);
  ctx.save();
  ctx.strokeStyle = `rgba(28, 62, 92, ${alpha})`;
  ctx.lineWidth = 1;
  const minY = -240;
  const maxY = level.floorY;

  for (let x = leftX - UNIT_PX * 2; x <= rightX + UNIT_PX * 2; x += UNIT_PX) {
    ctx.beginPath();
    ctx.moveTo(x, minY);
    ctx.lineTo(x, maxY);
    ctx.stroke();
  }
  for (let y = minY; y <= maxY; y += UNIT_PX) {
    ctx.beginPath();
    ctx.moveTo(leftX - UNIT_PX * 2, y);
    ctx.lineTo(rightX + UNIT_PX * 2, y);
    ctx.stroke();
  }
  // Subtle half-unit dots for snapping precision
  ctx.fillStyle = `rgba(28, 62, 92, ${alpha * 1.4})`;
  for (let x = leftX; x <= rightX; x += UNIT_PX) {
    for (let y = -180; y <= level.floorY - 30; y += UNIT_PX) {
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawTerrainAndWater(
  ctx: CanvasRenderingContext2D,
  level: LevelDef,
  time: number,
  isTitleShowcase: boolean,
) {
  const { leftX, rightX } = getSpanGeometry(level);
  const farLeft = leftX - 900;
  const farRight = rightX + 900;
  const deepY = level.floorY + 520;

  // Water / Gorge Floor Backdrop
  if (level.theme === 'canyon') {
    const floorGrad = ctx.createLinearGradient(0, level.floorY - 20, 0, deepY);
    floorGrad.addColorStop(0, '#6B4F3B');
    floorGrad.addColorStop(0.25, '#4F3A2C');
    floorGrad.addColorStop(1, '#2D2119');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(farLeft, level.floorY, farRight - farLeft, deepY - level.floorY);

    // Subtle canyon riverbed stones
    ctx.fillStyle = '#5B4333';
    for (let x = leftX - 180; x < rightX + 180; x += 68) {
      ctx.beginPath();
      ctx.ellipse(x, level.floorY + 5, 32, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const waterGrad = ctx.createLinearGradient(0, level.floorY - 8, 0, deepY);
    waterGrad.addColorStop(0, '#2E93B5');
    waterGrad.addColorStop(0.22, '#1B6E8C');
    waterGrad.addColorStop(1, '#0D3849');
    ctx.fillStyle = waterGrad;
    ctx.fillRect(farLeft, level.floorY, farRight - farLeft, deepY - level.floorY);

    // Animated wave crests
    ctx.strokeStyle = 'rgba(220, 245, 255, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = farLeft; x <= farRight; x += 28) {
      const wy =
        level.floorY + Math.sin(x * 0.032 + time * 2.2) * 3.5 + Math.cos(x * 0.017 - time * 1.4) * 1.8;
      if (x === farLeft) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();

    // Subtle secondary ripples
    ctx.strokeStyle = 'rgba(180, 232, 248, 0.25)';
    ctx.lineWidth = 2;
    for (let row = 1; row <= 3; row++) {
      const ry = level.floorY + row * 24;
      for (let x = leftX - 60; x <= rightX + 60; x += 95) {
        const shift = ((time * (18 + row * 4) + row * 37) % 95) - 45;
        ctx.beginPath();
        ctx.moveTo(x + shift, ry);
        ctx.lineTo(x + shift + 32, ry);
        ctx.stroke();
      }
    }
  }

  // Rock colors by theme
  const rockMain =
    level.theme === 'canyon' ? '#8A5D41' : level.theme === 'valley' ? '#5E6870' : '#73614F';
  const rockDark =
    level.theme === 'canyon' ? '#5C3C28' : level.theme === 'valley' ? '#40484F' : '#4E4033';
  const grassTop =
    level.theme === 'canyon' ? '#7D8B47' : level.theme === 'valley' ? '#4C7F42' : '#588E41';

  // Left Cliff
  ctx.fillStyle = rockMain;
  ctx.beginPath();
  ctx.moveTo(farLeft, DECK_Y + 6);
  ctx.lineTo(leftX + 10, DECK_Y + 6);
  ctx.lineTo(leftX + 16, DECK_Y + 55);
  ctx.lineTo(leftX + 36, level.floorY - 40);
  ctx.lineTo(leftX + 62, deepY);
  ctx.lineTo(farLeft, deepY);
  ctx.closePath();
  ctx.fill();

  // Left strata shadows
  ctx.fillStyle = rockDark;
  ctx.beginPath();
  ctx.moveTo(leftX - 8, DECK_Y + 58);
  ctx.lineTo(leftX + 16, DECK_Y + 55);
  ctx.lineTo(leftX + 36, level.floorY - 40);
  ctx.lineTo(leftX + 62, deepY);
  ctx.lineTo(leftX - 38, deepY);
  ctx.lineTo(leftX - 24, level.floorY - 25);
  ctx.closePath();
  ctx.fill();

  // Right Cliff
  ctx.fillStyle = rockMain;
  ctx.beginPath();
  ctx.moveTo(farRight, DECK_Y + 6);
  ctx.lineTo(rightX - 10, DECK_Y + 6);
  ctx.lineTo(rightX - 16, DECK_Y + 55);
  ctx.lineTo(rightX - 36, level.floorY - 40);
  ctx.lineTo(rightX - 62, deepY);
  ctx.lineTo(farRight, deepY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = rockDark;
  ctx.beginPath();
  ctx.moveTo(rightX + 8, DECK_Y + 58);
  ctx.lineTo(rightX - 16, DECK_Y + 55);
  ctx.lineTo(rightX - 36, level.floorY - 40);
  ctx.lineTo(rightX - 62, deepY);
  ctx.lineTo(rightX + 38, deepY);
  ctx.lineTo(rightX + 24, level.floorY - 25);
  ctx.closePath();
  ctx.fill();

  // Grass strips
  ctx.fillStyle = grassTop;
  ctx.fillRect(farLeft, DECK_Y, leftX - farLeft + 6, 13);
  ctx.fillRect(rightX - 6, DECK_Y, farRight - rightX + 6, 13);

  // Asphalt approach roads + concrete abutment caps
  ctx.fillStyle = '#3B424C';
  ctx.fillRect(farLeft, DECK_Y - 3, leftX - farLeft + 6, 10);
  ctx.fillRect(rightX - 6, DECK_Y - 3, farRight - rightX + 6, 10);

  // Dashed road centerline
  ctx.strokeStyle = '#EAB308';
  ctx.lineWidth = 2;
  ctx.setLineDash([14, 12]);
  ctx.beginPath();
  ctx.moveTo(farLeft, DECK_Y + 2);
  ctx.lineTo(leftX - 8, DECK_Y + 2);
  ctx.moveTo(rightX + 8, DECK_Y + 2);
  ctx.lineTo(farRight, DECK_Y + 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Concrete abutment pads at cliff edges
  ctx.fillStyle = '#CBD2D9';
  ctx.strokeStyle = '#52606D';
  ctx.lineWidth = 1.5;
  ctx.fillRect(leftX - 24, DECK_Y - 4, 28, 34);
  ctx.strokeRect(leftX - 24, DECK_Y - 4, 28, 34);
  ctx.fillRect(rightX - 4, DECK_Y - 4, 28, 34);
  ctx.strokeRect(rightX - 4, DECK_Y - 4, 28, 34);

  // Finish flag on right side
  const flagX = rightX + 64;
  ctx.strokeStyle = '#1F2933';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(flagX, DECK_Y - 3);
  ctx.lineTo(flagX, DECK_Y - 56);
  ctx.stroke();
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.moveTo(flagX, DECK_Y - 56);
  ctx.lineTo(flagX + 30, DECK_Y - 46 + Math.sin(time * 5) * 2.5);
  ctx.lineTo(flagX, DECK_Y - 35);
  ctx.closePath();
  ctx.fill();

  // Supporting terrain pedestals for extra pier/tower anchors (hidden for cliff dots on title showcase)
  for (const anchor of level.extraAnchors) {
    const ax = leftX + anchor.unitX * UNIT_PX;
    const ay = DECK_Y + anchor.unitY * UNIT_PX;
    if (anchor.kind === 'pier') {
      ctx.fillStyle = rockDark;
      ctx.beginPath();
      ctx.moveTo(ax - 22, ay + 4);
      ctx.lineTo(ax + 22, ay + 4);
      ctx.lineTo(ax + 34, deepY);
      ctx.lineTo(ax - 34, deepY);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#CBD2D9';
      ctx.strokeStyle = '#52606D';
      ctx.lineWidth = 1.5;
      ctx.fillRect(ax - 20, ay - 6, 40, 14);
      ctx.strokeRect(ax - 20, ay - 6, 40, 14);
    } else if (anchor.kind === 'tower') {
      ctx.save();
      ctx.strokeStyle = '#52606D';
      ctx.fillStyle = '#9AA5B1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ax - 12, DECK_Y);
      ctx.lineTo(ax - 6, ay);
      ctx.lineTo(ax + 6, ay);
      ctx.lineTo(ax + 12, DECK_Y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#3E4C59';
      ctx.lineWidth = 1.6;
      const steps = Math.max(2, Math.round(Math.abs(DECK_Y - ay) / 30));
      for (let s = 0; s < steps; s++) {
        const y0 = DECK_Y + ((ay - DECK_Y) * s) / steps;
        const y1 = DECK_Y + ((ay - DECK_Y) * (s + 1)) / steps;
        const w0 = 11 - (5 * s) / steps;
        const w1 = 11 - (5 * (s + 1)) / steps;
        ctx.beginPath();
        ctx.moveTo(ax - w0, y0);
        ctx.lineTo(ax + w1, y1);
        ctx.moveTo(ax + w0, y0);
        ctx.lineTo(ax - w1, y1);
        ctx.stroke();
      }
      ctx.restore();
    } else if (anchor.kind === 'cliff' && !isTitleShowcase) {
      ctx.fillStyle = '#CBD2D9';
      ctx.strokeStyle = '#52606D';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ax, ay, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Stylized alpine pine trees on cliff shoulders for world depth
  const drawPine = (px: number, py: number, scale: number) => {
    ctx.fillStyle = '#4E3929';
    ctx.fillRect(px - 2.5 * scale, py - 10 * scale, 5 * scale, 12 * scale);
    ctx.fillStyle = level.theme === 'canyon' ? '#5F7441' : '#356847';
    for (let t = 0; t < 3; t++) {
      const ty = py - (10 + t * 11) * scale;
      const tw = (15 - t * 3.5) * scale;
      ctx.beginPath();
      ctx.moveTo(px - tw, ty);
      ctx.lineTo(px, ty - 18 * scale);
      ctx.lineTo(px + tw, ty);
      ctx.closePath();
      ctx.fill();
    }
  };
  drawPine(leftX - 58, DECK_Y + 2, 0.95);
  drawPine(leftX - 92, DECK_Y + 2, 0.72);
  drawPine(rightX + 108, DECK_Y + 2, 0.88);
  drawPine(rightX + 136, DECK_Y + 2, 0.65);

  // Subtle horizontal geological rock strata bands on cliffs
  ctx.fillStyle = 'rgba(25, 18, 12, 0.16)';
  for (let row = 0; row < 5; row++) {
    const sy = DECK_Y + 38 + row * 46;
    ctx.fillRect(farLeft, sy, leftX + 20 - farLeft, 12);
    ctx.fillRect(rightX - 20, sy + 14, farRight - (rightX - 20), 10);
  }
}

function drawGuide(ctx: CanvasRenderingContext2D, level: LevelDef) {
  if (!level.guide || level.guide.length === 0) return;
  ctx.save();
  ctx.setLineDash([7, 7]);
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  const verts = new Map<string, { x: number; y: number }>();
  for (const seg of level.guide) {
    ctx.strokeStyle =
      seg.material === 'road'
        ? 'rgba(30, 41, 59, 0.45)'
        : seg.material === 'cable'
          ? 'rgba(14, 116, 144, 0.48)'
          : 'rgba(217, 119, 6, 0.5)';
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(seg.x2, seg.y2);
    ctx.stroke();
    verts.set(`${Math.round(seg.x1)},${Math.round(seg.y1)}`, { x: seg.x1, y: seg.y1 });
    verts.set(`${Math.round(seg.x2)},${Math.round(seg.y2)}`, { x: seg.x2, y: seg.y2 });
  }
  ctx.setLineDash([]);
  // Hollow guide joint markers
  for (const pt of verts.values()) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawSingleBeam(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  material: MaterialId,
  visualMode: VisualMode,
  stress: number,
  force: number,
  bend: number,
  broken: boolean,
  hovered: boolean,
) {
  const spec = MATERIALS[material];
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  const mx = (ax + bx) * 0.5;
  const my = (ay + by) * 0.5;

  // Exaggerate bending visually in Deform mode
  const bendAmp =
    visualMode === 'deform' ? bend * 2.2 : material === 'cable' ? Math.max(0, bend * 1.1) : bend * 0.45;
  const ctrlX = mx + (material === 'cable' ? 0 : nx * bendAmp);
  const ctrlY = my + (material === 'cable' ? Math.abs(bendAmp) : ny * bendAmp);

  let strokeMain = spec.color;
  let strokeAccent = spec.accentColor;
  if (visualMode === 'stress') {
    strokeMain = getStressColor(stress, broken);
    strokeAccent = broken ? '#94A3B8' : '#FFFFFF';
  } else if (visualMode === 'deform') {
    strokeMain = broken ? '#64748B' : stress > 0.7 ? '#F97316' : '#0284C7';
    strokeAccent = '#E0F2FE';
  } else if (visualMode === 'damage') {
    if (broken) {
      strokeMain = '#64748B';
    } else if (stress >= 0.85) {
      strokeMain = '#EF4444';
    } else if (stress >= 0.65) {
      strokeMain = '#F97316';
    } else {
      strokeMain = '#94A3B8';
    }
    strokeAccent = '#FEE2E2';
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawCurve = () => {
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    if (Math.abs(bendAmp) > 0.35) {
      ctx.quadraticCurveTo(ctrlX, ctrlY, bx, by);
    } else {
      ctx.lineTo(bx, by);
    }
  };

  if (hovered) {
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
    ctx.lineWidth = spec.thickness + 8;
    drawCurve();
    ctx.stroke();
  }

  if (material === 'cable') {
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = spec.thickness + 2;
    drawCurve();
    ctx.stroke();

    ctx.strokeStyle = visualMode === 'normal' ? '#CBD2D9' : strokeMain;
    ctx.lineWidth = spec.thickness;
    ctx.setLineDash([4, 3]);
    drawCurve();
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (spec.isRoad) {
    // Dark outline
    ctx.strokeStyle = '#182026';
    ctx.lineWidth = spec.thickness + 3;
    drawCurve();
    ctx.stroke();

    // Asphalt surface
    ctx.strokeStyle = strokeMain;
    ctx.lineWidth = spec.thickness;
    drawCurve();
    ctx.stroke();

    // Curb / yellow lane stripe
    ctx.strokeStyle = visualMode === 'normal' ? '#EAB308' : strokeAccent;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 7]);
    drawCurve();
    ctx.stroke();
    ctx.setLineDash([]);

    // Guardrail top highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(ax + nx * -5.5, ay + ny * -5.5);
    ctx.lineTo(bx + nx * -5.5, by + ny * -5.5);
    ctx.stroke();
  } else {
    // Steel girder or concrete pillar
    ctx.strokeStyle = '#182026';
    ctx.lineWidth = spec.thickness + 3;
    drawCurve();
    ctx.stroke();

    ctx.strokeStyle = strokeMain;
    ctx.lineWidth = spec.thickness;
    drawCurve();
    ctx.stroke();

    // Inner metallic flange line
    ctx.strokeStyle = visualMode === 'normal' ? strokeAccent : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = Math.max(1.4, spec.thickness * 0.25);
    drawCurve();
    ctx.stroke();

    // Pillar decorative tie-ribs
    if (material === 'pillar' && len > 45) {
      ctx.strokeStyle = 'rgba(24, 32, 38, 0.35)';
      ctx.lineWidth = 1.4;
      const count = Math.floor(len / 28);
      for (let i = 1; i < count; i++) {
        const t = i / count;
        const px = ax + dx * t;
        const py = ay + dy * t;
        ctx.beginPath();
        ctx.moveTo(px - nx * 5, py - ny * 5);
        ctx.lineTo(px + nx * 5, py + ny * 5);
        ctx.stroke();
      }
    }
  }

  // Stress mode: show T (tarik) / C (tekan) small crisp badge on loaded beams
  if (visualMode === 'stress' && !broken && stress > 0.25 && len > 40) {
    const label = force >= 0 ? 'T' : 'C';
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(ctrlX, ctrlY, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = strokeMain;
    ctx.font = 'bold 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, ctrlX, ctrlY + 0.5);
  }

  // Damage mode: draw crack marks on high-stress beams
  if (visualMode === 'damage' && !broken && stress >= 0.65) {
    ctx.strokeStyle = '#7F1D1D';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ctrlX - 5, ctrlY - 6);
    ctx.lineTo(ctrlX + 1, ctrlY);
    ctx.lineTo(ctrlX - 3, ctrlY + 4);
    ctx.lineTo(ctrlX + 4, ctrlY + 7);
    ctx.stroke();
  }

  ctx.restore();
}

function drawNodes(
  ctx: CanvasRenderingContext2D,
  nodes: Array<{
    id: number;
    x: number;
    y: number;
    fixed: boolean;
    anchorKind?: NodeData['anchorKind'];
    peakStress?: number;
    damageFlash?: number;
  }>,
  visualMode: VisualMode,
  isBuildMode: boolean,
  hoveredNodeId: number | null,
) {
  for (const n of nodes) {
    const isHovered = n.id === hoveredNodeId;
    const baseRadius = n.fixed ? 9.5 : 7.5;
    const r = isHovered ? baseRadius + 3 : baseRadius;

    ctx.save();
    // Touch halo in build mode
    if (isBuildMode) {
      ctx.fillStyle = isHovered
        ? 'rgba(245, 158, 11, 0.32)'
        : n.fixed
          ? 'rgba(16, 185, 129, 0.16)'
          : 'rgba(15, 23, 42, 0.12)';
      ctx.beginPath();
      ctx.arc(n.x, n.y, r + 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Main gusset pin
    let fill = n.fixed ? '#10B981' : '#F3F6F8';
    if (visualMode === 'stress' && typeof n.peakStress === 'number' && n.peakStress > 0.1) {
      fill = getStressColor(n.peakStress, false);
    } else if (visualMode === 'damage' && typeof n.peakStress === 'number' && n.peakStress > 0.65) {
      fill = '#EF4444';
    } else if (isHovered) {
      fill = '#F59E0B';
    }

    if (n.damageFlash && n.damageFlash > 0.05) {
      fill = '#FFFFFF';
    }

    ctx.fillStyle = '#182026';
    ctx.beginPath();
    ctx.arc(n.x, n.y, r + 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Inner bolt dot
    ctx.fillStyle = '#182026';
    ctx.beginPath();
    ctx.arc(n.x, n.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawWheel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  angle: number,
  spoked: boolean,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Tire
  ctx.fillStyle = '#182026';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  if (spoked) {
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r - 2.2, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (r - 2.2), Math.sin(a) * (r - 2.2));
      ctx.stroke();
    }
  } else {
    // Alloy rim
    ctx.fillStyle = '#CBD2D9';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#334155';
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.8, r * 0.16), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawVehicle(ctx: CanvasRenderingContext2D, v: SimVehicle, time: number, showLoadTag = true) {
  if (v.delayTimer > 0) return;
  const spec = VEHICLES[v.specId];

  // Draw wheels first at their exact grounded/suspended coordinates
  for (const w of v.wheels) {
    drawWheel(ctx, w.x, w.y, w.radius, w.angle, v.specId === 'bicycle' || v.specId === 'motorcycle');
  }

  ctx.save();
  ctx.translate(v.x, v.y);
  ctx.rotate(v.angle);

  // Suspension strut lines connecting chassis to local wheel anchor
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2.4;
  for (const w of v.wheels) {
    ctx.beginPath();
    ctx.moveTo(w.localX, 2);
    ctx.lineTo(w.localX, spec.suspensionRest - w.compression * 8);
    ctx.stroke();
  }

  const c1 = spec.primaryColor;
  const c2 = spec.secondaryColor;

  if (v.specId === 'bicycle') {
    // Frame
    ctx.strokeStyle = c1;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, 12);
    ctx.lineTo(-2, -1);
    ctx.lineTo(11, -1);
    ctx.lineTo(14, 12);
    ctx.moveTo(-2, -1);
    ctx.lineTo(-1, 12);
    ctx.lineTo(-14, 12);
    ctx.moveTo(11, -1);
    ctx.lineTo(9, -7);
    ctx.stroke();
    // Rider silhouette
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(0, -18, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-2, -3);
    ctx.lineTo(1, -12);
    ctx.lineTo(10, -6);
    ctx.stroke();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(1, -19.5, 4.2, Math.PI, 0);
    ctx.fill();
  } else if (v.specId === 'motorcycle') {
    ctx.fillStyle = c2;
    ctx.beginPath();
    ctx.roundRect(-18, -3, 35, 11, 4);
    ctx.fill();
    ctx.fillStyle = c1;
    ctx.beginPath();
    ctx.moveTo(-15, -3);
    ctx.lineTo(11, -8);
    ctx.lineTo(19, 0);
    ctx.lineTo(14, 4);
    ctx.lineTo(-15, 2);
    ctx.closePath();
    ctx.fill();
    // Headlight
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(19, -2, 3, 0, Math.PI * 2);
    ctx.fill();
    // Rider
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.roundRect(-8, -19, 13, 16, 4);
    ctx.fill();
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(2, -23, 5.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (v.specId === 'car_small') {
    ctx.fillStyle = c1;
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-32, -4, 64, 15, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-21, -4);
    ctx.lineTo(-12, -17);
    ctx.lineTo(10, -17);
    ctx.lineTo(22, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Windows
    ctx.fillStyle = '#BAE6FD';
    ctx.beginPath();
    ctx.moveTo(-16, -5);
    ctx.lineTo(-10, -14);
    ctx.lineTo(8, -14);
    ctx.lineTo(17, -5);
    ctx.closePath();
    ctx.fill();
    // Headlight
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(28, -1, 4, 5);
  } else if (v.specId === 'car_large') {
    ctx.fillStyle = c1;
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-41, -7, 82, 20, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-36, -7);
    ctx.lineTo(-32, -24);
    ctx.lineTo(14, -24);
    ctx.lineTo(25, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Roof rack
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-28, -26);
    ctx.lineTo(10, -26);
    ctx.stroke();
    // Windows
    ctx.fillStyle = '#BAE6FD';
    ctx.fillRect(-30, -21, 18, 12);
    ctx.fillRect(-9, -21, 18, 12);
    ctx.beginPath();
    ctx.moveTo(12, -21);
    ctx.lineTo(21, -8);
    ctx.lineTo(12, -8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(37, -3, 4, 7);
  } else if (v.specId === 'truck') {
    // Cargo box
    ctx.fillStyle = '#F1F5F9';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-52, -32, 70, 40, 3);
    ctx.fill();
    ctx.stroke();
    // Stripe on cargo
    ctx.fillStyle = c1;
    ctx.fillRect(-50, -14, 66, 8);
    // Cab
    ctx.fillStyle = c1;
    ctx.beginPath();
    ctx.roundRect(21, -21, 31, 29, 4);
    ctx.fill();
    ctx.stroke();
    // Windshield
    ctx.fillStyle = '#BAE6FD';
    ctx.beginPath();
    ctx.moveTo(31, -18);
    ctx.lineTo(49, -18);
    ctx.lineTo(50, -7);
    ctx.lineTo(31, -7);
    ctx.closePath();
    ctx.fill();
    // Bumper & headlight
    ctx.fillStyle = '#334155';
    ctx.fillRect(46, 2, 8, 6);
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(49, -4, 3, 5);
  } else {
    // Heavy Dump/Cargo Truck (Truk Besar)
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.2;
    ctx.fillRect(-64, 2, 128, 10);
    ctx.strokeRect(-64, 2, 128, 10);
    // Reinforced container
    ctx.fillStyle = c1;
    ctx.beginPath();
    ctx.roundRect(-64, -38, 86, 42, 3);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 2;
    for (let rx = -52; rx <= 10; rx += 18) {
      ctx.beginPath();
      ctx.moveTo(rx, -35);
      ctx.lineTo(rx, 0);
      ctx.stroke();
    }
    // Cab
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(26, -28, 38, 34, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c1;
    ctx.fillRect(28, -10, 34, 14);
    ctx.fillStyle = '#BAE6FD';
    ctx.fillRect(42, -24, 19, 13);
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(60, -6, 4, 6);
  }

  // Subtle load tag above vehicle while running
  if (showLoadTag && !v.fell) {
    const pulse = 1 + Math.sin(time * 8) * 0.03;
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    const tagY = v.specId === 'truck_heavy' ? -52 : v.specId === 'truck' ? -46 : -34;
    ctx.beginPath();
    ctx.roundRect(-24, tagY - 8, 48, 15, 4);
    ctx.fill();
    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${spec.massKg}kg`, 0, tagY);
  }

  ctx.restore();
}

function drawShowcaseBridge(ctx: CanvasRenderingContext2D, level: LevelDef, time: number) {
  const { leftX, rightX } = getSpanGeometry(level);
  const span = rightX - leftX;
  const deckSegs = 6;
  const step = span / deckSegs;

  // Draw decorative iconic golden arch truss on title screen
  const archTopY = DECK_Y - 115;
  ctx.save();
  // Vertical hangers
  for (let i = 1; i < deckSegs; i++) {
    const t = i / deckSegs;
    const px = leftX + i * step;
    const archY = DECK_Y - Math.sin(t * Math.PI) * (DECK_Y - archTopY);
    drawSingleBeam(ctx, px, archY, px, DECK_Y, 'steel_short', 'normal', 0, 0, 0, false, false);
  }
  // Arch chords
  for (let i = 0; i < deckSegs; i++) {
    const t0 = i / deckSegs;
    const t1 = (i + 1) / deckSegs;
    const x0 = leftX + i * step;
    const y0 = DECK_Y - Math.sin(t0 * Math.PI) * (DECK_Y - archTopY);
    const x1 = leftX + (i + 1) * step;
    const y1 = DECK_Y - Math.sin(t1 * Math.PI) * (DECK_Y - archTopY);
    drawSingleBeam(ctx, x0, y0, x1, y1, 'steel_med', 'normal', 0, 0, 0, false, false);
    drawSingleBeam(ctx, x0, DECK_Y, x1, DECK_Y, 'road', 'normal', 0, 0, 0, false, false);
  }
  // Animated demo car cruising peacefully across the title screen bridge
  const cycle = ((time * 78) % (span + 260)) - 130;
  const vx = leftX + cycle;
  const spec = VEHICLES.car_small;
  const demoVehicle: SimVehicle = {
    specId: 'car_small',
    x: vx,
    y: DECK_Y - spec.suspensionRest - spec.wheelRadius,
    vx: 78,
    vy: 0,
    angle: 0,
    angVel: 0,
    wheels: spec.wheelOffsets.map((lx) => ({
      localX: lx,
      radius: spec.wheelRadius,
      x: vx + lx,
      y: DECK_Y - spec.wheelRadius,
      compression: 0.1,
      grounded: true,
      angle: vx / spec.wheelRadius,
      contactBeamId: null,
    })),
    finished: false,
    fell: false,
    splashed: false,
    distanceRatio: 0,
    delayTimer: 0,
    active: true,
  };
  drawVehicle(ctx, demoVehicle, time, false);
  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]) {
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    if (!p.active) continue;
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (p.kind === 'splash' ? 1.15 : 0.8 + alpha * 0.4), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function renderFrame(ctx: CanvasRenderingContext2D, opts: RenderOptions) {
  const { width, height, level, camera, time, sim, blueprint, visualMode } = opts;

  // Screen shake from structural trauma
  const shake = sim ? sim.shakeTrauma * sim.shakeTrauma * 9 : 0;
  const shakeX = shake > 0.1 ? (Math.random() - 0.5) * shake : 0;
  const shakeY = shake > 0.1 ? (Math.random() - 0.5) * shake : 0;

  ctx.save();
  drawSkyAndMountains(ctx, width, height, level, time);

  // Transform into world camera space
  ctx.translate(width * 0.5 + shakeX, height * 0.5 + shakeY);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  // Blueprint drafting grid in build mode
  if (!sim && !opts.isTitleShowcase) {
    drawDraftingGrid(ctx, level, 0.12);
  }

  drawTerrainAndWater(ctx, level, time, opts.isTitleShowcase);

  if (opts.isTitleShowcase) {
    drawShowcaseBridge(ctx, level, time);
    ctx.restore();
    return;
  }

  // Undeformed ghost outline in deform mode
  if (sim && visualMode === 'deform') {
    const restMap = new Map<number, SimNode>();
    for (const n of sim.nodes) restMap.set(n.id, n);
    ctx.save();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 2;
    for (const b of sim.beams) {
      const na = restMap.get(b.a);
      const nb = restMap.get(b.b);
      if (!na || !nb) continue;
      ctx.beginPath();
      ctx.moveTo(na.restX, na.restY);
      ctx.lineTo(nb.restX, nb.restY);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Optional guide blueprint in build mode
  if (!sim && opts.showGuide) {
    drawGuide(ctx, level);
  }

  // Draw beams (either active simulation or build blueprint)
  if (sim) {
    const nodeById = new Map<number, SimNode>();
    for (const n of sim.nodes) nodeById.set(n.id, n);

    // Draw non-road structural beams first, then road decks on top
    for (const passRoad of [false, true]) {
      for (const b of sim.beams) {
        if (MATERIALS[b.material].isRoad !== passRoad) continue;
        if (b.broken) {
          const mx = (b.brokenAx + b.brokenBx) * 0.5;
          const my = (b.brokenAy + b.brokenBy) * 0.5;
          const half = b.restLength * 0.44;
          const c = Math.cos(b.brokenAngle);
          const s = Math.sin(b.brokenAngle);
          drawSingleBeam(
            ctx,
            b.brokenAx,
            b.brokenAy,
            mx - c * half * 0.25,
            my - s * half * 0.25,
            b.material,
            visualMode,
            1,
            0,
            0,
            true,
            false,
          );
          drawSingleBeam(
            ctx,
            mx + c * half * 0.25,
            my + s * half * 0.25,
            b.brokenBx,
            b.brokenBy,
            b.material,
            visualMode,
            1,
            0,
            0,
            true,
            false,
          );
          continue;
        }
        const na = nodeById.get(b.a);
        const nb = nodeById.get(b.b);
        if (!na || !nb) continue;
        drawSingleBeam(
          ctx,
          na.x,
          na.y,
          nb.x,
          nb.y,
          b.material,
          visualMode,
          b.stress,
          b.force,
          b.bend,
          false,
          false,
        );
      }
    }

    // Active vehicles
    for (const v of sim.vehicles) {
      drawVehicle(ctx, v, time);
    }

    // Live load arrows on loaded road nodes
    for (const n of sim.nodes) {
      if (n.loadForce > 30) {
        const arrowLen = Math.min(34, 12 + n.loadForce * 0.015);
        ctx.save();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.8)';
        ctx.fillStyle = 'rgba(239, 68, 68, 0.85)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(n.x, n.y + 8);
        ctx.lineTo(n.x, n.y + 8 + arrowLen);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(n.x - 5, n.y + 3 + arrowLen);
        ctx.lineTo(n.x + 5, n.y + 3 + arrowLen);
        ctx.lineTo(n.x, n.y + 11 + arrowLen);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    drawNodes(ctx, sim.nodes, visualMode, false, null);
  } else {
    const nodeById = new Map<number, NodeData>();
    for (const n of blueprint.nodes) nodeById.set(n.id, n);

    for (const passRoad of [false, true]) {
      for (const b of blueprint.beams) {
        if (MATERIALS[b.material].isRoad !== passRoad) continue;
        const na = nodeById.get(b.a);
        const nb = nodeById.get(b.b);
        if (!na || !nb) continue;
        drawSingleBeam(
          ctx,
          na.x,
          na.y,
          nb.x,
          nb.y,
          b.material,
          visualMode,
          0,
          0,
          0,
          false,
          opts.tool === 'erase' && b.id === opts.hoveredBeamId,
        );
      }
    }

    // Active drag preview line while placing beam
    if (opts.dragPreview && opts.dragPreview.startNode) {
      const p = opts.dragPreview;
      const start = p.startNode!;
      ctx.save();
      ctx.strokeStyle = p.valid ? '#10B981' : '#EF4444';
      ctx.lineWidth = Math.max(4, MATERIALS[p.material].thickness * 0.85);
      ctx.setLineDash([8, 6]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(p.endX, p.endY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Endpoint snap indicator
      ctx.fillStyle = p.valid ? '#10B981' : '#EF4444';
      ctx.beginPath();
      ctx.arc(p.endX, p.endY, 6, 0, Math.PI * 2);
      ctx.fill();

      // Compact floating length/validation label
      const mx = (start.x + p.endX) * 0.5;
      const my = (start.y + p.endY) * 0.5 - 20;
      const text = p.valid
        ? `${p.lengthUnits.toFixed(1)} u`
        : p.reason || 'Tidak valid';
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      const tw = ctx.measureText(text).width + 14;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.beginPath();
      ctx.roundRect(mx - tw / 2, my - 10, tw, 20, 5);
      ctx.fill();
      ctx.fillStyle = p.valid ? '#6EE7B7' : '#FCA5A5';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, mx, my);
      ctx.restore();
    }

    drawNodes(ctx, blueprint.nodes, visualMode, true, opts.hoveredNodeId);
  }

  drawParticles(ctx, opts.particles);
  ctx.restore();
}
