"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import {
  HLO_CLASSES,
  HLO_CLASSES_LOW_THRESHOLD,
  HLO_LOW_THRESHOLD,
  HLO_DEFAULT_THRESHOLD,
  GENERIC_OBSTACLE_MIN_AREA_FRAC,
} from "./constants";
import { estimateDistance, isInHloStrip } from "./frustum";
import { HLO_STRIP_TOP, HLO_STRIP_BOTTOM } from "./constants";

export type Detection = {
  label: string;
  score: number;
  box: [number, number, number, number]; // [x, y, w, h] normalized
  distanceM: number;
  isGeneric?: boolean;
};

type CocoDetection = {
  class: string;
  score: number;
  bbox: [number, number, number, number]; // [x, y, w, h] in pixels
};

export function useDetector(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  frameW: number,
  frameH: number,
) {
  const [detections, setDetections] = useState<Detection[]>([]);
  const [modelReady, setModelReady] = useState(false);
  const modelRef = useRef<{ detect: (el: HTMLVideoElement) => Promise<CocoDetection[]> } | null>(null);
  const rafRef = useRef<number>(0);
  const runningRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    async function loadModel() {
      const tf = await import("@tensorflow/tfjs");
      await tf.ready();
      const cocoSsd = await import("@tensorflow-models/coco-ssd");
      const model = await cocoSsd.load({ base: "lite_mobilenet_v2" });
      if (!cancelled) {
        modelRef.current = model;
        setModelReady(true);
      }
    }
    loadModel();
    return () => { cancelled = true; };
  }, []);

  const detect = useCallback(async () => {
    const video = videoRef.current;
    const model = modelRef.current;
    if (!video || !model || video.readyState < 2 || frameW === 0 || frameH === 0) return;

    const raw = await model.detect(video);

    // Strip height in normalized units
    const stripH = HLO_STRIP_BOTTOM - HLO_STRIP_TOP;

    // ── Classified detections ────────────────────────────────────────────────
    const classified: Detection[] = raw
      .filter((d) => {
        const threshold = HLO_CLASSES_LOW_THRESHOLD.has(d.class)
          ? HLO_LOW_THRESHOLD
          : HLO_DEFAULT_THRESHOLD;
        return (HLO_CLASSES.has(d.class) || HLO_CLASSES_LOW_THRESHOLD.has(d.class))
          && d.score >= threshold;
      })
      .map((d) => {
        const [px, py, pw, ph] = d.bbox;
        const normBox: [number, number, number, number] = [
          px / frameW, py / frameH, pw / frameW, ph / frameH,
        ];
        return {
          label: d.class,
          score: d.score,
          box: normBox,
          distanceM: estimateDistance(normBox[3]),
        };
      })
      .filter((d) => isInHloStrip(d.box));

    // ── Generic obstacle fallback ────────────────────────────────────────────
    // Any bbox in the HLO strip that wasn't classified but covers > 5% of strip area
    const classifiedBoxes = new Set(classified.map((d) => d.box.join(",")));

    const generic: Detection[] = raw
      .filter((d) => {
        // Not already captured by classified pass
        const [px, py, pw, ph] = d.bbox;
        const normBox: [number, number, number, number] = [
          px / frameW, py / frameH, pw / frameW, ph / frameH,
        ];
        if (classifiedBoxes.has(normBox.join(","))) return false;

        // Must be in HLO strip
        if (!isInHloStrip(normBox)) return false;

        // Area relative to strip area
        const bboxArea = normBox[2] * normBox[3];
        const stripArea = 1.0 * stripH; // full width × strip height
        return bboxArea / stripArea >= GENERIC_OBSTACLE_MIN_AREA_FRAC;
      })
      .map((d) => {
        const [px, py, pw, ph] = d.bbox;
        const normBox: [number, number, number, number] = [
          px / frameW, py / frameH, pw / frameW, ph / frameH,
        ];
        return {
          label: "generic obstacle",
          score: d.score,
          box: normBox,
          distanceM: estimateDistance(normBox[3]),
          isGeneric: true,
        };
      });

    setDetections([...classified, ...generic]);
  }, [videoRef, frameW, frameH]);

  useEffect(() => {
    if (!modelReady) return;
    runningRef.current = true;

    async function loop() {
      if (!runningRef.current) return;
      await detect();
      rafRef.current = requestAnimationFrame(loop);
    }
    rafRef.current = requestAnimationFrame(loop);

    return () => {
      runningRef.current = false;
      cancelAnimationFrame(rafRef.current);
    };
  }, [modelReady, detect]);

  return { detections, modelReady };
}
