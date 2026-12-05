import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { CREATOR_PHOTO_QUALITY, CREATOR_PHOTOS } from "@/config/creator-photos";
import { Container } from "@/components/ui/layout";
import { cn } from "@/lib/utils";

/**
 * MSLAB Creators home hero (owner request 2026-12-05, after the Gelato homepage): a white band,
 * a bold headline, a dark and an outline pill button, and a mosaic of bright colour tiles holding
 * the owner's photos (src/config/creator-photos.ts; decorative here, alt="").
 * The one place in the "Édition" section with colour tiles and pill buttons (DESIGN_SYSTEM §13).
 */

const INK = "#1C1C1C";

/** One photo inside a colour tile, inset like a print on a mat. */
function Photo({ src, className }: { src: StaticImageData; className?: string }) {
  return (
    <span className={cn("relative block overflow-hidden rounded-xl", className)}>
      <Image src={src} alt="" fill quality={CREATOR_PHOTO_QUALITY} sizes="(min-width: 1024px) 18vw, 30vw" className="object-cover" />
    </span>
  );
}

const tile = "relative overflow-hidden rounded-2xl p-2.5 sm:p-3";

export function CreatorsHero({
  title,
  lead,
  primary,
  secondary,
}: {
  title: string;
  lead: string;
  primary: { href: string; label: string };
  secondary: { href: string; label: string };
}) {
  const pill = "inline-flex min-h-12 items-center justify-center rounded-[999px] px-6 text-[15px] font-medium transition-colors";
  return (
    <section aria-labelledby="creators-hero" className="bg-white">
      <Container className="grid items-center gap-10 py-10 sm:py-14 lg:grid-cols-2 lg:gap-14 lg:py-16">
        <div className="max-w-xl">
          <h1 id="creators-hero" className="text-[clamp(2.25rem,4.6vw,3.6rem)] leading-[1.08] font-semibold tracking-[-0.02em] text-balance" style={{ color: INK }}>
            {title}
          </h1>
          <p className="mt-5 text-[17px] leading-relaxed text-[#3A3A3A]">{lead}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={primary.href} className={cn(pill, "text-white hover:bg-black")} style={{ backgroundColor: INK }}>
              {primary.label}
            </Link>
            <Link href={secondary.href} className={cn(pill, "border border-[#1C1C1C]/35 bg-white hover:border-[#1C1C1C]")} style={{ color: INK }}>
              {secondary.label}
            </Link>
          </div>
        </div>

        {/* Mosaic: 3 × 3 grid of square cells — sky tile, two-person tile (2 × 2), tall tile (1 × 2), pink and yellow tiles. */}
        <div aria-hidden="true" className="mx-auto grid aspect-square w-full max-w-[34rem] grid-cols-3 grid-rows-3 gap-2.5 sm:gap-3 lg:max-w-none">
          <div className={cn(tile, "col-start-1 row-start-1 bg-[#74BEDD]")}>
            <Photo src={CREATOR_PHOTOS.printedCushion} className="h-full" />
          </div>
          <div className={cn(tile, "col-span-2 col-start-2 row-span-2 row-start-1 flex items-end gap-2.5 bg-linear-to-br from-[#FFD65C] to-[#FFA552] pt-6 sm:gap-3")}>
            <Photo src={CREATOR_PHOTOS.mensHoodie} className="h-[92%] flex-1" />
            <Photo src={CREATOR_PHOTOS.womensGraphicTee01} className="h-[80%] flex-1" />
          </div>
          <div className={cn(tile, "col-start-1 row-span-2 row-start-2 bg-linear-to-b from-[#E4A8DC] to-[#FFA266]")}>
            <Photo src={CREATOR_PHOTOS.womensSweatshirt} className="h-full" />
          </div>
          <div className={cn(tile, "col-start-2 row-start-3 bg-[#F46D96]")}>
            <Photo src={CREATOR_PHOTOS.printedMug} className="h-full" />
          </div>
          <div className={cn(tile, "col-start-3 row-start-3 bg-[#FFD54A]")}>
            <Photo src={CREATOR_PHOTOS.printedTote} className="h-full" />
          </div>
        </div>
      </Container>
    </section>
  );
}
