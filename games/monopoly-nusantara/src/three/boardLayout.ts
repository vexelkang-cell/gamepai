export const BOARD_SIZE = 18;
export const CORNER_SIZE = 2.6;
export const TILE_WIDTH = (BOARD_SIZE - 2 * CORNER_SIZE) / 9; // ~1.4222
export const TILE_DEPTH = CORNER_SIZE; // 2.6
export const HALF = BOARD_SIZE / 2; // 9
export const BOARD_TOP_Y = 0.28;

export interface TileTransform {
  id: number;
  x: number;
  z: number;
  width: number;
  depth: number;
  rotY: number; // rotation around Y so tile "inner" color strip faces center
  side: 'corner' | 'bottom' | 'left' | 'top' | 'right';
  normalX: number; // unit vector pointing outward from center
  normalZ: number;
}

export const TILE_TRANSFORMS: TileTransform[] = (() => {
  const list: TileTransform[] = [];
  const edgeOffset = HALF - CORNER_SIZE / 2; // 7.7

  for (let i = 0; i < 40; i++) {
    if (i === 0) {
      // MULAI - Bottom-Right corner (+X, +Z)
      list.push({
        id: 0,
        x: edgeOffset,
        z: edgeOffset,
        width: CORNER_SIZE,
        depth: CORNER_SIZE,
        rotY: 0,
        side: 'corner',
        normalX: 1,
        normalZ: 1,
      });
    } else if (i > 0 && i < 10) {
      // Bottom row: moving right -> left (1..9)
      const step = i - 1;
      const x = HALF - CORNER_SIZE - TILE_WIDTH * (step + 0.5);
      list.push({
        id: i,
        x,
        z: edgeOffset,
        width: TILE_WIDTH,
        depth: TILE_DEPTH,
        rotY: 0,
        side: 'bottom',
        normalX: 0,
        normalZ: 1,
      });
    } else if (i === 10) {
      // PENJARA - Bottom-Left corner (-X, +Z)
      list.push({
        id: 10,
        x: -edgeOffset,
        z: edgeOffset,
        width: CORNER_SIZE,
        depth: CORNER_SIZE,
        rotY: 0,
        side: 'corner',
        normalX: -1,
        normalZ: 1,
      });
    } else if (i > 10 && i < 20) {
      // Left row: moving bottom -> top (11..19)
      const step = i - 11;
      const z = HALF - CORNER_SIZE - TILE_WIDTH * (step + 0.5);
      list.push({
        id: i,
        x: -edgeOffset,
        z,
        width: TILE_WIDTH,
        depth: TILE_DEPTH,
        rotY: -Math.PI / 2,
        side: 'left',
        normalX: -1,
        normalZ: 0,
      });
    } else if (i === 20) {
      // PARKIR GRATIS - Top-Left corner (-X, -Z)
      list.push({
        id: 20,
        x: -edgeOffset,
        z: -edgeOffset,
        width: CORNER_SIZE,
        depth: CORNER_SIZE,
        rotY: 0,
        side: 'corner',
        normalX: -1,
        normalZ: -1,
      });
    } else if (i > 20 && i < 30) {
      // Top row: moving left -> right (21..29)
      const step = i - 21;
      const x = -HALF + CORNER_SIZE + TILE_WIDTH * (step + 0.5);
      list.push({
        id: i,
        x,
        z: -edgeOffset,
        width: TILE_WIDTH,
        depth: TILE_DEPTH,
        rotY: Math.PI,
        side: 'top',
        normalX: 0,
        normalZ: -1,
      });
    } else if (i === 30) {
      // MASUK PENJARA - Top-Right corner (+X, -Z)
      list.push({
        id: 30,
        x: edgeOffset,
        z: -edgeOffset,
        width: CORNER_SIZE,
        depth: CORNER_SIZE,
        rotY: 0,
        side: 'corner',
        normalX: 1,
        normalZ: -1,
      });
    } else {
      // Right row: moving top -> bottom (31..39)
      const step = i - 31;
      const z = -HALF + CORNER_SIZE + TILE_WIDTH * (step + 0.5);
      list.push({
        id: i,
        x: edgeOffset,
        z,
        width: TILE_WIDTH,
        depth: TILE_DEPTH,
        rotY: Math.PI / 2,
        side: 'right',
        normalX: 1,
        normalZ: 0,
      });
    }
  }
  return list;
})();

const PAWN_OFFSETS: [number, number][] = [
  [-0.36, -0.22],
  [0.0, -0.22],
  [0.36, -0.22],
  [-0.36, 0.28],
  [0.0, 0.28],
  [0.36, 0.28],
];

export function getPawnWorldPos(
  tileId: number,
  slotIndex: number,
  inJail: boolean,
): { x: number; y: number; z: number } {
  const t = TILE_TRANSFORMS[((tileId % 40) + 40) % 40];
  const [ox, oz] = PAWN_OFFSETS[slotIndex % PAWN_OFFSETS.length];

  if (t.side === 'corner') {
    const jailShiftX = inJail && tileId === 10 ? 0.3 : 0;
    const jailShiftZ = inJail && tileId === 10 ? -0.3 : 0;
    return {
      x: t.x + ox * 1.15 + jailShiftX,
      y: BOARD_TOP_Y + 0.02,
      z: t.z + oz * 1.15 + jailShiftZ,
    };
  }

  // Push pawns slightly toward the center/middle of non-corner tiles (away from color band)
  const cos = Math.cos(t.rotY);
  const sin = Math.sin(t.rotY);
  const localX = ox * 0.86;
  const localZ = oz * 0.9 + 0.22;
  const wx = t.x + localX * cos + localZ * sin;
  const wz = t.z - localX * sin + localZ * cos;
  return { x: wx, y: BOARD_TOP_Y + 0.02, z: wz };
}

export function getBuildingWorldPos(
  tileId: number,
  houseIndex: number,
  isHotel: boolean,
): { x: number; y: number; z: number; rotY: number } {
  const t = TILE_TRANSFORMS[tileId];
  const localX = isHotel ? 0 : (houseIndex - 1.5) * 0.32;
  const localZ = -TILE_DEPTH / 2 + 0.28; // right on the inner color band
  const cos = Math.cos(t.rotY);
  const sin = Math.sin(t.rotY);
  return {
    x: t.x + localX * cos + localZ * sin,
    y: BOARD_TOP_Y + 0.02,
    z: t.z - localX * sin + localZ * cos,
    rotY: t.rotY,
  };
}

export function getOwnershipBarTransform(tileId: number): {
  x: number;
  y: number;
  z: number;
  rotY: number;
  width: number;
} {
  const t = TILE_TRANSFORMS[tileId];
  const localZ = TILE_DEPTH / 2 - 0.14;
  const cos = Math.cos(t.rotY);
  const sin = Math.sin(t.rotY);
  return {
    x: t.x + localZ * sin,
    y: BOARD_TOP_Y + 0.025,
    z: t.z + localZ * cos,
    rotY: t.rotY,
    width: t.width - 0.08,
  };
}
