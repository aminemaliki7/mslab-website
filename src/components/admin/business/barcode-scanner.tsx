"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CloseIcon } from "@/components/admin/icons";
import { useBusinessT } from "./use-business-t";

/**
 * Phone camera barcode reader (ADR-030). Uses the browser's own BarcodeDetector when it reads the
 * retail and Code 128 formats (Chrome on Android); otherwise (iPhone, desktop Firefox…) the
 * `barcode-detector` ponyfill, whose WebAssembly decoder is served from /vendor/zxing (copied by
 * scripts/copy-scanner-wasm.mjs; allowed for /admin only by the CSP in next.config.ts).
 *
 * The parent decides what a code means: `onScan` returns the feedback shown over the camera.
 * In continuous mode the camera stays open for the next item; the same code is ignored for
 * 1.5 s so holding the phone still does not add it twice.
 */

export type ScanFeedback = { tone: "success" | "danger"; text: string; action?: ReactNode };
type Detector = { detect(source: HTMLVideoElement): Promise<Array<{ rawValue: string }>> };
type NativeDetectorClass = {
  new (options: { formats: string[] }): Detector;
  getSupportedFormats(): Promise<string[]>;
};

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "itf", "codabar", "qr_code", "data_matrix"] as const;
const SAME_CODE_PAUSE_MS = 1500;
const SCAN_INTERVAL_MS = 120;

async function createDetector(): Promise<Detector> {
  const Native = (globalThis as { BarcodeDetector?: NativeDetectorClass }).BarcodeDetector;
  if (Native) {
    try {
      const supported = await Native.getSupportedFormats();
      const formats = FORMATS.filter((f) => supported.includes(f));
      if (formats.includes("ean_13") && formats.includes("code_128")) return new Native({ formats });
    } catch {
      // fall back to the WebAssembly reader
    }
  }
  const { BarcodeDetector, prepareZXingModule, ZXING_WASM_VERSION } = await import("barcode-detector/ponyfill");
  prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? `/vendor/zxing/zxing_reader-${ZXING_WASM_VERSION}.wasm` : prefix + path),
    },
  });
  return new BarcodeDetector({ formats: [...FORMATS] });
}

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
    };

    (async () => {
      setStatus("starting");
      setFeedback(null);
      if (!window.isSecureContext) return setStatus("insecure");
      if (!navigator.mediaDevices?.getUserMedia) return setStatus("noCamera");
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      } catch (error) {
        const name = error instanceof DOMException ? error.name : "";
        return setStatus(name === "NotAllowedError" || name === "SecurityError" ? "denied" : name === "NotFoundError" || name === "OverconstrainedError" ? "noCamera" : "failed");
      }
      if (cancelled) return stop();
      const video = videoRef.current;
      if (!video) return stop();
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
            const code = results.find((r) => r.rawValue.trim())?.rawValue.trim();
            const now = Date.now();
            if (code && !cancelled && (code !== last.code || now - last.at > SAME_CODE_PAUSE_MS)) {
              last = { code, at: now };
              const result = onScanRef.current(code) ?? null;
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
  }, [open, continuous, onClose]);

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
          <h2 className="text-base font-semibold">{title}</h2>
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
