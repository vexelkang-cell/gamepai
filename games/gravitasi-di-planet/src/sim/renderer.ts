import { OBJECT_MAP, PLANET_MAP, type ObjectDef, type PlanetDef, type PlanetId } from './data';
import { getBottomClearance, type SimBody } from './physics';

interface Particle {
  active: boolean;
  chamberIndex: number;
  x: number; // px relative to chamber
  y: number; // px relative to canvas
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  alpha: number;
  kind: 'dust' | 'spark' | 'ring';
}

const POOL_SIZE = 240;

export interface ChamberMetrics {
  x: number; // px left offset
  width: number; // px width
  groundY: number; // px ground line from top
  topY: number; // px top ceiling margin
  pxPerMeter: number;
  chamberWidthMeters: number;
  chamberHeightMeters: number;
}

export interface TargetZoneRender {
  xNorm: number;
  widthNorm: number;
  reached: boolean;
}

export class ParticlePool {
  private pool: Particle[] = [];
  private cursor = 0;

  constructor() {
    for (let i = 0; i < POOL_SIZE; i++) {
      this.pool.push({
        active: false,
        chamberIndex: 0,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        life: 0,
        maxLife: 0.4,
        color: '#ffffff',
        alpha: 0.8,
        kind: 'dust',
      });
    }
  }

  public clear(): void {
    for (let i = 0; i < POOL_SIZE; i++) {
      this.pool[i].active = false;
    }
  }

  public spawn(
    chamberIndex: number,
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string,
    alpha: number,
    kind: Particle['kind']
  ): void {
    const p = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % POOL_SIZE;
    p.active = true;
    p.chamberIndex = chamberIndex;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.life = 0;
    p.maxLife = maxLife;
    p.color = color;
    p.alpha = alpha;
    p.kind = kind;
  }

  public emitImpact(
    chamberIndex: number,
    planet: PlanetDef,
    pxX: number,
    pxY: number,
    speed: number,
    mass: number,
    kind: 'floor' | 'wall' | 'body'
  ): void {
    const power = Math.min(1, Math.max(0.2, speed / 12));
    const heavyBonus = Math.min(1.5, 0.7 + Math.log10(mass + 1) * 0.6);

    if (kind === 'floor') {
      const dustCount = Math.round(5 + power * 8 * heavyBonus);
      for (let i = 0; i < dustCount; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const spread = (25 + Math.random() * 110) * power * (0.7 + Math.random() * 0.5);
        const lift = -(16 + Math.random() * 58) * power;
        const col = i % 3 === 0 ? planet.dustHighlight : planet.dustColor;
        this.spawn(
          chamberIndex,
          pxX + (Math.random() - 0.5) * 20,
          pxY - 2,
          dir * spread * 0.65,
          lift,
          3.5 + Math.random() * (6 * heavyBonus),
          0.35 + Math.random() * 0.35,
          col,
          0.65,
          'dust'
        );
      }

      if (speed > 4.2 || mass >= 4) {
        this.spawn(
          chamberIndex,
          pxX,
          pxY - 1,
          0,
          0,
          14 + power * 28 * heavyBonus,
          0.34,
          planet.dustHighlight,
          0.52,
          'ring'
        );
      }
    } else {
      const sparks = Math.round(3 + power * 5);
      for (let i = 0; i < sparks; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (40 + Math.random() * 90) * power;
        this.spawn(
          chamberIndex,
          pxX,
          pxY,
          Math.cos(ang) * spd,
          Math.sin(ang) * spd - 20,
          2 + Math.random() * 2.5,
          0.22 + Math.random() * 0.16,
          kind === 'body' ? '#fef08a' : planet.dustHighlight,
          0.8,
          'spark'
        );
      }
    }
  }

  public update(dt: number): void {
    const safeDt = Math.min(dt, 0.05);
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      p.life += safeDt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      if (p.kind === 'dust') {
        p.x += p.vx * safeDt;
        p.y += p.vy * safeDt;
        p.vx *= Math.exp(-3.2 * safeDt);
        p.vy += 45 * safeDt;
      } else if (p.kind === 'spark') {
        p.x += p.vx * safeDt;
        p.y += p.vy * safeDt;
        p.vy += 260 * safeDt;
      }
    }
  }

  public draw(ctx: CanvasRenderingContext2D, chamberIndex: number): void {
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.pool[i];
      if (!p.active || p.chamberIndex !== chamberIndex) continue;
      const t = p.life / p.maxLife;
      const fade = (1 - t) * p.alpha;

      ctx.save();
      ctx.globalAlpha = fade;
      if (p.kind === 'dust') {
        const r = p.size * (0.7 + t * 1.4);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'spark') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - t * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'ring') {
        const rx = p.size * (0.4 + t * 1.65);
        const ry = rx * 0.24;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, 2.5 * (1 - t));
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

