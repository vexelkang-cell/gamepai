export type EclipseMode = 'solar' | 'lunar';

export type EclipseStatus =
  | 'Gerhana Total'
  | 'Fase Sebagian'
  | 'Fase Penumbra'
  | 'Di Luar Garis Gerhana';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface EclipseAnalysis {
  mode: EclipseMode;
  phase: number;
  orbitAngleRad: number;
  moonPos: Vec3;
  status: EclipseStatus;
  /** 0..1 intensity of totality (1 at exact alignment inside totality zone) */
  totality: number;
  /** 0..1 overall eclipse depth (penumbra -> partial -> total) */
  coverage: number;
  /** Lateral distance from shadow center axis */
  lateralOffset: number;
}

export const SIM_CONSTANTS = {
  SUN_X: -26,
  R_SUN: 2.05,
  R_EARTH: 1.45,
  R_MOON: 0.62,
  R_ORBIT: 8.2,
  ORBIT_TILT_RAD: (5.14 * Math.PI) / 180,
  PHASE_MAX_ANGLE_RAD: (26 * Math.PI) / 180,
} as const;

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Computes Moon's 3D world position on its 5.14-deg tilted orbital plane.
 * Nodes sit along the Sun-Earth X axis (angle = PI for Solar, angle = 0 for Lunar).
 */
export function computeMoonPosition(mode: EclipseMode, phase: number): { pos: Vec3; orbitAngleRad: number } {
  const clampedPhase = clamp(phase, -1, 1);
  const centerAngle = mode === 'solar' ? Math.PI : 0;
  const orbitAngleRad = centerAngle + clampedPhase * SIM_CONSTANTS.PHASE_MAX_ANGLE_RAD;

  const x = SIM_CONSTANTS.R_ORBIT * Math.cos(orbitAngleRad);
  const z = SIM_CONSTANTS.R_ORBIT * Math.sin(orbitAngleRad);
  const y = SIM_CONSTANTS.R_ORBIT * Math.sin(orbitAngleRad) * Math.sin(SIM_CONSTANTS.ORBIT_TILT_RAD);

  return { pos: { x, y, z }, orbitAngleRad };
}

/**
 * Computes Earth's shadow cone radii (umbra & penumbra) at a given x > 0 behind Earth.
 */
export function computeEarthShadowRadii(xBehindEarth: number): {
  umbraRadius: number;
  penumbraRadius: number;
} {
  const dSE = Math.abs(SIM_CONSTANTS.SUN_X);
  const { R_SUN, R_EARTH } = SIM_CONSTANTS;
  const umbraLength = (dSE * R_EARTH) / (R_SUN - R_EARTH);
  const umbraRadius = Math.max(0, R_EARTH * (1 - xBehindEarth / umbraLength));
  const penumbraRadius = R_EARTH + (xBehindEarth * (R_SUN + R_EARTH)) / dSE;
  return { umbraRadius, penumbraRadius };
}

/**
 * Computes Moon's shadow cone radii (umbra & penumbra) at distance d behind Moon toward Earth.
 */
export function computeMoonShadowRadii(distBehindMoon: number, moonSunDist: number): {
  umbraRadius: number;
  penumbraRadius: number;
} {
  const { R_SUN, R_MOON } = SIM_CONSTANTS;
  const umbraLength = (moonSunDist * R_MOON) / (R_SUN - R_MOON);
  const umbraRadius = Math.max(0, R_MOON * (1 - distBehindMoon / umbraLength));
  const penumbraRadius = R_MOON + (distBehindMoon * (R_SUN + R_MOON)) / moonSunDist;
  return { umbraRadius, penumbraRadius };
}

/**
 * Classifies the eclipse state, totality factor, and coverage for a given mode and phase (-1..1).
 */
