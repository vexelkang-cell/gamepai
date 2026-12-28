export interface JoystickVector {
  /** Normalized horizontal input (-1 left .. +1 right) */
  x: number;
  /** Normalized vertical input (-1 down/back .. +1 up/forward) */
  y: number;
  /** Screen-space clamped knob offset X in pixels */
  knobX: number;
  /** Screen-space clamped knob offset Y in pixels */
  knobY: number;
  /** Clamped magnitude 0..1 */
  magnitude: number;
}

/**
 * Computes radial joystick offset and smooth deadzone-adjusted directional output.
 * Preserves exact 360° angle without axial clipping or sudden threshold jumps.
 */
export function computeJoystickVector(
  dx: number,
  dy: number,
  maxRadius = 48,
  deadZone = 0.08
): JoystickVector {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || maxRadius <= 0) {
    return { x: 0, y: 0, knobX: 0, knobY: 0, magnitude: 0 };
  }

  const dist = Math.hypot(dx, dy);
  if (dist < 0.001) {
    return { x: 0, y: 0, knobX: 0, knobY: 0, magnitude: 0 };
  }

  const clampedDist = Math.min(dist, maxRadius);
  const ux = dx / dist;
  const uy = dy / dist;

  const knobX = ux * clampedDist;
  const knobY = uy * clampedDist;

  const rawMag = clampedDist / maxRadius;
  if (rawMag <= deadZone) {
    return { x: 0, y: 0, knobX, knobY, magnitude: 0 };
  }

  const remappedMag = Math.min(1, (rawMag - deadZone) / (1 - deadZone));
  return {
    x: ux * remappedMag,
    // Screen Y grows downward, game forward (+moveY) is upward
    y: -uy * remappedMag,
    knobX,
    knobY,
    magnitude: remappedMag,
  };
}

/**
 * Keeps the visual floating joystick ring inside the touch zone bounds
 * so it never clips off screen edges when touched near a corner.
 */
export function clampJoystickAnchor(
  localX: number,
  localY: number,
  zoneWidth: number,
  zoneHeight: number,
  ringRadius = 56
): { x: number; y: number } {
  const minX = Math.min(ringRadius, zoneWidth * 0.5);
  const maxX = Math.max(minX, zoneWidth - ringRadius);
  const minY = Math.min(ringRadius, zoneHeight * 0.5);
  const maxY = Math.max(minY, zoneHeight - ringRadius);
  return {
    x: Math.max(minX, Math.min(maxX, localX)),
    y: Math.max(minY, Math.min(maxY, localY)),
  };
}

/**
 * Applies sensitivity radially while keeping total magnitude <= 1
 * so diagonal joystick steering preserves its true direction.
 */
export function applyRadialSensitivity(
  mx: number,
  my: number,
  sensitivity: number
): { x: number; y: number } {
  if (!Number.isFinite(mx) || !Number.isFinite(my)) {
    return { x: 0, y: 0 };
  }
  const sens = Number.isFinite(sensitivity) ? Math.max(0.4, Math.min(2.0, sensitivity)) : 1;
  let x = mx * sens;
  let y = my * sens;
  const mag = Math.hypot(x, y);
  if (mag > 1) {
    x /= mag;
    y /= mag;
  }
  return { x, y };
}
