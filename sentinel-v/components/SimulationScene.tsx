"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import { TTC_TARGET_S, HLO_HEIGHT_MIN_M, HLO_HEIGHT_MAX_M } from "@/lib/constants";

// ─── Scene constants ──────────────────────────────────────────────────────────
const HALLWAY_LENGTH = 50;
const HALLWAY_WIDTH = 4;
const SUBJECT_SPEED = 2.5;       // m/s default walking speed
const GAIT_FREQ = 1.8;           // Hz — typical walking cadence
const GAIT_AMP = 0.06;           // meters of vertical bob
const COMP_ALPHA = 0.05;         // complementary filter alpha

// ─── Obstacle definitions ─────────────────────────────────────────────────────
type ObstacleDef = { z: number; y: number; w: number; h: number; d: number; isHlo: boolean; label: string };

const OBSTACLE_DEFS: ObstacleDef[] = [
  { z: -8,  y: 1.7,  w: 0.5, h: 0.4, d: 0.5, isHlo: true,  label: "HLO-A (1.7m)" },
  { z: -15, y: 1.85, w: 0.6, h: 0.3, d: 0.6, isHlo: true,  label: "HLO-B (1.85m)" },
  { z: -22, y: 1.6,  w: 0.4, h: 0.5, d: 0.4, isHlo: true,  label: "HLO-C (1.6m)" },
  { z: -30, y: 1.9,  w: 0.7, h: 0.2, d: 0.5, isHlo: true,  label: "HLO-D (1.9m)" },
  { z: -12, y: 0.2,  w: 0.4, h: 0.4, d: 0.4, isHlo: false, label: "DIST-1 (ground)" },
  { z: -20, y: 0.15, w: 0.6, h: 0.3, d: 0.6, isHlo: false, label: "DIST-2 (ground)" },
  { z: -35, y: 0.25, w: 0.5, h: 0.5, d: 0.5, isHlo: false, label: "DIST-3 (ground)" },
];

// ─── Analytics log entry ──────────────────────────────────────────────────────
type LogEntry = { t: number; label: string; type: "HIT" | "FALSE_POSITIVE"; distM: number };

