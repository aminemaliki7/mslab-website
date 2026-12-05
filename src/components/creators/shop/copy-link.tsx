"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

/** Read-only share link with a copy button (the text stays selectable when the clipboard is blocked). */
export function CopyLink({ url, label, copiedLabel, inputLabel }: { url: string; label: string; copiedLabel: string; inputLabel: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        readOnly
        value={url}
        aria-label={inputLabel}
        dir="ltr"
        onFocus={(event) => event.currentTarget.select()}
        className="border-line bg-surface text-fg min-h-11 min-w-0 flex-1 rounded-[var(--radius-control)] border px-3 font-[family-name:var(--font-geist-mono)] text-sm"
      />
      <Button
        type="button"
        variant="secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
          } catch {
            setCopied(false);
          }
        }}
      >
        {label}
      </Button>
      <span role="status" className="text-fg-muted w-full text-sm">
        {copied ? copiedLabel : ""}
      </span>
    </div>
  );
}
