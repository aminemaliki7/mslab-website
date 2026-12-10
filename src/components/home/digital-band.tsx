import Image from "next/image";
import { ArrowLink } from "@/components/ui/arrow-link";
import { ButtonLink } from "@/components/ui/button";
import { CheckIcon } from "@/components/ui/icons";
import { Container, Heading, Section } from "@/components/ui/layout";
import { PHOTOS } from "@/config/photos";
import type { Dictionary } from "@/i18n/dictionaries";

export const DIGITAL_BAND_ID = "solutions-digitales";

/**
 * Homepage band for Digital Solutions: the division's photo beside what MSLAB builds (title,
 * lead, the four kinds of project) and how it is priced. One action: the Digital Solutions page;
 * the web-project quote is the quiet second link.
 */
export function DigitalBand({ dict, pageHref, quoteHref }: { dict: Dictionary; pageHref: string; quoteHref: string }) {
  const headingId = `${DIGITAL_BAND_ID}-heading`;
  return (
    <Section id={DIGITAL_BAND_ID} aria-labelledby={headingId} className="scroll-mt-20">
      <Container className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="reveal relative aspect-[4/3] overflow-hidden rounded-[var(--radius-card)] lg:col-span-6">
          <Image
            src={PHOTOS.divisionDigital}
            alt={dict.photos.divisionDigital}
            fill
            sizes="(min-width: 1024px) 36rem, 92vw"
            className="object-cover"
            style={{ objectPosition: "55% 60%" }}
          />
        </div>
        <div className="reveal lg:col-span-6">
          <p className="text-accent flex items-center gap-3 text-sm font-semibold">
            <span aria-hidden="true" className="h-[3px] w-6 rounded-[1px] bg-[var(--color-process-y)]" />
            {dict.digital.title}
          </p>
          <Heading as="h2" size="xl" id={headingId} className="type-display mt-3 text-balance">
            {dict.digital.heroTitle}
          </Heading>
          <p className="text-fg-muted mt-4 text-base leading-relaxed text-pretty">{dict.digital.lead}</p>
          <ul className="mt-6 grid gap-2.5 max-sm:hidden sm:grid-cols-2">
            {dict.cx.divisions.digital.examples.map((example) => (
              <li key={example} className="text-fg flex items-start gap-2.5 text-sm">
                <CheckIcon width={15} height={15} strokeWidth={2.25} className="text-accent mt-[0.2rem] shrink-0" aria-hidden="true" />
                {example}
              </li>
            ))}
          </ul>
          <p className="text-fg-subtle mt-6 text-sm max-sm:hidden">{dict.digital.quoteNote}</p>
          <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-8">
            <ButtonLink href={pageHref} size="lg">
              {dict.digital.discoverCta}
            </ButtonLink>
            <ArrowLink href={quoteHref}>{dict.cx.hero.quote}</ArrowLink>
          </div>
        </div>
      </Container>
    </Section>
  );
}
