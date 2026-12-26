import { NotFoundMessage } from "@/components/not-found-message";
import { SiteFrame } from "@/components/site-frame";
import { brand } from "@/config/brand";
import { pageMetadata } from "@/lib/metadata";
import { getPerson } from "@/lib/server/session";

export const metadata = pageMetadata({
  title: "Page not found",
  description: `This page is not on the ${brand.name} site. The house flip calculators are one tap away.`,
});

export default async function NotFound() {
  return (
    <SiteFrame person={await getPerson()}>
      <NotFoundMessage />
    </SiteFrame>
  );
}
