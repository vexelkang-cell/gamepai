import {
  CircuitComponent,
  Point,
  ProbeState,
  SimSettings,
  SimSnapshot,
  Wire,
} from '../sim/types';
import {
  getComponentTerminalsWorld,
  getPolylineLength,
  getWirePoints,
  samplePolyline,
} from '../sim/geometry';
import { drawComponentSymbol } from './symbols';

export interface RenderViewport {
  width: number;
  height: number;
  dpr: number;
  panX: number;
  panY: number;
  zoom: number;
}

export interface RenderInteraction {
  selectedCompIds: Set<string>;
  selectedWireId: string | null;
  hoverTerm: { compId: string; termId: string; wx: number; wy: number } | null;
  dragWire: {
    fromCompId: string;
    fromTermId: string;
    fromX: number;
    fromY: number;
    currX: number;
    currY: number;
  } | null;
  probeA: ProbeState;
  probeB: ProbeState;
  animTime: number;
  wireModeActive: boolean;
}

export function renderWorkspace(
  ctx: CanvasRenderingContext2D,
  vp: RenderViewport,
  components: CircuitComponent[],
  wires: Wire[],
  snapshot: SimSnapshot,
  settings: SimSettings,
  interaction: RenderInteraction
) {
  ctx.save();
  ctx.scale(vp.dpr, vp.dpr);

  // 1. Crisp drafting paper background
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, vp.width, vp.height);

  // Apply pan & zoom transform
  ctx.save();
  ctx.translate(vp.panX, vp.panY);
  ctx.scale(vp.zoom, vp.zoom);

  // 2. Technical grid
  drawGrid(ctx, vp, settings.gridSize);

  const compMap = new Map<string, CircuitComponent>();
  for (const c of components) compMap.set(c.id, c);

  // Build issue lookup maps
  const errorComps = new Set<string>();
  const warnComps = new Set<string>();
  for (const issue of snapshot.issues) {
    if (!issue.componentId) continue;
    if (issue.severity === 'error') errorComps.add(issue.componentId);
    else if (issue.severity === 'warning') warnComps.add(issue.componentId);
  }

  // Count how many wires attach to each terminal
  const termWireCount = new Map<string, number>();
  for (const w of wires) {
    const k1 = `${w.fromCompId}:${w.fromTermId}`;
    const k2 = `${w.toCompId}:${w.toTermId}`;
    termWireCount.set(k1, (termWireCount.get(k1) ?? 0) + 1);
    termWireCount.set(k2, (termWireCount.get(k2) ?? 0) + 1);
  }

  // 3. Draw wires
  for (const w of wires) {
    const pts = getWirePoints(w, compMap);
    if (pts.length < 2) continue;
    const wrt = snapshot.wires[w.id];
    const isSel = interaction.selectedWireId === w.id;
    drawWire(ctx, w, pts, wrt, isSel, settings, interaction.animTime, snapshot.running);
  }

  // 4. Active wire preview while dragging
  if (interaction.dragWire) {
    const dw = interaction.dragWire;
    const tx = interaction.hoverTerm ? interaction.hoverTerm.wx : dw.currX;
    const ty = interaction.hoverTerm ? interaction.hoverTerm.wy : dw.currY;
    ctx.save();
    ctx.strokeStyle = settings.wireColor;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(dw.fromX, dw.fromY);
    if (settings.wireStyle === 'orthogonal') {
      const mx = Math.round((dw.fromX + tx) / 2 / settings.gridSize) * settings.gridSize;
      ctx.lineTo(mx, dw.fromY);
      ctx.lineTo(mx, ty);
    }
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.restore();
  }

  // 5. Draw components
  for (const comp of components) {
    const rt = snapshot.components[comp.id];
    drawComponentSymbol(
      ctx,
      comp,
      rt,
      settings.viewMode,
      settings.showLabels,
      settings.showValues,
      interaction.selectedCompIds.has(comp.id),
      errorComps.has(comp.id),
      warnComps.has(comp.id),
      interaction.animTime
    );
  }

  // 6. Draw explicit terminals & junction indicators + optional node voltages
  for (const comp of components) {
    const terms = getComponentTerminalsWorld(comp);
    for (const t of terms) {
      const key = `${comp.id}:${t.id}`;
      const count = termWireCount.get(key) ?? 0;
      const isHovered =
        interaction.hoverTerm?.compId === comp.id &&
        interaction.hoverTerm?.termId === t.id;
      const isProbeA =
        interaction.probeA.compId === comp.id && interaction.probeA.termId === t.id;
      const isProbeB =
        interaction.probeB.compId === comp.id && interaction.probeB.termId === t.id;

      // Halo when hovered or in wire mode
      if (isHovered) {
        ctx.fillStyle = 'rgba(14, 165, 233, 0.25)';
        ctx.beginPath();
        ctx.arc(t.wx, t.wy, 13, 0, Math.PI * 2);
        ctx.fill();
      } else if (interaction.wireModeActive) {
        ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
        ctx.beginPath();
        ctx.arc(t.wx, t.wy, 9, 0, Math.PI * 2);
        ctx.fill();
      }

      // Terminal pin dot
      if (comp.type !== 'junction' || isHovered) {
        ctx.beginPath();
        ctx.arc(t.wx, t.wy, count >= 3 ? 4.5 : 3.8, 0, Math.PI * 2);
        if (t.polarity === 'PE') {
          ctx.fillStyle = count > 0 ? '#16a34a' : '#ffffff';
          ctx.strokeStyle = '#15803d';
        } else if (count >= 3) {
          ctx.fillStyle = '#0f172a';
          ctx.strokeStyle = '#0f172a';
        } else if (count > 0) {
          ctx.fillStyle = '#0284c7';
          ctx.strokeStyle = '#ffffff';
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#64748b';
        }
        ctx.lineWidth = 1.6;
        ctx.fill();
        ctx.stroke();
      }

      // Scope Probe markers
      if (isProbeA || isProbeB) {
        ctx.save();
        ctx.fillStyle = isProbeA ? '#0ea5e9' : '#f59e0b';
        ctx.beginPath();
        ctx.roundRect(t.wx + 6, t.wy - 18, 22, 14, 3);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 8px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isProbeA ? 'ChA' : 'ChB', t.wx + 17, t.wy - 11);
        ctx.restore();
      }

      // Optional live node voltage overlay
      if (settings.showNodeVoltages) {
        const v = snapshot.components[comp.id]?.nodeVoltages[t.id];
        if (v !== undefined && Math.abs(v) > 0.01) {
          ctx.save();
          ctx.font = '600 8px "IBM Plex Mono", monospace';
          ctx.fillStyle = '#0369a1';
          ctx.textAlign = 'left';
          ctx.fillText(`${v.toFixed(1)}V`, t.wx + 6, t.wy - 6);
          ctx.restore();
        }
      }
    }
  }

  ctx.restore(); // undo pan/zoom
  ctx.restore(); // undo dpr
}

