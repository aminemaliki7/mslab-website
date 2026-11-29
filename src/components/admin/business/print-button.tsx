"use client";

/** Opens the browser's print dialog ("Save as PDF" produces the PDF — no PDF library needed). */
export function PrintButton({ label, hint }: { label: string; hint: string }) {
  return (
    <button
      type="button"
      title={hint}
      onClick={() => window.print()}
      className="border-line-strong bg-bg text-fg hover:bg-surface inline-flex min-h-9 items-center rounded-[var(--radius-control)] border px-3 text-[0.8125rem] font-medium pointer-coarse:min-h-11 print:hidden"
    >
      {label}
    </button>
  );
}
