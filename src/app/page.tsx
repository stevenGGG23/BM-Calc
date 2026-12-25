import { FlipCalculator } from "@/components/flip-calculator";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({
  title: "House flip calculator",
  description:
    "Free house flip calculator. Type in the price, rehab and loan to see your profit, your cash needed and the most you should pay.",
  path: "/",
});

export default function FlipPage() {
  return <FlipCalculator />;
}
