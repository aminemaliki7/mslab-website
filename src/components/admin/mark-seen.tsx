"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { markSeen, type SeenKind } from "@/features/admin/seen-actions";

/**
 * Placed on a record's page: once the page is really shown, clears the member's notifications
 * about it and moves a new request / message forward (features/admin/seen-actions.ts). Runs in the
 * browser so hovering or prefetching a link never counts as "seen". Renders nothing.
 */
export function MarkSeen({ kind, id = null }: { kind: SeenKind; id?: string | null }) {
  const router = useRouter();
  useEffect(() => {
    let active = true;
    void markSeen(kind, id).then((changed) => {
      // Refresh the bell count, the menu badge and the status shown on this page.
      if (changed && active) router.refresh();
    });
    return () => {
      active = false;
    };
  }, [kind, id, router]);
  return null;
}
