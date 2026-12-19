import type {
  CircleCollider,
  ParkingBay,
  RectCollider,
  TrafficSignDef,
  WaypointNode,
} from './types';

export const WORLD_HALF_EXTENT = 148;
export const ROAD_WIDTH = 12; // 2 lanes x 6m (each lane 3m offset from center)
export const LANE_OFFSET = 3.0;
export const SIDEWALK_WIDTH = 2.6;
export const SIDEWALK_HEIGHT = 0.16;

// Main road centers along X and Z
export const ROAD_XS = [-60, 0, 60] as const;
export const ROAD_ZS = [-60, 0, 60] as const;

export const ROUNDABOUT_CENTER = { x: 0, z: 0 };
export const ROUNDABOUT_INNER_R = 9.0;
export const ROUNDABOUT_OUTER_R = 19.5;
export const ROUNDABOUT_ROAD_R = 14.25;

// Hill / ramp along East Avenue (x = 60, z between -48 and -12)
export const HILL_CENTER_X = 60;
export const HILL_HALF_WIDTH = 8.5;
export const HILL_Z_MIN = -48;
export const HILL_Z_MAX = -12;
export const HILL_PEAK_HEIGHT = 2.6;

/**
 * Pure deterministic ground height function shared by physics, AI, roads, and props.
 */
export function groundHeightAt(x: number, z: number): number {
  let h = 0;

  // Smooth driving school overpass/hill on East Street (x = 60, z in [-48, -12])
  const dxHill = Math.abs(x - HILL_CENTER_X);
  if (z >= HILL_Z_MIN && z <= HILL_Z_MAX && dxHill <= HILL_HALF_WIDTH + 6) {
    const tZ = (z - HILL_Z_MIN) / (HILL_Z_MAX - HILL_Z_MIN); // 0..1
    const zProfile = 0.5 - 0.5 * Math.cos(tZ * Math.PI * 2); // smooth bump 0->1->0
    const xBlend =
      dxHill <= HILL_HALF_WIDTH
        ? 1
        : Math.max(0, 1 - (dxHill - HILL_HALF_WIDTH) / 6);
    const smoothX = xBlend * xBlend * (3 - 2 * xBlend);
    h = Math.max(h, HILL_PEAK_HEIGHT * zProfile * smoothX);
  }

  // Gentle outer horizon hills beyond playable road grid
  const distFromCenter = Math.max(Math.abs(x), Math.abs(z));
  if (distFromCenter > 134) {
    const t = Math.min(1, (distFromCenter - 134) / 70);
    const wave =
      0.55 +
      0.25 * Math.sin(x * 0.045 + z * 0.03) +
      0.2 * Math.cos(z * 0.055 - x * 0.025);
    h = Math.max(h, t * t * 14 * wave);
  }

  return h;
}

/**
 * Compute road slope angle (radians, + = uphill) along heading direction.
 */
export function roadSlopeAlong(x: number, z: number, heading: number): number {
  const step = 1.2;
  const fx = -Math.sin(heading);
  const fz = -Math.cos(heading);
  const hFront = groundHeightAt(x + fx * step, z + fz * step);
  const hBack = groundHeightAt(x - fx * step, z - fz * step);
  return Math.atan2(hFront - hBack, step * 2);
}

export function isPointOnRoad(x: number, z: number): boolean {
  // Check straight roads
  for (const rx of ROAD_XS) {
    if (Math.abs(x - rx) <= ROAD_WIDTH / 2 + 0.5 && Math.abs(z) <= 112) {
      return true;
    }
  }
  for (const rz of ROAD_ZS) {
    if (Math.abs(z - rz) <= ROAD_WIDTH / 2 + 0.5 && Math.abs(x) <= 112) {
      return true;
    }
  }
  // Check roundabout ring
  const distR = Math.hypot(x - ROUNDABOUT_CENTER.x, z - ROUNDABOUT_CENTER.z);
  if (distR >= ROUNDABOUT_INNER_R && distR <= ROUNDABOUT_OUTER_R + 0.5) {
    return true;
  }
  // SE Driving School Parking Lot apron (x: 12..48, z: 14..50)
  if (x >= 10 && x <= 50 && z >= 12 && z <= 52) {
    return true;
  }
  // SW Shop Parking Lot (x: -48..-12, z: 14..50)
  if (x >= -50 && x <= -10 && z >= 12 && z <= 52) {
    return true;
  }
  // Apron connectors
  if (z >= 44 && z <= 54 && Math.abs(x) <= 52) {
    return true;
  }
  return false;
}

