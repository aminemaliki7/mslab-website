import type { Metadata } from "next";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CreatorApplyForm } from "@/components/creators/apply-form";
import { PageIntro, SectionHead, TextLink } from "@/components/creators/shop/edition";
import { FaqSection } from "@/components/creators/shop/seo";
import { ShopFrame } from "@/components/creators/shop/shop-frame";
import { Container } from "@/components/ui/layout";
import { CREATORS_ENABLED, CREATOR_SIGN_IN_ENABLED } from "@/config/features";
import { CREATOR_PHOTO_QUALITY, CREATOR_PHOTOS } from "@/config/creator-photos";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { localizedPath } from "@/i18n/routes";
import { buildPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  if (!CREATORS_ENABLED) return { robots: { index: false, follow: false } };
  return buildPageMetadata({
    locale,
    route: { route: "creator-apply" },
    title: dict.creators.meta.applyTitle,
    description: dict.creators.meta.applyDescription,
  });
}

// Phones show the photos as 6rem thumbnails beside the text.
const PROCESS_SIZES = "(min-width: 768px) 33vw, 6rem";

/**
 * MSLAB Creators — public application ("Édition", DESIGN_SYSTEM §13). From the file to the
 * product, told as one order: a design on a catalogue product (the sunset tote), the order
 * printed and packed (the folded tees, framed to keep the sunset-and-waves tee in the pile), then the
 * customer wearing that same tee. Then who does what, the FAQ, then the form beside
 * what happens after. The commission is described as in the draft creator terms — a fixed
 * amount per product from MSLAB's schedule — with no figure: none is published yet.
 */
export default async function CreatorApplyPage() {
  if (!CREATORS_ENABLED) notFound();
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  const a = dict.creators.apply;
  const path = localizedPath(locale, { route: "creator-apply" });
  const [design, making, delivery] = a.process;

  const photo = (src: StaticImageData, alt: string, position = "object-center") => (
    <Image src={src} alt={alt} sizes={PROCESS_SIZES} quality={CREATOR_PHOTO_QUALITY} className={`aspect-[4/5] w-full object-cover ${position}`} />
  );
  const figures = [
    { step: design, media: photo(CREATOR_PHOTOS.printedTote, design.alt) },
    { step: making, media: photo(CREATOR_PHOTOS.foldedApparel, making.alt, "object-left") },
    { step: delivery, media: photo(CREATOR_PHOTOS.mensGraphicTee01, delivery.alt) },
  ];

  return (
    <ShopFrame t={dict.creatorShop}>
      <PageIntro title={a.title}>
        <p className="text-ink-900/80 leading-relaxed">{a.lead}</p>
        <p className="mt-4 flex flex-wrap gap-x-6">
          <TextLink href="#candidature" strong>
            {a.heroCta}
          </TextLink>
          <TextLink href={localizedPath(locale, { route: "shop" })}>{a.shopLink}</TextLink>
        </p>
      </PageIntro>

      <section aria-labelledby="apply-process" className="pb-16 lg:pb-24">
        <Container>
          <SectionHead id="apply-process" title={a.processTitle} />
          {/* Phones: three compact rows (small photo beside the text) instead of three tall photos. */}
          <ol className="mt-6 grid gap-4 sm:mt-8 md:grid-cols-3 md:gap-x-5 md:gap-y-10">
            {figures.map(({ step, media }, index) => (
              <li key={step.title}>
                <figure className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-4 md:block">
                  {media}
                  <figcaption className="grid grid-cols-[2.25rem_1fr] gap-x-2 max-md:grid-cols-1 md:mt-4">
                    <span aria-hidden="true" className="text-ink-900/50 text-[13px] tabular-nums">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span>
                      <span className="type-serif text-ink-900 block text-xl md:text-2xl">{step.title}</span>
                      <span className="text-ink-900/75 mt-1 block text-sm leading-relaxed">{step.body}</span>
                    </span>
                  </figcaption>
                </figure>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section aria-labelledby="apply-model" className="pb-16 lg:pb-24">
        <Container>
          <SectionHead id="apply-model" title={a.modelTitle} />
          <div className="mt-8 grid gap-10 md:grid-cols-2 md:gap-5">
            {[
              { title: a.youTitle, items: a.you },
              { title: a.mslabTitle, items: a.mslab },
            ].map((column) => (
              <div key={column.title}>
                <h3 className="text-ink-900/60 text-xs tracking-[0.08em] uppercase">{column.title}</h3>
                <ul className="border-ink-900/15 mt-3 border-b">
                  {column.items.map((item) => (
                    <li key={item} className="border-ink-900/15 text-ink-900 border-t py-3.5 leading-relaxed">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="text-ink-900/70 mt-6 max-w-2xl text-sm leading-relaxed">{a.modelNote}</p>
        </Container>
      </section>

      <FaqSection id="apply-faq" title={a.faq.title} items={a.faq.items} />

      <section id="candidature" aria-labelledby="apply-form" className="scroll-mt-20 pb-16 lg:pb-24">
        <Container className="border-ink-900/15 grid gap-10 border-t pt-5 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-7">
            <h2 id="apply-form" className="type-serif text-ink-900 text-[clamp(1.75rem,3.2vw,2.5rem)]">
              {a.formTitle}
            </h2>
            <p className="text-ink-900/70 mt-2 mb-8 text-sm">{a.formLead}</p>
            <CreatorApplyForm
              locale={locale}
              sourcePath={path}
              privacyHref={localizedPath(locale, { route: "privacy" })}
              statusHref={localizedPath(locale, { route: "creator-status" })}
              t={{ forms: dict.forms, creators: dict.creators }}
            />
          </div>
          <aside aria-labelledby="apply-after" className="lg:col-span-4 lg:col-start-9">
            <h2 id="apply-after" className="text-ink-900/60 text-xs tracking-[0.08em] uppercase max-sm:sr-only lg:mt-3">
              {a.afterTitle}
            </h2>
            <ol className="border-ink-900/15 mt-3 border-b max-sm:hidden">
              {a.after.map((item, index) => (
                <li key={item} className="border-ink-900/15 text-ink-900 grid grid-cols-[2.25rem_1fr] gap-x-2 border-t py-3.5 text-sm leading-relaxed">
                  <span aria-hidden="true" className="text-ink-900/50 tabular-nums">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  {item}
                </li>
              ))}
            </ol>
            <p className="mt-5 flex flex-col items-start text-sm">
              <Link href={localizedPath(locale, { route: "creator-status" })} className="text-ink-900 inline-flex min-h-11 items-center underline-offset-[6px] hover:underline">
                {a.statusLink}
              </Link>
              {CREATOR_SIGN_IN_ENABLED ? (
                <>
                  <span className="text-ink-900/60 mt-2">{a.alreadyApproved}</span>
                  <Link href={localizedPath(locale, { route: "creator-sign-in" })} className="text-ink-900 inline-flex min-h-11 items-center underline-offset-[6px] hover:underline">
                    {a.signInLink}
                  </Link>
                </>
              ) : null}
            </p>
          </aside>
        </Container>
      </section>
    </ShopFrame>
  );
}
