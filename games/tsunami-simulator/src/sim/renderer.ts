import { getTerrainHeight } from './terrain';
import {
  CANAL_END_X,
  CANAL_START_X,
  DebrisPiece,
  ENTITY_BLUEPRINTS,
  EntityKind,
  HARBOR_END_X,
  HARBOR_START_X,
  PIER_END_X,
  PIER_START_X,
  SEA_LEVEL,
  SHORE_X,
  SimEntity,
  WORLD_WIDTH,
} from './types';
import { ParticlePool } from './physics';
import { WaterState } from './water';

export interface CameraState {
  /** World X at the center of the viewport */
  centerX: number;
  /** World Y at the vertical baseline (around sea level) */
  centerY: number;
  /** Pixels per world unit */
  zoom: number;
  /** Decaying shake trauma 0..1 */
  shakeTrauma: number;
}

export interface RenderOptions {
  water: WaterState;
  entities: SimEntity[];
  debris: DebrisPiece[];
  pool: ParticlePool;
  camera: CameraState;
  width: number;
  height: number;
  dpr: number;
  time: number;
  selectedId: string | null;
  ghostPreview: { kind: EntityKind; x: number; y: number; valid: boolean } | null;
  isTitle: boolean;
}

export function createInitialCamera(width: number, height: number): CameraState {
  const isPortrait = height > width;
  if (isPortrait) {
    // Frame ocean waves + boat on left AND beach/harbor/village on right for portrait mobile
    const fitZoom = Math.max(0.26, Math.min(0.44, width / 1180));
    return {
      centerX: 1140,
      centerY: 22,
      zoom: fitZoom,
      shakeTrauma: 0,
    };
  }
  const fitZoom = Math.max(0.45, Math.min(0.95, width / 2380));
  return {
    centerX: 1300,
    centerY: 8,
    zoom: fitZoom,
    shakeTrauma: 0,
  };
}

export function clampCamera(cam: CameraState, width: number, height: number): void {
  const minZoom = height > width ? 0.24 : 0.36;
  const maxZoom = 2.1;
  cam.zoom = Math.max(minZoom, Math.min(maxZoom, cam.zoom));

  const halfViewW = width / (2 * cam.zoom);
  if (halfViewW * 2 >= WORLD_WIDTH) {
    cam.centerX = WORLD_WIDTH * 0.5;
  } else {
    cam.centerX = Math.max(halfViewW - 40, Math.min(WORLD_WIDTH - halfViewW + 40, cam.centerX));
  }
  cam.centerY = Math.max(-60, Math.min(240, cam.centerY));
}

export function screenToWorld(
  sx: number,
  sy: number,
  cam: CameraState,
  width: number,
  height: number
): { x: number; y: number } {
  const wx = (sx - width * 0.5) / cam.zoom + cam.centerX;
  const wy = (height * 0.62 - sy) / cam.zoom + cam.centerY;
  return { x: wx, y: wy };
}

function worldToScreenY(wy: number, cam: CameraState, height: number): number {
  return height * 0.62 - (wy - cam.centerY) * cam.zoom;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpHex(c1: string, c2: string, t: number): string {
  const p = (h: string) => [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
  const a = p(c1);
  const b = p(c2);
  const r = Math.round(lerp(a[0], b[0], t));
  const g = Math.round(lerp(a[1], b[1], t));
  const bl = Math.round(lerp(a[2], b[2], t));
  return `rgb(${r},${g},${bl})`;
}

export function renderScene(ctx: CanvasRenderingContext2D, opts: RenderOptions): void {
  const { water, entities, debris, pool, camera, width, height, dpr, time, selectedId, ghostPreview, isTitle } = opts;

  ctx.save();
  ctx.scale(dpr, dpr);

  // Storminess factor smoothly reacts to approaching / impacting tsunami
  const stormTarget =
    water.phase === 'impact' || water.phase === 'flooding'
      ? 0.52
      : water.phase === 'approaching'
        ? 0.34
        : water.phase === 'drawback'
          ? 0.18
          : 0;

  // 1. Sky backdrop (full screen)
  drawSky(ctx, width, height, time, stormTarget);

  // Camera shake offset (decaying trauma squared)
  const shakeAmt = camera.shakeTrauma * camera.shakeTrauma;
  const shakeX = shakeAmt * Math.sin(time * 68) * 14;
  const shakeY = shakeAmt * Math.cos(time * 83) * 10;

  // Enter world coordinate transform:
  // Origin X -> camera.centerX at width/2
  // Origin Y -> camera.centerY at height*0.62, with +Y pointing UP
  ctx.save();
  ctx.translate(width * 0.5 + shakeX, height * 0.62 + shakeY);
  ctx.scale(camera.zoom, -camera.zoom);
  ctx.translate(-camera.centerX, -camera.centerY);

  // 2. Parallax Distant Mountains & Hills
  drawBackdropHills(ctx, camera, width, stormTarget);

  // 3. Coastal Terrain & Geological Cross-Section
  drawTerrain(ctx, time);

  // 4. Static Environmental Details (Pier, Harbor quay, Cranes, Crates, Road markings)
  drawHarborAndPier(ctx, time);

  // 5. Power lines connecting utility poles (behind foreground water & debris)
  drawPowerLines(ctx, entities);

  // 6. Back Water Layer (deep volume shading behind foreground crests)
  drawWaterBody(ctx, water, time, 'back');

  // 7. Entities (sorted nicely so bridge & buildings sit cleanly relative to vehicles/trees)
  const sorted = [...entities].sort((a, b) => entityLayerOrder(a.kind) - entityLayerOrder(b.kind));
  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i];
    drawEntity(ctx, e, time, selectedId === e.id && !isTitle);
  }

  // 8. Floating Detached Roofs & Debris
  for (let i = 0; i < debris.length; i++) {
    drawDebris(ctx, debris[i]);
  }

  // 9. Foreground Translucent Water Crest & Foam Veil (so flooded structures look truly submerged!)
  drawWaterBody(ctx, water, time, 'front');

  // 10. Pooled Particles (spray, foam bursts, dust, sparks)
  drawParticles(ctx, pool);

  // 11. Subtle Geological Depth/Distance Ruler Markings along seabed bottom
  drawLabScaleRuler(ctx);

  // 12. Editor Ghost Placement Preview
  if (ghostPreview && !isTitle) {
    drawGhostPreview(ctx, ghostPreview);
  }

  ctx.restore();

  // Gentle screen-space sunlight sheen / subtle horizon mist at bottom edge if needed
  const seaY = worldToScreenY(SEA_LEVEL, camera, height);
  void seaY;

  ctx.restore();
}

