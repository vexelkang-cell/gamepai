import * as THREE from 'three';
import type { TileDef } from '../game/types';
import { formatRupiahShort } from '../game/boardData';

export function createBatikTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich soga-brown wood base
  ctx.fillStyle = '#4f2f1e';
  ctx.fillRect(0, 0, 512, 512);

  // Kawung / Parang geometric batik motif in warm gold
  ctx.strokeStyle = 'rgba(218, 165, 62, 0.34)';
  ctx.fillStyle = 'rgba(218, 165, 62, 0.22)';
  ctx.lineWidth = 3;

  const step = 64;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const cx = x + step / 2;
      const cy = y + step / 2;
      // 4-petal kawung
      const offsets = [
        [-12, -12],
        [12, -12],
        [-12, 12],
        [12, 12],
      ];
      for (const [ox, oy] of offsets) {
        ctx.beginPath();
        ctx.ellipse(cx + ox, cy + oy, 11, 7, ox * oy > 0 ? Math.PI / 4 : -Math.PI / 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#d49a20';
      ctx.fill();
      ctx.fillStyle = 'rgba(218, 165, 62, 0.22)';
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBoardCenterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Lush tropical sea gradient inside the island basin
  const grad = ctx.createRadialGradient(512, 512, 120, 512, 512, 700);
  grad.addColorStop(0, '#3ab0b8');
  grad.addColorStop(0.55, '#258ea6');
  grad.addColorStop(1, '#1b6f8a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle decorative batik corner frames
  ctx.strokeStyle = 'rgba(244, 211, 120, 0.35)';
  ctx.lineWidth = 8;
  ctx.strokeRect(24, 24, 976, 976);
  ctx.lineWidth = 3;
  ctx.strokeRect(42, 42, 940, 940);

  // Soft wave ripples
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 4;
  for (let r = 180; r <= 440; r += 55) {
    ctx.beginPath();
    ctx.arc(512, 512, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Stylized archipelago sand halo
  const islandShapes = [
    [250, 380, 140, 62, 0.45], // Sumatera
    [470, 580, 145, 42, 0.08], // Jawa
    [480, 370, 115, 95, -0.1], // Kalimantan
    [680, 440, 68, 86, 0.3], // Sulawesi
    [800, 520, 98, 56, 0.2], // Papua
    [620, 610, 58, 22, 0.05], // Bali/Nusa
  ];

  // Sand coast
  ctx.fillStyle = '#e7d4a5';
  for (const [cx, cy, rx, ry, rot] of islandShapes) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx + 14, ry + 14, rot, 0, Math.PI * 2);
    ctx.fill();
  }
  // Lush emerald land
  ctx.fillStyle = '#55a65b';
  for (const [cx, cy, rx, ry, rot] of islandShapes) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }
  // Lighter terraced paddy highlights
  ctx.fillStyle = '#7bc267';
  for (const [cx, cy, rx, ry, rot] of islandShapes) {
    ctx.beginPath();
    ctx.ellipse(cx - 10, cy - 6, rx * 0.62, ry * 0.56, rot, 0, Math.PI * 2);
    ctx.fill();
  }

  // Center plaza stone medallion
  ctx.beginPath();
  ctx.arc(512, 512, 165, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(248, 241, 222, 0.92)';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#c9922c';
  ctx.stroke();

  // Inner compass star
  ctx.save();
  ctx.translate(512, 512);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, -148);
    ctx.lineTo(18, -42);
    ctx.lineTo(0, -18);
    ctx.lineTo(-18, -42);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(15, 118, 110, 0.42)' : 'rgba(201, 146, 44, 0.48)';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 128, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(184, 74, 50, 0.35)';
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function drawTileIcon(
  ctx: CanvasRenderingContext2D,
  tile: TileDef,
  cx: number,
  cy: number,
  scale: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  if (tile.type === 'start') {
    // Bold arrow & coin
    ctx.fillStyle = '#0f766e';
    ctx.beginPath();
    ctx.arc(0, 0, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8f1de';
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.fillStyle = '#f3c654';
    ctx.beginPath();
    ctx.moveTo(-26, -12);
    ctx.lineTo(8, -12);
    ctx.lineTo(8, -28);
    ctx.lineTo(34, 0);
    ctx.lineTo(8, 28);
    ctx.lineTo(8, 12);
    ctx.lineTo(-26, 12);
    ctx.closePath();
    ctx.fill();
  } else if (tile.type === 'chance') {
    // Golden star diamond
    ctx.fillStyle = '#d49a20';
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(42, 0);
    ctx.lineTo(0, 48);
    ctx.lineTo(-42, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff9eb';
    ctx.font = '800 58px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 4);
  } else if (tile.type === 'community') {
    // Treasure chest (emerald & gold)
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(-38, -16, 76, 46);
    ctx.fillStyle = '#14b8a6';
    ctx.beginPath();
    ctx.moveTo(-42, -16);
    ctx.lineTo(-28, -36);
    ctx.lineTo(28, -36);
    ctx.lineTo(42, -16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f3c654';
    ctx.fillRect(-40, -18, 80, 7);
    ctx.fillRect(-9, -20, 18, 20);
  } else if (tile.type === 'tax') {
    ctx.strokeStyle = '#b84a32';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, 36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#b84a32';
    ctx.font = '800 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Rp', 0, 2);
  } else if (tile.type === 'transit') {
    ctx.fillStyle = '#1e3a5f';
    if (tile.transitSubtype === 'airport') {
      ctx.beginPath();
      ctx.moveTo(0, -40);
      ctx.lineTo(10, -10);
      ctx.lineTo(42, 6);
      ctx.lineTo(42, 16);
      ctx.lineTo(10, 10);
      ctx.lineTo(8, 28);
      ctx.lineTo(20, 38);
      ctx.lineTo(20, 44);
      ctx.lineTo(0, 38);
      ctx.lineTo(-20, 44);
      ctx.lineTo(-20, 38);
      ctx.lineTo(-8, 28);
      ctx.lineTo(-10, 10);
      ctx.lineTo(-42, 16);
      ctx.lineTo(-42, 6);
      ctx.lineTo(-10, -10);
      ctx.closePath();
      ctx.fill();
    } else if (tile.transitSubtype === 'port') {
      // Pinisi / Anchor
      ctx.beginPath();
      ctx.moveTo(-40, 14);
      ctx.lineTo(40, 14);
      ctx.lineTo(28, 36);
      ctx.lineTo(-28, 36);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d49a20';
      ctx.beginPath();
      ctx.moveTo(-4, 10);
      ctx.lineTo(-4, -36);
      ctx.lineTo(28, 10);
      ctx.closePath();
      ctx.fill();
    } else {
      // Train / Station
      ctx.fillRect(-26, -34, 52, 54);
      ctx.fillStyle = '#e6f2fa';
      ctx.fillRect(-18, -24, 36, 20);
      ctx.fillStyle = '#d49a20';
      ctx.beginPath();
      ctx.arc(-12, 8, 5, 0, Math.PI * 2);
      ctx.arc(12, 8, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1e3a5f';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-18, 22);
      ctx.lineTo(-30, 38);
      ctx.moveTo(18, 22);
      ctx.lineTo(30, 38);
      ctx.stroke();
    }
  } else if (tile.type === 'utility') {
    if (tile.name.includes('PLN')) {
      ctx.fillStyle = '#d8aa1d';
      ctx.beginPath();
      ctx.moveTo(6, -44);
      ctx.lineTo(-28, 4);
      ctx.lineTo(-2, 4);
      ctx.lineTo(-12, 44);
      ctx.lineTo(28, -8);
      ctx.lineTo(2, -8);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#2389c9';
      ctx.beginPath();
      ctx.moveTo(0, -40);
      ctx.quadraticCurveTo(36, 6, 30, 22);
      ctx.arc(0, 18, 30, 0, Math.PI);
      ctx.quadraticCurveTo(-36, 6, 0, -40);
      ctx.fill();
    }
  } else if (tile.type === 'jail') {
    // Prison cell box
    ctx.fillStyle = '#cf3832';
    ctx.fillRect(-46, -46, 92, 92);
    ctx.fillStyle = '#f8f5ef';
    ctx.fillRect(-38, -38, 76, 76);
    ctx.strokeStyle = '#1f2421';
    ctx.lineWidth = 6;
    for (let x = -24; x <= 24; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, -36);
      ctx.lineTo(x, 36);
      ctx.stroke();
    }
  } else if (tile.type === 'free_parking') {
    ctx.fillStyle = '#1e8c57';
    ctx.beginPath();
    ctx.arc(0, -10, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7c4d32';
    ctx.fillRect(-7, 22, 14, 24);
    ctx.fillStyle = '#f3c654';
    ctx.beginPath();
    ctx.arc(28, -34, 15, 0, Math.PI * 2);
    ctx.fill();
  } else if (tile.type === 'go_to_jail') {
    ctx.fillStyle = '#b84a32';
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff9eb';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-22, -22);
    ctx.lineTo(22, 22);
    ctx.moveTo(22, -22);
    ctx.lineTo(-22, 22);
    ctx.stroke();
  }

  ctx.restore();
}

export function createTileTexture(tile: TileDef, maxAnisotropy: number): THREE.CanvasTexture {
  const isCorner =
    tile.type === 'start' ||
    tile.type === 'jail' ||
    tile.type === 'free_parking' ||
    tile.type === 'go_to_jail';

  const canvas = document.createElement('canvas');
  canvas.width = isCorner ? 384 : 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  // Clean warm ivory board tile surface
  ctx.fillStyle = isCorner ? '#f5ecd7' : '#faf6ec';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle inner frame border
  ctx.strokeStyle = '#c8beaa';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);

  if (isCorner) {
    drawTileIcon(ctx, tile, canvas.width / 2, 168, 1.35);
    ctx.fillStyle = '#1f2421';
    ctx.textAlign = 'center';
    ctx.font = '800 34px "Plus Jakarta Sans", sans-serif';
    const words = tile.shortName.split(' ');
    if (words.length > 1) {
      ctx.fillText(words[0], canvas.width / 2, 290);
      ctx.fillText(words.slice(1).join(' '), canvas.width / 2, 328);
    } else {
      ctx.fillText(tile.shortName, canvas.width / 2, 306);
    }
    if (tile.type === 'start') {
      ctx.fillStyle = '#0f766e';
      ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('+Rp2jt', canvas.width / 2, 354);
    }
  } else {
    // Top color band (faces center of board because rotY aligns local -Z toward center)
    if (tile.colorHex) {
      ctx.fillStyle = tile.colorHex;
      ctx.fillRect(6, 6, canvas.width - 12, 86);
      // subtle batik line separator
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(6, 86, canvas.width - 12, 4);
      ctx.strokeStyle = '#26231d';
      ctx.lineWidth = 4;
      ctx.strokeRect(6, 6, canvas.width - 12, 86);
    }

    // Icon for special non-city tiles
    if (tile.type !== 'city') {
      drawTileIcon(ctx, tile, canvas.width / 2, 198, 1.05);
    } else if (tile.region) {
      ctx.fillStyle = '#6b6d65';
      ctx.textAlign = 'center';
      ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
      const regionShort =
        tile.region.length > 15 ? tile.region.split(' ')[0] : tile.region;
      ctx.fillText(regionShort, canvas.width / 2, 232);
    }

    // Title
    ctx.fillStyle = '#1f2421';
    ctx.textAlign = 'center';
    const nameY = tile.type === 'city' ? 154 : 108;
    const text = tile.shortName;
    ctx.font =
      text.length > 10
        ? '800 30px "Plus Jakarta Sans", sans-serif'
        : '800 36px "Plus Jakarta Sans", sans-serif';

    if (text.includes(' ')) {
      const parts = text.split(' ');
      if (parts.length === 2 && text.length > 10) {
        ctx.fillText(parts[0], canvas.width / 2, nameY - 14);
        ctx.fillText(parts[1], canvas.width / 2, nameY + 24);
      } else {
        ctx.fillText(text, canvas.width / 2, nameY);
      }
    } else {
      ctx.fillText(text, canvas.width / 2, nameY);
    }

    // Price or tax label at bottom
    if (tile.price) {
      ctx.fillStyle = '#1f2421';
      ctx.font = '700 34px "JetBrains Mono", monospace';
      ctx.fillText(formatRupiahShort(tile.price), canvas.width / 2, 336);
    } else if (tile.taxAmount) {
      ctx.fillStyle = '#b84a32';
      ctx.font = '700 32px "JetBrains Mono", monospace';
      ctx.fillText(`-${formatRupiahShort(tile.taxAmount)}`, canvas.width / 2, 336);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createDiceFaceTexture(value: number, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fbf7ec';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#d4b885';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 240);

  const pipPositions: Record<number, [number, number][]> = {
    1: [[128, 128]],
    2: [
      [72, 72],
      [184, 184],
    ],
    3: [
      [72, 72],
      [128, 128],
      [184, 184],
    ],
    4: [
      [72, 72],
      [184, 72],
      [72, 184],
      [184, 184],
    ],
    5: [
      [72, 72],
      [184, 72],
      [128, 128],
      [72, 184],
      [184, 184],
    ],
    6: [
      [72, 64],
      [184, 64],
      [72, 128],
      [184, 128],
      [72, 192],
      [184, 192],
    ],
  };

  const color = value === 1 ? '#b84a32' : '#1e3a5f';
  ctx.fillStyle = color;
  for (const [x, y] of pipPositions[value] ?? []) {
    ctx.beginPath();
    ctx.arc(x, y, value === 1 ? 26 : 20, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(20, 26, 28, 0.42)');
  grad.addColorStop(0.55, 'rgba(20, 26, 28, 0.16)');
  grad.addColorStop(1, 'rgba(20, 26, 28, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