export function getSpeedLimitAt(x: number, z: number): number {
  // Parking lots: 20 km/h
  if (z >= 14 && z <= 50 && Math.abs(x) >= 12 && Math.abs(x) <= 48) {
    return 20;
  }
  // Roundabout: 30 km/h
  if (Math.hypot(x, z) < ROUNDABOUT_OUTER_R + 4) {
    return 30;
  }
  // South Highway: 60 km/h
  if (Math.abs(z - 60) < 10) {
    return 60;
  }
  // Residential & other streets: 40 km/h
  return 40;
}

export interface BuildingDef {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: string;
  roofColor: string;
  style: 'residential' | 'shop' | 'office' | 'school' | 'tower';
}

export const BUILDINGS: BuildingDef[] = [
  // Driving School HQ (North-East of parking lot? Put on North edge of SE lot? Wait keep lots open, place NW/NE/South blocks!)
  // NW Quadrant (Residential houses: x in [-48..-14], z in [-48..-14])
  { id: 'house_nw_1', x: -40, z: -40, w: 12, d: 10, h: 6.5, color: '#e2d9c8', roofColor: '#9a4635', style: 'residential' },
  { id: 'house_nw_2', x: -22, z: -40, w: 11, d: 9, h: 6.0, color: '#d5dce4', roofColor: '#475569', style: 'residential' },
  { id: 'house_nw_3', x: -40, z: -24, w: 10, d: 9, h: 6.2, color: '#e8e4da', roofColor: '#7c4a32', style: 'residential' },
  { id: 'house_nw_4', x: -23, z: -25, w: 11, d: 8.5, h: 5.8, color: '#cad5ce', roofColor: '#3f5a4f', style: 'residential' },

  // NE Quadrant (Civic / School / Offices: x in [16..46], z in [-48..-16])
  { id: 'school_hq', x: 30, z: -38, w: 20, d: 12, h: 9.5, color: '#dbe2ea', roofColor: '#1e3a5f', style: 'school' },
  { id: 'office_ne_1', x: 26, z: -22, w: 11, d: 8.5, h: 12.0, color: '#cbd5e1', roofColor: '#334155', style: 'office' },
  { id: 'office_ne_2', x: 41, z: -22, w: 10, d: 8.5, h: 10.5, color: '#d6d3d1', roofColor: '#44403c', style: 'office' },

  // Far North row (z < -76)
  { id: 'north_1', x: -34, z: -84, w: 16, d: 14, h: 14, color: '#cbd5e1', roofColor: '#334155', style: 'office' },
  { id: 'north_2', x: 28, z: -84, w: 18, d: 12, h: 18, color: '#b9c6d4', roofColor: '#1e293b', style: 'tower' },
  { id: 'north_3', x: 84, z: -82, w: 14, d: 12, h: 8, color: '#e2d9c8', roofColor: '#8c4530', style: 'residential' },
  { id: 'north_4', x: -84, z: -82, w: 14, d: 12, h: 7.5, color: '#d8e0dc', roofColor: '#475569', style: 'residential' },

  // Far West commercial/residential (x < -76)
  { id: 'west_1', x: -86, z: -32, w: 14, d: 16, h: 11, color: '#dfd6c7', roofColor: '#5c4b3c', style: 'shop' },
  { id: 'west_2', x: -86, z: 28, w: 15, d: 16, h: 13, color: '#cbd5e1', roofColor: '#334155', style: 'shop' },

  // Far East buildings (x > 76)
  { id: 'east_1', x: 86, z: -28, w: 14, d: 14, h: 15, color: '#cbd5e1', roofColor: '#1e293b', style: 'office' },
  { id: 'east_2', x: 86, z: 30, w: 15, d: 18, h: 12, color: '#e5dfd3', roofColor: '#475569', style: 'shop' },

  // Far South plaza (z > 76)
  { id: 'south_1', x: -32, z: 86, w: 20, d: 14, h: 10, color: '#e2ddd5', roofColor: '#334155', style: 'shop' },
  { id: 'south_2', x: 32, z: 86, w: 22, d: 14, h: 14, color: '#cbd5e1', roofColor: '#1e3a5f', style: 'office' },
  { id: 'south_3', x: 84, z: 84, w: 14, d: 12, h: 22, color: '#9fb0c4', roofColor: '#0f172a', style: 'tower' },
  { id: 'south_4', x: -84, z: 84, w: 14, d: 14, h: 9, color: '#dcd7cd', roofColor: '#7c4a32', style: 'residential' },

  // Shop pavilion on north rim of SW shop parking (leaving parking bays wide open)
  { id: 'shop_arcade', x: -30, z: 18, w: 28, d: 7, h: 5.5, color: '#ede7dc', roofColor: '#1e40af', style: 'shop' },
];

