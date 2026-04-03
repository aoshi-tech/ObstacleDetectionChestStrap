"use client";
import { useEffect, useRef, useState } from "react";
import { COMP_FILTER_ALPHA } from "./constants";

export type MotionState = {
  speedMs: number;          // estimated walking speed m/s (from accel integration)
  tiltRad: number;          // device pitch in radians
  compensatedVertical: number; // gait-subtracted vertical accel (m/s²)
  rawVertical: number;
  accelHistory: number[];   // last N compensated vertical samples for graph
};

const HISTORY_LEN = 60;

export function useMotion(): MotionState {
  const [state, setState] = useState<MotionState>({
    speedMs: 0,
    tiltRad: 0,
    compensatedVertical: 0,
    rawVertical: 0,
    accelHistory: Array(HISTORY_LEN).fill(0),
  });

  // Complementary filter state
  const filteredTilt = useRef(0);
  // Speed estimation via accel integration with decay
  const velocityRef = useRef(0);
  const lastTimeRef = useRef<number | null>(null);
  const historyRef = useRef<number[]>(Array(HISTORY_LEN).fill(0));

  useEffect(() => {
    function onMotion(e: DeviceMotionEvent) {
      const accel = e.accelerationIncludingGravity;
      if (!accel) return;

      const now = performance.now();
      const dt = lastTimeRef.current ? (now - lastTimeRef.current) / 1000 : 0.016;
      lastTimeRef.current = now;

      const ay = accel.y ?? 0; // vertical axis
      const az = accel.z ?? 0; // forward axis

      // Complementary filter: blend gyro (orientation) with accel
      // We approximate tilt from accel.z vs accel.y ratio
      const accelTilt = Math.atan2(az, Math.abs(ay));
      filteredTilt.current =
        (1 - COMP_FILTER_ALPHA) * filteredTilt.current + COMP_FILTER_ALPHA * accelTilt;

      // Gait compensation: subtract low-freq filtered tilt component
      // The "bobbing" is the high-freq residual after the filter
      const gravityComponent = 9.81 * Math.sin(filteredTilt.current);
      const compensated = ay - gravityComponent;

      // Speed estimation: integrate forward accel (az), decay to prevent drift
      const forwardAccel = az;
      velocityRef.current = velocityRef.current * 0.98 + forwardAccel * dt;
      const speed = Math.min(Math.abs(velocityRef.current), 3.0); // cap at 3 m/s

      // Update history ring buffer
      historyRef.current = [...historyRef.current.slice(1), compensated];

      setState({
        speedMs: speed,
        tiltRad: filteredTilt.current,
        compensatedVertical: compensated,
        rawVertical: ay,
        accelHistory: [...historyRef.current],
      });
    }

    window.addEventListener("devicemotion", onMotion);
    return () => window.removeEventListener("devicemotion", onMotion);
  }, []);

  return state;
}
