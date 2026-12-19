import * as THREE from 'three';
import type { GearMode, SignalMode, TrafficSignDef } from './types';

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export interface TextureLibrary {
  asphalt: THREE.CanvasTexture;
  asphaltPlain: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  buildingFacades: Record<string, THREE.CanvasTexture>;
  signs: Record<TrafficSignDef['kind'], THREE.CanvasTexture>;
  gaugeCanvas: HTMLCanvasElement;
  gaugeCtx: CanvasRenderingContext2D;
  gaugeTexture: THREE.CanvasTexture;
  updateGaugeCluster: (state: {
    speedKmh: number;
    rpm: number;
    fuel: number;
    gear: GearMode;
    signal: SignalMode;
    blinkOn: boolean;
    headlights: boolean;
    handbrake: boolean;
    engineOn: boolean;
  }) => void;
  dispose: () => void;
}

export function createTextureLibrary(maxAnisotropy: number): TextureLibrary {
  const disposables: THREE.Texture[] = [];
  const prepColor = (tex: THREE.CanvasTexture, rx = 1, ry = 1) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = Math.min(8, maxAnisotropy);
    disposables.push(tex);
    return tex;
  };

  // 1. Road Asphalt with crisp dashed center line & edge shoulders
  const [asphC, asphCtx] = createCanvas(256, 256);
  asphCtx.fillStyle = '#333b45';
  asphCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const shade = 44 + Math.floor(Math.random() * 26);
    asphCtx.fillStyle = `rgb(${shade},${shade + 4},${shade + 10})`;
    asphCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // White edge lines
  asphCtx.fillStyle = '#e2e8f0';
  asphCtx.fillRect(8, 0, 5, 256);
  asphCtx.fillRect(243, 0, 5, 256);
  // Subtle yellow dashed centerline
  asphCtx.fillStyle = '#f59e0b';
  asphCtx.fillRect(124, 18, 8, 96);
  asphCtx.fillRect(124, 146, 8, 96);
  const asphalt = prepColor(new THREE.CanvasTexture(asphC), 1, 1);

  // 2. Plain Asphalt (for intersections, roundabout, parking lots)
  const [apC, apCtx] = createCanvas(256, 256);
  apCtx.fillStyle = '#363f4a';
  apCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4800; i++) {
    const shade = 48 + Math.floor(Math.random() * 24);
    apCtx.fillStyle = `rgb(${shade},${shade + 4},${shade + 9})`;
    apCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const asphaltPlain = prepColor(new THREE.CanvasTexture(apC), 12, 12);

  // 3. Grass terrain texture
  const [grC, grCtx] = createCanvas(256, 256);
  grCtx.fillStyle = '#5f8b52';
  grCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const g = 115 + Math.floor(Math.random() * 44);
    const r = Math.floor(g * 0.65);
    const b = Math.floor(g * 0.52);
    grCtx.fillStyle = `rgb(${r},${g},${b})`;
    grCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const grass = prepColor(new THREE.CanvasTexture(grC), 36, 36);

  // 4. Sidewalk paving blocks
  const [swC, swCtx] = createCanvas(128, 128);
  swCtx.fillStyle = '#cbd5e1';
  swCtx.fillRect(0, 0, 128, 128);
  swCtx.strokeStyle = '#94a3b8';
  swCtx.lineWidth = 2;
  for (let i = 0; i <= 128; i += 32) {
    swCtx.beginPath();
    swCtx.moveTo(i, 0);
    swCtx.lineTo(i, 128);
    swCtx.stroke();
    swCtx.beginPath();
    swCtx.moveTo(0, i);
    swCtx.lineTo(128, i);
    swCtx.stroke();
  }
  const sidewalk = prepColor(new THREE.CanvasTexture(swC), 2, 2);

  // 5. Radial contact shadow disc
  const [csC, csCtx] = createCanvas(128, 128);
  const grad = csCtx.createRadialGradient(64, 64, 14, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  csCtx.fillStyle = grad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csC);
  disposables.push(contactShadow);

  // 6. Building facade window maps
  const makeFacade = (wallHex: string, cols: number, rows: number, glassHex: string) => {
    const [c, ctx] = createCanvas(256, 256);
    ctx.fillStyle = wallHex;
    ctx.fillRect(0, 0, 256, 256);
    // Horizontal trim bands
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let r = 0; r < rows; r++) {
      ctx.fillRect(0, Math.floor((r / rows) * 256), 256, 4);
    }
    const cellW = 256 / cols;
    const cellH = 256 / rows;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const wx = col * cellW + cellW * 0.18;
        const wy = r * cellH + cellH * 0.22;
        const ww = cellW * 0.64;
        const wh = cellH * 0.54;
        ctx.fillStyle = '#334155';
        ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
        ctx.fillStyle = glassHex;
        ctx.fillRect(wx, wy, ww, wh);
        // Subtle diagonal sky reflection
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + ww * 0.6, wy);
        ctx.lineTo(wx, wy + wh * 0.6);
        ctx.closePath();
        ctx.fill();
      }
    }
    return prepColor(new THREE.CanvasTexture(c), 1, 1);
  };

  const buildingFacades: Record<string, THREE.CanvasTexture> = {
    residential: makeFacade('#e6dfd3', 3, 2, '#6485a3'),
    shop: makeFacade('#e8e4dc', 4, 2, '#476885'),
    office: makeFacade('#cbd5e1', 5, 4, '#2f5275'),
    school: makeFacade('#dbe2ea', 5, 3, '#385f85'),
    tower: makeFacade('#a8b8c9', 5, 6, '#1e3a5f'),
  };

  // 7. Traffic Signs
  const makeSign = (draw: (ctx: CanvasRenderingContext2D) => void) => {
    const [c, ctx] = createCanvas(128, 128);
    ctx.clearRect(0, 0, 128, 128);
    draw(ctx);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    disposables.push(tex);
    return tex;
  };

  const signs: Record<TrafficSignDef['kind'], THREE.CanvasTexture> = {
    stop: makeSign((ctx) => {
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        const x = 64 + Math.cos(a) * 56;
        const y = 64 + Math.sin(a) * 56;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('STOP', 64, 66);
    }),
    no_entry: makeSign((ctx) => {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(64, 64, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(22, 52, 84, 24);
    }),
    speed_40: makeSign((ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(64, 64, 52, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 48px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('40', 64, 67);
    }),
    speed_60: makeSign((ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(64, 64, 52, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 48px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('60', 64, 67);
    }),
    turn_left: makeSign((ctx) => {
      ctx.fillStyle = '#1d4ed8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(64, 64, 54, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(82, 92);
      ctx.lineTo(82, 48);
      ctx.lineTo(42, 48);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(28, 48);
      ctx.lineTo(54, 30);
      ctx.lineTo(54, 66);
      ctx.closePath();
      ctx.fill();
    }),
    turn_right: makeSign((ctx) => {
      ctx.fillStyle = '#1d4ed8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(64, 64, 54, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(46, 92);
      ctx.lineTo(46, 48);
      ctx.lineTo(86, 48);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(100, 48);
      ctx.lineTo(74, 30);
      ctx.lineTo(74, 66);
      ctx.closePath();
      ctx.fill();
    }),
    crosswalk: makeSign((ctx) => {
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(64, 14);
      ctx.lineTo(116, 108);
      ctx.lineTo(12, 108);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(34 + i * 16, 88, 10, 12);
      }
      ctx.beginPath();
      ctx.arc(64, 48, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(59, 56, 10, 26);
    }),
  };

  // 8. Cockpit 3D Instrument Cluster Canvas
  const [gaugeCanvas, gaugeCtx] = createCanvas(512, 160);
  const gaugeTexture = new THREE.CanvasTexture(gaugeCanvas);
  gaugeTexture.colorSpace = THREE.SRGBColorSpace;
  gaugeTexture.anisotropy = Math.min(8, maxAnisotropy);
  disposables.push(gaugeTexture);

  const updateGaugeCluster = (st: {
    speedKmh: number;
    rpm: number;
    fuel: number;
    gear: GearMode;
    signal: SignalMode;
    blinkOn: boolean;
    headlights: boolean;
    handbrake: boolean;
    engineOn: boolean;
  }) => {
    const ctx = gaugeCtx;
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, 512, 160);

    // Subtle bezel line
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 504, 152);

    // Left dial: Tachometer (RPM)
    const lx = 104;
    const ly = 84;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(lx, ly, 58, Math.PI * 0.78, Math.PI * 2.22);
    ctx.stroke();
    const rpmFrac = Math.min(1, st.rpm / 6500);
    ctx.strokeStyle = rpmFrac > 0.78 ? '#ef4444' : '#38bdf8';
    ctx.beginPath();
    ctx.arc(lx, ly, 58, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * rpmFrac));
    ctx.stroke();
    // Needle
    const rpmAng = Math.PI * (0.78 + 1.44 * rpmFrac);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + Math.cos(rpmAng) * 44, ly + Math.sin(rpmAng) * 44);
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('RPM', lx, ly + 30);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`${(st.rpm / 1000).toFixed(1)}k`, lx, ly + 47);

    // Right dial: Speedometer (km/h)
    const rx = 408;
    const ry = 84;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(rx, ry, 58, Math.PI * 0.78, Math.PI * 2.22);
    ctx.stroke();
    const spdFrac = Math.min(1, Math.abs(st.speedKmh) / 100);
    ctx.strokeStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(rx, ry, 58, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * spdFrac));
    ctx.stroke();
    const spdAng = Math.PI * (0.78 + 1.44 * spdFrac);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + Math.cos(spdAng) * 44, ry + Math.sin(spdAng) * 44);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px monospace';
    ctx.fillText(`${Math.round(Math.abs(st.speedKmh))}`, rx, ry + 34);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px monospace';
    ctx.fillText('KM/H', rx, ry + 49);

    // Center digital readout: Gear + Fuel + Signals
    const leftSig = (st.signal === 'left' || st.signal === 'hazard') && st.blinkOn;
    const rightSig = (st.signal === 'right' || st.signal === 'hazard') && st.blinkOn;

    ctx.fillStyle = leftSig ? '#22c55e' : '#1e293b';
    ctx.beginPath();
    ctx.moveTo(192, 32);
    ctx.lineTo(208, 22);
    ctx.lineTo(208, 42);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = rightSig ? '#22c55e' : '#1e293b';
    ctx.beginPath();
    ctx.moveTo(320, 32);
    ctx.lineTo(304, 22);
    ctx.lineTo(304, 42);
    ctx.closePath();
    ctx.fill();

    // Engine / lights / brake pills inside gauge canvas
    ctx.font = 'bold 12px monospace';
    ctx.fillStyle = st.headlights ? '#38bdf8' : '#334155';
    ctx.fillText('LAMPU', 256, 36);

    // Big Gear indicator
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(216, 48, 80, 56);
    ctx.strokeStyle = st.engineOn ? '#f59e0b' : '#475569';
    ctx.lineWidth = 2;
    ctx.strokeRect(216, 48, 80, 56);
    ctx.fillStyle = st.gear === 'R' ? '#f97316' : st.gear === 'P' ? '#ef4444' : st.gear === 'D' ? '#22c55e' : '#e2e8f0';
    ctx.font = 'bold 42px monospace';
    ctx.fillText(st.gear, 256, 91);

    // Handbrake + Fuel bar
    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = st.handbrake ? '#ef4444' : '#334155';
    ctx.fillText(st.handbrake ? 'REM TANGAN' : 'READY', 256, 122);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(198, 134, 116, 10);
    ctx.fillStyle = st.fuel < 20 ? '#ef4444' : '#10b981';
    ctx.fillRect(198, 134, Math.round(116 * (st.fuel / 100)), 10);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px monospace';
    ctx.fillText('F', 322, 143);
    ctx.fillText('E', 188, 143);

    gaugeTexture.needsUpdate = true;
  };

  updateGaugeCluster({
    speedKmh: 0,
    rpm: 0,
    fuel: 86,
    gear: 'P',
    signal: 'off',
    blinkOn: false,
    headlights: false,
    handbrake: true,
    engineOn: false,
  });

  return {
    asphalt,
    asphaltPlain,
    grass,
    sidewalk,
    contactShadow,
    buildingFacades,
    signs,
    gaugeCanvas,
    gaugeCtx,
    gaugeTexture,
    updateGaugeCluster,
    dispose: () => {
      disposables.forEach((t) => t.dispose());
    },
  };
}
