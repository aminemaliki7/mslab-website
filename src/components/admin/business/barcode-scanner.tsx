"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CloseIcon } from "@/components/admin/icons";
import { isStorableCode, normalizeScannedCode } from "@/features/business/barcode";
import { useBusinessT } from "./use-business-t";

/**
 * Phone camera barcode reader (ADR-030). Reads every symbology in use — EAN/UPC (incl. UPC-E,
 * ISBN), Code 128/39/93, ITF/ITF-14, Codabar, GS1 DataBar (all variants), PDF417, QR (incl. Micro
 * and rMQR), DataMatrix, Aztec, MaxiCode, pharmacy codes… — with the same decoder on every phone:
 * the `barcode-detector` ponyfill (zxing-cpp, WebAssembly served from /vendor/zxing, copied by
 * scripts/copy-scanner-wasm.mjs; allowed for /admin only by the CSP in next.config.ts). Phones'
 * built-in readers are not used: Android's does not read GS1 DataBar (fresh food, pharmacy).
 *
 * Each code is normalised (features/business/barcode.ts: GS1 → product number…) before the parent
 * sees it. The parent decides what it means: `onScan` returns the feedback shown over the camera.
 * In continuous mode the camera stays open for the next item; the same code is ignored for 1.5 s
 * so holding the phone still does not add it twice. A torch button appears when the phone has one.
 */

export type ScanFeedback = { tone: "success" | "danger"; text: string; action?: ReactNode };
type Detector = { detect(source: HTMLVideoElement): Promise<Array<{ rawValue: string; format: string }>> };

const SAME_CODE_PAUSE_MS = 1500;
const SCAN_INTERVAL_MS = 120;

async function createDetector(): Promise<Detector> {
  const { BarcodeDetector, prepareZXingModule, ZXING_WASM_VERSION } = await import("barcode-detector/ponyfill");
  prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? `/vendor/zxing/zxing_reader-${ZXING_WASM_VERSION}.wasm` : prefix + path),
    },
  });
  // No format list = every format the decoder knows.
  return new BarcodeDetector();
}

/** Camera track settings beyond the standard typings (focus and torch, where the phone supports them). */
type TrackExtras = { torch?: boolean; focusMode?: string[] | string };

/** Short confirmation sound and vibration (both optional: some phones allow neither). */
function signal(ok: boolean, audio: { current: AudioContext | null }) {
  try {
    navigator.vibrate?.(ok ? 60 : [80, 60, 80]);
  } catch {
    // vibration not available
  }
  try {
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    audio.current ??= new AudioCtx();
    const ctx = audio.current;
    void ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = ok ? 1046 : 220;
    gain.gain.value = 0.08;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (ok ? 0.09 : 0.25));
  } catch {
    // audio not available
  }
}

type Status = "starting" | "ready" | "noCamera" | "denied" | "insecure" | "failed";