export interface ParkedCarDef {
  id: string;
  x: number;
  z: number;
  heading: number;
  color: string;
}

export const STATIC_PARKED_CARS: ParkedCarDef[] = [
  // Flanking bay_between at SE parking lot (center bay at x=40, z=34)
  { id: 'parked_left', x: 36.4, z: 34, heading: 0, color: '#475569' },
  { id: 'parked_right', x: 43.6, z: 34, heading: 0, color: '#991b1b' },
  // Flanking bay_parallel at SE parking lot (center bay at x=25, z=21, heading=-Math.PI/2)
  { id: 'parked_par_rear', x: 18.2, z: 21, heading: -Math.PI / 2, color: '#334155' },
  { id: 'parked_par_front', x: 31.8, z: 21, heading: -Math.PI / 2, color: '#1d4ed8' },
  // SW shop parking lot cars (away from bay_box at x=-28, z=34)
  { id: 'parked_shop_1', x: -38, z: 34, heading: 0, color: '#f8fafc' },
  { id: 'parked_shop_2', x: -18, z: 34, heading: 0, color: '#0f766e' },
];

export const PARKING_BAYS: ParkingBay[] = [
  {
    id: 'bay_straight',
    label: 'Parkir Lurus',
    x: 24,
    z: 34,
    width: 3.1,
    length: 5.6,
    heading: 0, // facing North
    type: 'straight',
    requiresReverse: false,
  },
  {
    id: 'bay_reverse',
    label: 'Parkir Mundur',
    x: 31,
    z: 34,
    width: 3.1,
    length: 5.6,
    heading: Math.PI, // facing South (driver backs in from South or North)
    type: 'reverse',
    requiresReverse: true,
  },
  {
    id: 'bay_between',
    label: 'Antara 2 Mobil',
    x: 40,
    z: 34,
    width: 3.2,
    length: 5.6,
    heading: 0,
    type: 'between',
    requiresReverse: true,
  },
  {
    id: 'bay_parallel',
    label: 'Parkir Paralel',
    x: 25,
    z: 21,
    width: 2.9,
    length: 6.4,
    heading: -Math.PI / 2, // facing East
    type: 'parallel',
    requiresReverse: true,
  },
  {
    id: 'bay_box',
    label: 'Parkir Kotak Toko',
    x: -28,
    z: 34,
    width: 3.2,
    length: 5.6,
    heading: 0,
    type: 'box',
    requiresReverse: false,
  },
];

export const TRAFFIC_LIGHT_INTERSECTIONS = [
  { id: 'int_center_south', x: 0, z: 60 },
  { id: 'int_east_south', x: 60, z: 60 },
  { id: 'int_west_south', x: -60, z: 60 },
  { id: 'int_center_north', x: 0, z: -60 },
] as const;

export const TRAFFIC_SIGNS: TrafficSignDef[] = [
  // Speed limits
  { id: 'sign_spd_40_1', x: 7.4, z: 42, rotY: 0, kind: 'speed_40' },
  { id: 'sign_spd_60_1', x: -16, z: 67.4, rotY: Math.PI / 2, kind: 'speed_60' },
  { id: 'sign_spd_60_2', x: 20, z: 52.6, rotY: -Math.PI / 2, kind: 'speed_60' },
  { id: 'sign_spd_40_2', x: 67.4, z: -5, rotY: 0, kind: 'speed_40' },
  // Stop signs at residential junctions
  { id: 'sign_stop_1', x: -52.6, z: -10, rotY: Math.PI, kind: 'stop' },
  { id: 'sign_stop_2', x: 52.6, z: -50, rotY: 0, kind: 'stop' },
  // Turn hints
  { id: 'sign_turn_r1', x: 7.4, z: 22, rotY: 0, kind: 'turn_right' },
  { id: 'sign_turn_l1', x: -7.4, z: -22, rotY: Math.PI, kind: 'turn_left' },
  // No entry on opposite side divider hint
  { id: 'sign_no_ent_1', x: -14, z: 12, rotY: Math.PI / 2, kind: 'no_entry' },
  // Crosswalk warnings
  { id: 'sign_xwalk_1', x: 7.4, z: 51, rotY: 0, kind: 'crosswalk' },
  { id: 'sign_xwalk_2', x: -7.4, z: -51, rotY: Math.PI, kind: 'crosswalk' },
];

