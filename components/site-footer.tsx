import { PremiumFooter } from "@/components/marketing/PremiumFooter";
import { BUSINESS_EMAIL } from "@/lib/site-config";

export function SiteFooter({
  year = new Date().getFullYear(),
  agencyName,
  realEstateGuideEnabled: _realEstateGuideEnabled = false,
  businessEmail = BUSINESS_EMAIL,
}: {
  year?: number;
  agencyName?: string;
  realEstateGuideEnabled?: boolean;
  businessEmail?: string;
}) {
  void _realEstateGuideEnabled;
  return (
    <PremiumFooter
      year={year}
      agencyName={agencyName}
      businessEmail={businessEmail}
    />
  );
}
