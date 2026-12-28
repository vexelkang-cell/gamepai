import * as THREE from 'three';

export interface GameTextureSet {
  gripAlbedo: THREE.CanvasTexture;
  gripBump: THREE.CanvasTexture;
  hazardStripes: THREE.CanvasTexture;
  checker: THREE.CanvasTexture;
  waterCaustics: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  climbPanel: THREE.CanvasTexture;
  bannerStart: THREE.CanvasTexture;
  bannerFinish: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function makeTextBanner(text: string, bg: string, fg: string, border: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);

  // Diagonal sport stripes on edges
  ctx.fillStyle = border;
  for (let i = -40; i < 60; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 12, 0);
    ctx.lineTo(i - 20, 160);
    ctx.lineTo(i - 32, 160);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(512 - i, 0);
    ctx.lineTo(512 - i - 12, 0);
    ctx.lineTo(512 - i + 20, 160);
    ctx.lineTo(512 - i + 32, 160);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 150);

  ctx.fillStyle = fg;
  ctx.font = '900 102px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 84);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createGameTextures(maxAnisotropy: number): GameTextureSet {
  // 1. Rubberized grip deck texture (grayscale neutral so material.color tints cleanly)
  const [gripC, gripCtx] = makeCanvas(256, 256);
  gripCtx.fillStyle = '#f2f2f2';
  gripCtx.fillRect(0, 0, 256, 256);
  gripCtx.strokeStyle = '#d4d4d8';
  gripCtx.lineWidth = 4;
  for (let i = 0; i <= 256; i += 64) {
    gripCtx.beginPath();
    gripCtx.moveTo(i, 0);
    gripCtx.lineTo(i, 256);
    gripCtx.stroke();
    gripCtx.beginPath();
    gripCtx.moveTo(0, i);
    gripCtx.lineTo(256, i);
    gripCtx.stroke();
  }
  gripCtx.fillStyle = '#d9d9d9';
  for (let y = 16; y < 256; y += 32) {
    for (let x = 16; x < 256; x += 32) {
      gripCtx.beginPath();
      gripCtx.arc(x, y, 4.2, 0, Math.PI * 2);
      gripCtx.fill();
    }
  }
  const gripAlbedo = new THREE.CanvasTexture(gripC);
  gripAlbedo.colorSpace = THREE.SRGBColorSpace;
  gripAlbedo.wrapS = gripAlbedo.wrapT = THREE.RepeatWrapping;
  gripAlbedo.anisotropy = maxAnisotropy;

  // 2. Bump map for grip dots
  const [bumpC, bumpCtx] = makeCanvas(256, 256);
  bumpCtx.fillStyle = '#606060';
  bumpCtx.fillRect(0, 0, 256, 256);
  bumpCtx.fillStyle = '#e8e8e8';
  for (let y = 16; y < 256; y += 32) {
    for (let x = 16; x < 256; x += 32) {
      bumpCtx.beginPath();
      bumpCtx.arc(x, y, 5, 0, Math.PI * 2);
      bumpCtx.fill();
    }
  }
  const gripBump = new THREE.CanvasTexture(bumpC);
  gripBump.wrapS = gripBump.wrapT = THREE.RepeatWrapping;
  gripBump.anisotropy = maxAnisotropy;

  // 3. Hazard stripes (for hammer sweep & balance deck warnings)
  const [hazC, hazCtx] = makeCanvas(256, 256);
  hazCtx.fillStyle = '#facc15';
  hazCtx.fillRect(0, 0, 256, 256);
  hazCtx.fillStyle = '#1e293b';
  for (let i = -256; i < 512; i += 64) {
    hazCtx.beginPath();
    hazCtx.moveTo(i, 0);
    hazCtx.lineTo(i + 32, 0);
    hazCtx.lineTo(i + 288, 256);
    hazCtx.lineTo(i + 256, 256);
    hazCtx.closePath();
    hazCtx.fill();
  }
  const hazardStripes = new THREE.CanvasTexture(hazC);
  hazardStripes.colorSpace = THREE.SRGBColorSpace;
  hazardStripes.wrapS = hazardStripes.wrapT = THREE.RepeatWrapping;
  hazardStripes.anisotropy = maxAnisotropy;

  // 4. Finish checkerboard
  const [chkC, chkCtx] = makeCanvas(256, 256);
  const sq = 32;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      chkCtx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#0f172a';
      chkCtx.fillRect(x * sq, y * sq, sq, sq);
    }
  }
  const checker = new THREE.CanvasTexture(chkC);
  checker.colorSpace = THREE.SRGBColorSpace;
  checker.wrapS = checker.wrapT = THREE.RepeatWrapping;
  checker.repeat.set(2, 1);
  checker.anisotropy = maxAnisotropy;

  // 5. Crisp sunlit swimming-pool water shimmer texture
  const [watC, watCtx] = makeCanvas(512, 512);
  const wg = watCtx.createLinearGradient(0, 0, 512, 512);
  wg.addColorStop(0, '#0284c7');
  wg.addColorStop(0.5, '#0891b2');
  wg.addColorStop(1, '#0284c7');
  watCtx.fillStyle = wg;
  watCtx.fillRect(0, 0, 512, 512);

  // Subtle pool lane tile grid beneath water
  watCtx.strokeStyle = 'rgba(224, 242, 254, 0.14)';
  watCtx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    watCtx.beginPath();
    watCtx.moveTo(i, 0);
    watCtx.lineTo(i, 512);
    watCtx.stroke();
    watCtx.beginPath();
    watCtx.moveTo(0, i);
    watCtx.lineTo(512, i);
    watCtx.stroke();
  }

  // Smooth horizontal sunlit ripple wave bands
  for (let y = 16; y < 512; y += 32) {
    watCtx.strokeStyle =
      y % 64 === 0 ? 'rgba(240, 249, 255, 0.34)' : 'rgba(125, 211, 252, 0.24)';
    watCtx.lineWidth = y % 64 === 0 ? 5 : 3;
    watCtx.beginPath();
    for (let x = 0; x <= 512; x += 16) {
      const wy = y + Math.sin((x / 512) * Math.PI * 4 + y * 0.12) * 7;
      if (x === 0) watCtx.moveTo(x, wy);
      else watCtx.lineTo(x, wy);
    }
    watCtx.stroke();
  }

  // Soft bright sun flecks
  watCtx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  for (let i = 0; i < 48; i++) {
    const fx = (i * 97 + 19) % 512;
    const fy = (i * 151 + 29) % 512;
    watCtx.beginPath();
    watCtx.ellipse(fx, fy, 10 + (i % 4) * 5, 3, 0, 0, Math.PI * 2);
    watCtx.fill();
  }

  const waterCaustics = new THREE.CanvasTexture(watC);
  waterCaustics.colorSpace = THREE.SRGBColorSpace;
  waterCaustics.wrapS = waterCaustics.wrapT = THREE.RepeatWrapping;
  waterCaustics.repeat.set(12, 18);
  waterCaustics.anisotropy = maxAnisotropy;

  // 6. Soft radial contact shadow disc
  const [shC, shCtx] = makeCanvas(128, 128);
  const grad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.65)');
  grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.28)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shC);

  // 7. Climbing wall textured grip panel
  const [clC, clCtx] = makeCanvas(256, 256);
  clCtx.fillStyle = '#6d28d9';
  clCtx.fillRect(0, 0, 256, 256);
  clCtx.strokeStyle = '#5b21b6';
  clCtx.lineWidth = 4;
  for (let i = 0; i <= 256; i += 64) {
    clCtx.beginPath();
    clCtx.moveTo(0, i);
    clCtx.lineTo(256, i);
    clCtx.stroke();
    clCtx.beginPath();
    clCtx.moveTo(i, 0);
    clCtx.lineTo(i, 256);
    clCtx.stroke();
  }
  const holdColors = ['#facc15', '#ef4444', '#22c55e', '#38bdf8', '#f97316'];
  for (let i = 0; i < 20; i++) {
    const hx = 24 + ((i * 53) % 208);
    const hy = 24 + ((i * 71) % 208);
    clCtx.fillStyle = holdColors[i % holdColors.length];
    clCtx.beginPath();
    clCtx.ellipse(hx, hy, 12, 8, (i % 5) * 0.5, 0, Math.PI * 2);
    clCtx.fill();
    clCtx.strokeStyle = 'rgba(15,23,42,0.45)';
    clCtx.lineWidth = 2;
    clCtx.stroke();
  }
  const climbPanel = new THREE.CanvasTexture(clC);
  climbPanel.colorSpace = THREE.SRGBColorSpace;
  climbPanel.wrapS = climbPanel.wrapT = THREE.RepeatWrapping;
  climbPanel.anisotropy = maxAnisotropy;

  const bannerStart = makeTextBanner('START', '#dc2626', '#ffffff', '#facc15');
  const bannerFinish = makeTextBanner('FINISH', '#0f172a', '#facc15', '#ef4444');

  return {
    gripAlbedo,
    gripBump,
    hazardStripes,
    checker,
    waterCaustics,
    contactShadow,
    climbPanel,
    bannerStart,
    bannerFinish,
    dispose() {
      gripAlbedo.dispose();
      gripBump.dispose();
      hazardStripes.dispose();
      checker.dispose();
      waterCaustics.dispose();
      contactShadow.dispose();
      climbPanel.dispose();
      bannerStart.dispose();
      bannerFinish.dispose();
    },
  };
}
