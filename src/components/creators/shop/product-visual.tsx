"use client";

import Image from "next/image";
import { MOCKUPS } from "@/components/print-on-demand/mockups";
import { CREATOR_PHOTO_QUALITY, productPhoto } from "@/config/creator-photos";
import { isMockupKey } from "@/features/print-on-demand/mockup-keys";
import type { PreviewLayer, ShopMockup } from "@/features/creators/shop-schema";
import { catalogImageUrl } from "@/lib/supabase/storage";
import { cn } from "@/lib/utils";

/**
 * Picture of a creator product: the approved mockup (public catalog bucket) when there is one;
 * otherwise a photo of that product type from the owner's set (`productPhoto`, chosen by `seed`,
 * the product slug); otherwise — or with `source="preview"` — a live preview: the design's first
 * text layer drawn on MSLAB's placeholder product photo (same drawings as the Studio).
 * Decorative when `label` is empty.
 * `frame="portrait"`: the 4:5 white tile of the "Édition" shop grid (DESIGN_SYSTEM §13); the 4:3
 * picture sits centred on white, so every tile lines up whatever the source.
 */
export function ShopProductVisual({
  productKey,
  mockups,
  preview,
  label,
  view = "front",
  sizes = "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw",
  priority = false,
  frame = "landscape",
  seed = "",
  source = "auto",
  className,
}: {
  productKey: string;
  mockups: ShopMockup[];
  preview: PreviewLayer[];
  label: string;
  view?: string;
  sizes?: string;
  priority?: boolean;
  frame?: "landscape" | "portrait";
  /** Product slug: picks the same photo for the product everywhere. */
  seed?: string;
  /** "preview": skip the photo and draw the design itself (product page, under the photo). */
  source?: "auto" | "preview";
  className?: string;
}) {
  const portrait = frame === "portrait";
  const mockup = mockups.find((m) => (m.view ?? "front") === view) ?? mockups[0];
  if (mockup) {
    return (
      <span className={cn("relative block overflow-hidden", portrait ? "aspect-[4/5] bg-white" : "aspect-[4/3]", className)}>
        <Image src={catalogImageUrl(mockup.path)} alt={label} fill sizes={sizes} priority={priority} className="object-contain" />
      </span>
    );
  }

  const photo = source === "auto" ? productPhoto(productKey, seed) : null;
  if (photo) {
    return (
      <span className={cn("relative block overflow-hidden bg-white", portrait ? "aspect-[4/5]" : "aspect-[4/3]", className)}>
        <Image src={photo} alt={label} fill quality={CREATOR_PHOTO_QUALITY} sizes={sizes} priority={priority} className="object-cover" />
      </span>
    );
  }

  if (!isMockupKey(productKey))
    return <span className={cn("block", portrait ? "aspect-[4/5] bg-white" : "bg-paper-100 aspect-[4/3]", className)} role={label ? "img" : undefined} aria-label={label || undefined} />;
  const Mockup = MOCKUPS[productKey];
  const layer = preview.find((l) => (l.view ?? "front") === view && l.text) ?? preview.find((l) => l.text);
  const drawing = (
    <Mockup
      label={label}
      color="#FFFFFF"
      // Portrait tile: the placeholder photos leave wide white margins; 130 % fills the tile (the tile crops the sides).
      className={cn("block aspect-[4/3] h-auto w-full", portrait ? "scale-130" : className)}
      design={{
        imageUrl: null,
        text: layer?.text ?? "",
        scale: Math.min(Math.max(layer?.w ?? 0.6, 0.2), 1),
        dx: Math.min(Math.max((layer?.x ?? 0.5) - 0.5, -0.5), 0.5),
        dy: Math.min(Math.max((layer?.y ?? 0.5) - 0.5, -0.5), 0.5),
      }}
    />
  );
  return portrait ? <span className={cn("flex aspect-[4/5] items-center overflow-hidden bg-white", className)}>{drawing}</span> : drawing;
}
