import { SiteFrame } from "@/components/site-frame";
import { getPerson } from "@/lib/server/session";

/** Only draws the frame. Each page checks who is asking by itself, because a layout does not run again for every page. */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  return <SiteFrame person={await getPerson()}>{children}</SiteFrame>;
}
