"use client";

import { useRef, useState, useEffect, useCallback } from "react";
import { useMotion } from "@/lib/useMotion";
import { useDetector } from "@/lib/useDetector";
import { useHaptics } from "@/lib/useHaptics";
import FrustumOverlay from "@/components/FrustumOverlay";
import StatusPanel from "@/components/StatusPanel";
import AccelGraph from "@/components/AccelGraph";

export default function SentinelV() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [running, setRunning] = useState(false);
  const [frameSize, setFrameSize] = useState({ w: 0, h: 0 });
  const [camError, setCamError] = useState("");
  const [hapticSensitivity, setHapticSensitivity] = useState(1.0);

  const motion = useMotion();
  const { detections, modelReady } = useDetector(videoRef, frameSize.w, frameSize.h);

  const closestDist = detections.length
    ? Math.min(...detections.map((d) => d.distanceM))
    : null;

  useHaptics(running ? closestDist : null, hapticSensitivity);

  const startCamera = useCallback(async () => {
    setCamError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 640 }, height: { ideal: 480 } },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setRunning(true);
      }
    } catch (e) {
      setCamError(`Camera error: ${e instanceof Error ? e.message : String(e)}`);
    }
  }, []);

  // Track frame size for overlay alignment
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    function onResize() {
      if (!video) return;
      setFrameSize({ w: video.offsetWidth, h: video.offsetHeight });
    }
    video.addEventListener("loadedmetadata", onResize);
    window.addEventListener("resize", onResize);
    return () => {
      video.removeEventListener("loadedmetadata", onResize);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <main className="min-h-screen bg-black flex flex-col items-center p-4 gap-4">
      {/* Header */}
      <div className="w-full max-w-2xl flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-green-400 font-mono tracking-widest">SENTINEL-V</h1>
          <p className="text-zinc-500 text-xs font-mono">Head-Level Obstacle Detection — Engineer View</p>
        </div>
        {!running && (
          <button
            onClick={startCamera}
            className="px-4 py-2 bg-green-700 hover:bg-green-600 text-black font-bold rounded font-mono text-sm transition-colors"
          >
            START CAMERA
          </button>
        )}
        {running && (
          <span className="text-xs font-mono text-green-400 animate-pulse">● ACTIVE</span>
        )}
      </div>

      {camError && (
        <div className="w-full max-w-2xl bg-red-950 border border-red-700 rounded p-3 text-red-300 text-sm font-mono">
          {camError}
        </div>
      )}

      {/* Camera + overlay */}
      <div ref={containerRef} className="relative w-full max-w-2xl bg-zinc-950 rounded overflow-hidden border border-zinc-800">
        <video
          ref={videoRef}
          className="w-full block"
          muted
          playsInline
        />
        {running && (
          <FrustumOverlay
            detections={detections}
            speedMs={motion.speedMs}
            frameW={frameSize.w}
            frameH={frameSize.h}
          />
        )}
        {!running && (
          <div className="absolute inset-0 flex items-center justify-center text-zinc-600 font-mono text-sm">
            CAMERA OFFLINE
          </div>
        )}
      </div>

      {/* Bottom HUD row */}
      <div className="w-full max-w-2xl flex gap-4 flex-wrap">
        <StatusPanel
          modelReady={modelReady}
          detections={detections}
          speedMs={motion.speedMs}
          tiltRad={motion.tiltRad}
          compensatedVertical={motion.compensatedVertical}
        />
        <div className="flex flex-col gap-2">
          <AccelGraph history={motion.accelHistory} />
          {/* Haptic sensitivity slider */}
          <div className="bg-zinc-950 border border-zinc-800 rounded p-2 font-mono text-xs">
            <p className="text-green-400 mb-1">HAPTIC SENSITIVITY</p>
            <input
              type="range" min={0.5} max={2.0} step={0.1}
              value={hapticSensitivity}
              onChange={(e) => setHapticSensitivity(parseFloat(e.target.value))}
              className="w-full accent-green-400"
            />
            <div className="flex justify-between text-zinc-600 mt-1">
              <span>0.5× (less)</span>
              <span className="text-green-400">{hapticSensitivity.toFixed(1)}×</span>
              <span>2.0× (more)</span>
            </div>
          </div>
          {/* Prototype disclaimer */}
          <div className="bg-zinc-950 border border-zinc-800 rounded p-2 text-zinc-600 text-xs font-mono max-w-[220px]">
            <p className="text-yellow-600 font-bold mb-1">⚠ PROTOTYPE</p>
            <p>Distance via bbox scaling. Speed via accel integration. No depth sensor.</p>
          </div>
        </div>
      </div>
    </main>
  );
}