export function BarcodeScanner({
  open,
  onClose,
  onScan,
  continuous = true,
  title,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  onScan: (code: string) => ScanFeedback | void;
  continuous?: boolean;
  title: string;
  footer?: ReactNode;
}) {
  const { b } = useBusinessT();
  const t = b.scan;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const onScanRef = useRef(onScan);
  const [status, setStatus] = useState<Status>("starting");
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const [torch, setTorch] = useState<"none" | "off" | "on">("none");

  async function toggleTorch() {
    const track = trackRef.current;
    if (!track) return;
    const next = torch !== "on";
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorch(next ? "on" : "off");
    } catch {
      setTorch("none");
    }
  }

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last = { code: "", at: 0 };

    const stop = () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      trackRef.current = null;
    };

    (async () => {
      setStatus("starting");
      setFeedback(null);
      setTorch("none");
      if (!window.isSecureContext) return setStatus("insecure");
      if (!navigator.mediaDevices?.getUserMedia) return setStatus("noCamera");
      try {
        // Full HD when available: small codes (DataMatrix on medicines, tiny EAN-8) need the pixels.
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      } catch (error) {
        const name = error instanceof DOMException ? error.name : "";
        return setStatus(name === "NotAllowedError" || name === "SecurityError" ? "denied" : name === "NotFoundError" || name === "OverconstrainedError" ? "noCamera" : "failed");
      }
      if (cancelled) return stop();
      const video = videoRef.current;
      if (!video) return stop();
      const track = stream.getVideoTracks()[0] ?? null;
      trackRef.current = track;
      if (track) {
        const caps = (track.getCapabilities?.() ?? {}) as TrackExtras;
        // Continuous autofocus keeps close-up codes sharp (Chrome on Android; ignored elsewhere).
        if (Array.isArray(caps.focusMode) && caps.focusMode.includes("continuous")) {
          track.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] }).catch(() => undefined);
        }
        if (caps.torch) setTorch("off");
      }
      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        // autoplay of a muted inline video is allowed; ignore a play() interrupted by closing
      }
      let detector: Detector;
      try {
        detector = await createDetector();
      } catch (error) {
        console.error("[scanner] reader unavailable", error);
        if (!cancelled) setStatus("failed");
        return stop();
      }
      if (cancelled) return stop();
      setStatus("ready");

      const tick = async () => {
        if (cancelled) return;
        if (video.readyState >= 2) {
          try {
            const results = await detector.detect(video);
            const hit = results.find((r) => r.rawValue.trim());
            const code = hit ? normalizeScannedCode(hit.rawValue, hit.format) : "";
            const now = Date.now();
            if (code && !cancelled && (code !== last.code || now - last.at > SAME_CODE_PAUSE_MS)) {
              last = { code, at: now };
              // Read, but cannot identify an item (very long text, spaces, accents…): say so.
              const result = isStorableCode(code) ? (onScanRef.current(code) ?? null) : { tone: "danger" as const, text: t.unsupported };
              signal(result?.tone !== "danger", audioRef);
              setFeedback(result);
              if (!continuous) {
                onClose();
                return;
              }
            } else if (code === last.code) {
              last.at = now; // still in front of the camera: keep it paused
            }
          } catch {
            // a frame that cannot be read: try the next one
          }
        }
        timer = setTimeout(tick, SCAN_INTERVAL_MS);
      };
      void tick();
    })();

    return stop;
  }, [open, continuous, onClose, t.unsupported]);

  const problem = status === "noCamera" ? t.noCamera : status === "denied" ? t.denied : status === "insecure" ? t.insecure : status === "failed" ? t.failed : null;

  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-0 h-dvh max-h-dvh w-screen max-w-none bg-black p-0 text-white backdrop:bg-black sm:m-auto sm:h-[min(44rem,92dvh)] sm:w-[min(36rem,96vw)] sm:rounded-[var(--radius-card)]"
    >
      <div className="flex h-full flex-col">
        <div className="flex h-14 shrink-0 items-center justify-between gap-3 px-4">
          <h2 className="min-w-0 flex-1 truncate text-base font-semibold">{title}</h2>
          {torch !== "none" ? (
            <button
              type="button"
              onClick={toggleTorch}
              aria-pressed={torch === "on"}
              className={`inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-3 text-sm font-semibold ${torch === "on" ? "bg-white text-black" : "hover:bg-white/10"}`}
            >
              {t.torch}
            </button>
          ) : null}
          <button type="button" onClick={onClose} aria-label={t.close} className="inline-flex size-11 items-center justify-center rounded-[var(--radius-control)] hover:bg-white/10">
            <CloseIcon />
          </button>
        </div>

        <div className="relative min-h-0 flex-1 overflow-hidden">
          <video ref={videoRef} muted playsInline aria-hidden="true" className="absolute inset-0 size-full object-cover" />
          {/* Aiming frame */}
          {status === "ready" ? (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="h-40 w-[78%] max-w-sm rounded-xl border-2 border-white/90 shadow-[0_0_0_100vmax_rgb(0_0_0/0.35)]" />
            </div>
          ) : null}
          <div className="absolute inset-x-0 top-3 px-4 text-center text-sm" aria-live="polite">
            {problem ? (
              <p className="mx-auto max-w-sm rounded-lg bg-black/75 px-3 py-2">{problem}</p>
            ) : (
              <p className="mx-auto inline-block rounded-lg bg-black/55 px-3 py-1.5">{status === "starting" ? t.starting : t.aim}</p>
            )}
          </div>
          {feedback ? (
            <div className="absolute inset-x-3 bottom-3" aria-live="assertive">
              <div className={`rounded-lg px-3 py-2.5 text-sm font-medium ${feedback.tone === "success" ? "bg-emerald-600" : "bg-red-600"}`}>
                <p dir="auto">{feedback.text}</p>
                {feedback.action ? <div className="mt-1.5">{feedback.action}</div> : null}
              </div>
            </div>
          ) : null}
        </div>

        {footer ? <div className="shrink-0 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div> : null}
      </div>
    </dialog>
  );
}
