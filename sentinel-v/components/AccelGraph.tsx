"use client";

type Props = {
  history: number[]; // array of compensated vertical accel samples
};

const W = 200;
const H = 60;
const MID = H / 2;
const SCALE = 5; // pixels per m/s²

export default function AccelGraph({ history }: Props) {
  const points = history.map((v, i) => {
    const x = (i / (history.length - 1)) * W;
    const y = MID - v * SCALE;
    return `${x},${Math.max(0, Math.min(H, y))}`;
  });

  return (
    <div className="bg-black border border-green-500 rounded p-1">
      <p className="text-green-400 text-xs mb-1 font-mono">VERT ACCEL (compensated)</p>
      <svg width={W} height={H} className="block">
        {/* Zero line */}
        <line x1={0} y1={MID} x2={W} y2={MID} stroke="#1a3a1a" strokeWidth={1} />
        {/* Signal */}
        <polyline
          points={points.join(" ")}
          fill="none"
          stroke="#22c55e"
          strokeWidth={1.5}
        />
      </svg>
    </div>
  );
}
