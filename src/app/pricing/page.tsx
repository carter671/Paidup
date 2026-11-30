import { PricingBlock } from "@/components/marketing";
import { SiteFooter, SiteHeader } from "@/components/site-footer";

export const metadata = { title: "Pricing" };

export default function PricingPage() {
  return (
    <div className="bg-cream-50">
      <SiteHeader />
      <PricingBlock />
      <SiteFooter />
    </div>
  );
}