function entityLayerOrder(kind: EntityKind): number {
  switch (kind) {
    case 'tower':
      return 1;
    case 'building':
      return 2;
    case 'house_big':
    case 'shophouse':
      return 3;
    case 'house_small':
      return 4;
    case 'tree_big':
    case 'tree_palm':
      return 5;
    case 'utility_pole':
      return 6;
    case 'bridge':
      return 7;
    case 'seawall':
      return 8;
    case 'truck':
    case 'car':
    case 'motorcycle':
    case 'boat':
      return 9;
    default:
      return 5;
  }
}

function drawSky(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  storm: number
): void {
  const topColor = lerpHex('#3d8ec4', '#3b5169', storm);
  const midColor = lerpHex('#8ccce9', '#6c88a0', storm);
  const horColor = lerpHex('#f7eedb', '#b9c2c9', storm);

  const grad = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  grad.addColorStop(0, topColor);
  grad.addColorStop(0.55, midColor);
  grad.addColorStop(1, horColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Sun glow
  const sunX = w * 0.24;
  const sunY = h * 0.19;
  const sunAlpha = Math.max(0.25, 0.9 - storm * 0.65);
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, Math.min(w, h) * 0.28);
  halo.addColorStop(0, `rgba(255, 248, 214, ${sunAlpha})`);
  halo.addColorStop(0.25, `rgba(255, 232, 168, ${sunAlpha * 0.42})`);
  halo.addColorStop(1, 'rgba(255, 232, 168, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h * 0.75);

  ctx.beginPath();
  ctx.arc(sunX, sunY, Math.max(18, Math.min(w, h) * 0.036), 0, Math.PI * 2);
  ctx.fillStyle = `rgba(255, 251, 235, ${sunAlpha})`;
  ctx.fill();

  // Layered drifting clouds
  const clouds = [
    { base: 0.08, y: 0.16, s: 1.05, spd: 5.5 },
    { base: 0.34, y: 0.12, s: 1.35, spd: 4.0 },
    { base: 0.63, y: 0.21, s: 1.1, spd: 6.2 },
    { base: 0.86, y: 0.15, s: 0.95, spd: 3.4 },
    { base: 0.51, y: 0.28, s: 0.8, spd: 7.0 },
  ];
  const cloudColor = lerpHex('#ffffff', '#cbd5e1', storm * 0.75);
  ctx.fillStyle = cloudColor;
  for (let i = 0; i < clouds.length; i++) {
    const c = clouds[i];
    const cx = ((c.base * w + time * c.spd) % (w + 260)) - 130;
    const cy = c.y * h;
    const r = 22 * c.s;
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.95, cy - r * 0.28, r * 1.15, 0, Math.PI * 2);
    ctx.arc(cx + r * 2.15, cy - r * 0.05, r * 0.88, 0, Math.PI * 2);
    ctx.arc(cx + r * 2.85, cy + r * 0.18, r * 0.62, 0, Math.PI * 2);
    ctx.arc(cx - r * 0.65, cy + r * 0.2, r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Distant coastal seagulls
  ctx.strokeStyle = lerpHex('#334155', '#1e293b', storm);
  ctx.lineWidth = 1.6;
  for (let b = 0; b < 4; b++) {
    const bx = ((0.18 * w + b * 170 + time * (16 + b * 3)) % (w + 120)) - 60;
    const by = h * (0.24 + (b % 2) * 0.06) + Math.sin(time * 2.2 + b * 1.8) * 6;
    const flap = Math.sin(time * 6.5 + b * 2.1) * 4.5;
    ctx.beginPath();
    ctx.moveTo(bx - 9, by - flap);
    ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 5, bx + 9, by - flap);
    ctx.stroke();
  }
}

function drawBackdropHills(
  ctx: CanvasRenderingContext2D,
  camera: CameraState,
  _width: number,
  storm: number
): void {
  const px = (camera.centerX - 1300) * 0.25;

  // Distant misty mountain range
  ctx.save();
  ctx.translate(px, 0);
  ctx.beginPath();
  ctx.moveTo(-200, -10);
  ctx.lineTo(1050, -10);
  ctx.quadraticCurveTo(1320, 185, 1620, 95);
  ctx.quadraticCurveTo(1920, 265, 2240, 160);
  ctx.quadraticCurveTo(2510, 290, 2860, 145);
  ctx.lineTo(2900, -10);
  ctx.closePath();
  ctx.fillStyle = lerpHex('#7fa9b8', '#526575', storm);
  ctx.globalAlpha = 0.55;
  ctx.fill();

  // Midground tropical green hills
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(1180, -20);
  ctx.quadraticCurveTo(1460, 128, 1760, 62);
  ctx.quadraticCurveTo(2080, 175, 2380, 118);
  ctx.quadraticCurveTo(2600, 188, 2820, 115);
  ctx.lineTo(2820, -20);
  ctx.closePath();
  ctx.fillStyle = lerpHex('#568d68', '#3c614c', storm);
  ctx.fill();
  ctx.restore();
}

function drawTerrain(ctx: CanvasRenderingContext2D, _time: number): void {
  const bottomY = -1200;
  const step = 12;

  // Full geological bedrock cutaway base (extends deeply below viewport so sky never peeks underneath)
  ctx.beginPath();
  ctx.moveTo(-400, bottomY);
  for (let x = -400; x <= WORLD_WIDTH + 400; x += step) {
    ctx.lineTo(x, getTerrainHeight(x));
  }
  ctx.lineTo(WORLD_WIDTH + 400, bottomY);
  ctx.closePath();

  const rockGrad = ctx.createLinearGradient(0, 60, 0, -280);
  rockGrad.addColorStop(0, '#a4845f');
  rockGrad.addColorStop(0.26, '#6e5844');
  rockGrad.addColorStop(0.58, '#36302e');
  rockGrad.addColorStop(1, '#141921');
  ctx.fillStyle = rockGrad;
  ctx.fill();

  // Deeper bedrock horizontal strata bands
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(15, 20, 28, 0.38)';
  ctx.fillRect(-400, -340, WORLD_WIDTH + 800, 140);
  ctx.fillStyle = 'rgba(130, 100, 68, 0.24)';
  ctx.fillRect(-400, -150, WORLD_WIDTH + 800, 36);
  ctx.fillStyle = 'rgba(20, 26, 35, 0.48)';
  ctx.fillRect(-400, -1200, WORLD_WIDTH + 800, 860);
  ctx.restore();

  // Surface material strips: sandy seabed/beach, harbor apron, grass, road
  // 1) Sandy seabed & golden beach
  ctx.beginPath();
  ctx.moveTo(-120, getTerrainHeight(-120) - 24);
  for (let x = -120; x <= HARBOR_START_X + 10; x += 8) {
    ctx.lineTo(x, getTerrainHeight(x));
  }
  for (let x = HARBOR_START_X + 10; x >= -120; x -= 8) {
    ctx.lineTo(x, getTerrainHeight(x) - 24);
  }
  ctx.closePath();
  const sandGrad = ctx.createLinearGradient(0, -145, 0, 24);
  sandGrad.addColorStop(0, '#7c6a4a');
  sandGrad.addColorStop(0.55, '#c4a46c');
  sandGrad.addColorStop(1, '#ebd08f');
  ctx.fillStyle = sandGrad;
  ctx.fill();

  // Subtle seabed boulders & coral silhouettes for visual richness underwater
  const rocks = [
    { x: 180, r: 16, c: '#4b5563' },
    { x: 340, r: 12, c: '#57534e' },
    { x: 520, r: 18, c: '#475569' },
    { x: 740, r: 11, c: '#64748b' },
    { x: 890, r: 9, c: '#78716c' },
  ];
  for (const rk of rocks) {
    const ry = getTerrainHeight(rk.x);
    ctx.fillStyle = rk.c;
    ctx.beginPath();
    ctx.ellipse(rk.x, ry + rk.r * 0.25, rk.r * 1.4, rk.r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2) Coastal coral kelp tufts
  ctx.strokeStyle = '#15803d';
  ctx.lineWidth = 3;
  for (const kx of [260, 415, 610, 780]) {
    const ky = getTerrainHeight(kx);
    for (let b = -1; b <= 1; b++) {
      ctx.beginPath();
      ctx.moveTo(kx + b * 6, ky);
      ctx.quadraticCurveTo(kx + b * 10, ky + 14, kx + b * 4, ky + 24 + (b === 0 ? 7 : 0));
      ctx.stroke();
    }
  }

  // 3) Grassy coastal land strip (east of harbor & east of canal)
  const drawGrassBand = (xStart: number, xEnd: number) => {
    ctx.beginPath();
    ctx.moveTo(xStart, getTerrainHeight(xStart));
    for (let x = xStart; x <= xEnd; x += 10) {
      ctx.lineTo(x, getTerrainHeight(x));
    }
    for (let x = xEnd; x >= xStart; x -= 10) {
      ctx.lineTo(x, getTerrainHeight(x) - 11);
    }
    ctx.closePath();
    ctx.fillStyle = '#4f9a45';
    ctx.fill();

    // Bright grass highlight line
    ctx.beginPath();
    ctx.moveTo(xStart, getTerrainHeight(xStart));
    for (let x = xStart; x <= xEnd; x += 10) {
      ctx.lineTo(x, getTerrainHeight(x));
    }
    ctx.strokeStyle = '#73be59';
    ctx.lineWidth = 3;
    ctx.stroke();
  };

  drawGrassBand(HARBOR_END_X, CANAL_START_X + 6);
  drawGrassBand(CANAL_END_X - 6, WORLD_WIDTH + 120);

  // 4) Coastal road asphalt strip
  const drawRoadStrip = (xStart: number, xEnd: number) => {
    ctx.beginPath();
    for (let x = xStart; x <= xEnd; x += 10) {
      const y = getTerrainHeight(x);
      if (x === xStart) ctx.moveTo(x, y + 2);
      else ctx.lineTo(x, y + 2);
    }
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 9;
    ctx.lineCap = 'butt';
    ctx.stroke();

    // Dashed road marking
    ctx.save();
    ctx.setLineDash([14, 14]);
    ctx.beginPath();
    for (let x = xStart + 8; x <= xEnd - 8; x += 10) {
      const y = getTerrainHeight(x);
      if (x === xStart + 8) ctx.moveTo(x, y + 2);
      else ctx.lineTo(x, y + 2);
    }
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  };

  drawRoadStrip(HARBOR_END_X - 2, CANAL_START_X + 2);
  drawRoadStrip(CANAL_END_X - 2, 2210);
}

function drawHarborAndPier(ctx: CanvasRenderingContext2D, _time: number): void {
  // Wooden fishing pier (Dermaga) extending into shallow water
  const deckY = 14;
  ctx.strokeStyle = '#5c4033';
  ctx.lineWidth = 7;
  for (let px = PIER_START_X + 14; px <= PIER_END_X - 10; px += 40) {
    const gy = getTerrainHeight(px);
    ctx.beginPath();
    ctx.moveTo(px, gy - 4);
    ctx.lineTo(px, deckY + 12);
    ctx.stroke();
    // Piling cap
    ctx.fillStyle = '#3e2723';
    ctx.fillRect(px - 5, deckY + 11, 10, 4);
  }
  // Pier horizontal deck
  ctx.fillStyle = '#8d6e4c';
  ctx.fillRect(PIER_START_X, deckY, PIER_END_X - PIER_START_X, 6.5);
  ctx.strokeStyle = '#4e342e';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(PIER_START_X, deckY, PIER_END_X - PIER_START_X, 6.5);

  // Small harbor lantern post at pier end
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(PIER_START_X + 10, deckY + 6, 3, 28);
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(PIER_START_X + 11.5, deckY + 35, 4, 0, Math.PI * 2);
  ctx.fill();

  // Concrete Harbor Quay (Pelabuhan)
  const hY = 18;
  ctx.fillStyle = '#5a6b7d';
  ctx.fillRect(HARBOR_START_X, -22, HARBOR_END_X - HARBOR_START_X, hY + 22);
  // Subtle masonry shadow line
  ctx.fillStyle = '#3f4f5e';
  ctx.fillRect(HARBOR_START_X, -22, 6, hY + 22);
  // Rubber fender bumpers along seaward face
  ctx.fillStyle = '#1e293b';
  for (const fy of [-4, 6]) {
    ctx.fillRect(HARBOR_START_X - 3, fy, 4, 7);
  }
  // Concrete coping cap
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(HARBOR_START_X - 4, hY - 3, HARBOR_END_X - HARBOR_START_X + 8, 6);

  // Background harbor gantry crane silhouette (behind truck/crates)
  const crX = HARBOR_START_X + 98;
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(crX - 10, hY + 3);
  ctx.lineTo(crX - 4, hY + 68);
  ctx.lineTo(crX + 6, hY + 68);
  ctx.lineTo(crX + 10, hY + 3);
  ctx.moveTo(crX - 44, hY + 62);
  ctx.lineTo(crX + 26, hY + 62);
  ctx.moveTo(crX - 4, hY + 68);
  ctx.lineTo(crX - 36, hY + 62);
  ctx.stroke();

  // Harbor wooden crates & cargo container silhouette (background prop)
  ctx.fillStyle = '#b45309';
  ctx.fillRect(HARBOR_START_X + 16, hY + 3, 24, 15);
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(HARBOR_START_X + 16, hY + 3, 24, 15);
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(HARBOR_START_X + 44, hY + 3, 36, 18);
  ctx.strokeStyle = '#0369a1';
  ctx.strokeRect(HARBOR_START_X + 44, hY + 3, 36, 18);
}

function drawPowerLines(ctx: CanvasRenderingContext2D, entities: SimEntity[]): void {
  const poles = entities
    .filter((e) => e.kind === 'utility_pole')
    .sort((a, b) => a.x - b.x);
  if (poles.length < 2) return;

  ctx.save();
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.72)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < poles.length - 1; i++) {
    const a = poles[i];
    const b = poles[i + 1];
    // Snap wire if either pole is broken/collapsed or stretched far apart
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    if (a.damageStage === 'collapsed' || b.damageStage === 'collapsed' || dist > 620) continue;

    const ax = a.x + Math.sin(a.angle) * (a.height * 0.9);
    const ay = a.y + Math.cos(a.angle) * (a.height * 0.9);
    const bx = b.x + Math.sin(b.angle) * (b.height * 0.9);
    const by = b.y + Math.cos(b.angle) * (b.height * 0.9);

    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo((ax + bx) * 0.5, Math.min(ay, by) - 24, bx, by);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWaterBody(
  ctx: CanvasRenderingContext2D,
  water: WaterState,
  time: number,
  layer: 'back' | 'front'
): void {
  const { n, dx, baseTerrain, depth, foam } = water;

  // Build contiguous wet surface segments so land peaks stay cleanly dry!
  let i = 0;
  while (i < n) {
    if (depth[i] <= 0.35) {
      i++;
      continue;
    }
    const start = i;
    while (i < n && depth[i] > 0.35) {
      i++;
    }
    const end = i - 1;

    // Extend slightly at dry edges so water meets the beach slope seamlessly
    const xStart = start === 0 ? -120 : start * dx;
    const xEnd = end === n - 1 ? WORLD_WIDTH + 120 : (end + 1) * dx;

    ctx.beginPath();
    // Bottom contour follows terrain
    ctx.moveTo(xStart, baseTerrain[start] - 2);
    for (let k = start; k <= end; k++) {
      ctx.lineTo((k + 0.5) * dx, baseTerrain[k] - 2);
    }
    ctx.lineTo(xEnd, baseTerrain[end] - 2);

    // Top surface contour follows depth + subtle surface ripple
    for (let k = end; k >= start; k--) {
      const wx = (k + 0.5) * dx;
      const ripple = Math.sin(time * 5.2 + wx * 0.08) * Math.min(1.6, depth[k] * 0.08);
      ctx.lineTo(wx, baseTerrain[k] + depth[k] + ripple);
    }
    ctx.lineTo(xStart, baseTerrain[start] + depth[start]);
    ctx.closePath();

    if (layer === 'back') {
      const waterGrad = ctx.createLinearGradient(0, 140, 0, -140);
      waterGrad.addColorStop(0, 'rgba(34, 184, 207, 0.84)');
      waterGrad.addColorStop(0.45, 'rgba(14, 116, 144, 0.88)');
      waterGrad.addColorStop(1, 'rgba(12, 45, 72, 0.94)');
      ctx.fillStyle = waterGrad;
      ctx.fill();
    } else {
      // Translucent foreground veil + crisp sunlit white foam crest
      const frontGrad = ctx.createLinearGradient(0, 140, 0, -120);
      frontGrad.addColorStop(0, 'rgba(186, 230, 253, 0.34)');
      frontGrad.addColorStop(0.4, 'rgba(14, 165, 233, 0.22)');
      frontGrad.addColorStop(1, 'rgba(7, 89, 133, 0.32)');
      ctx.fillStyle = frontGrad;
      ctx.fill();

      // Dynamic white foam crest ribbon
      ctx.beginPath();
      for (let k = start; k <= end; k++) {
        const wx = (k + 0.5) * dx;
        const ripple = Math.sin(time * 5.2 + wx * 0.08) * Math.min(1.6, depth[k] * 0.08);
        const wy = baseTerrain[k] + depth[k] + ripple;
        if (k === start) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.strokeStyle = 'rgba(240, 249, 255, 0.82)';
      ctx.lineWidth = 3.2;
      ctx.stroke();

      // Thick churning whitewash caps where foam intensity is high (breaking wave & surge bore!)
      ctx.beginPath();
      let drawingFoam = false;
      for (let k = start; k < end; k++) {
        if (foam[k] < 0.24) {
          drawingFoam = false;
          continue;
        }
        const wx1 = (k + 0.5) * dx;
        const wx2 = (k + 1.5) * dx;
        const wy1 = baseTerrain[k] + depth[k] + 1;
        const wy2 = baseTerrain[k + 1] + depth[k + 1] + 1;
        if (!drawingFoam) {
          ctx.moveTo(wx1, wy1);
          drawingFoam = true;
        }
        ctx.lineTo(wx2, wy2);
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}

function drawEntity(
  ctx: CanvasRenderingContext2D,
  e: SimEntity,
  time: number,
  selected: boolean
): void {
  ctx.save();

  // Shake offset when struck by heavy wave
  const shakeX = e.shakeTimer > 0 ? Math.sin(time * 75 + e.swayPhase) * 2.4 : 0;
  const shakeY = e.shakeTimer > 0 ? Math.cos(time * 62 + e.swayPhase) * 1.4 : 0;

  ctx.translate(e.x + shakeX, e.y + shakeY);
  // Rotate around base center (negative angle because canvas transform flips Y axis!)
  ctx.rotate(-e.angle);

  if (selected) {
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(-e.width * 0.58, -4, e.width * 1.16, e.height + 10);
    ctx.restore();
  }

  // Collapsed rubble appearance for structural buildings
  if (
    e.damageStage === 'collapsed' &&
    (e.kind === 'house_small' || e.kind === 'house_big' || e.kind === 'shophouse')
  ) {
    drawRubbleMound(ctx, e.width, e.height * 0.42, e.variant);
    ctx.restore();
    return;
  }

  switch (e.kind) {
    case 'house_small':
      drawHouse(ctx, e, false);
      break;
    case 'house_big':
      drawHouse(ctx, e, true);
      break;
    case 'shophouse':
      drawShophouse(ctx, e);
      break;
    case 'building':
      drawHighrise(ctx, e);
      break;
    case 'tree_palm':
      drawPalmTree(ctx, e, time);
      break;
    case 'tree_big':
      drawBigTree(ctx, e, time);
      break;
    case 'car':
      drawCar(ctx, e);
      break;
    case 'truck':
      drawTruck(ctx, e);
      break;
    case 'motorcycle':
      drawMotorcycle(ctx, e);
      break;
    case 'boat':
      drawBoat(ctx, e);
      break;
    case 'bridge':
      drawBridge(ctx, e);
      break;
    case 'tower':
      drawTower(ctx, e, time);
      break;
    case 'seawall':
      drawSeawall(ctx, e);
      break;
    case 'utility_pole':
      drawUtilityPole(ctx, e);
      break;
  }

  // Progressive structural crack overlay for shaken/damaged buildings & walls
  if (e.damageStage === 'shaken' || e.damageStage === 'damaged') {
    drawCrackOverlay(ctx, e.width, e.height, e.damageStage === 'damaged');
  }

  // Crisp brief white impact flash when crossing damage threshold
  if (e.hitFlash > 0.05) {
    ctx.fillStyle = `rgba(255, 255, 255, ${e.hitFlash * 0.45})`;
    ctx.fillRect(-e.width * 0.5, 0, e.width, e.height);
  }

  ctx.restore();
}

function drawHouse(ctx: CanvasRenderingContext2D, e: SimEntity, big: boolean): void {
  const palettes: Array<[string, string, string]> = [
    ['#f5efe0', '#c44536', '#7c3f2c'],
    ['#e6f0f4', '#355c7d', '#4a5568'],
    ['#fef4dc', '#d97706', '#78350f'],
    ['#eaf4f0', '#2a9d8f', '#334155'],
  ];
  const [wallCol, roofCol, trimCol] = palettes[e.variant % palettes.length];
  const w = e.width;
  const wallH = e.height * (big ? 0.68 : 0.62);

  // Foundation plinth
  ctx.fillStyle = '#64748b';
  ctx.fillRect(-w * 0.52, -2, w * 1.04, 6);

  // Main stucco walls
  ctx.fillStyle = wallCol;
  ctx.fillRect(-w * 0.48, 4, w * 0.96, wallH - 4);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-w * 0.48, 4, w * 0.96, wallH - 4);

  // Door
  ctx.fillStyle = trimCol;
  ctx.fillRect(-w * 0.11, 4, w * 0.22, 20);

  // Windows (darkened when damaged)
  const winColor = e.damageStage === 'damaged' ? '#1e293b' : '#7dd3fc';
  ctx.fillStyle = winColor;
  const winCols = big ? [-0.34, -0.14, 0.14, 0.34] : [-0.3, 0.3];
  for (const fx of winCols) {
    ctx.fillRect(fx * w - 6, 15, 12, 11);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(fx * w - 6, 15, 12, 11);
    if (big) {
      ctx.fillRect(fx * w - 6, 36, 12, 11);
      ctx.strokeRect(fx * w - 6, 36, 12, 11);
    }
  }

  // Pitched roof (omitted once detached so it visually floats away!)
  if (!e.roofDetached) {
    ctx.beginPath();
    ctx.moveTo(-w * 0.56, wallH);
    ctx.lineTo(0, e.height);
    ctx.lineTo(w * 0.56, wallH);
    ctx.closePath();
    ctx.fillStyle = roofCol;
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Subtle ridge cap
    ctx.beginPath();
    ctx.moveTo(-w * 0.56, wallH);
    ctx.lineTo(w * 0.56, wallH);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function drawShophouse(ctx: CanvasRenderingContext2D, e: SimEntity): void {
  const w = e.width;
  const h = e.height;
  const wallCol = e.variant % 2 === 0 ? '#fdecc8' : '#e2e8f0';
  const awningCol = e.variant % 2 === 0 ? '#dc2626' : '#0284c7';

  ctx.fillStyle = wallCol;
  ctx.fillRect(-w * 0.48, 0, w * 0.96, h);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-w * 0.48, 0, w * 0.96, h);

  // Storefront glass
  ctx.fillStyle = e.damageStage === 'damaged' ? '#1e293b' : '#bae6fd';
  ctx.fillRect(-w * 0.36, 2, w * 0.72, 24);
  ctx.strokeRect(-w * 0.36, 2, w * 0.72, 24);

  // Striped awning
  for (let s = 0; s < 5; s++) {
    ctx.fillStyle = s % 2 === 0 ? awningCol : '#f8fafc';
    ctx.fillRect(-w * 0.52 + s * (w * 1.04 / 5), 26, w * 1.04 / 5, 9);
  }
  ctx.strokeRect(-w * 0.52, 26, w * 1.04, 9);

  // Upper floor windows
  ctx.fillStyle = '#38bdf8';
  for (const fx of [-0.26, 0, 0.26]) {
    ctx.fillRect(fx * w - 7, 45, 14, 15);
    ctx.strokeRect(fx * w - 7, 45, 14, 15);
  }
  // Roof parapet
  ctx.fillStyle = '#475569';
  ctx.fillRect(-w * 0.52, h - 6, w * 1.04, 6);
}

function drawHighrise(ctx: CanvasRenderingContext2D, e: SimEntity): void {
  const w = e.width;
  const h = e.height;
  const bodyCol = e.variant % 2 === 0 ? '#cbd5e1' : '#94a3b8';

  // Concrete tower body
  ctx.fillStyle = bodyCol;
  ctx.fillRect(-w * 0.48, 0, w * 0.96, h);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(-w * 0.48, 0, w * 0.96, h);

  // Ground lobby entrance
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-w * 0.32, 0, w * 0.64, 22);

  // Floor window grid
  const rows = 6;
  const cols = 4;
  const padX = w * 0.1;
  const cellW = (w * 0.8) / cols;
  for (let r = 0; r < rows; r++) {
    const wy = 30 + r * 21;
    for (let c = 0; c < cols; c++) {
      const broken = e.damageStage === 'damaged' && r <= 1;
      ctx.fillStyle = broken ? '#1e293b' : (r + c) % 3 === 0 ? '#38bdf8' : '#7dd3fc';
      ctx.fillRect(-w * 0.48 + padX + c * cellW + 2, wy, cellW - 5, 13);
    }
  }

  // Rooftop ledge & water tank
  ctx.fillStyle = '#475569';
  ctx.fillRect(-w * 0.51, h - 6, w * 1.02, 7);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(w * 0.12, h + 1, 18, 15);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(w * 0.12, h + 1, 18, 15);
}

function drawPalmTree(ctx: CanvasRenderingContext2D, e: SimEntity, time: number): void {
  const h = e.height;
  const sway = Math.sin(time * 2.1 + e.swayPhase) * 3.5;

  // Curved palm trunk
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(8 + sway * 0.4, h * 0.5, 10 + sway, h - 10);
  ctx.strokeStyle = '#8b5e3c';
  ctx.lineWidth = 8.5;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(8 + sway * 0.4, h * 0.5, 10 + sway, h - 10);
  ctx.strokeStyle = '#6f4518';
  ctx.lineWidth = 3;
  ctx.setLineDash([4, 7]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Fronds radiating from crown
  const cx = 10 + sway;
  const cy = h - 10;
  const fronds = [
    { a: -2.4, len: 34 },
    { a: -1.7, len: 38 },
    { a: -0.9, len: 36 },
    { a: -0.25, len: 34 },
    { a: 0.45, len: 32 },
    { a: 2.8, len: 31 },
  ];
  for (const f of fronds) {
    const wave = Math.sin(time * 2.8 + e.swayPhase + f.a) * 0.08;
    const ang = f.a + wave;
    const ex = cx + Math.cos(ang) * f.len;
    const ey = cy + Math.sin(ang) * f.len - 8;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(
      cx + Math.cos(ang) * (f.len * 0.55),
      cy + Math.sin(ang) * (f.len * 0.55) + 12,
      ex,
      ey
    );
    ctx.strokeStyle = '#2d8a4e';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#52b788';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // Coconuts cluster
  ctx.fillStyle = '#5c4033';
  ctx.beginPath();
  ctx.arc(cx - 3, cy - 3, 3.6, 0, Math.PI * 2);
  ctx.arc(cx + 3, cy - 4, 3.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawBigTree(ctx: CanvasRenderingContext2D, e: SimEntity, time: number): void {
  const sway = Math.sin(time * 1.4 + e.swayPhase) * 2.0;
  // Trunk
  ctx.fillStyle = '#6f4e37';
  ctx.beginPath();
  ctx.moveTo(-7, 0);
  ctx.lineTo(-4 + sway * 0.3, e.height * 0.52);
  ctx.lineTo(4 + sway * 0.3, e.height * 0.52);
  ctx.lineTo(7, 0);
  ctx.closePath();
  ctx.fill();

  // Layered lush leafy canopy
  const cy = e.height * 0.64;
  ctx.fillStyle = '#2b6e35';
  ctx.beginPath();
  ctx.arc(-14 + sway, cy - 4, 18, 0, Math.PI * 2);
  ctx.arc(15 + sway, cy - 2, 17, 0, Math.PI * 2);
  ctx.arc(0 + sway, cy + 12, 22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#48a84a';
  ctx.beginPath();
  ctx.arc(-8 + sway, cy + 3, 13, 0, Math.PI * 2);
  ctx.arc(10 + sway, cy + 5, 13, 0, Math.PI * 2);
  ctx.arc(0 + sway, cy + 16, 14, 0, Math.PI * 2);
  ctx.fill();
}

function drawCar(ctx: CanvasRenderingContext2D, e: SimEntity): void {
  const colors = ['#e63946', '#f4a261', '#2a9d8f', '#457b9d'];
  const col = colors[e.variant % colors.length];
  const w = e.width;

  // Main chassis
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.roundRect(-w * 0.5, 5, w, 10, 3);
  ctx.fill();

  // Cabin roof
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, 15);
  ctx.lineTo(-w * 0.16, 23);
  ctx.lineTo(w * 0.2, 23);
  ctx.lineTo(w * 0.34, 15);
  ctx.closePath();
  ctx.fillStyle = col;
  ctx.fill();

  // Side windows
  ctx.fillStyle = '#bae6fd';
  ctx.beginPath();
  ctx.moveTo(-w * 0.24, 15.5);
  ctx.lineTo(-w * 0.13, 21);
  ctx.lineTo(w * 0.17, 21);
  ctx.lineTo(w * 0.28, 15.5);
  ctx.closePath();
  ctx.fill();

  // Headlight
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(w * 0.45, 9, 3, 4);

  // Wheels
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(-w * 0.28, 5, 5.2, 0, Math.PI * 2);
  ctx.arc(w * 0.28, 5, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.arc(-w * 0.28, 5, 2.2, 0, Math.PI * 2);
  ctx.arc(w * 0.28, 5, 2.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawTruck(ctx: CanvasRenderingContext2D, e: SimEntity): void {
  const w = e.width;
  // Cargo box
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-w * 0.5, 8, w * 0.66, 26);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(-w * 0.5, 8, w * 0.66, 26);

  // Truck cab
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.roundRect(w * 0.17, 8, w * 0.32, 21, 3);
  ctx.fill();
  ctx.fillStyle = '#bae6fd';
  ctx.fillRect(w * 0.26, 17, w * 0.19, 9);

  // Wheels
  for (const fx of [-0.32, 0.02, 0.34]) {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(w * fx, 6.5, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(w * fx, 6.5, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMotorcycle(ctx: CanvasRenderingContext2D, e: SimEntity): void {
  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(-8, 7, 16, 6);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-6, 13, 10, 3);
  ctx.beginPath();
  ctx.arc(-8, 4.5, 4.5, 0, Math.PI * 2);
  ctx.arc(8, 4.5, 4.5, 0, Math.PI * 2);
  ctx.fill();
  // Handlebar
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(7, 12);
  ctx.lineTo(10, 18);
  ctx.stroke();
}

function drawBoat(ctx: CanvasRenderingContext2D, e: SimEntity): void {
  const w = e.width;
  const stripeCol = e.variant % 2 === 0 ? '#dc2626' : '#0284c7';

  // Wooden boat hull
  ctx.beginPath();
  ctx.moveTo(-w * 0.48, 13);
  ctx.lineTo(w * 0.5, 13);
  ctx.quadraticCurveTo(w * 0.42, 0, w * 0.24, 0);
  ctx.lineTo(-w * 0.32, 0);
  ctx.quadraticCurveTo(-w * 0.46, 2, -w * 0.48, 13);
  ctx.closePath();
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Painted hull accent stripe
  ctx.fillStyle = stripeCol;
  ctx.fillRect(-w * 0.43, 8, w * 0.87, 3.5);

  // Wheelhouse cabin
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(-w * 0.14, 13, w * 0.32, 13);
  ctx.strokeRect(-w * 0.14, 13, w * 0.32, 13);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(-w * 0.08, 17, w * 0.2, 6);

  // Mast & flag
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.02, 26);
  ctx.lineTo(w * 0.02, 38);
  ctx.stroke();
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.moveTo(w * 0.02, 38);
  ctx.lineTo(w * 0.18, 34.5);
  ctx.lineTo(w * 0.02, 31);
  ctx.closePath();
  ctx.fill();
}

function drawBridge(ctx: CanvasRenderingContext2D, e: SimEntity): void {
  const w = e.width;
  // Supporting piers extending deep into canal
  ctx.fillStyle = '#64748b';
  for (const fx of [-0.32, 0.32]) {
    ctx.fillRect(fx * w - 7, -46, 14, 48);
  }
  // Concrete arch underside
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(-w * 0.5, 0, w, 11);
  // Road deck top
  ctx.fillStyle = '#334155';
  ctx.fillRect(-w * 0.5, 11, w, 5);
  // Safety railing posts
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-w * 0.48, 22);
  ctx.lineTo(w * 0.48, 22);
  ctx.stroke();
  for (let x = -w * 0.46; x <= w * 0.46; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, 16);
    ctx.lineTo(x, 22);
    ctx.stroke();
  }
}

function drawTower(ctx: CanvasRenderingContext2D, e: SimEntity, time: number): void {
  const h = e.height;
  // Steel lattice legs
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-18, 0);
  ctx.lineTo(-5, h - 18);
  ctx.moveTo(18, 0);
  ctx.lineTo(5, h - 18);
  ctx.stroke();

  // Horizontal & X-bracing
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 5; i++) {
    const y0 = i * ((h - 20) / 5);
    const y1 = (i + 1) * ((h - 20) / 5);
    const hw0 = 18 - (y0 / (h - 18)) * 13;
    const hw1 = 18 - (y1 / (h - 18)) * 13;
    ctx.strokeStyle = i % 2 === 0 ? '#dc2626' : '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-hw0, y0);
    ctx.lineTo(hw1, y1);
    ctx.moveTo(hw0, y0);
    ctx.lineTo(-hw1, y1);
    ctx.moveTo(-hw1, y1);
    ctx.lineTo(hw1, y1);
    ctx.stroke();
  }

  // Siren / beacon top
  ctx.fillStyle = '#475569';
  ctx.fillRect(-10, h - 20, 20, 8);
  const pulse = Math.sin(time * 7) > 0;
  ctx.fillStyle = pulse ? '#ef4444' : '#7f1d1d';
  ctx.beginPath();
  ctx.arc(0, h - 4, 4.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawSeawall(ctx: CanvasRenderingContext2D, e: SimEntity): void {
  const w = e.width;
  const h = e.damageStage === 'collapsed' ? e.height * 0.35 : e.height;
  // Sloped wave-deflecting concrete barrier profile
  ctx.beginPath();
  ctx.moveTo(-w * 0.65, -8);
  ctx.quadraticCurveTo(-w * 0.38, h * 0.48, -w * 0.16, h);
  ctx.lineTo(w * 0.48, h);
  ctx.lineTo(w * 0.56, -8);
  ctx.closePath();
  ctx.fillStyle = '#cbd5e1';
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Safety yellow/black stripe cap
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-w * 0.16, h - 6, w * 0.64, 6);
}

function drawUtilityPole(ctx: CanvasRenderingContext2D, e: SimEntity): void {
  const h = e.height;
  ctx.fillStyle = '#78634e';
  ctx.fillRect(-3.2, 0, 6.4, h);
  // Crossbar
  ctx.fillStyle = '#5c4b3a';
  ctx.fillRect(-12, h - 10, 24, 3.5);
  // Insulators
  ctx.fillStyle = '#bae6fd';
  ctx.fillRect(-10, h - 6.5, 3, 4);
  ctx.fillRect(7, h - 6.5, 3, 4);
}

function drawRubbleMound(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  variant: number
): void {
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.moveTo(-w * 0.55, 0);
  ctx.lineTo(-w * 0.3, h * 0.85);
  ctx.lineTo(0, h);
  ctx.lineTo(w * 0.32, h * 0.72);
  ctx.lineTo(w * 0.55, 0);
  ctx.closePath();
  ctx.fill();

  // Scattered timber & roof tile chunks
  ctx.fillStyle = variant % 2 === 0 ? '#b91c1c' : '#8d6e63';
  ctx.fillRect(-w * 0.25, h * 0.4, 16, 5);
  ctx.fillRect(w * 0.05, h * 0.25, 18, 4.5);
}

function drawCrackOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  severe: boolean
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
  ctx.lineWidth = severe ? 2.1 : 1.3;
  ctx.beginPath();
  ctx.moveTo(-w * 0.2, h * 0.5);
  ctx.lineTo(-w * 0.05, h * 0.32);
  ctx.lineTo(-w * 0.14, h * 0.14);
  if (severe) {
    ctx.moveTo(w * 0.22, h * 0.62);
    ctx.lineTo(w * 0.06, h * 0.38);
    ctx.lineTo(w * 0.18, h * 0.12);
    ctx.moveTo(-w * 0.05, h * 0.32);
    ctx.lineTo(w * 0.12, h * 0.26);
  }
  ctx.stroke();
  ctx.restore();
}

function drawDebris(ctx: CanvasRenderingContext2D, d: DebrisPiece): void {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(-d.angle);
  const fade = Math.max(0, Math.min(1, (d.maxAge - d.age) / 4));
  ctx.globalAlpha = fade;

  if (d.shape === 'roof_gable') {
    ctx.beginPath();
    ctx.moveTo(-d.width * 0.5, -d.height * 0.4);
    ctx.lineTo(0, d.height * 0.6);
    ctx.lineTo(d.width * 0.5, -d.height * 0.4);
    ctx.closePath();
    ctx.fillStyle = d.color;
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else {
    ctx.fillStyle = d.color;
    ctx.fillRect(-d.width * 0.5, -d.height * 0.5, d.width, d.height);
    ctx.strokeStyle = 'rgba(15,23,42,0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-d.width * 0.5, -d.height * 0.5, d.width, d.height);
  }
  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, pool: ParticlePool): void {
  for (let i = 0; i < pool.items.length; i++) {
    const p = pool.items[i];
    if (!p.active) continue;
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawLabScaleRuler(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.38)';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';

  // Horizontal axis line
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(60, -172);
  ctx.lineTo(WORLD_WIDTH - 60, -172);
  ctx.stroke();

  // Distance ticks from shoreline (every 20m = 200 world units)
  for (let m = -80; m <= 140; m += 20) {
    const x = SHORE_X + m * 10;
    if (x < 80 || x > WORLD_WIDTH - 80) continue;
    ctx.beginPath();
    ctx.moveTo(x, -162);
    ctx.lineTo(x, -184);
    ctx.stroke();

    ctx.save();
    ctx.translate(x, -206);
    ctx.scale(1, -1);
    const label = m === 0 ? 'PANTAI 0m' : m < 0 ? `Laut ${Math.abs(m)}m` : `+${m}m`;
    ctx.fillStyle = m === 0 ? '#7dd3fc' : 'rgba(226, 232, 240, 0.74)';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }
  ctx.restore();
  void CANAL_START_X;
  void CANAL_END_X;
}

function drawGhostPreview(
  ctx: CanvasRenderingContext2D,
  ghost: { kind: EntityKind; x: number; y: number; valid: boolean }
): void {
  const bp = ENTITY_BLUEPRINTS[ghost.kind];
  ctx.save();
  ctx.translate(ghost.x, ghost.y);
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = ghost.valid ? 'rgba(34, 184, 207, 0.28)' : 'rgba(239, 68, 68, 0.35)';
  ctx.strokeStyle = ghost.valid ? '#22b8cf' : '#ef4444';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([6, 4]);
  ctx.fillRect(-bp.width * 0.5, 0, bp.width, bp.height);
  ctx.strokeRect(-bp.width * 0.5, 0, bp.width, bp.height);
  ctx.restore();
}
