"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { VisionResult } from "@/contracts";
import { analyzeFace } from "@/adapters/vision/analyze";
import { getLandmarker } from "@/adapters/vision/landmarker";
import { drawRegions } from "@/components/scan/overlay";
import {
  assessQuality, BLUR_W, cropRect, estimatePose, faceFill, laplacianVariance, meanOf, toGray, type QualityReason,
} from "@/core/scan/quality";
import type { Pt } from "@/core/scan/regions";
import { SCAN_QUALITY } from "@/lib/constants";
import { useDemoStore } from "@/store/demo-store";
import { useVisionStore } from "@/store/vision-store";

export type ScanPhase = "init" | "ready" | "analyzing" | "result" | "error";
export type ScanError = "camera_denied" | "camera_unsupported" | "model_failed" | "analyze_failed";
export interface LiveQuality {
  ok: boolean;
  reasons: QualityReason[];
}

const DETECT_INTERVAL_MS = 60; // ~15 fps landmarks for a smooth overlay
const CAPTURE_MAX_SIDE = 768;

interface Options {
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  /** false until the user has given image-analysis consent */
  enabled: boolean;
}

export function useFaceScan({ videoRef, canvasRef, enabled }: Options) {
  const [phase, setPhaseState] = useState<ScanPhase>("init");
  const [error, setError] = useState<ScanError | null>(null);
  const [quality, setQuality] = useState<LiveQuality | null>(null);
  const [hold, setHold] = useState(0);
  const [result, setResult] = useState<VisionResult | null>(null);
  const [runId, setRunId] = useState(0);

  const phaseRef = useRef<ScanPhase>("init");
  const ptsRef = useRef<Pt[] | null>(null);
  const qualityRef = useRef<LiveQuality | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const addResult = useVisionStore((s) => s.addResult);

  const setPhase = useCallback((p: ScanPhase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    const v = videoRef.current;
    if (v) v.srcObject = null;
  }, [videoRef]);

  const capture = useCallback(async () => {
    const v = videoRef.current;
    const pts = ptsRef.current;
    if (!v || !pts || phaseRef.current !== "ready") return;
    setPhase("analyzing");

    // crop to the face, keep at most CAPTURE_MAX_SIDE px, re-normalise landmarks to the crop
    const r = cropRect(pts, v.videoWidth, v.videoHeight, 0.25);
    const scale = Math.min(1, CAPTURE_MAX_SIDE / Math.max(r.w, r.h));
    const c = document.createElement("canvas");
    c.width = Math.round(r.w * scale);
    c.height = Math.round(r.h * scale);
    c.getContext("2d")?.drawImage(v, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    const rel = pts.map((p) => ({ x: (p.x * v.videoWidth - r.x) / r.w, y: (p.y * v.videoHeight - r.y) / r.h }));
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/jpeg", 0.92));
    if (!blob) {
      setError("analyze_failed");
      setPhase("error");
      return;
    }
    try {
      const res = await analyzeFace(blob, rel, { forceOffline: useDemoStore.getState().isForceOffline });
      addResult(res);
      setResult(res);
      stopCamera();
      setPhase("result");
    } catch {
      setError("analyze_failed");
      setPhase("error");
    }
  }, [videoRef, setPhase, addResult, stopCamera]);

  const captureRef = useRef(capture);
  useEffect(() => {
    captureRef.current = capture;
  }, [capture]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let raf = 0;
    const fail = (e: ScanError) => {
      if (cancelled) return;
      setError(e);
      setPhase("error");
    };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return fail("camera_unsupported");
      let lm;
      try {
        lm = await getLandmarker();
      } catch {
        return fail("model_failed");
      }
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch {
        return fail("camera_denied");
      }
      const v = videoRef.current;
      if (cancelled || !v) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      v.srcObject = stream;
      await v.play().catch(() => {});
      if (cancelled) return;
      setPhase("ready");

      const qCanvas = document.createElement("canvas");
      const qCtx = qCanvas.getContext("2d", { willReadFrequently: true });
      let lastT = -1, lastDetect = 0, lastQ = 0, holdStart: number | null = null, lastKey = "";

      const evaluate = (pts: Pt[] | null, now: number) => {
        let q: LiveQuality;
        if (!pts || !qCtx) {
          q = { ok: false, reasons: ["no_face"] };
        } else {
          const r = cropRect(pts, v.videoWidth, v.videoHeight, 0.05);
          qCanvas.width = BLUR_W;
          qCanvas.height = Math.max(1, Math.round((r.h * BLUR_W) / Math.max(1, r.w)));
          qCtx.drawImage(v, r.x, r.y, r.w, r.h, 0, 0, qCanvas.width, qCanvas.height);
          const gray = toGray(qCtx.getImageData(0, 0, qCanvas.width, qCanvas.height).data);
          const { yaw, pitch } = estimatePose(pts);
          q = assessQuality({
            hasFace: true,
            blur: laplacianVariance(gray, qCanvas.width, qCanvas.height),
            brightness: meanOf(gray),
            yaw, pitch,
            fill: faceFill(pts),
          });
        }
        qualityRef.current = q;
        const key = `${q.ok}|${q.reasons.join(",")}`;
        if (key !== lastKey) {
          lastKey = key;
          setQuality(q);
        }
        if (q.ok) {
          holdStart ??= now;
          const p = Math.min(1, (now - holdStart) / SCAN_QUALITY.HOLD_MS);
          setHold(p);
          if (p >= 1) void captureRef.current();
        } else {
          holdStart = null;
          setHold(0);
        }
      };

      const tick = (now: number) => {
        raf = requestAnimationFrame(tick);
        if (phaseRef.current !== "ready") return;
        if (v.readyState < 2 || !v.videoWidth || v.currentTime === lastT) return;
        lastT = v.currentTime;
        if (now - lastDetect < DETECT_INTERVAL_MS) return;
        lastDetect = now;
        let pts: Pt[] | null = null;
        try {
          pts = lm.detectForVideo(v, now).faceLandmarks[0] ?? null;
        } catch {
          return;
        }
        ptsRef.current = pts;
        if (now - lastQ >= 1000 / SCAN_QUALITY.CHECK_FPS) {
          lastQ = now;
          evaluate(pts, now);
        }
        const canvas = canvasRef.current;
        if (canvas) drawRegions(canvas, pts, v.videoWidth, v.videoHeight, qualityRef.current?.ok ?? false);
      };
      raf = requestAnimationFrame(tick);
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stopCamera();
    };
  }, [enabled, runId, videoRef, canvasRef, setPhase, stopCamera]);

  /** Reset and start a fresh camera session (rescan / retry). */
  const restart = useCallback(() => {
    setError(null);
    setResult(null);
    setQuality(null);
    setHold(0);
    ptsRef.current = null;
    qualityRef.current = null;
    setPhase("init");
    setRunId((n) => n + 1);
  }, [setPhase]);

  return { phase, error, quality, hold, result, capture, restart };
}
