"use client";

import Image from "next/image";
import { MOCKUPS } from "@/components/print-on-demand/mockups";
import { isMockupKey } from "@/features/print-on-demand/mockup-keys";
import type { PreviewLayer, ShopMockup } from "@/features/creators/shop-schema";
import { catalogImageUrl } from "@/lib/supabase/storage";
import { cn } from "@/lib/utils";

/**
 * Picture of a creator product: the approved mockup (public catalog bucket) when there is one;
 * otherwise a live preview — the design's first text layer drawn on MSLAB's placeholder product
 * photo (same drawings as the Studio). Decorative when `label` is empty.
 */
export function ShopProductVisual({
  productKey,
  mockups,
  preview,
  label,
  view = "front",
  sizes = "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw",
  priority = false,
  className,
}: {
  productKey: string;
  mockups: ShopMockup[];
  preview: PreviewLayer[];
  label: string;
  view?: string;
  sizes?: string;
  priority?: boolean;
  className?: string;
}) {
  const mockup = mockups.find((m) => (m.view ?? "front") === view) ?? mockups[0];
  if (mockup) {
    return (
      <span className={cn("relative block aspect-[4/3] overflow-hidden", className)}>
        <Image src={catalogImageUrl(mockup.path)} alt={label} fill sizes={sizes} priority={priority} className="object-contain" />
      </span>
    );
  }

  if (!isMockupKey(productKey)) return <span className={cn("bg-paper-100 block aspect-[4/3]", className)} role={label ? "img" : undefined} aria-label={label || undefined} />;
  const Mockup = MOCKUPS[productKey];
  const layer = preview.find((l) => (l.view ?? "front") === view && l.text) ?? preview.find((l) => l.text);
  return (
    <Mockup
      label={label}
      color="#FFFFFF"
      className={cn("block aspect-[4/3] h-auto w-full", className)}
      design={{
        imageUrl: null,
        text: layer?.text ?? "",
        scale: Math.min(Math.max(layer?.w ?? 0.6, 0.2), 1),
        dx: Math.min(Math.max((layer?.x ?? 0.5) - 0.5, -0.5), 0.5),
        dy: Math.min(Math.max((layer?.y ?? 0.5) - 0.5, -0.5), 0.5),
      }}
    />
  );
}
