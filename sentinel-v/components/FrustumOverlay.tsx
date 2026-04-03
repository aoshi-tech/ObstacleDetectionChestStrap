"use client";
import { Detection } from "@/lib/useDetector";
import { detectionRange } from "@/lib/frustum";
import { HLO_STRIP_TOP, HLO_STRIP_BOTTOM } from "@/lib/constants";

type Props = {
  detections: Detection[];
  speedMs: number;
  frameW: number;
  frameH: number;
};

export default function FrustumOverlay({ detections, speedMs, frameW, frameH }: Props) {
  if (frameW === 0 || frameH === 0) return null;

  const range = detectionRange(speedMs);
  // Frustum: trapezoid narrowing toward top (perspective approximation)
  const topW = frameW * 0.3;
  const botW = frameW * 0.85;
  const topY = HLO_STRIP_TOP * frameH;
  const botY = HLO_STRIP_BOTTOM * frameH;
  const cx = frameW / 2;

  const frustumPoints = [
    `${cx - topW / 2},${topY}`,
    `${cx + topW / 2},${topY}`,
    `${cx + botW / 2},${botY}`,
    `${cx - botW / 2},${botY}`,
  ].join(" ");

  return (
    <svg
      className="absolute inset-0 pointer-events-none"
      width={frameW}
      height={frameH}
      viewBox={`0 0 ${frameW} ${frameH}`}
    >
      {/* HLO strip band */}
      <rect
        x={0} y={topY}
        width={frameW} height={botY - topY}
        fill="rgba(34,197,94,0.04)"
        stroke="#22c55e"
        strokeWidth={1}
        strokeDasharray="6 4"
      />

      {/* 3D frustum trapezoid */}
      <polygon
        points={frustumPoints}
        fill="rgba(251,191,36,0.05)"
        stroke="#fbbf24"
        strokeWidth={1.5}
        strokeDasharray="8 4"
      />

      {/* Detection range label */}
      <text x={cx} y={botY + 14} textAnchor="middle" fill="#fbbf24" fontSize={11} fontFamily="monospace">
        RANGE {range.toFixed(1)}m @ {speedMs.toFixed(1)}m/s
      </text>

      {/* Detected HLOs */}
      {detections.map((d, i) => {
        const [nx, ny, nw, nh] = d.box;
        const x = nx * frameW;
        const y = ny * frameH;
        const w = nw * frameW;
        const h = nh * frameH;
        const isClose = d.distanceM < 2;
        const color = isClose ? "#ef4444" : "#f97316";

        return (
          <g key={i}>
            <rect
              x={x} y={y} width={w} height={h}
              fill="transparent"
              stroke={color}
              strokeWidth={2}
            />
            <rect x={x} y={y - 18} width={w} height={16} fill="rgba(0,0,0,0.7)" />
            <text x={x + 4} y={y - 5} fill={color} fontSize={11} fontFamily="monospace">
              {d.label} {d.distanceM.toFixed(1)}m {(d.score * 100).toFixed(0)}%
            </text>
          </g>
        );
      })}
    </svg>
  );
}