// Deterministic starfield positions so stars never jitter
const STARS: Array<{ x: number; y: number; r: number; twinkle: number }> = [];
for (let i = 0; i < 65; i++) {
  STARS.push({
    x: ((i * 73.13) % 100) / 100,
    y: ((i * 41.77 + 11) % 68) / 100,
    r: 0.7 + ((i * 19) % 10) * 0.14,
    twinkle: i * 1.3,
  });
}

// Deterministic crater locations
const CRATERS: Array<{ x: number; rx: number; ry: number; offset: number }> = [
  { x: 0.14, rx: 0.055, ry: 0.015, offset: 14 },
  { x: 0.33, rx: 0.036, ry: 0.01, offset: 30 },
  { x: 0.56, rx: 0.072, ry: 0.018, offset: 22 },
  { x: 0.77, rx: 0.045, ry: 0.012, offset: 34 },
  { x: 0.90, rx: 0.032, ry: 0.009, offset: 16 },
];

export function computeChamberMetrics(
  canvasWidth: number,
  canvasHeight: number,
  groundRatio = 0.80,
  x = 0,
  width = canvasWidth
): ChamberMetrics {
  const topY = Math.max(58, Math.min(82, canvasHeight * 0.095));
  const groundY = Math.round(canvasHeight * groundRatio);
  const usableH = Math.max(180, groundY - topY);
  const pxPerMeter = usableH / 10.5;
  return {
    x,
    width,
    groundY,
    topY,
    pxPerMeter,
    chamberWidthMeters: width / pxPerMeter,
    chamberHeightMeters: usableH / pxPerMeter,
  };
}

export function worldToScreen(
  bodyX: number,
  bodyY: number,
  m: ChamberMetrics
): { px: number; py: number } {
  return {
    px: m.x + bodyX * m.pxPerMeter,
    py: m.groundY - bodyY * m.pxPerMeter,
  };
}

export function screenToWorld(
  px: number,
  py: number,
  m: ChamberMetrics
): { x: number; y: number } {
  return {
    x: (px - m.x) / m.pxPerMeter,
    y: (m.groundY - py) / m.pxPerMeter,
  };
}