// Tree positions (outside roads & parking lots)
export const TREE_POSITIONS: Array<{ x: number; z: number; scale: number }> = (() => {
  const list: Array<{ x: number; z: number; scale: number }> = [];
  // Deterministic PRNG
  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // Boulevards & residential park strips
  for (let i = -100; i <= 100; i += 20) {
    if (Math.abs(i) < 12 || Math.abs(i - 60) < 12 || Math.abs(i + 60) < 12) continue;
    list.push({ x: -10.5, z: i, scale: 0.85 + rand() * 0.35 });
    list.push({ x: 10.5, z: i, scale: 0.85 + rand() * 0.35 });
    list.push({ x: i, z: -71, scale: 0.9 + rand() * 0.35 });
    list.push({ x: i, z: 71, scale: 0.9 + rand() * 0.35 });
  }
  // Roundabout centerpiece ring trees (around clock monument)
  for (let a = 0; a < 4; a++) {
    const ang = a * (Math.PI / 2) + Math.PI / 4;
    list.push({ x: Math.cos(ang) * 5.2, z: Math.sin(ang) * 5.2, scale: 0.8 });
  }
  // Perimeter natural forest framing (so outdoor world never hits an empty void)
  for (let a = 0; a < 64; a++) {
    const ang = (a / 64) * Math.PI * 2;
    const r = 118 + rand() * 24;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    if (isPointOnRoad(x, z)) continue;
    list.push({ x, z, scale: 1.0 + rand() * 0.65 });
  }
  // Filter out trees overlapping buildings or parking lots
  return list.filter((t) => {
    if (t.z >= 10 && t.z <= 54 && Math.abs(t.x) >= 10 && Math.abs(t.x) <= 50) return false;
    for (const b of BUILDINGS) {
      if (Math.abs(t.x - b.x) < b.w / 2 + 2.8 && Math.abs(t.z - b.z) < b.d / 2 + 2.8) {
        return false;
      }
    }
    return true;
  });
})();

// Street lamp positions along main boulevards
export const STREET_LAMP_POSITIONS: Array<{ x: number; z: number; rotY: number }> = (() => {
  const lamps: Array<{ x: number; z: number; rotY: number }> = [];
  for (let z = -96; z <= 96; z += 24) {
    if (Math.abs(z) < 22 || Math.abs(z - 60) < 12 || Math.abs(z + 60) < 12) continue;
    lamps.push({ x: 7.8, z, rotY: Math.PI }); // arm points West into road
    lamps.push({ x: -7.8, z, rotY: 0 });
  }
  for (let x = -96; x <= 96; x += 28) {
    if (Math.abs(x) < 14 || Math.abs(x - 60) < 12 || Math.abs(x + 60) < 12) continue;
    lamps.push({ x, z: 67.8, rotY: Math.PI / 2 });
    lamps.push({ x, z: -67.8, rotY: -Math.PI / 2 });
  }
  return lamps;
})();

export function buildStaticColliders(): {
  rects: RectCollider[];
  circles: CircleCollider[];
} {
  const rects: RectCollider[] = [];
  const circles: CircleCollider[] = [];

  for (const b of BUILDINGS) {
    rects.push({
      id: b.id,
      x: b.x,
      z: b.z,
      halfW: b.w / 2,
      halfD: b.d / 2,
      height: b.h,
      kind: 'building',
    });
  }

  for (const car of STATIC_PARKED_CARS) {
    const isEastWest = Math.abs(Math.sin(car.heading)) > 0.5;
    rects.push({
      id: car.id,
      x: car.x,
      z: car.z,
      halfW: isEastWest ? 2.25 : 0.96,
      halfD: isEastWest ? 0.96 : 2.25,
      height: 1.5,
      kind: 'parked_car',
    });
  }

  // Roundabout central island curb
  circles.push({
    id: 'roundabout_island',
    x: ROUNDABOUT_CENTER.x,
    z: ROUNDABOUT_CENTER.z,
    radius: ROUNDABOUT_INNER_R - 0.3,
    height: 1.0,
    kind: 'island',
  });

  // Tree trunks
  TREE_POSITIONS.forEach((t, idx) => {
    circles.push({
      id: `tree_${idx}`,
      x: t.x,
      z: t.z,
      radius: 0.45 * t.scale,
      height: 4.5,
      kind: 'tree',
    });
  });

  // Traffic light poles (corner safe offsets)
  for (const inter of TRAFFIC_LIGHT_INTERSECTIONS) {
    rects.push(
      { id: `${inter.id}_p1`, x: inter.x + 7.2, z: inter.z + 7.2, halfW: 0.3, halfD: 0.3, height: 5, kind: 'pole' },
      { id: `${inter.id}_p2`, x: inter.x - 7.2, z: inter.z - 7.2, halfW: 0.3, halfD: 0.3, height: 5, kind: 'pole' },
    );
  }

  return { rects, circles };
}

