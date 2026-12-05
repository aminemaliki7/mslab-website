import { CreatorsFooter } from "@/components/creators/layout/creators-footer";
import { CreatorsHeader } from "@/components/creators/layout/creators-header";
import { WhatsAppButton } from "@/components/layout/whatsapp-button";

/**
 * MSLAB Creators area (docs/CREATOR_SHOP_PROPOSAL.md, D11): the shop, creator pages, cart,
 * checkout and the creator programme pages share their own header and footer, separate from
 * the B2B site. URLs are unchanged: route groups do not appear in the path.
 */
export default function CreatorsLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <>
      <CreatorsHeader />
      <main id="main" tabIndex={-1} data-edition className="bg-ivory text-ink-900 flex-1 focus:outline-none">
        {children}
      </main>
      <CreatorsFooter />
      <WhatsAppButton />
    </>
  );
}