export function drawPlanetBackground(
  ctx: CanvasRenderingContext2D,
  planetId: PlanetId,
  m: ChamberMetrics,
  canvasHeight: number,
  elapsedSec: number,
  alpha = 1
): void {
  const p = PLANET_MAP[planetId];
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.rect(m.x, 0, m.width, canvasHeight);
  ctx.clip();

  // 1. Sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, m.groundY);
  skyGrad.addColorStop(0, p.skyTop);
  skyGrad.addColorStop(0.55, p.skyMid);
  skyGrad.addColorStop(1, p.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(m.x, 0, m.width, m.groundY + 4);

  // 2. Stars for airless / thin-exosphere bodies (Mercury, Moon)
  if (p.hasStars) {
    for (let i = 0; i < STARS.length; i++) {
      const s = STARS[i];
      const twinkle = 0.65 + Math.sin(elapsedSec * 1.4 + s.twinkle) * 0.35;
      ctx.fillStyle = `rgba(255, 255, 255, ${p.starOpacity * twinkle})`;
      ctx.beginPath();
      ctx.arc(m.x + s.x * m.width, s.y * m.groundY, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Signature celestial feature per planet
  if (planetId === 'moon') {
    // Pale-blue Earth rising in the distance
    const ex = m.x + m.width * 0.78;
    const ey = m.groundY * 0.27;
    const er = Math.max(22, Math.min(46, m.width * 0.08));
    const glow = ctx.createRadialGradient(ex, ey, er * 0.6, ex, ey, er * 1.85);
    glow.addColorStop(0, 'rgba(96, 165, 250, 0.35)');
    glow.addColorStop(1, 'rgba(96, 165, 250, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ex, ey, er * 1.85, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(ex, ey, er, 0, Math.PI * 2);
    ctx.clip();
    const eg = ctx.createRadialGradient(ex - er * 0.35, ey - er * 0.25, er * 0.1, ex, ey, er);
    eg.addColorStop(0, '#60a5fa');
    eg.addColorStop(0.65, '#1d4ed8');
    eg.addColorStop(1, '#0c1f4a');
    ctx.fillStyle = eg;
    ctx.fillRect(ex - er, ey - er, er * 2, er * 2);
    // Simple continents & swirl
    ctx.fillStyle = '#4ade80';
    ctx.globalAlpha = 0.75 * alpha;
    ctx.beginPath();
    ctx.ellipse(ex - er * 0.2, ey - er * 0.1, er * 0.35, er * 0.24, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.55 * alpha;
    ctx.beginPath();
    ctx.ellipse(ex + er * 0.15, ey - er * 0.35, er * 0.55, er * 0.14, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (planetId === 'mercury') {
    // Blazing bright sun near horizon
    const sx = m.x + m.width * 0.25;
    const sy = m.groundY * 0.34;
    const sr = Math.max(24, Math.min(54, m.width * 0.10));
    const sg = ctx.createRadialGradient(sx, sy, sr * 0.4, sx, sy, sr * 3.1);
    sg.addColorStop(0, 'rgba(255, 250, 224, 0.95)');
    sg.addColorStop(0.25, 'rgba(253, 224, 71, 0.42)');
    sg.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 0.52, 0, Math.PI * 2);
    ctx.fill();
  } else if (planetId === 'earth') {
    // Soft sun halo
    const sx = m.x + m.width * 0.80;
    const sy = m.groundY * 0.24;
    const sg = ctx.createRadialGradient(sx, sy, 8, sx, sy, 120);
    sg.addColorStop(0, 'rgba(254, 249, 195, 0.75)');
    sg.addColorStop(0.35, 'rgba(254, 240, 138, 0.22)');
    sg.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, 120, 0, Math.PI * 2);
    ctx.fill();
  } else if (planetId === 'jupiter') {
    // Banded cloud decks + subtle Great Red Spot
    const bands = [
      { y: 0.16, h: 0.08, c: 'rgba(219, 179, 134, 0.34)' },
      { y: 0.30, h: 0.11, c: 'rgba(138, 72, 42, 0.38)' },
      { y: 0.46, h: 0.09, c: 'rgba(235, 200, 158, 0.30)' },
      { y: 0.62, h: 0.12, c: 'rgba(115, 58, 35, 0.40)' },
      { y: 0.79, h: 0.14, c: 'rgba(212, 165, 120, 0.32)' },
    ];
    for (const band of bands) {
      ctx.fillStyle = band.c;
      ctx.fillRect(m.x, band.y * m.groundY, m.width, band.h * m.groundY);
    }
    const grx = m.x + ((m.width * 0.72 + Math.sin(elapsedSec * 0.08) * 18));
    const gry = m.groundY * 0.56;
    ctx.fillStyle = 'rgba(180, 72, 44, 0.46)';
    ctx.beginPath();
    ctx.ellipse(grx, gry, Math.max(44, m.width * 0.14), 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(220, 122, 82, 0.35)';
    ctx.beginPath();
    ctx.ellipse(grx, gry, Math.max(24, m.width * 0.08), 12, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (planetId === 'mars') {
    // Pale dusty sun
    const sx = m.x + m.width * 0.74;
    const sy = m.groundY * 0.28;
    const sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, 70);
    sg.addColorStop(0, 'rgba(255, 237, 213, 0.7)');
    sg.addColorStop(1, 'rgba(255, 237, 213, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, 70, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Drifting clouds / atmospheric haze bands (seamless fused puffs)
  if (p.hasClouds) {
    for (let i = 0; i < 4; i++) {
      const speed = 8 + i * 3.0;
      const scale = 0.78 + (i % 3) * 0.18;
      const cw = 92 * scale;
      const rawX = ((elapsedSec * speed + i * 235) % (m.width + cw * 2.2)) - cw;
      const cx = m.x + rawX;
      const cy = m.groundY * (0.16 + i * 0.13);

      if (planetId === 'earth') {
        const drawCloudShape = (ox: number, oy: number) => {
          ctx.beginPath();
          // Smooth flat-bottomed cumulus cloud using continuous bezier + round corners
          ctx.moveTo(ox - 34 * scale, oy + 11 * scale);
          ctx.lineTo(ox + 34 * scale, oy + 11 * scale);
          ctx.bezierCurveTo(
            ox + 48 * scale, oy + 11 * scale,
            ox + 48 * scale, oy - 7 * scale,
            ox + 31 * scale, oy - 7 * scale
          );
          ctx.bezierCurveTo(
            ox + 28 * scale, oy - 24 * scale,
            ox - 2 * scale, oy - 30 * scale,
            ox - 13 * scale, oy - 14 * scale
          );
          ctx.bezierCurveTo(
            ox - 24 * scale, oy - 21 * scale,
            ox - 40 * scale, oy - 10 * scale,
            ox - 35 * scale, oy - 2 * scale
          );
          ctx.bezierCurveTo(
            ox - 48 * scale, oy - 1 * scale,
            ox - 47 * scale, oy + 11 * scale,
            ox - 34 * scale, oy + 11 * scale
          );
          ctx.closePath();
          ctx.fill();
        };

        ctx.save();
        ctx.globalAlpha = 0.82 * alpha;
        ctx.fillStyle = '#dbeafe';
        drawCloudShape(cx, cy + 4 * scale);
        ctx.fillStyle = '#ffffff';
        drawCloudShape(cx, cy);
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.cloudColor;
        ctx.beginPath();
        ctx.roundRect(cx - cw * 0.5, cy - 8 * scale, cw, 16 * scale, 8 * scale);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // 5. Distant ridges / mountains / mesas (skip solid mountain ridge on Jupiter gas giant)
  if (planetId !== 'jupiter') {
    ctx.fillStyle = p.ridgeFar;
    ctx.beginPath();
    ctx.moveTo(m.x, m.groundY);
    const segs = 12;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const px = m.x + t * m.width;
      const bump =
        planetId === 'mars' || planetId === 'venus'
          ? Math.round(Math.sin(t * 7.2 + 0.8) * 1.4) * 18 + 38
          : Math.sin(t * 6.5 + 1.2) * 28 + Math.cos(t * 11.4) * 16 + 46;
      ctx.lineTo(px, m.groundY - Math.max(12, bump));
    }
    ctx.lineTo(m.x + m.width, m.groundY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = p.ridgeNear;
    ctx.beginPath();
    ctx.moveTo(m.x, m.groundY);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const px = m.x + t * m.width;
      const bump = Math.sin(t * 8.1 + 3.1) * 18 + Math.cos(t * 14.2) * 9 + 24;
      ctx.lineTo(px, m.groundY - Math.max(6, bump));
    }
    ctx.lineTo(m.x + m.width, m.groundY);
    ctx.closePath();
    ctx.fill();
  }

  // 6. Ground surface & strata
  const groundH = canvasHeight - m.groundY;
  const gGrad = ctx.createLinearGradient(0, m.groundY, 0, canvasHeight);
  gGrad.addColorStop(0, p.groundTop);
  gGrad.addColorStop(0.24, p.groundMid);
  gGrad.addColorStop(1, p.groundBottom);
  ctx.fillStyle = gGrad;
  ctx.fillRect(m.x, m.groundY, m.width, groundH);

  // Surface top highlight rim
  ctx.fillStyle = p.groundAccent;
  ctx.fillRect(m.x, m.groundY, m.width, planetId === 'jupiter' ? 5 : 4);

  if (planetId === 'earth') {
    // Soft layered grass turf & subtle soil pebbles
    ctx.fillStyle = '#4e8a41';
    ctx.fillRect(m.x, m.groundY + 2, m.width, 16);
    ctx.fillStyle = '#3f7235';
    ctx.fillRect(m.x, m.groundY + 14, m.width, 5);
    // Natural varied grass blades
    ctx.strokeStyle = '#75b55f';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let gx = m.x + 6; gx < m.x + m.width; gx += 22) {
      const lean = ((gx * 13) % 7) - 3;
      const h = 4 + ((gx * 7) % 5);
      ctx.beginPath();
      ctx.moveTo(gx, m.groundY + 3);
      ctx.quadraticCurveTo(gx + lean * 0.5, m.groundY - h * 0.5, gx + lean, m.groundY - h);
      ctx.stroke();
    }
    // Subtle pebbles in topsoil
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    for (let sx = m.x + 24; sx < m.x + m.width; sx += 58) {
      const sy = m.groundY + 32 + ((sx * 11) % 24);
      ctx.beginPath();
      ctx.ellipse(sx, sy, 6 + (sx % 4), 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (planetId === 'jupiter') {
    // Sleek floating Jovian atmospheric research deck markings
    const deckY = m.groundY;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(m.x, deckY + 5, m.width, 22);
    // Amber hazard stripe accents along lip
    ctx.fillStyle = 'rgba(245, 158, 11, 0.85)';
    for (let sx = m.x; sx < m.x + m.width + 24; sx += 38) {
      ctx.beginPath();
      ctx.moveTo(sx, deckY + 1);
      ctx.lineTo(sx + 16, deckY + 1);
      ctx.lineTo(sx + 10, deckY + 6);
      ctx.lineTo(sx - 6, deckY + 6);
      ctx.closePath();
      ctx.fill();
    }
    // Panel seam lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1;
    for (let px = m.x; px < m.x + m.width; px += 64) {
      ctx.beginPath();
      ctx.moveTo(px, deckY + 6);
      ctx.lineTo(px, deckY + 26);
      ctx.stroke();
    }
  } else {
    // Subtle craters / surface stones
    for (const c of CRATERS) {
      const cx = m.x + c.x * m.width;
      const cy = m.groundY + Math.min(groundH * 0.45, c.offset);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, m.width * c.rx, m.width * c.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 1, m.width * c.rx, m.width * c.ry, 0, 0.1, Math.PI - 0.1);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function drawHeightRuler(
  ctx: CanvasRenderingContext2D,
  planetId: PlanetId,
  m: ChamberMetrics
): void {
  const isLightBottom = planetId === 'earth';
  ctx.save();
  ctx.lineWidth = 1;
  ctx.font = '600 10px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  const maxMeter = 10;
  for (let h = 2; h <= maxMeter; h += 2) {
    const py = m.groundY - h * m.pxPerMeter;
    if (py < m.topY - 6) continue;
    const useDark = isLightBottom && h <= 3;
    ctx.strokeStyle = useDark ? 'rgba(15, 23, 42, 0.42)' : 'rgba(248, 250, 252, 0.55)';
    ctx.fillStyle = useDark ? 'rgba(15, 23, 42, 0.72)' : 'rgba(248, 250, 252, 0.88)';

    // Short ruler tick on RIGHT edge so left PhysicsHud never overlaps labels
    ctx.beginPath();
    ctx.moveTo(m.x + m.width - 15, py);
    ctx.lineTo(m.x + m.width - 6, py);
    ctx.stroke();

    // Very subtle horizontal guide line across chamber
    ctx.save();
    ctx.setLineDash([4, 8]);
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.moveTo(m.x + 12, py);
    ctx.lineTo(m.x + m.width - 42, py);
    ctx.stroke();
    ctx.restore();

    ctx.fillText(`${h}m`, m.x + m.width - 18, py);
  }
  ctx.restore();
}

export function drawTargetZone(
  ctx: CanvasRenderingContext2D,
  m: ChamberMetrics,
  zone: TargetZoneRender,
  elapsedSec: number
): void {
  const center = m.x + zone.xNorm * m.width;
  const halfW = (zone.widthNorm * m.width) / 2;
  const pulse = 0.72 + Math.sin(elapsedSec * 4) * 0.22;

  ctx.save();
  ctx.fillStyle = zone.reached ? 'rgba(16, 185, 129, 0.35)' : `rgba(245, 158, 11, ${0.28 * pulse})`;
  ctx.fillRect(center - halfW, m.groundY - 4, halfW * 2, 16);

  ctx.strokeStyle = zone.reached ? '#10b981' : '#f59e0b';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(center - halfW, m.groundY - 4, halfW * 2, 14);

  // Subtle vertical beacon lines
  ctx.setLineDash([5, 5]);
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.moveTo(center - halfW, m.groundY - 4);
  ctx.lineTo(center - halfW, m.groundY - 82);
  ctx.moveTo(center + halfW, m.groundY - 4);
  ctx.lineTo(center + halfW, m.groundY - 82);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.fillStyle = zone.reached ? '#10b981' : '#f59e0b';
  ctx.font = '700 10px "DM Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(zone.reached ? 'TEPAT!' : 'TARGET', center, m.groundY - 14);
  ctx.restore();
}

export function drawBodyShadow(
  ctx: CanvasRenderingContext2D,
  body: SimBody,
  def: ObjectDef,
  m: ChamberMetrics
): void {
  const height = getBottomClearance(body);
  const ratio = Math.max(0.2, 1 - height / 9.5);
  const px = m.x + body.x * m.pxPerMeter;
  const rx = (def.width * 0.52 * m.pxPerMeter) * (0.55 + ratio * 0.5);
  const ry = Math.max(3, rx * 0.22);

  ctx.save();
  ctx.fillStyle = `rgba(0, 0, 0, ${0.38 * ratio})`;
  ctx.beginPath();
  ctx.ellipse(px, m.groundY + 3, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawBodyTrail(
  ctx: CanvasRenderingContext2D,
  body: SimBody,
  def: ObjectDef,
  m: ChamberMetrics
): void {
  if (body.trail.length < 2) return;
  ctx.save();
  for (let i = 0; i < body.trail.length - 1; i++) {
    const t = i / body.trail.length;
    const pt = worldToScreen(body.trail[i].x, body.trail[i].y, m);
    ctx.globalAlpha = t * 0.26;
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.arc(pt.px, pt.py, Math.max(2.5, body.radius * m.pxPerMeter * 0.42 * t), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawObject(
  ctx: CanvasRenderingContext2D,
  body: SimBody,
  m: ChamberMetrics,
  isSelected: boolean
): void {
  const def = OBJECT_MAP[body.defId];
  if (!def) return;

  const { px, py } = worldToScreen(body.x, body.y, m);
  const w = def.width * m.pxPerMeter;
  const h = def.height * m.pxPerMeter;
  const r = Math.max(w, h) / 2;

  // Altitude guide line while dragging or frozen on drop bar
  if (body.isDragging || body.isFrozen) {
    const clearance = getBottomClearance(body);
    ctx.save();
    ctx.strokeStyle = body.isDragging ? 'rgba(251, 191, 36, 0.78)' : 'rgba(248, 250, 252, 0.45)';
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, py + h / 2);
    ctx.lineTo(px, m.groundY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Small crisp height label
    const label = `${clearance.toFixed(1)} m`;
    ctx.font = '600 11px "IBM Plex Mono", ui-monospace, monospace';
    const tw = ctx.measureText(label).width + 12;
    const ly = Math.max(m.topY + 12, py - h / 2 - 20);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.beginPath();
    ctx.roundRect(px - tw / 2, ly - 10, tw, 20, 6);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, px, ly);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(px, py);

  // Selection ring (non-rotating)
  if (isSelected) {
    ctx.save();
    ctx.strokeStyle = body.isDragging ? '#fbbf24' : 'rgba(251, 191, 36, 0.65)';
    ctx.lineWidth = body.isDragging ? 2.5 : 1.75;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(w, h) * 0.58 + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.rotate(body.angle);
  ctx.scale(body.scaleX, body.scaleY);

  switch (def.id) {
    case 'basketball': {
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
      grad.addColorStop(0, '#fb923c');
      grad.addColorStop(0.65, '#ea580c');
      grad.addColorStop(1, '#9a3412');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = Math.max(1.2, r * 0.08);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(r, 0);
      ctx.moveTo(0, -r);
      ctx.lineTo(0, r);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-r * 0.72, 0, r * 0.62, -0.9, 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.72, 0, r * 0.62, Math.PI - 0.9, Math.PI + 0.9);
      ctx.stroke();
      break;
    }
    case 'soccer': {
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(1, '#cbd5e1');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.stroke();
      // Pentagon center patch
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
        const x = Math.cos(a) * r * 0.38;
        const y = Math.sin(a) * r * 0.38;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      // Side patches
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
        const sx = Math.cos(a) * r * 0.85;
        const sy = Math.sin(a) * r * 0.85;
        ctx.beginPath();
        ctx.arc(sx, sy, r * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'tennis': {
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.08, 0, 0, r);
      grad.addColorStop(0, '#e9ff6e');
      grad.addColorStop(0.7, '#b5dc1c');
      grad.addColorStop(1, '#719109');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fefce8';
      ctx.lineWidth = Math.max(1.3, r * 0.14);
      ctx.beginPath();
      ctx.arc(-r * 0.78, 0, r * 0.68, -0.8, 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.78, 0, r * 0.68, Math.PI - 0.8, Math.PI + 0.8);
      ctx.stroke();
      break;
    }
    case 'bowling': {
      const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.32, r * 0.05, 0, 0, r);
      grad.addColorStop(0, '#334155');
      grad.addColorStop(0.5, '#0f172a');
      grad.addColorStop(1, '#020617');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      // Sheen
      ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.34, -r * 0.35, r * 0.28, r * 0.15, -0.6, 0, Math.PI * 2);
      ctx.fill();
      // Three finger holes
      ctx.fillStyle = '#020617';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1;
      [
        { x: -r * 0.16, y: -r * 0.22 },
        { x: r * 0.14, y: -r * 0.22 },
        { x: 0, y: r * 0.02 },
      ].forEach((hole) => {
        ctx.beginPath();
        ctx.arc(hole.x, hole.y, r * 0.11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      break;
    }
    case 'iron_ball': {
      const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.05, 0, 0, r);
      grad.addColorStop(0, '#e2e8f0');
      grad.addColorStop(0.35, '#64748b');
      grad.addColorStop(1, '#1e293b');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }
    case 'pebble':
    case 'boulder': {
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.moveTo(-w * 0.45, -h * 0.1);
      ctx.lineTo(-w * 0.22, -h * 0.46);
      ctx.lineTo(w * 0.28, -h * 0.42);
      ctx.lineTo(w * 0.48, -h * 0.05);
      ctx.lineTo(w * 0.38, h * 0.42);
      ctx.lineTo(-w * 0.24, h * 0.46);
      ctx.lineTo(-w * 0.48, h * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = def.accentColor;
      ctx.beginPath();
      ctx.moveTo(-w * 0.2, -h * 0.42);
      ctx.lineTo(w * 0.22, -h * 0.38);
      ctx.lineTo(w * 0.08, -h * 0.05);
      ctx.lineTo(-w * 0.35, -h * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = def.secondaryColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }
    case 'apple': {
      // Stem
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = Math.max(1.8, r * 0.14);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.55);
      ctx.quadraticCurveTo(r * 0.1, -r * 0.95, r * 0.25, -r * 1.05);
      ctx.stroke();
      // Leaf
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(r * 0.3, -r * 0.8, r * 0.34, r * 0.15, -0.45, 0, Math.PI * 2);
      ctx.fill();
      // Body
      const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.2, r * 0.08, 0, 0, r);
      grad.addColorStop(0, '#f87171');
      grad.addColorStop(0.6, '#dc2626');
      grad.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(-r * 0.22, r * 0.05, r * 0.62, r * 0.72, -0.1, 0, Math.PI * 2);
      ctx.ellipse(r * 0.22, r * 0.05, r * 0.62, r * 0.72, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.38, -r * 0.22, r * 0.14, r * 0.28, 0.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'banana': {
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-w * 0.45, -h * 0.28);
      ctx.quadraticCurveTo(0, h * 0.82, w * 0.46, -h * 0.24);
      ctx.quadraticCurveTo(w * 0.05, h * 0.18, -w * 0.45, -h * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Brown tips
      ctx.fillStyle = '#713f12';
      ctx.fillRect(-w * 0.48, -h * 0.34, 5, 5);
      ctx.fillRect(w * 0.43, -h * 0.30, 5, 5);
      break;
    }
    case 'watermelon': {
      const grad = ctx.createRadialGradient(-w * 0.18, -h * 0.18, 2, 0, 0, w * 0.55);
      grad.addColorStop(0, '#4ade80');
      grad.addColorStop(0.55, '#15803d');
      grad.addColorStop(1, '#052e16');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.48, h * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
      // Dark stripes
      ctx.strokeStyle = '#052e16';
      ctx.lineWidth = Math.max(2, w * 0.075);
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.24, h * 0.44, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.45);
      ctx.lineTo(0, h * 0.45);
      ctx.stroke();
      break;
    }
    case 'wood_box': {
      ctx.fillStyle = '#c08245';
      ctx.strokeStyle = '#5c3310';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 3);
      ctx.fill();
      ctx.stroke();
      // Diagonal brace & frame
      ctx.strokeStyle = '#8b5320';
      ctx.lineWidth = 3;
      ctx.strokeRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8);
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 4, h / 2 - 4);
      ctx.lineTo(w / 2 - 4, -h / 2 + 4);
      ctx.stroke();
      break;
    }
    case 'iron_box': {
      const grad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
      grad.addColorStop(0, '#94a3b8');
      grad.addColorStop(0.5, '#475569');
      grad.addColorStop(1, '#1e293b');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 3);
      ctx.fill();
      ctx.stroke();
      // Corner rivets
      ctx.fillStyle = '#cbd5e1';
      const off = w * 0.34;
      [
        [-off, -off],
        [off, -off],
        [-off, off],
        [off, off],
      ].forEach(([rx, ry]) => {
        ctx.beginPath();
        ctx.arc(rx, ry, 2.4, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }
    case 'plastic_bottle':
    case 'glass_bottle': {
      const isGlass = def.id === 'glass_bottle';
      ctx.fillStyle = isGlass ? 'rgba(45, 212, 191, 0.78)' : 'rgba(56, 189, 248, 0.68)';
      ctx.strokeStyle = isGlass ? '#0f766e' : '#0284c7';
      ctx.lineWidth = 1.6;
      // Neck
      ctx.beginPath();
      ctx.roundRect(-w * 0.24, -h * 0.44, w * 0.48, h * 0.26, 2);
      ctx.fill();
      ctx.stroke();
      // Body
      ctx.beginPath();
      ctx.roundRect(-w * 0.48, -h * 0.22, w * 0.96, h * 0.70, 5);
      ctx.fill();
      ctx.stroke();
      // Cap
      ctx.fillStyle = isGlass ? '#b45309' : '#0369a1';
      ctx.fillRect(-w * 0.26, -h * 0.50, w * 0.52, h * 0.10);
      // Label
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(-w * 0.46, h * 0.02, w * 0.92, h * 0.22);
      // Highlight
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(-w * 0.3, -h * 0.14, 3, h * 0.5);
      if (isGlass && body.crackLevel > 0) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-w * 0.1, h * 0.08);
        ctx.lineTo(w * 0.15, h * 0.22);
        ctx.lineTo(0, h * 0.35);
        ctx.stroke();
      }
      break;
    }
    case 'cup': {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.68)';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-w * 0.46, -h * 0.46);
      ctx.lineTo(w * 0.46, -h * 0.46);
      ctx.lineTo(w * 0.36, h * 0.46);
      ctx.lineTo(-w * 0.36, h * 0.46);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Water inside
      ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.beginPath();
      ctx.moveTo(-w * 0.40, -h * 0.06);
      ctx.lineTo(w * 0.40, -h * 0.06);
      ctx.lineTo(w * 0.34, h * 0.44);
      ctx.lineTo(-w * 0.34, h * 0.44);
      ctx.closePath();
      ctx.fill();
      if (body.crackLevel > 0) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-w * 0.12, -h * 0.2);
        ctx.lineTo(w * 0.08, h * 0.1);
        ctx.lineTo(w * 0.2, h * 0.3);
        ctx.stroke();
      }
      break;
    }
    case 'book': {
      // Cover
      ctx.fillStyle = '#1d4ed8';
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 3);
      ctx.fill();
      ctx.stroke();
      // Pages stripe
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(-w / 2 + 4, h / 2 - 8, w - 6, 6);
      // Spine & emblem
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(-w / 2, -h / 2, 7, h);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(-w * 0.16, -h * 0.16, w * 0.42, 4);
      ctx.fillRect(-w * 0.16, -h * 0.02, w * 0.28, 3);
      break;
    }
    case 'pencil': {
      // Body
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(-w * 0.32, -h * 0.48, w * 0.56, h * 0.96);
      // Tip wood
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.moveTo(w * 0.24, -h * 0.48);
      ctx.lineTo(w * 0.50, 0);
      ctx.lineTo(w * 0.24, h * 0.48);
      ctx.closePath();
      ctx.fill();
      // Graphite tip
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(w * 0.40, -h * 0.2);
      ctx.lineTo(w * 0.50, 0);
      ctx.lineTo(w * 0.40, h * 0.2);
      ctx.closePath();
      ctx.fill();
      // Metal ferrule & eraser
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-w * 0.40, -h * 0.48, w * 0.09, h * 0.96);
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.roundRect(-w * 0.50, -h * 0.48, w * 0.11, h * 0.96, [3, 0, 0, 3]);
      ctx.fill();
      break;
    }
    case 'coin': {
      ctx.fillStyle = '#eab308';
      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a16207';
      ctx.font = `700 ${Math.max(8, r)}px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('g', 0, 0.5);
      break;
    }
    case 'toy_car': {
      // Body
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-w * 0.48, -h * 0.12, w * 0.96, h * 0.48, 5);
      ctx.fill();
      ctx.stroke();
      // Cabin
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.roundRect(-w * 0.28, -h * 0.46, w * 0.56, h * 0.4, [6, 6, 0, 0]);
      ctx.fill();
      ctx.stroke();
      // Windshield
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(-w * 0.20, -h * 0.38, w * 0.40, h * 0.24);
      // Wheels
      ctx.fillStyle = '#0f172a';
      [w * 0.28, -w * 0.28].forEach((wx) => {
        ctx.beginPath();
        ctx.arc(wx, h * 0.34, h * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(wx, h * 0.34, h * 0.10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
      });
      break;
    }
    case 'rubber_duck': {
      // Body
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(-w * 0.04, h * 0.14, w * 0.42, h * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Head
      ctx.beginPath();
      ctx.arc(w * 0.16, -h * 0.22, w * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Beak
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(w * 0.36, -h * 0.26);
      ctx.lineTo(w * 0.52, -h * 0.18);
      ctx.lineTo(w * 0.36, -h * 0.10);
      ctx.closePath();
      ctx.fill();
      // Eye
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(w * 0.22, -h * 0.27, 2.2, 0, Math.PI * 2);
      ctx.fill();
      // Wing
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.ellipse(-w * 0.1, h * 0.14, w * 0.2, h * 0.14, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    default: {
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}
