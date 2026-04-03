import {
  TTC_TARGET_S,
  BBOX_REFERENCE_HEIGHT_FRAC,
  BBOX_REFERENCE_DISTANCE_M,
  HLO_STRIP_TOP,
  HLO_STRIP_BOTTOM,
} from "./constants";

/**
 * Estimate distance to an object from its bounding box height fraction.
 * Uses inverse proportion: distance ∝ 1 / bbox_height_fraction
 */
export function estimateDistance(bboxHeightFrac: number): number {
  if (bboxHeightFrac <= 0) return Infinity;
  return (BBOX_REFERENCE_HEIGHT_FRAC * BBOX_REFERENCE_DISTANCE_M) / bboxHeightFrac;
}

/**
 * Velocity-adaptive detection range: extend distance to maintain TTC_TARGET_S
 * at current walking speed.
 */
export function detectionRange(speedMs: number): number {
  const minRange = 1.5; // always detect within 1.5m regardless of speed
  return Math.max(minRange, speedMs * TTC_TARGET_S);
}

/**
 * Check if a bounding box falls within the HLO height strip.
 * box: [x, y, width, height] normalized 0–1
 */
export function isInHloStrip(box: [number, number, number, number]): boolean {
  const [, y, , h] = box;
  const centerY = y + h / 2;
  return centerY >= HLO_STRIP_TOP && centerY <= HLO_STRIP_BOTTOM;
}

/**
 * Logarithmic haptic intensity with dead zone.
 *
 * Transfer function:
 *   - distance >= deadZoneM  → 0 (silent)
 *   - distance <= imminentM  → 1 (max)
 *   - between: log scale mapped to [0, 1]
 *
 * sensitivity: multiplier from UI slider (0.5–2.0), scales the effective distance
 * so the user can shift the response curve without changing the math.
 */
export function hapticIntensity(
  distanceM: number,
  halfMaxM: number,   // kept for API compat, unused in log scale
  n: number,          // kept for API compat, unused in log scale
  deadZoneM = 3.0,
  imminentM = 0.5,
  sensitivity = 1.0,
): number {
  // Apply sensitivity by scaling the effective distance
  const d = distanceM / sensitivity;
  if (d >= deadZoneM) return 0;
  if (d <= imminentM) return 1;
  // Log scale: maps [deadZoneM → imminentM] to [0 → 1]
  // intensity = log(deadZoneM/d) / log(deadZoneM/imminentM)
  return Math.log(deadZoneM / d) / Math.log(deadZoneM / imminentM);
}
