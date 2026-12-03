"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { markNotificationRead } from "@/features/admin/seen-actions";

/**
 * A notification in the list: clicking it marks it read, so it leaves the (unread) list and the
 * bell count goes down. The page it opens also clears its own notifications (<MarkSeen>), which
 * covers notifications that point to a list page rather than to one record.
 */
export function NotificationLink({ id, href, unread, className, children }: { id: string; href: string; unread: boolean; className: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={className}
      onClick={() => {
        if (unread) void markNotificationRead(id);
      }}
    >
      {children}
    </Link>
  );
}