function drawGrid(ctx: CanvasRenderingContext2D, vp: RenderViewport, gridSize: number) {
  const minX = -vp.panX / vp.zoom;
  const minY = -vp.panY / vp.zoom;
  const maxX = (vp.width - vp.panX) / vp.zoom;
  const maxY = (vp.height - vp.panY) / vp.zoom;

  const startX = Math.floor(minX / gridSize) * gridSize;
  const startY = Math.floor(minY / gridSize) * gridSize;
  const major = gridSize * 5;

  // Skip minor grid when zoomed way out for performance
  if (vp.zoom >= 0.45) {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1 / vp.zoom;
    ctx.beginPath();
    for (let x = startX; x <= maxX; x += gridSize) {
      if (Math.abs(x % major) < 0.01) continue;
      ctx.moveTo(x, minY);
      ctx.lineTo(x, maxY);
    }
    for (let y = startY; y <= maxY; y += gridSize) {
      if (Math.abs(y % major) < 0.01) continue;
      ctx.moveTo(minX, y);
      ctx.lineTo(maxX, y);
    }
    ctx.stroke();
  }

  // Major grid
  const majorStartX = Math.floor(minX / major) * major;
  const majorStartY = Math.floor(minY / major) * major;
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1 / vp.zoom;
  ctx.beginPath();
  for (let x = majorStartX; x <= maxX; x += major) {
    ctx.moveTo(x, minY);
    ctx.lineTo(x, maxY);
  }
  for (let y = majorStartY; y <= maxY; y += major) {
    ctx.moveTo(minX, y);
    ctx.lineTo(maxX, y);
  }
  ctx.stroke();
}

function drawWire(
  ctx: CanvasRenderingContext2D,
  wire: Wire,
  pts: Point[],
  wrt: SimSnapshot['wires'][string] | undefined,
  isSelected: boolean,
  settings: SimSettings,
  animTime: number,
  running: boolean
) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const tracePath = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
  };

  // Selection or short-circuit glow halo
  if (isSelected) {
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.35)';
    ctx.lineWidth = 9;
    tracePath();
    ctx.stroke();
  } else if (wrt?.shortCircuit) {
    const pulse = 0.25 + 0.25 * Math.sin(animTime * 16);
    ctx.strokeStyle = `rgba(220, 38, 38, ${pulse})`;
    ctx.lineWidth = 10;
    tracePath();
    ctx.stroke();
  }

  // Base wire stroke
  ctx.strokeStyle = wrt?.shortCircuit ? '#dc2626' : wire.color || '#dc2626';
  ctx.lineWidth = isSelected ? 3.2 : 2.6;
  tracePath();
  ctx.stroke();

  // Protective Earth (PE) IEC green-yellow striped insulation!
  if (wire.isPE || wire.color === '#16a34a') {
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 7]);
    tracePath();
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Live current flow / electron flow animation
  const current = wrt?.current ?? 0;
  const absI = Math.abs(current);
  if (running && absI > 5e-4 && !(wire.isPE && absI < 0.01)) {
    const len = getPolylineLength(pts);
    if (len > 14) {
      const isElectron = settings.flowMode === 'electron';
      const dir = (current >= 0 ? 1 : -1) * (isElectron ? -1 : 1);
      // Speed proportional to current magnitude (clamped for visual clarity)
      const speed = Math.min(140, 26 + Math.sqrt(absI) * 65);
      const spacing = 36;
      const rawOffset = (animTime * speed * dir) % spacing;
      const offset = ((rawOffset % spacing) + spacing) % spacing;

      for (let d = offset; d < len; d += spacing) {
        const s = samplePolyline(pts, d);
        ctx.save();
        ctx.translate(s.point.x, s.point.y);
        if (isElectron) {
          // Electron flow: cyan/amber charge dots
          ctx.fillStyle = '#06b6d4';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          // Conventional current: crisp directional chevrons
          ctx.rotate(dir >= 0 ? s.angle : s.angle + Math.PI);
          ctx.fillStyle = '#fbbf24';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(5.5, 0);
          ctx.lineTo(-3.5, -4);
          ctx.lineTo(-1.8, 0);
          ctx.lineTo(-3.5, 4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  ctx.restore();
}