export default function SimulationScene() {
  const mountRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({
    velocity: SUBJECT_SPEED,
    gaitEnabled: false,
    compensationEnabled: false,
    running: true,
    filteredY: 0,
    time: 0,
  });

  const [ui, setUi] = useState({
    velocity: SUBJECT_SPEED,
    frustumLen: SUBJECT_SPEED * TTC_TARGET_S,
    ttc: TTC_TARGET_S,
    gait: false,
    compensation: false,
    alerting: false,
    detectedLabels: [] as string[],
  });

  const logRef = useRef<LogEntry[]>([]);

  const exportLog = useCallback(() => {
    const hits = logRef.current.filter((e) => e.type === "HIT");
    const fps  = logRef.current.filter((e) => e.type === "FALSE_POSITIVE");
    console.group("=== SENTINEL-V SIMULATION EXPORT ===");
    console.log(`Successful Detections (HLOs): ${hits.length}`);
    console.table(hits);
    console.log(`False Positives (Distractors): ${fps.length}`);
    console.table(fps);
    console.log("Raw log:", JSON.stringify(logRef.current, null, 2));
    console.groupEnd();
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    // ── Renderer ──────────────────────────────────────────────────────────────
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);

    // ── Scene ─────────────────────────────────────────────────────────────────
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0a0a);
    scene.fog = new THREE.Fog(0x0a0a0a, 20, 55);

    // ── Camera ────────────────────────────────────────────────────────────────
    const camera = new THREE.PerspectiveCamera(70, mount.clientWidth / mount.clientHeight, 0.1, 100);

    // ── Lights ────────────────────────────────────────────────────────────────
    scene.add(new THREE.AmbientLight(0x223322, 1.5));
    const dirLight = new THREE.DirectionalLight(0x88ff88, 1);
    dirLight.position.set(2, 8, 2);
    scene.add(dirLight);

    // ── Hallway ───────────────────────────────────────────────────────────────
    const floorGeo = new THREE.PlaneGeometry(HALLWAY_WIDTH, HALLWAY_LENGTH);
    const floorMat = new THREE.MeshLambertMaterial({ color: 0x111811 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -HALLWAY_LENGTH / 2);
    scene.add(floor);

    // Grid lines on floor
    const grid = new THREE.GridHelper(HALLWAY_LENGTH, HALLWAY_LENGTH, 0x1a3a1a, 0x1a3a1a);
    grid.position.set(0, 0.001, -HALLWAY_LENGTH / 2);
    scene.add(grid);

    // Walls
    const wallMat = new THREE.MeshLambertMaterial({ color: 0x0d1a0d, side: THREE.BackSide });
    const wallGeo = new THREE.BoxGeometry(HALLWAY_WIDTH, 3, HALLWAY_LENGTH);
    const walls = new THREE.Mesh(wallGeo, wallMat);
    walls.position.set(0, 1.5, -HALLWAY_LENGTH / 2);
    scene.add(walls);

    // ── Subject (user box) ────────────────────────────────────────────────────
    const subjectGeo = new THREE.BoxGeometry(0.4, 1.8, 0.3);
    const subjectMat = new THREE.MeshLambertMaterial({ color: 0x00ff88, wireframe: true });
    const subject = new THREE.Mesh(subjectGeo, subjectMat);
    subject.position.set(0, 0.9, 0);
    scene.add(subject);

    // ── Dynamic Frustum ───────────────────────────────────────────────────────
    // Represented as a wireframe cone/pyramid pointing forward (-Z)
    const frustumGroup = new THREE.Group();
    subject.add(frustumGroup);
    frustumGroup.position.set(0, 0, -0.15); // attach to front of subject

    let frustumMesh: THREE.LineSegments | null = null;

    function rebuildFrustum(len: number) {
      if (frustumMesh) {
        frustumGroup.remove(frustumMesh as THREE.Object3D);
        frustumMesh.geometry.dispose();
      }
      // Truncated pyramid: near face 0.4×0.4, far face scales with distance
      const nearW = 0.5, nearH = 0.5;
      const farW = nearW + len * 0.3;
      const farH = nearH + len * 0.2;

      // Build custom BufferGeometry for frustum wireframe
      const verts = new Float32Array([
        // near face (z=0)
        -nearW/2,  nearH/2, 0,
         nearW/2,  nearH/2, 0,
         nearW/2, -nearH/2, 0,
        -nearW/2, -nearH/2, 0,
        // far face (z=-len)
        -farW/2,  farH/2, -len,
         farW/2,  farH/2, -len,
         farW/2, -farH/2, -len,
        -farW/2, -farH/2, -len,
      ]);
      const indices = [
        0,1, 1,2, 2,3, 3,0,   // near
        4,5, 5,6, 6,7, 7,4,   // far
        0,4, 1,5, 2,6, 3,7,   // edges
      ];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(verts, 3));
      geo.setIndex(indices);
      const mat = new THREE.LineBasicMaterial({ color: 0xfbbf24 });
      frustumMesh = new THREE.LineSegments(geo, mat);
      frustumGroup.add(frustumMesh as THREE.Object3D);
    }

    let frustumLen = SUBJECT_SPEED * TTC_TARGET_S;
    let lastFrustumLen = frustumLen;
    rebuildFrustum(frustumLen);

    // ── Obstacles ─────────────────────────────────────────────────────────────
    type ObstacleObj = {
      mesh: THREE.Mesh;
      def: ObstacleDef;
      mat: THREE.MeshLambertMaterial;
      triggered: boolean;
    };

    const obstacles: ObstacleObj[] = OBSTACLE_DEFS.map((def) => {
      const geo = new THREE.BoxGeometry(def.w, def.h, def.d);
      const color = def.isHlo ? 0x2255ff : 0x888800;
      const mat = new THREE.MeshLambertMaterial({ color });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, def.y, def.z);
      scene.add(mesh);

      // Label sprite
      const canvas = document.createElement("canvas");
      canvas.width = 256; canvas.height = 32;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = def.isHlo ? "#4488ff" : "#aaaa00";
      ctx.font = "14px monospace";
      ctx.fillText(def.label, 4, 22);
      const tex = new THREE.CanvasTexture(canvas);
      const spriteMat = new THREE.SpriteMaterial({ map: tex });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.scale.set(2, 0.25, 1);
      sprite.position.set(0, def.h / 2 + 0.3, 0);
      mesh.add(sprite);

      return { mesh, def, mat, triggered: false };
    });

    // ── HLO height band indicator ─────────────────────────────────────────────
    const bandGeo = new THREE.PlaneGeometry(HALLWAY_WIDTH - 0.1, HLO_HEIGHT_MAX_M - HLO_HEIGHT_MIN_M);
    const bandMat = new THREE.MeshBasicMaterial({
      color: 0x00ff44, transparent: true, opacity: 0.04, side: THREE.DoubleSide,
    });
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.position.set(0, (HLO_HEIGHT_MIN_M + HLO_HEIGHT_MAX_M) / 2, -HALLWAY_LENGTH / 2);
    band.rotation.y = 0;
    scene.add(band);

    // ── Animation loop ────────────────────────────────────────────────────────
    let subjectZ = 0;
    let lastTime = performance.now();
    const detectedSet = new Set<string>();

    function animate() {
      if (!stateRef.current.running) return;
      requestAnimationFrame(animate);

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      stateRef.current.time += dt;
      const t = stateRef.current.time;

      const vel = stateRef.current.velocity;
      frustumLen = vel * TTC_TARGET_S;

      // Move subject forward
      subjectZ -= vel * dt;
      if (subjectZ < -HALLWAY_LENGTH + 2) subjectZ = 0; // loop
      subject.position.z = subjectZ;

      // Rebuild frustum only when length changes meaningfully
      if (Math.abs(frustumLen - lastFrustumLen) > 0.1) {
        rebuildFrustum(frustumLen);
        lastFrustumLen = frustumLen;
      }

      // Gait simulation
      let rawGaitY = 0;
      if (stateRef.current.gaitEnabled) {
        rawGaitY = Math.sin(2 * Math.PI * GAIT_FREQ * t) * GAIT_AMP;
      }

      // Ego-motion compensation (complementary filter)
      let cameraY = subject.position.y + 1.6; // eye height
      if (stateRef.current.gaitEnabled) {
        if (stateRef.current.compensationEnabled) {
          stateRef.current.filteredY =
            (1 - COMP_ALPHA) * stateRef.current.filteredY + COMP_ALPHA * rawGaitY;
          cameraY += rawGaitY - stateRef.current.filteredY;
        } else {
          cameraY += rawGaitY;
        }
      }

      // Position camera behind/above subject
      camera.position.set(
        subject.position.x,
        cameraY,
        subject.position.z + 2.5
      );
      camera.lookAt(subject.position.x, cameraY - 0.1, subject.position.z - 5);

      // ── Frustum collision check ───────────────────────────────────────────
      const subPos = subject.position;
      const alerting: string[] = [];

      obstacles.forEach((obs) => {
        const oz = obs.mesh.position.z;
        const oy = obs.mesh.position.y;
        const relZ = subPos.z - oz; // positive = obstacle is ahead

        const inFrustumZ = relZ > 0 && relZ < frustumLen;
        const inHeightBand = oy >= HLO_HEIGHT_MIN_M && oy <= HLO_HEIGHT_MAX_M;
        const inFrustum = inFrustumZ && inHeightBand;

        if (inFrustum) {
          obs.mat.color.set(0xff2222);
          alerting.push(obs.def.label);

          if (!detectedSet.has(obs.def.label)) {
            detectedSet.add(obs.def.label);
            const entry: LogEntry = {
              t: parseFloat(t.toFixed(2)),
              label: obs.def.label,
              type: obs.def.isHlo ? "HIT" : "FALSE_POSITIVE",
              distM: parseFloat(relZ.toFixed(2)),
            };
            logRef.current.push(entry);
          }
        } else {
          // Reset color
          obs.mat.color.set(obs.def.isHlo ? 0x2255ff : 0x888800);
          detectedSet.delete(obs.def.label);
        }
      });

      // Update UI state (throttled to ~10fps to avoid React overhead)
      if (Math.round(t * 10) % 3 === 0) {
        const ttc = vel > 0 ? frustumLen / vel : Infinity;
        setUi((prev) => ({
          ...prev,
          velocity: parseFloat(vel.toFixed(2)),
          frustumLen: parseFloat(frustumLen.toFixed(2)),
          ttc: parseFloat(ttc.toFixed(2)),
          alerting: alerting.length > 0,
          detectedLabels: alerting,
        }));
      }

      renderer.render(scene, camera);
    }

    animate();

    // ── Resize handler ────────────────────────────────────────────────────────
    function onResize() {
      if (!mount) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    }
    window.addEventListener("resize", onResize);

    // ── Expose controls to React state setters ────────────────────────────────
    (window as Window & { _sentinelControls?: unknown })._sentinelControls = stateRef.current;

    return () => {
      stateRef.current.running = false;
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
    };
  }, []);

  // ── Control handlers ───────────────────────────────────────────────────────
  function setVelocity(v: number) {
    stateRef.current.velocity = v;
    setUi((prev) => ({ ...prev, velocity: v }));
  }

  function toggleGait() {
    stateRef.current.gaitEnabled = !stateRef.current.gaitEnabled;
    setUi((prev) => ({ ...prev, gait: !prev.gait }));
  }

  function toggleCompensation() {
    stateRef.current.compensationEnabled = !stateRef.current.compensationEnabled;
    setUi((prev) => ({ ...prev, compensation: !prev.compensation }));
  }

  return (
    <div className="bg-black min-h-screen flex flex-col font-mono">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-green-900">
        <div>
          <span className="text-green-400 font-bold text-lg tracking-widest">SENTINEL-V</span>
          <span className="text-zinc-600 text-xs ml-3">/ SIMULATION LAB</span>
        </div>
        <a href="/" className="text-zinc-600 hover:text-green-400 text-xs transition-colors">← BACK</a>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* 3D viewport */}
        <div ref={mountRef} className="flex-1 relative">
          {ui.alerting && (
            <div className="absolute inset-0 pointer-events-none border-4 border-red-500 animate-pulse rounded" />
          )}
        </div>

        {/* Control panel */}
        <div className="w-64 bg-zinc-950 border-l border-green-900 p-4 flex flex-col gap-4 overflow-y-auto">
          {/* Dashboard */}
          <div className="border border-green-800 rounded p-3 space-y-2">
            <p className="text-green-400 text-xs font-bold mb-2">LIVE TELEMETRY</p>
            <Stat label="VELOCITY" value={`${ui.velocity.toFixed(2)} m/s`} />
            <Stat label="FRUSTUM LEN" value={`${ui.frustumLen.toFixed(2)} m`} />
            <Stat label="TTC" value={`${ui.ttc.toFixed(2)} s`} color={ui.ttc < 1.5 ? "text-red-400" : "text-green-400"} />
            <Stat label="STATUS" value={ui.alerting ? "⚠ HLO DETECTED" : "CLEAR"} color={ui.alerting ? "text-red-400 animate-pulse" : "text-green-400"} />
          </div>

          {/* Detected objects */}
          {ui.detectedLabels.length > 0 && (
            <div className="border border-red-800 rounded p-3">
              <p className="text-red-400 text-xs font-bold mb-1">IN FRUSTUM</p>
              {ui.detectedLabels.map((l) => (
                <p key={l} className="text-red-300 text-xs">{l}</p>
              ))}
            </div>
          )}

          {/* Velocity slider */}
          <div className="border border-zinc-800 rounded p-3">
            <p className="text-zinc-400 text-xs mb-2">VELOCITY: {ui.velocity.toFixed(1)} m/s</p>
            <input
              type="range" min={0.5} max={4} step={0.1}
              value={ui.velocity}
              onChange={(e) => setVelocity(parseFloat(e.target.value))}
              className="w-full accent-green-400"
            />
            <div className="flex justify-between text-zinc-600 text-xs mt-1">
              <span>0.5</span><span>slow walk</span><span>4.0</span>
            </div>
          </div>

          {/* Toggles */}
          <div className="border border-zinc-800 rounded p-3 space-y-3">
            <p className="text-zinc-400 text-xs font-bold">SIMULATION</p>
            <Toggle label="GAIT NOISE" active={ui.gait} onToggle={toggleGait} />
            <Toggle
              label="EGO-MOTION COMP"
              active={ui.compensation}
              onToggle={toggleCompensation}
              disabled={!ui.gait}
            />
          </div>

          {/* Legend */}
          <div className="border border-zinc-800 rounded p-3 text-xs space-y-1">
            <p className="text-zinc-400 font-bold mb-1">LEGEND</p>
            <LegendItem color="bg-blue-500" label="HLO (head-level)" />
            <LegendItem color="bg-yellow-600" label="Distractor (ground)" />
            <LegendItem color="bg-red-500" label="In frustum (alert)" />
            <LegendItem color="bg-yellow-400" label="Frustum boundary" />
            <LegendItem color="bg-green-400 opacity-30" label="HLO height band" />
          </div>

          {/* Export */}
          <button
            onClick={exportLog}
            className="w-full py-2 bg-zinc-800 hover:bg-zinc-700 text-green-400 text-xs rounded border border-zinc-700 transition-colors"
          >
            EXPORT LOG → CONSOLE
          </button>
          <p className="text-zinc-600 text-xs">Open DevTools → Console to view detection data for R/Python analysis.</p>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, color = "text-zinc-300" }: { label: string; value: string; color?: string }) {
  return (
    <div className="flex justify-between text-xs">
      <span className="text-zinc-500">{label}</span>
      <span className={color}>{value}</span>
    </div>
  );
}

function Toggle({ label, active, onToggle, disabled = false }: { label: string; active: boolean; onToggle: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onToggle}
      disabled={disabled}
      className={`w-full flex justify-between items-center text-xs px-2 py-1 rounded transition-colors ${
        disabled ? "opacity-30 cursor-not-allowed" : "hover:bg-zinc-800"
      }`}
    >
      <span className={active ? "text-green-400" : "text-zinc-500"}>{label}</span>
      <span className={`px-2 py-0.5 rounded text-xs font-bold ${active ? "bg-green-800 text-green-300" : "bg-zinc-800 text-zinc-500"}`}>
        {active ? "ON" : "OFF"}
      </span>
    </button>
  );
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className={`w-3 h-3 rounded-sm ${color}`} />
      <span className="text-zinc-500">{label}</span>
    </div>
  );
}