export function analyzeEclipse(mode: EclipseMode, phase: number): EclipseAnalysis {
  const clampedPhase = clamp(phase, -1, 1);
  const { pos: moonPos, orbitAngleRad } = computeMoonPosition(mode, clampedPhase);

  if (mode === 'solar') {
    const sunX = SIM_CONSTANTS.SUN_X;
    // Observer on Earth's sunlit surface facing the Sun
    const obsX = -SIM_CONSTANTS.R_EARTH;
    const distObsToSun = Math.abs(sunX - obsX);

    const omX = moonPos.x - obsX;
    const omY = moonPos.y;
    const omZ = moonPos.z;
    const distObsToMoon = Math.hypot(omX, omY, omZ);

    // Sun direction from observer is (-1, 0, 0)
    const cosSep = clamp(-omX / distObsToMoon, -1, 1);
    const sepAngle = Math.acos(cosSep);

    const alphaSun = Math.asin(SIM_CONSTANTS.R_SUN / distObsToSun);
    const alphaMoon = Math.asin(Math.min(0.99, SIM_CONSTANTS.R_MOON / distObsToMoon));

    // Also compute shadow hit on Earth's cross-section plane x = 0
    const vx = moonPos.x - sunX;
    const tEarth = (0 - sunX) / vx;
    const earthHitY = tEarth * moonPos.y;
    const earthHitZ = tEarth * moonPos.z;
    const lateralOffset = Math.hypot(earthHitY, earthHitZ);

    const moonSunDist = Math.hypot(vx, moonPos.y, moonPos.z);
    const { penumbraRadius } = computeMoonShadowRadii(Math.max(0, 0 - moonPos.x), moonSunDist);

    const totalThreshold = Math.max(0.004, alphaMoon - alphaSun);
    const partialThreshold = alphaSun + alphaMoon;
    const penumbraEarthThreshold = SIM_CONSTANTS.R_EARTH + penumbraRadius;

    let status: EclipseStatus;
    let totality = 0;
    let coverage = 0;

    if (sepAngle <= totalThreshold) {
      status = 'Gerhana Total';
      totality = 1 - (sepAngle / totalThreshold) * 0.15;
      coverage = 1;
    } else if (sepAngle < partialThreshold) {
      status = 'Fase Sebagian';
      const frac = 1 - (sepAngle - totalThreshold) / (partialThreshold - totalThreshold);
      coverage = 0.25 + 0.74 * clamp(frac, 0, 1);
      totality = 0;
    } else if (lateralOffset < penumbraEarthThreshold) {
      status = 'Fase Penumbra';
      const frac = 1 - (lateralOffset - SIM_CONSTANTS.R_EARTH * 0.4) / (penumbraEarthThreshold - SIM_CONSTANTS.R_EARTH * 0.4);
      coverage = 0.05 + 0.2 * clamp(frac, 0, 1);
      totality = 0;
    } else {
      status = 'Di Luar Garis Gerhana';
      totality = 0;
      coverage = 0;
    }

    return {
      mode,
      phase: clampedPhase,
      orbitAngleRad,
      moonPos,
      status,
      totality,
      coverage,
      lateralOffset,
    };
  } else {
    // Lunar Eclipse: Moon passes behind Earth (+X)
    const lateralOffset = Math.hypot(moonPos.y, moonPos.z);
    const { umbraRadius, penumbraRadius } = computeEarthShadowRadii(Math.max(0, moonPos.x));
    const rMoon = SIM_CONSTANTS.R_MOON;

    const totalThreshold = Math.max(0.1, umbraRadius - rMoon);
    const partialThreshold = umbraRadius + rMoon;
    const penumbraThreshold = penumbraRadius + rMoon;

    let status: EclipseStatus;
    let totality = 0;
    let coverage = 0;

    if (lateralOffset <= totalThreshold) {
      status = 'Gerhana Total';
      totality = 1 - (lateralOffset / totalThreshold) * 0.25;
      coverage = 1;
    } else if (lateralOffset < partialThreshold) {
      status = 'Fase Sebagian';
      const frac = 1 - (lateralOffset - totalThreshold) / (partialThreshold - totalThreshold);
      coverage = 0.3 + 0.69 * clamp(frac, 0, 1);
      totality = 0;
    } else if (lateralOffset < penumbraThreshold) {
      status = 'Fase Penumbra';
      const frac = 1 - (lateralOffset - partialThreshold) / (penumbraThreshold - partialThreshold);
      coverage = 0.05 + 0.24 * clamp(frac, 0, 1);
      totality = 0;
    } else {
      status = 'Di Luar Garis Gerhana';
      totality = 0;
      coverage = 0;
    }

    return {
      mode,
      phase: clampedPhase,
      orbitAngleRad,
      moonPos,
      status,
      totality,
      coverage,
      lateralOffset,
    };
  }
}
