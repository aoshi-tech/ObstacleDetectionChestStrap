// Head-Level Obstacle detection band (meters, approximate)
// 5'0" = 1.524m, 6'5" = 1.956m — mapped to normalized Y range in frame
export const HLO_HEIGHT_MIN_M = 1.524;
export const HLO_HEIGHT_MAX_M = 1.956;

// Fraction of frame height that represents the HLO band (chest-mounted ~1m high)
// Objects at head height appear in roughly the top 30–55% of a chest-cam frame
export const HLO_STRIP_TOP = 0.25;
export const HLO_STRIP_BOTTOM = 0.65;

// Time-to-collision target window (seconds)
export const TTC_TARGET_S = 2.0;

// Bounding-box reference: a person at 1m fills ~60% of frame height on a typical lens
export const BBOX_REFERENCE_HEIGHT_FRAC = 0.6;
export const BBOX_REFERENCE_DISTANCE_M = 1.0;

// Complementary filter alpha (0 = trust gyro only, 1 = trust accel only)
export const COMP_FILTER_ALPHA = 0.02;

// Haptic transfer function parameters
// Dead zone: no vibration beyond this distance (meters)
export const HAPTIC_DEAD_ZONE_M = 3.0;
// Distance at which vibration reaches 100% (truly imminent, meters)
export const HAPTIC_IMMINENT_M = 0.5;
// Hill equation n coefficient (kept for curve shape, but log scale overrides intensity)
export const HAPTIC_HILL_N = 3;
// Distance at which vibration is 50% max intensity (meters) — used as midpoint reference
export const HAPTIC_HALF_MAX_DIST_M = 2.0;
// Max vibration duration per pulse (ms)
export const HAPTIC_MAX_DURATION_MS = 200;
// Default sensitivity multiplier (1.0 = nominal, user-adjustable via slider)
export const HAPTIC_SENSITIVITY_DEFAULT = 1.0;

// COCO-SSD classes that can be head-level obstacles (standard threshold: 0.5)
export const HLO_CLASSES = new Set([
  "person", "car", "truck", "bus", "motorcycle", "bicycle",
  "traffic light", "stop sign", "bench", "chair", "dining table",
  "tv", "laptop", "refrigerator", "door",
]);

// Classes with lowered confidence threshold (small/easy-to-miss objects)
export const HLO_CLASSES_LOW_THRESHOLD = new Set([
  "bottle", "cup", "cell phone",
]);
export const HLO_LOW_THRESHOLD = 0.4;
export const HLO_DEFAULT_THRESHOLD = 0.5;

// Generic obstacle fallback: any bbox in the HLO strip occupying > this fraction of strip area
export const GENERIC_OBSTACLE_MIN_AREA_FRAC = 0.05;
