import * as THREE from 'three';

export interface ProceduralTextures {
  hullBump: THREE.CanvasTexture;
  hullRoughness: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  earthMap: THREE.CanvasTexture;
  earthClouds: THREE.CanvasTexture;
  moonMap: THREE.CanvasTexture;
  moonBump: THREE.CanvasTexture;
  smokeSprite: THREE.CanvasTexture;
  flameSprite: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  nebulaMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

// Deterministic pseudo-random for crisp consistent procedural textures
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i += 1) {
    val += amp * smoothNoise(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

export function createProceduralTextures(maxAniso: number): ProceduralTextures {
  const textures: THREE.CanvasTexture[] = [];

  const register = (c: HTMLCanvasElement, isColor: boolean, repeat = false): THREE.CanvasTexture => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = Math.max(1, maxAniso);
    if (repeat) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
    }
    textures.push(t);
    return t;
  };

  // 1. Rocket Hull Panel Bump & Roughness
  const [hbC, hbCtx] = makeCanvas(256, 256);
  hbCtx.fillStyle = '#c8c8c8';
  hbCtx.fillRect(0, 0, 256, 256);
  hbCtx.strokeStyle = '#606060';
  hbCtx.lineWidth = 2;
  for (let y = 0; y < 256; y += 64) {
    hbCtx.beginPath();
    hbCtx.moveTo(0, y);
    hbCtx.lineTo(256, y);
    hbCtx.stroke();
    // Rivet row
    hbCtx.fillStyle = '#ececec';
    for (let x = 8; x < 256; x += 16) {
      hbCtx.fillRect(x, y + 6, 2, 2);
      hbCtx.fillRect(x, y + 56, 2, 2);
    }
  }
  for (let x = 0; x < 256; x += 64) {
    hbCtx.beginPath();
    hbCtx.moveTo(x, 0);
    hbCtx.lineTo(x, 256);
    hbCtx.stroke();
  }
  const hullBump = register(hbC, false, true);

  const [hrC, hrCtx] = makeCanvas(256, 256);
  hrCtx.fillStyle = '#686868';
  hrCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i += 1) {
    for (let j = 0; j < 4; j += 1) {
      const shade = 75 + Math.floor(hash2(i, j) * 45);
      hrCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
      hrCtx.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
    }
  }
  const hullRoughness = register(hrC, false, true);

  // 2. Concrete launchpad texture
  const [cC, cCtx] = makeCanvas(256, 256);
  cCtx.fillStyle = '#737982';
  cCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      const n = hash2(x, y);
      const v = 102 + Math.floor(n * 30);
      cCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      cCtx.fillRect(x, y, 4, 4);
    }
  }
  cCtx.strokeStyle = 'rgba(40,45,55,0.45)';
  cCtx.lineWidth = 2;
  cCtx.strokeRect(1, 1, 126, 126);
  cCtx.strokeRect(129, 1, 126, 126);
  cCtx.strokeRect(1, 129, 126, 126);
  cCtx.strokeRect(129, 129, 126, 126);
  const concreteMap = register(cC, true, true);
  concreteMap.repeat.set(3, 3);

  // 3. Earth continents, oceans & polar ice cap (equirectangular, high-detail smooth shading)
  const [eC, eCtx] = makeCanvas(1024, 512);
  const eImg = eCtx.createImageData(1024, 512);
  for (let y = 0; y < 512; y += 1) {
    const lat = Math.abs(y / 511 - 0.5) * 2;
    for (let x = 0; x < 1024; x += 1) {
      const lon = x / 1024;
      const n = fbm(lon * 7.5 + 1.1, (y / 512) * 3.8 + 0.5, 6);
      const detail = fbm(lon * 22.0 + 4.2, (y / 512) * 11.0 + 2.1, 3) * 0.14;
      const h = n + detail - 0.06;
      const idx = (y * 1024 + x) * 4;
      let r = 10;
      let g = 48;
      let b = 112;

      if (lat > 0.85 - n * 0.11) {
        // Polar ice shelf
        r = 228;
        g = 238;
        b = 248;
      } else if (h > 0.54) {
        const elev = Math.min(1, (h - 0.54) / 0.36);
        if (elev > 0.58) {
          r = 128 + Math.floor(elev * 52);
          g = 124 + Math.floor(elev * 48);
          b = 116 + Math.floor(elev * 45);
        } else if (lat < 0.35 && elev < 0.24) {
          r = 136 + Math.floor(detail * 90);
          g = 132 + Math.floor(detail * 80);
          b = 88;
        } else {
          r = 28 + Math.floor(elev * 46);
          g = 78 + Math.floor(elev * 44);
          b = 42 + Math.floor(elev * 18);
        }
      } else {
        // Deep marine ocean -> turquoise continental shelf
        const shelf = Math.max(0, Math.min(1, (h - 0.44) / 0.1));
        r = Math.floor(8 + shelf * 22);
        g = Math.floor(38 + shelf * 88);
        b = Math.floor(96 + shelf * 86);
      }
      eImg.data[idx] = r;
      eImg.data[idx + 1] = g;
      eImg.data[idx + 2] = b;
      eImg.data[idx + 3] = 255;
    }
  }
  eCtx.putImageData(eImg, 0, 0);
  const earthMap = register(eC, true, true);

  // 4. Earth cloud layer
  const [clC, clCtx] = makeCanvas(1024, 512);
  const clImg = clCtx.createImageData(1024, 512);
  for (let y = 0; y < 512; y += 1) {
    for (let x = 0; x < 1024; x += 1) {
      const n = fbm((x / 1024) * 11.0 + 2.7, (y / 512) * 5.5 + 6.4, 5);
      const alpha = n > 0.51 ? Math.min(235, Math.floor((n - 0.51) * 720)) : 0;
      const idx = (y * 1024 + x) * 4;
      clImg.data[idx] = 248;
      clImg.data[idx + 1] = 251;
      clImg.data[idx + 2] = 255;
      clImg.data[idx + 3] = alpha;
    }
  }
  clCtx.putImageData(clImg, 0, 0);
  const earthClouds = register(clC, true, true);

  // 5. Moon cratered map + bump
  const [mC, mCtx] = makeCanvas(256, 128);
  const [mbC, mbCtx] = makeCanvas(256, 128);
  mCtx.fillStyle = '#9aa0a8';
  mCtx.fillRect(0, 0, 256, 128);
  mbCtx.fillStyle = '#808080';
  mbCtx.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const n = fbm(x * 0.04, y * 0.04, 4);
      const shade = Math.floor(110 + n * 85);
      mCtx.fillStyle = `rgb(${shade},${shade},${shade + 4})`;
      mCtx.fillRect(x, y, 2, 2);
      mbCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
      mbCtx.fillRect(x, y, 2, 2);
    }
  }
  // Craters
  for (let i = 0; i < 42; i += 1) {
    const cx = hash2(i, 1.7) * 256;
    const cy = hash2(i, 9.3) * 128;
    const rad = 3 + hash2(i, 4.1) * 12;
    const grad = mCtx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
    grad.addColorStop(0, 'rgba(85,90,98,0.65)');
    grad.addColorStop(0.75, 'rgba(110,115,122,0.5)');
    grad.addColorStop(0.92, 'rgba(205,210,218,0.45)');
    grad.addColorStop(1, 'rgba(150,155,160,0)');
    mCtx.fillStyle = grad;
    mCtx.beginPath();
    mCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    mCtx.fill();

    mbCtx.fillStyle = 'rgba(55,55,55,0.6)';
    mbCtx.beginPath();
    mbCtx.arc(cx, cy, rad * 0.78, 0, Math.PI * 2);
    mbCtx.fill();
  }
  const moonMap = register(mC, true, true);
  const moonBump = register(mbC, false, true);

  // 6. Soft Smoke sprite
  const [smC, smCtx] = makeCanvas(128, 128);
  const smG = smCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  smG.addColorStop(0, 'rgba(245, 248, 252, 0.92)');
  smG.addColorStop(0.45, 'rgba(218, 224, 232, 0.55)');
  smG.addColorStop(1, 'rgba(180, 190, 205, 0)');
  smCtx.fillStyle = smG;
  smCtx.fillRect(0, 0, 128, 128);
  const smokeSprite = register(smC, true, false);

  // 7. Flame puff sprite
  const [flC, flCtx] = makeCanvas(128, 128);
  const flG = flCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
  flG.addColorStop(0, 'rgba(255, 252, 235, 1)');
  flG.addColorStop(0.32, 'rgba(255, 185, 65, 0.92)');
  flG.addColorStop(0.68, 'rgba(249, 86, 22, 0.5)');
  flG.addColorStop(1, 'rgba(180, 30, 0, 0)');
  flCtx.fillStyle = flG;
  flCtx.fillRect(0, 0, 128, 128);
  const flameSprite = register(flC, true, false);

  // 8. Soft radial contact shadow
  const [csC, csCtx] = makeCanvas(128, 128);
  const csG = csCtx.createRadialGradient(64, 64, 10, 64, 64, 62);
  csG.addColorStop(0, 'rgba(0,0,0,0.62)');
  csG.addColorStop(0.6, 'rgba(0,0,0,0.22)');
  csG.addColorStop(1, 'rgba(0,0,0,0)');
  csCtx.fillStyle = csG;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = register(csC, true, false);

  // 9. Subtle deep-space nebula backdrop sprite
  const [nbC, nbCtx] = makeCanvas(256, 256);
  const nbG1 = nbCtx.createRadialGradient(90, 110, 8, 90, 110, 120);
  nbG1.addColorStop(0, 'rgba(30, 64, 145, 0.34)');
  nbG1.addColorStop(0.55, 'rgba(18, 38, 86, 0.14)');
  nbG1.addColorStop(1, 'rgba(0,0,0,0)');
  nbCtx.fillStyle = nbG1;
  nbCtx.fillRect(0, 0, 256, 256);
  const nbG2 = nbCtx.createRadialGradient(170, 145, 10, 170, 145, 96);
  nbG2.addColorStop(0, 'rgba(14, 116, 144, 0.24)');
  nbG2.addColorStop(1, 'rgba(0,0,0,0)');
  nbCtx.fillStyle = nbG2;
  nbCtx.fillRect(0, 0, 256, 256);
  const nebulaMap = register(nbC, true, false);

  return {
    hullBump,
    hullRoughness,
    concreteMap,
    earthMap,
    earthClouds,
    moonMap,
    moonBump,
    smokeSprite,
    flameSprite,
    contactShadow,
    nebulaMap,
    dispose: () => {
      for (const t of textures) t.dispose();
    },
  };
}
