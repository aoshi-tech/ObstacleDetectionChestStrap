"use client";
import { useEffect, useRef } from "react";
import { hapticIntensity } from "./frustum";
import {
  HAPTIC_HILL_N,
  HAPTIC_HALF_MAX_DIST_M,
  HAPTIC_MAX_DURATION_MS,
  HAPTIC_DEAD_ZONE_M,
  HAPTIC_IMMINENT_M,
} from "./constants";

/**
 * Drives the Vibration API based on closest detection distance.
 * Dead zone: no haptics beyond 3m.
 * Log scale: only reaches 100% at 0.5m (truly imminent).
 * sensitivity: user-controlled multiplier from UI slider.
 */
export function useHaptics(closestDistanceM: number | null, sensitivity = 1.0) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!("vibrate" in navigator)) return;
    if (closestDistanceM === null) {
      navigator.vibrate(0);
      return;
    }

    const intensity = hapticIntensity(
      closestDistanceM,
      HAPTIC_HALF_MAX_DIST_M,
      HAPTIC_HILL_N,
      HAPTIC_DEAD_ZONE_M,
      HAPTIC_IMMINENT_M,
      sensitivity,
    );

    if (intensity === 0) {
      navigator.vibrate(0);
      return;
    }

    const duration = Math.round(intensity * HAPTIC_MAX_DURATION_MS);
    const gap = Math.round((1 - intensity) * 400); // wider gap at low intensity

    function pulse() {
      navigator.vibrate(duration);
      timerRef.current = setTimeout(pulse, duration + gap + 50);
    }

    pulse();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      navigator.vibrate(0);
    };
  }, [closestDistanceM, sensitivity]);
}
