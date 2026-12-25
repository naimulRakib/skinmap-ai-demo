"use client";

import { useEffect, useRef, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Camera, X, Zap, ShieldCheck, ImageUp } from "lucide-react";
import { CloudAnalysis } from "@/components/scan/CloudAnalysis";
import { ContributePhoto } from "@/components/scan/ContributePhoto";
import { ScanResults } from "@/components/scan/ScanResults";
import { useFaceScan, type ScanError } from "@/hooks/useFaceScan";
import type { QualityReason } from "@/core/scan/quality";
import { useAppStore } from "@/store/app-store";

const MIRROR = { transform: "scaleX(-1)" } as const; // selfie preview; landmarks stay in unmirrored space
const HINT_ORDER: QualityReason[] = ["no_face", "too_far", "too_dark", "too_bright", "blurry", "off_angle"];
const HINT_KEY = {
  no_face: "noFace", too_far: "tooFar", too_dark: "lowLight", too_bright: "tooBright", blurry: "blurry", off_angle: "offAngle",
} as const;
const ERROR_KEY: Record<ScanError, string> = {
  camera_denied: "cameraDenied", camera_unsupported: "cameraUnsupported", model_failed: "modelFailed", analyze_failed: "analyzeFailed",
  photo_no_face: "photoNoFace", photo_unreadable: "photoUnreadable",
};

const RING_R = 36;
const RING_C = 2 * Math.PI * RING_R;

