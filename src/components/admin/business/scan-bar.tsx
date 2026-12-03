"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ScanIcon } from "@/components/admin/icons";
import { Field, Input } from "@/components/ui/form";
import { format } from "@/i18n/format";
import type { BusinessDict } from "@/features/business/dictionary";
import { isStorableCode, normalizeScannedCode } from "@/features/business/barcode";
import { BarcodeScanner, type ScanFeedback } from "./barcode-scanner";
import { useBusinessT } from "./use-business-t";

/** Feedback for a code that matches no item, with a link to create one (new tab keeps the basket). */
export function unknownCodeFeedback(code: string, canCreateItem: boolean, t: BusinessDict["scan"]): ScanFeedback {
  return {
    tone: "danger",
    text: format(t.unknown, { code }),
    action: canCreateItem ? (
      <Link href={`/admin/inventory/items/new?barcode=${encodeURIComponent(code)}`} target="_blank" rel="noopener" className="underline underline-offset-4">
        {t.createItem}
      </Link>
    ) : undefined,
  };
}

/**
 * Scan bar of the sale and stock-purchase forms (ADR-030): camera button, a "barcode or reference"
 * field that also takes USB / Bluetooth readers (they type the code then Enter), the last result,
 * and the camera dialog. `onCode` adds the item to the parent's lines and returns the feedback.
 *
 * After an unknown code the item may be created in another tab, so the page data (item list) is
 * refreshed when the member comes back; router.refresh() keeps the form's state.
 */
export function ScanBar({
  onCode,
  hint,
  footer,
  autoScan = false,
  open: openProp,
  onOpenChange,
}: {
  onCode: (code: string) => ScanFeedback | undefined;
  hint: string;
  footer?: ReactNode;
  autoScan?: boolean;
  /** Controlled camera state (optional): lets the page close the camera, e.g. to create an item. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const { b } = useBusinessT();
  const t = b.scan;
  const router = useRouter();
  const [openState, setOpenState] = useState(autoScan);
  const open = openProp ?? openState;
  const setOpen = useCallback(
    (value: boolean) => {
      setOpenState(value);
      onOpenChange?.(value);
    },
    [onOpenChange],
  );
  const [code, setCode] = useState("");
  const [last, setLast] = useState<ScanFeedback | null>(null);
  const staleItems = useRef(false);

  useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState !== "visible" || !staleItems.current) return;
      staleItems.current = false;
      router.refresh();
    };
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [router]);

  const handle = useCallback(
    (raw: string) => {
      // Typed or USB-reader codes get the same normalisation as camera reads (GS1 → product number…).
      const value = normalizeScannedCode(raw);
      if (!value) return undefined;
      const feedback: ScanFeedback | undefined = isStorableCode(value) ? onCode(value) : { tone: "danger", text: t.unsupported };
      if (feedback?.tone === "danger") staleItems.current = true;
      setLast(feedback ?? null);
      return feedback;
    },
    [onCode, t.unsupported],
  );
  const close = useCallback(() => setOpen(false), [setOpen]);

  function submit() {
    handle(code);
    setCode("");
  }
  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    // Enter comes from the keyboard or from a barcode reader: add the item, never submit the form.
    if (e.key !== "Enter") return;
    e.preventDefault();
    submit();
  }

  return (
    <div className="border-line bg-bg space-y-3 rounded-[var(--radius-card)] border p-4">
      <div className="flex flex-wrap items-end gap-3">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="bg-primary text-on-primary hover:bg-primary-hover inline-flex min-h-12 items-center gap-2 rounded-[var(--radius-control)] px-5 text-sm font-semibold"
        >
          <ScanIcon size={20} />
          {t.open}
        </button>
        <div className="min-w-0 flex-1 basis-56">
          <Field id="scan-code" label={t.codeLabel}>
            {(p) => (
              <Input
                {...p}
                value={code}
                dir="ltr"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                enterKeyHint="done"
                placeholder={t.codePlaceholder}
                onChange={(e) => setCode(e.target.value)}
                onKeyDown={onKeyDown}
              />
            )}
          </Field>
        </div>
        <button
          type="button"
          onClick={submit}
          className="border-line-strong hover:border-accent hover:text-accent inline-flex min-h-12 items-center rounded-[var(--radius-control)] border px-4 text-sm font-semibold sm:min-h-11"
        >
          {t.add}
        </button>
      </div>
      <p className="text-fg-muted text-xs">{hint}</p>
      {last ? (
        <p role="status" className={`text-sm font-medium ${last.tone === "success" ? "text-success" : "text-danger"}`}>
          <span dir="auto">{last.text}</span>
          {last.action ? <span className="ms-2">{last.action}</span> : null}
        </p>
      ) : null}
      <BarcodeScanner
        open={open}
        onClose={close}
        onScan={handle}
        title={t.title}
        footer={
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm tabular-nums" dir="auto">
              {footer}
            </div>
            <button type="button" onClick={close} className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] bg-white px-5 text-sm font-semibold text-black">
              {t.done}
            </button>
          </div>
        }
      />
    </div>
  );
}