// AI Traffic loops (closed waypoint circuits following right-hand lanes!)
export const TRAFFIC_ROUTES: WaypointNode[][] = [
  // Loop 1: Outer Clockwise (z=60 East, x=60 North, z=-60 West, x=-60 South)
  [
    { x: -57, z: 63, speedLimit: 11.5, stopIntersectionId: 'int_center_south' },
    { x: -10, z: 63, speedLimit: 11.5, stopIntersectionId: 'int_center_south' },
    { x: 50, z: 63, speedLimit: 12.5, stopIntersectionId: 'int_east_south' },
    { x: 63, z: 57, speedLimit: 10.5 },
    { x: 63, z: 10, speedLimit: 10.5 },
    { x: 63, z: -50, speedLimit: 9.5 }, // climbs & descends hill
    { x: 57, z: -63, speedLimit: 10.0 },
    { x: 10, z: -63, speedLimit: 10.0, stopIntersectionId: 'int_center_north' },
    { x: -57, z: -63, speedLimit: 10.0 },
    { x: -63, z: -57, speedLimit: 10.0 },
    { x: -63, z: 50, speedLimit: 10.5, stopIntersectionId: 'int_west_south' },
  ],
  // Loop 2: Outer Counter-Clockwise (z=60 West, x=-60 North, z=-60 East, x=60 South)
  [
    { x: 57, z: 57, speedLimit: 12.0 },
    { x: 10, z: 57, speedLimit: 12.0, stopIntersectionId: 'int_center_south' },
    { x: -50, z: 57, speedLimit: 12.0, stopIntersectionId: 'int_west_south' },
    { x: -57, z: 50, speedLimit: 10.0 },
    { x: -57, z: -57, speedLimit: 10.0 },
    { x: -10, z: -57, speedLimit: 10.0, stopIntersectionId: 'int_center_north' },
    { x: 57, z: -57, speedLimit: 10.0 },
    { x: 57, z: -10, speedLimit: 9.0 }, // opposite hill lane
    { x: 57, z: 50, speedLimit: 11.0, stopIntersectionId: 'int_east_south' },
  ],
  // Loop 3: Inner West Loop via Roundabout
  [
    { x: -3, z: 50, speedLimit: 8.5 },
    { x: -3, z: 22, speedLimit: 7.5 },
    { x: -12, z: 8, speedLimit: 6.5 },
    { x: -14, z: -3, speedLimit: 6.5 },
    { x: -24, z: -3, speedLimit: 8.5 },
    { x: -57, z: -3, speedLimit: 8.5 },
    { x: -57, z: 50, speedLimit: 9.5, stopIntersectionId: 'int_west_south' },
    { x: -10, z: 63, speedLimit: 11.0, stopIntersectionId: 'int_center_south' },
    { x: 3, z: 50, speedLimit: 8.5 },
    { x: 3, z: 22, speedLimit: 7.5 },
    { x: 13, z: 7, speedLimit: 6.5 },
    { x: 13, z: -8, speedLimit: 6.5 },
    { x: 3, z: -22, speedLimit: 7.5 },
    { x: 3, z: -50, speedLimit: 8.5, stopIntersectionId: 'int_center_north' },
    { x: -3, z: -50, speedLimit: 8.5 },
    { x: -3, z: -22, speedLimit: 7.5 },
    { x: -13, z: -7, speedLimit: 6.5 },
    { x: -13, z: 8, speedLimit: 6.5 },
  ],
  // Loop 4: Inner South-East Cross Loop
  [
    { x: 10, z: 57, speedLimit: 10.5 },
    { x: 50, z: 57, speedLimit: 10.5, stopIntersectionId: 'int_east_south' },
    { x: 57, z: 50, speedLimit: 9.5 },
    { x: 57, z: 3, speedLimit: 9.0 },
    { x: 22, z: 3, speedLimit: 7.5 },
    { x: 13, z: -6, speedLimit: 6.5 },
    { x: 3, z: -13, speedLimit: 6.5 },
    { x: -13, z: -6, speedLimit: 6.5 },
    { x: -13, z: 7, speedLimit: 6.5 },
    { x: -3, z: 14, speedLimit: 6.5 },
    { x: -3, z: 50, speedLimit: 8.5, stopIntersectionId: 'int_center_south' },
  ],
];
