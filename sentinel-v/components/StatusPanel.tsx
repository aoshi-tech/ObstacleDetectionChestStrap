"use client";
import { Detection } from "@/lib/useDetector";
import { hapticIntensity } from "@/lib/frustum";
import { HAPTIC_HALF_MAX_DIST_M, HAPTIC_HILL_N } from "@/lib/constants";

type Props = {
  modelReady: boolean;
  detections: Detection[];
  speedMs: number;
  tiltRad: number;
  compensatedVertical: number;
};

export default function StatusPanel({ modelReady, detections, speedMs, tiltRad, compensatedVertical }: Props) {
  const closest = detections.length
    ? Math.min(...detections.map((d) => d.distanceM))
    : null;

  const intensity = closest !== null
    ? hapticIntensity(closest, HAPTIC_HALF_MAX_DIST_M, HAPTIC_HILL_N)
    : 0;

  return (
    <div className="bg-black border border-green-700 rounded p-3 font-mono text-xs space-y-1 min-w-[200px]">
      <p className="text-green-400 font-bold text-sm mb-2">SENTINEL-V HUD</p>

      <Row label="MODEL" value={modelReady ? "READY" : "LOADING..."} color={modelReady ? "text-green-400" : "text-yellow-400"} />
      <Row label="SPEED" value={`${speedMs.toFixed(2)} m/s`} />
      <Row label="TILT" value={`${(tiltRad * 57.3).toFixed(1)}°`} />
      <Row label="VERT ACCEL" value={`${compensatedVertical.toFixed(2)} m/s²`} />
      <Row label="HLOs" value={`${detections.length} detected`} color={detections.length > 0 ? "text-red-400" : "text-green-400"} />
      {closest !== null && (
        <>
          <Row label="CLOSEST" value={`${closest.toFixed(2)}m`} color="text-orange-400" />
          <Row label="HAPTIC" value={`${(intensity * 100).toFixed(0)}%`} color="text-yellow-400" />
          {/* Intensity bar */}
          <div className="w-full bg-zinc-800 rounded h-2 mt-1">
            <div
              className="h-2 rounded transition-all"
              style={{
                width: `${intensity * 100}%`,
                backgroundColor: `hsl(${(1 - intensity) * 120}, 100%, 50%)`,
              }}
            />
          </div>
        </>
      )}
    </div>
  );
}

function Row({ label, value, color = "text-zinc-300" }: { label: string; value: string; color?: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-zinc-500">{label}</span>
      <span className={color}>{value}</span>
    </div>
  );
}