export default function ScanPage() {
  const t = useTranslations("scan");
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const consent = useAppStore((s) => s.consent);
  const profile = useAppStore((s) => s.profile);
  const setConsent = useAppStore((s) => s.setConsent);
  const allowed = !!consent?.imageAnalysis;

  const scan = useFaceScan({ videoRef, canvasRef, enabled: allowed });
  const fileRef = useRef<HTMLInputElement>(null);
  // a cancelled picker must hand control back to the live camera
  const { setAutoCapturePaused } = scan;
  useEffect(() => {
    const el = fileRef.current;
    if (!el) return;
    const resume = () => setAutoCapturePaused(false);
    el.addEventListener("cancel", resume);
    return () => el.removeEventListener("cancel", resume);
  }, [setAutoCapturePaused]);
  const onPhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = ""; // allow choosing the same photo again
    if (f) void scan.analyzeImage(f);
  };
  const uploadButton = (dark: boolean) => (
    <button
      onClick={() => {
        scan.setAutoCapturePaused(true); // otherwise the camera may capture the presenter while the picker is open
        fileRef.current?.click();
      }}
      className={`min-h-12 inline-flex items-center justify-center gap-2 rounded-chip px-4 text-sm font-medium ${
        dark ? "bg-white/10 text-white" : "bg-white text-navy-900"
      }`}
    >
      <ImageUp size={16} /> {t("upload")}
    </button>
  );
  const { phase, quality } = scan;

  const grantConsent = () =>
    setConsent({
      id: consent?.id ?? "consent-local",
      profileId: consent?.profileId ?? profile?.id ?? "local",
      coreUse: consent?.coreUse ?? true,
      imageAnalysis: true,
      expertShare: consent?.expertShare ?? false,
      updatedAt: new Date(),
    });

  const topHint = quality && !quality.ok ? HINT_ORDER.find((r) => quality.reasons.includes(r)) : undefined;
  const statusText =
    phase === "init" ? t("loadingModel")
    : phase === "analyzing" ? t("analyzing")
    : phase === "ready" ? (topHint ? t(`hints.${HINT_KEY[topHint]}`) : quality?.ok ? t("ready") : t("guide"))
    : "";
  const noFace = !quality || quality.reasons.includes("no_face");

  return (
    <div className="fixed inset-0 z-[60] bg-navy-950 flex flex-col sm:relative sm:h-[844px]">
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onPhoto} aria-label={t("upload")} data-testid="photo-input" />
      {/* Header */}
      <div className="absolute top-0 left-0 w-full p-6 flex justify-between items-center z-20 bg-linear-to-b from-navy-950/80 to-transparent pb-10">
        <button
          onClick={() => router.back()}
          aria-label="close"
          className="w-12 h-12 rounded-full bg-white/10 backdrop-blur flex items-center justify-center text-white"
        >
          <X size={20} />
        </button>
        {statusText && (
          <div
            role="status"
            className="flex items-center gap-2 bg-white/10 backdrop-blur px-3 py-1.5 rounded-full max-w-[65%]"
          >
            <Zap size={14} className={quality?.ok ? "text-teal-300" : "text-amber"} />
            <span className="text-white text-xs font-medium">{statusText}</span>
          </div>
        )}
      </div>

      {/* Viewfinder */}
      <div className="flex-1 relative overflow-hidden bg-navy-900">
        <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 h-full w-full object-cover" style={MIRROR} />
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full pointer-events-none" style={MIRROR} />

        {allowed && phase === "ready" && noFace && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-64 h-80 rounded-[100px] border-2 border-white/40 border-dashed" />
          </div>
        )}
        {phase === "analyzing" && <div className="absolute top-0 left-0 w-full h-1 bg-teal-400 shadow-[0_0_15px_#2dd4bf] animate-pulse" />}
        {phase === "init" && allowed && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="flex gap-2">
              {[0, 150, 300].map((d) => (
                <span key={d} className="w-2 h-2 rounded-full bg-teal-500 animate-bounce" style={{ animationDelay: `${d}ms` }} />
              ))}
            </div>
          </div>
        )}

        {/* Consent gate */}
        {!allowed && (
          <div className="absolute inset-0 flex items-center justify-center p-8 bg-navy-950">
            <div className="text-center text-white max-w-xs">
              <ShieldCheck size={40} className="mx-auto mb-4 text-teal-400" />
              <p className="font-semibold mb-2">{t("consentNeeded")}</p>
              <p className="text-white/60 text-xs mb-6">{t("localNote")}</p>
              <button onClick={grantConsent} className="min-h-12 w-full rounded-chip bg-teal font-semibold text-white">
                {t("consentGrant")}
              </button>
            </div>
          </div>
        )}

        {/* Errors */}
        {phase === "error" && scan.error && (
          <div className="absolute inset-0 flex items-center justify-center p-8 bg-navy-950/95">
            <div className="text-center text-white max-w-xs">
              <p className="mb-6 text-sm">{t(ERROR_KEY[scan.error])}</p>
              <button onClick={scan.restart} className="min-h-12 w-full rounded-chip bg-white text-navy-900 font-semibold">
                {t("tryAgain")}
              </button>
              <div className="mt-3">{uploadButton(true)}</div>
            </div>
          </div>
        )}

        {/* Result sheet */}
        {phase === "result" && scan.result && (
          <div className="absolute inset-x-0 bottom-0 top-20 overflow-y-auto rounded-t-3xl bg-white p-5 z-30">
            <ScanResults result={scan.result} />
            {scan.photo && (
              <div className="mt-4 space-y-4">
                <CloudAnalysis photo={scan.photo} vision={scan.result} />
                <ContributePhoto photo={scan.photo} vision={scan.result} />
              </div>
            )}
            <div className="mt-5 grid grid-cols-2 gap-3 pb-4">
              <button onClick={scan.restart} className="min-h-12 rounded-chip bg-surface-100 text-sm font-medium text-navy-700">
                {t("rescan")}
              </button>
              <button
                onClick={() => router.push("/bn/progress")}
                className="min-h-12 rounded-chip bg-teal text-sm font-semibold text-white"
              >
                {t("viewProgress")}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Controls */}
      {phase !== "result" && (
        <div className="h-40 bg-navy-950 flex flex-col items-center justify-center px-6 pb-safe">
          <button
            onClick={() => void scan.capture()}
            disabled={phase !== "ready" || noFace}
            aria-label={t("captureAria")}
            className="relative w-20 h-20 rounded-full flex items-center justify-center transition-transform active:scale-95 disabled:opacity-40"
          >
            <svg className="absolute inset-0 -rotate-90" viewBox="0 0 80 80" aria-hidden>
              <circle cx="40" cy="40" r={RING_R} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="4" />
              <circle
                cx="40" cy="40" r={RING_R} fill="none" stroke="#13B8A6" strokeWidth="4" strokeLinecap="round"
                strokeDasharray={RING_C} strokeDashoffset={RING_C * (1 - scan.hold)}
              />
            </svg>
            <span className="w-14 h-14 rounded-full bg-white flex items-center justify-center shadow-lg">
              <Camera size={26} className="text-navy-900" />
            </span>
          </button>
          {allowed && phase !== "analyzing" && <div className="mt-3">{uploadButton(true)}</div>}
          <p className="mt-2 text-white/40 text-[11px] text-center">{t("localNote")}</p>
        </div>
      )}
    </div>
  );
}
