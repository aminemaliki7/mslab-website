import Image, { type StaticImageData } from "next/image";
import { ArrowLink } from "@/components/ui/arrow-link";
import { ButtonLink } from "@/components/ui/button";
import { Container, Heading, Section } from "@/components/ui/layout";
import { CREATOR_PHOTOS, CREATOR_PHOTO_QUALITY } from "@/config/creator-photos";
import type { Dictionary } from "@/i18n/dictionaries";

export const CREATORS_BAND_ID = "createurs";

/**
 * Homepage band for MSLAB Creators: what the programme is (the « Devenir créateur » page's own
 * title and lead) and its three stages — design, making, delivery — with the same three photos
 * as that page. One action: become a creator; the shop is the quiet second link.
 * Phones: one compact row per stage (photo beside the text). Tablets and up: three columns.
 */
export function CreatorsBand({ dict, applyHref, shopHref }: { dict: Dictionary; applyHref: string; shopHref: string }) {
  const a = dict.creators.apply;
  const [design, making, delivery] = a.process;
  const stages: { step: { title: string; body: string; alt: string }; photo: StaticImageData }[] = [
    // Same photos as the « Devenir créateur » page, whose alt texts these steps share.
    { step: design, photo: CREATOR_PHOTOS.printedTote },
    { step: making, photo: CREATOR_PHOTOS.foldedApparel },
    { step: delivery, photo: CREATOR_PHOTOS.mensGraphicTee01 },
  ];
  const headingId = `${CREATORS_BAND_ID}-heading`;

  return (
    <Section id={CREATORS_BAND_ID} tone="surface" aria-labelledby={headingId} className="scroll-mt-20">
      <Container>
        <div className="reveal grid gap-4 lg:grid-cols-12 lg:items-end lg:gap-12">
          <div className="lg:col-span-7">
            <p className="text-accent flex items-center gap-3 text-sm font-semibold">
              <span aria-hidden="true" className="h-[3px] w-6 rounded-[1px] bg-[var(--color-process-m)]" />
              MSLAB Creators
            </p>
            <Heading as="h2" size="xl" id={headingId} className="type-display mt-3 text-balance">
              {a.title}
            </Heading>
          </div>
          <p className="text-fg-muted text-base leading-relaxed text-pretty lg:col-span-5">{a.lead}</p>
        </div>

        {/* Phones: one picture says it (worn product), the three step cards start at sm. */}
        <div className="bg-paper-100 relative mt-6 aspect-[4/3] overflow-hidden rounded-[var(--radius-card)] sm:hidden">
          <Image src={CREATOR_PHOTOS.mensGraphicTee01} alt={delivery.alt} fill quality={CREATOR_PHOTO_QUALITY} sizes="92vw" className="object-cover" />
        </div>
        <ol className="reveal-stagger mt-8 grid gap-3 max-sm:hidden sm:grid-cols-3 sm:gap-5 lg:mt-12 lg:gap-6">
          {stages.map(({ step, photo }, index) => (
            <li key={step.title} className="bg-bg flex overflow-hidden rounded-[var(--radius-card)] ring-1 ring-[var(--color-line)] sm:flex-col">
              <span className="bg-paper-100 relative block aspect-square w-28 shrink-0 overflow-hidden sm:aspect-[4/5] sm:w-full">
                <Image
                  src={photo}
                  alt={step.alt}
                  fill
                  quality={CREATOR_PHOTO_QUALITY}
                  sizes="(min-width: 1024px) 24rem, (min-width: 640px) 31vw, 7rem"
                  className="object-cover"
                />
              </span>
              <span className="flex min-w-0 flex-1 flex-col p-4 sm:p-6">
                <span className="text-fg-subtle text-xs font-semibold tracking-[0.14em] tabular-nums">{String(index + 1).padStart(2, "0")}</span>
                <span className="type-display text-fg mt-2 block text-lg sm:text-[1.375rem]">{step.title}</span>
                <span className="text-fg-muted mt-1.5 block text-sm leading-relaxed text-pretty sm:text-[0.9375rem]">{step.body}</span>
              </span>
            </li>
          ))}
        </ol>

        <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-8 lg:mt-10">
          <ButtonLink href={applyHref} size="lg">
            {dict.creatorShop.home.applyLink}
          </ButtonLink>
          <ArrowLink href={shopHref}>{dict.creatorShop.home.shopLink}</ArrowLink>
        </div>
      </Container>
    </Section>
  );
}
